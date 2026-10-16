// lib/stage-backfill.test.ts
// RG-20 : stade Nv1/Nv2 généré à la demande pour une ancienne carte.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase } from './__tests__/supabase-mock';

const { generateStage } = vi.hoisted(() => ({ generateStage: vi.fn() }));
vi.mock('@/lib/llm', () => ({ generateStage }));
const { generateCardImage } = vi.hoisted(() => ({ generateCardImage: vi.fn() }));
vi.mock('@/lib/image-gen', () => ({ generateCardImage }));
const { uploadCardImage, cutoutAndStore } = vi.hoisted(() => ({ uploadCardImage: vi.fn(), cutoutAndStore: vi.fn() }));
vi.mock('@/lib/image-storage', () => ({ uploadCardImage, cutoutAndStore }));
const { after } = vi.hoisted(() => ({ after: vi.fn() }));
vi.mock('next/server', () => ({ after }));

import { generateAndStoreStage, scheduleMissingStages, STAGE_GENERATION_FAILED } from '@/lib/stage-backfill';
import type { ServerSupabase } from '@/lib/quest-guards';

const CARD_ROW = {
  type: 'FIRE',
  category: 'Cuisine',
  origin_title: 'Monter une cuisine',
  origin_creature_family: null,
  origin_creature_register: null,
  image_prompt_base: 'A chubby ember salamander, sitting',
  name_base: 'Braisille',
  lore_base: 'Lore base',
  name_nv1: 'Braisor',
  lore_nv1: 'Lore nv1',
  name_nv2: null,
};

function client(responses: NonNullable<Parameters<typeof makeSupabase>[0]>['responses']) {
  const c = makeSupabase({ user: { id: 'u1' }, responses });
  return { c, sb: c as unknown as ServerSupabase };
}

beforeEach(() => {
  vi.clearAllMocks();
  (generateStage as Mock).mockResolvedValue({ name: 'Brasiarque', lore: 'Lore nv2', image_prompt: 'towering, crowned with flames' });
  (generateCardImage as Mock).mockResolvedValue({ ok: true, buffer: Buffer.from('x'), contentType: 'image/webp' });
  (uploadCardImage as Mock).mockResolvedValue('https://cdn/card/nv2.webp?v=1');
  (cutoutAndStore as Mock).mockResolvedValue('https://cdn/card/nv2-cutout.webp?v=1');
});

describe('generateAndStoreStage', () => {
  it('Nv2 : prompt LLM nourri par image_prompt_base et le stade précédent, texte puis image enregistrés', async () => {
    const { c, sb } = client([{ data: CARD_ROW }, { error: null, count: 1 }, { error: null }]);

    expect(await generateAndStoreStage(sb, 'c1', 'nv2')).toEqual({});

    expect(generateStage).toHaveBeenCalledWith(
      expect.objectContaining({
        stage: 'nv2',
        title: 'Monter une cuisine',
        category: 'Cuisine',
        element: 'FIRE',
        creatureIdentity: 'A chubby ember salamander, sitting',
        previous: { name: 'Braisor', lore: 'Lore nv1' },
      }),
      undefined
    );
    // Texte : identité (image_prompt_base) fusionnée au prompt du stade, update gardé par name_nv2 IS NULL.
    expect(c._builder.update).toHaveBeenNthCalledWith(
      1,
      { name_nv2: 'Brasiarque', lore_nv2: 'Lore nv2', image_prompt_nv2: 'A chubby ember salamander, sitting, towering, crowned with flames' },
      { count: 'exact' }
    );
    expect(c._builder.is).toHaveBeenCalledWith('name_nv2', null);
    expect(generateCardImage).toHaveBeenCalledWith(
      'A chubby ember salamander, sitting, towering, crowned with flames',
      // Le type lu en base (FIRE) est transmis à la génération d'image.
      expect.objectContaining({ stage: 'nv2', type: 'FIRE' }),
      expect.any(Object)
    );
    expect(c._builder.update).toHaveBeenNthCalledWith(2, {
      image_url_nv2: 'https://cdn/card/nv2.webp?v=1',
      cutout_url_nv2: 'https://cdn/card/nv2-cutout.webp?v=1',
    });
  });

  it("design résolu (surcharges origin_creature_*) transmis au LLM et à la génération d'image", async () => {
    const { sb } = client([
      { data: { ...CARD_ROW, origin_creature_family: 'objet-mecanique', origin_creature_register: 'noble' } },
      { error: null, count: 1 },
      { error: null },
    ]);
    await generateAndStoreStage(sb, 'c1', 'nv2');
    expect(generateStage).toHaveBeenCalledWith(
      expect.objectContaining({ design: expect.objectContaining({ family: 'objet-mecanique', register: 'noble' }) }),
      undefined
    );
    expect(generateCardImage).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ stage: 'nv2', family: 'objet-mecanique', register: 'noble' }),
      expect.any(Object)
    );
  });

  it('Nv1 : le stade précédent est la base', async () => {
    const { sb } = client([{ data: { ...CARD_ROW, name_nv1: null, lore_nv1: null } }, { error: null, count: 1 }, { error: null }]);
    await generateAndStoreStage(sb, 'c1', 'nv1');
    expect(generateStage).toHaveBeenCalledWith(
      expect.objectContaining({ stage: 'nv1', previous: { name: 'Braisille', lore: 'Lore base' } }),
      undefined
    );
  });

  it('stade déjà généré → succès sans appel LLM', async () => {
    const { sb } = client([{ data: { ...CARD_ROW, name_nv2: 'Déjà' } }]);
    expect(await generateAndStoreStage(sb, 'c1', 'nv2')).toEqual({});
    expect(generateStage).not.toHaveBeenCalled();
  });

  it('update gardé par name_nvX IS NULL : 0 ligne (génération concurrente) → succès sans image', async () => {
    const { sb } = client([{ data: CARD_ROW }, { error: null, count: 0 }]);
    expect(await generateAndStoreStage(sb, 'c1', 'nv2')).toEqual({});
    expect(generateCardImage).not.toHaveBeenCalled();
  });

  it('cascade LLM en échec → erreur affichable, aucune écriture', async () => {
    (generateStage as Mock).mockRejectedValue(new Error('all models down'));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { c, sb } = client([{ data: CARD_ROW }]);
    expect(await generateAndStoreStage(sb, 'c1', 'nv2')).toEqual({ error: STAGE_GENERATION_FAILED });
    expect(c._builder.update).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("image en échec → le texte reste enregistré, pas d'erreur (retry « Générer l'illustration »)", async () => {
    (generateCardImage as Mock).mockResolvedValue({ ok: false, error: 'down' });
    const { c, sb } = client([{ data: CARD_ROW }, { error: null, count: 1 }]);
    expect(await generateAndStoreStage(sb, 'c1', 'nv2')).toEqual({});
    expect(c._builder.update).toHaveBeenCalledTimes(1);
  });

  it("image_prompt_base vide (très ancienne carte) → aucune identité transmise, prompt du stade seul", async () => {
    const { c, sb } = client([{ data: { ...CARD_ROW, image_prompt_base: '  ' } }, { error: null, count: 1 }, { error: null }]);
    expect(await generateAndStoreStage(sb, 'c1', 'nv2')).toEqual({});
    expect(generateStage).toHaveBeenCalledWith(expect.objectContaining({ creatureIdentity: null }), undefined);
    expect(c._builder.update).toHaveBeenNthCalledWith(
      1,
      { name_nv2: 'Brasiarque', lore_nv2: 'Lore nv2', image_prompt_nv2: 'towering, crowned with flames' },
      { count: 'exact' }
    );
    expect(generateCardImage).toHaveBeenCalledWith('towering, crowned with flames', expect.anything(), expect.any(Object));
  });

  it('carte sans origin_title (ancienne) → titre = name_base', async () => {
    const { sb } = client([{ data: { ...CARD_ROW, origin_title: null } }, { error: null, count: 1 }, { error: null }]);
    await generateAndStoreStage(sb, 'c1', 'nv2');
    expect(generateStage).toHaveBeenCalledWith(expect.objectContaining({ title: 'Braisille' }), undefined);
  });
});

describe('scheduleMissingStages', () => {
  it('enregistre un seul after() qui génère chaque stade dans l’ordre', async () => {
    const { sb } = client([
      { data: { ...CARD_ROW, name_nv1: null, lore_nv1: null } }, { error: null, count: 1 }, { error: null },
      { data: CARD_ROW }, { error: null, count: 1 }, { error: null },
    ]);
    scheduleMissingStages(sb, 'c1', ['nv1', 'nv2']);
    expect(after).toHaveBeenCalledTimes(1);
    await (after as Mock).mock.calls[0][0]();
    expect((generateStage as Mock).mock.calls.map(c => c[0].stage)).toEqual(['nv1', 'nv2']);
  });

  it('liste vide → aucun after()', () => {
    const { sb } = client([]);
    scheduleMissingStages(sb, 'c1', []);
    expect(after).not.toHaveBeenCalled();
  });
});
