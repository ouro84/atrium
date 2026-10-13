// lib/image-storage.test.ts
// Orchestration multi-stades (issue #25) : 3 générations en parallèle,
// prompts nv1/nv2 absents → pas d'appel, échec partiel n'affecte pas les
// autres stades, échec total → objet vide (jamais d'exception propagée).

import { describe, it, expect, vi, beforeEach } from 'vitest';

const { generateCardImage } = vi.hoisted(() => ({ generateCardImage: vi.fn() }));
vi.mock('@/lib/image-gen', () => ({ generateCardImage }));

import { generateAndStoreCardImages, uploadCardImage } from './image-storage';

function makeSupabaseStorage(uploadError: unknown = null) {
  const upload = vi.fn(async () => ({ error: uploadError }));
  const getPublicUrl = vi.fn((path: string) => ({ data: { publicUrl: `https://cdn.test/${path}` } }));
  const from = vi.fn(() => ({ upload, getPublicUrl }));
  return { storage: { from } } as unknown as Parameters<typeof uploadCardImage>[0];
}

const NOW = 1700000000000;

beforeEach(() => {
  generateCardImage.mockReset();
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
});

describe('generateAndStoreCardImages', () => {
  it('3 stades réussissent → les 3 clés image_url_* sont retournées', async () => {
    generateCardImage.mockResolvedValue({ ok: true, buffer: Buffer.from('x'), contentType: 'image/png' });
    const supabase = makeSupabaseStorage();

    const result = await generateAndStoreCardImages(
      supabase,
      'card-1',
      { base: 'prompt base', nv1: 'prompt nv1', nv2: 'prompt nv2' },
      { family: 'animal-reel', register: 'mignon' }
    );

    expect(generateCardImage).toHaveBeenCalledTimes(3);
    expect(result).toEqual({
      image_url_base: `https://cdn.test/card-1/base.png?v=${NOW}`,
      image_url_nv1: `https://cdn.test/card-1/nv1.png?v=${NOW}`,
      image_url_nv2: `https://cdn.test/card-1/nv2.png?v=${NOW}`,
    });
  });

  it('transmet { startedAt } en 3e argument à generateCardImage (échéance depuis le début de la requête)', async () => {
    generateCardImage.mockResolvedValue({ ok: true, buffer: Buffer.from('x'), contentType: 'image/png' });
    const supabase = makeSupabaseStorage();

    await generateAndStoreCardImages(
      supabase,
      'card-1',
      { base: 'prompt base', nv1: null, nv2: null },
      { family: 'animal-reel', register: 'mignon' },
      { startedAt: 42 }
    );

    expect(generateCardImage).toHaveBeenCalledWith('prompt base', expect.objectContaining({ stage: 'base' }), { startedAt: 42 });
  });

  it('nv1/nv2 absents (carte < 4 quêtes) → seul base est généré', async () => {
    generateCardImage.mockResolvedValue({ ok: true, buffer: Buffer.from('x'), contentType: 'image/png' });
    const supabase = makeSupabaseStorage();

    const result = await generateAndStoreCardImages(
      supabase,
      'card-1',
      { base: 'prompt base', nv1: null, nv2: null },
      { family: 'animal-reel', register: 'mignon' }
    );

    expect(generateCardImage).toHaveBeenCalledTimes(1);
    expect(generateCardImage).toHaveBeenCalledWith('prompt base', expect.objectContaining({ stage: 'base' }), {});
    expect(result).toEqual({ image_url_base: `https://cdn.test/card-1/base.png?v=${NOW}` });
  });

  it('échec upload sur un stade → les autres restent dans le retour', async () => {
    generateCardImage.mockResolvedValue({ ok: true, buffer: Buffer.from('x'), contentType: 'image/png' });
    const upload = vi
      .fn()
      .mockResolvedValueOnce({ error: { message: 'storage down' } }) // base échoue
      .mockResolvedValue({ error: null });
    const getPublicUrl = vi.fn((path: string) => ({ data: { publicUrl: `https://cdn.test/${path}` } }));
    const supabase = { storage: { from: () => ({ upload, getPublicUrl }) } } as unknown as Parameters<
      typeof uploadCardImage
    >[0];

    const result = await generateAndStoreCardImages(
      supabase,
      'card-1',
      { base: 'prompt base', nv1: 'prompt nv1', nv2: 'prompt nv2' },
      { family: 'animal-reel', register: 'mignon' }
    );

    expect(result.image_url_base).toBeUndefined();
    expect(result.image_url_nv1).toBe(`https://cdn.test/card-1/nv1.png?v=${NOW}`);
    expect(result.image_url_nv2).toBe(`https://cdn.test/card-1/nv2.png?v=${NOW}`);
  });

  it('échec total (génération) → objet vide, pas d\'exception', async () => {
    generateCardImage.mockResolvedValue({ ok: false, error: 'tous les providers ont échoué' });
    const supabase = makeSupabaseStorage();

    const result = await generateAndStoreCardImages(
      supabase,
      'card-1',
      { base: 'prompt base' },
      { family: 'animal-reel', register: 'mignon' }
    );

    expect(result).toEqual({});
  });
});

describe('uploadCardImage — URL versionnée (D5, issue #156)', () => {
  it('ajoute ?v=<horodatage> : une régénération qui garde le même chemin ne sert pas l’image en cache', async () => {
    const url = await uploadCardImage(makeSupabaseStorage(), 'card-1', 'base', Buffer.from('x'), 'image/png');

    expect(url).toBe(`https://cdn.test/card-1/base.png?v=${NOW}`);
  });
});
