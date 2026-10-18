// lib/stage-image.test.ts
// Pipeline illustration d'un stade : génération -> upload -> update image_url_{stade}.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase } from './__tests__/supabase-mock';

const { generateCardImage } = vi.hoisted(() => ({ generateCardImage: vi.fn() }));
vi.mock('@/lib/image-gen', () => ({ generateCardImage }));
const { uploadCardImage } = vi.hoisted(() => ({ uploadCardImage: vi.fn() }));
const { cutoutAndStore } = vi.hoisted(() => ({ cutoutAndStore: vi.fn() }));
vi.mock('@/lib/image-storage', () => ({ uploadCardImage, cutoutAndStore }));

import { renderAndStoreStageImage } from '@/lib/stage-image';
import type { ServerSupabase } from '@/lib/quest-guards';
import type { CreatureDesign } from '@/lib/creature-design';
import type { CardType } from '@/types';

const DESIGN: CreatureDesign & { type: CardType } = { family: 'objet-mecanique', register: 'noble', archetypes: [], type: 'METAL' };

function client(responses: NonNullable<Parameters<typeof makeSupabase>[0]>['responses']) {
  const c = makeSupabase({ user: { id: 'u1' }, responses });
  return { c, sb: c as unknown as ServerSupabase };
}

beforeEach(() => {
  vi.clearAllMocks();
  (generateCardImage as Mock).mockResolvedValue({ ok: true, buffer: Buffer.from('x'), contentType: 'image/webp' });
  (uploadCardImage as Mock).mockResolvedValue('https://cdn/c1/nv1.webp?v=1');
  (cutoutAndStore as Mock).mockResolvedValue('https://cdn/c1/nv1-cutout.webp?v=1');
});

describe('renderAndStoreStageImage', () => {
  it('succès : génère avec famille/registre du design, uploade, enregistre image_url_{stade}', async () => {
    const { c, sb } = client([{ error: null }]);
    expect(await renderAndStoreStageImage(sb, 'c1', 'nv1', 'a prompt', DESIGN, 123)).toEqual({ ok: true });
    expect(generateCardImage).toHaveBeenCalledWith('a prompt', { stage: 'nv1', family: 'objet-mecanique', register: 'noble', type: 'METAL' }, { startedAt: 123 });
    expect(uploadCardImage).toHaveBeenCalledWith(sb, 'c1', 'nv1', expect.any(Buffer), 'image/webp');
    expect(c._builder.update).toHaveBeenCalledTimes(1);
    expect(c._builder.update).toHaveBeenCalledWith({
      image_url_nv1: 'https://cdn/c1/nv1.webp?v=1',
      cutout_url_nv1: 'https://cdn/c1/nv1-cutout.webp?v=1',
    });
    expect(c._builder.eq).toHaveBeenCalledWith('id', 'c1');
  });

  it('sans startedAt (images de la création, #194) : le délai d’images part de l’appel', async () => {
    const { sb } = client([{ error: null }]);
    expect(await renderAndStoreStageImage(sb, 'c1', 'base', 'p', DESIGN)).toEqual({ ok: true });
    expect(generateCardImage).toHaveBeenCalledWith('p', expect.objectContaining({ stage: 'base' }), { startedAt: undefined });
  });

  it('clé chroma en échec → cutout_url_nv1: null écrit avec la nouvelle illustration (invalide un ancien détourage)', async () => {
    (cutoutAndStore as Mock).mockResolvedValue(null);
    const { c, sb } = client([{ error: null }]);
    expect(await renderAndStoreStageImage(sb, 'c1', 'nv1', 'p', DESIGN, 1)).toEqual({ ok: true });
    expect(cutoutAndStore).toHaveBeenCalledWith(sb, 'c1', 'nv1', expect.any(Buffer));
    expect(c._builder.update).toHaveBeenCalledWith({
      image_url_nv1: 'https://cdn/c1/nv1.webp?v=1',
      cutout_url_nv1: null,
    });
  });

  it('génération en échec → reason generation, rien uploadé', async () => {
    (generateCardImage as Mock).mockResolvedValue({ ok: false, error: 'down' });
    const { c, sb } = client([]);
    expect(await renderAndStoreStageImage(sb, 'c1', 'nv1', 'p', DESIGN, 1)).toEqual({ ok: false, reason: 'generation' });
    expect(uploadCardImage).not.toHaveBeenCalled();
    expect(c._builder.update).not.toHaveBeenCalled();
  });

  it('upload en échec → reason upload, aucune écriture en base', async () => {
    (uploadCardImage as Mock).mockResolvedValue(null);
    const { c, sb } = client([]);
    expect(await renderAndStoreStageImage(sb, 'c1', 'nv1', 'p', DESIGN, 1)).toEqual({ ok: false, reason: 'upload' });
    expect(c._builder.update).not.toHaveBeenCalled();
  });

  it('update en échec → reason db, erreur loggée', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { sb } = client([{ error: { message: 'boom' } }]);
    expect(await renderAndStoreStageImage(sb, 'c1', 'nv1', 'p', DESIGN, 1)).toEqual({ ok: false, reason: 'db' });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
