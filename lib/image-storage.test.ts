// lib/image-storage.test.ts
// Orchestration multi-stades (issue #25) : 3 générations en parallèle,
// prompts nv1/nv2 absents → pas d'appel, échec partiel n'affecte pas les
// autres stades, échec total → objet vide (jamais d'exception propagée).

import { describe, it, expect, vi, beforeEach } from 'vitest';

const { generateCardImage } = vi.hoisted(() => ({ generateCardImage: vi.fn() }));
vi.mock('@/lib/image-gen', () => ({ generateCardImage }));
const { cutoutFromChroma } = vi.hoisted(() => ({ cutoutFromChroma: vi.fn() }));
vi.mock('@/lib/chroma-key', () => ({ cutoutFromChroma }));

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
  cutoutFromChroma.mockReset();
  cutoutFromChroma.mockResolvedValue({ ok: true, buffer: Buffer.from('cutout') });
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
      { family: 'animal-reel', register: 'mignon', type: 'FIRE' }
    );

    expect(generateCardImage).toHaveBeenCalledTimes(3);
    expect(result).toEqual({
      image_url_base: `https://cdn.test/card-1/base.png?v=${NOW}`,
      image_url_nv1: `https://cdn.test/card-1/nv1.png?v=${NOW}`,
      image_url_nv2: `https://cdn.test/card-1/nv2.png?v=${NOW}`,
      cutout_url_base: `https://cdn.test/card-1/base-cutout.webp?v=${NOW}`,
      cutout_url_nv1: `https://cdn.test/card-1/nv1-cutout.webp?v=${NOW}`,
      cutout_url_nv2: `https://cdn.test/card-1/nv2-cutout.webp?v=${NOW}`,
    });
  });

  it('transmet { startedAt } en 3e argument à generateCardImage (échéance depuis le début de la requête)', async () => {
    generateCardImage.mockResolvedValue({ ok: true, buffer: Buffer.from('x'), contentType: 'image/png' });
    const supabase = makeSupabaseStorage();

    await generateAndStoreCardImages(
      supabase,
      'card-1',
      { base: 'prompt base', nv1: null, nv2: null },
      { family: 'animal-reel', register: 'mignon', type: 'FIRE' },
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
      { family: 'animal-reel', register: 'mignon', type: 'FIRE' }
    );

    expect(generateCardImage).toHaveBeenCalledTimes(1);
    expect(generateCardImage).toHaveBeenCalledWith('prompt base', expect.objectContaining({ stage: 'base' }), {});
    expect(result).toEqual({
      image_url_base: `https://cdn.test/card-1/base.png?v=${NOW}`,
      cutout_url_base: `https://cdn.test/card-1/base-cutout.webp?v=${NOW}`,
    });
  });

  it('transmet le type de la carte à generateCardImage (couleur de la clé chroma)', async () => {
    generateCardImage.mockResolvedValue({ ok: true, buffer: Buffer.from('x'), contentType: 'image/png' });

    await generateAndStoreCardImages(
      makeSupabaseStorage(),
      'card-1',
      { base: 'prompt base' },
      { family: 'animal-reel', register: 'mignon', type: 'PLANT' }
    );

    expect(generateCardImage).toHaveBeenCalledWith('prompt base', expect.objectContaining({ type: 'PLANT' }), {});
  });

  it('détourage refusé par la clé → cutout_url_base: null, illustration conservée', async () => {
    generateCardImage.mockResolvedValue({ ok: true, buffer: Buffer.from('x'), contentType: 'image/png' });
    cutoutFromChroma.mockResolvedValue({ ok: false, reason: 'background' });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const result = await generateAndStoreCardImages(
      makeSupabaseStorage(),
      'card-1',
      { base: 'prompt base' },
      { family: 'animal-reel', register: 'mignon', type: 'FIRE' }
    );

    expect(result).toEqual({
      image_url_base: `https://cdn.test/card-1/base.png?v=${NOW}`,
      cutout_url_base: null,
    });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('détourage base : background'));
    warn.mockRestore();
  });

  it('upload du détourage en échec → cutout_url_base: null, jamais une erreur de génération', async () => {
    generateCardImage.mockResolvedValue({ ok: true, buffer: Buffer.from('x'), contentType: 'image/png' });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const upload = vi
      .fn()
      .mockResolvedValueOnce({ error: null }) // illustration
      .mockResolvedValueOnce({ error: { message: 'storage down' } }); // détourage
    const getPublicUrl = vi.fn((path: string) => ({ data: { publicUrl: `https://cdn.test/${path}` } }));
    const supabase = { storage: { from: () => ({ upload, getPublicUrl }) } } as unknown as Parameters<
      typeof uploadCardImage
    >[0];

    const result = await generateAndStoreCardImages(
      supabase,
      'card-1',
      { base: 'prompt base' },
      { family: 'animal-reel', register: 'mignon', type: 'FIRE' }
    );

    expect(result).toEqual({
      image_url_base: `https://cdn.test/card-1/base.png?v=${NOW}`,
      cutout_url_base: null,
    });
    expect(upload).toHaveBeenLastCalledWith(
      'card-1/base-cutout.webp',
      expect.any(Buffer),
      { contentType: 'image/webp', upsert: true }
    );
    error.mockRestore();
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
      { family: 'animal-reel', register: 'mignon', type: 'FIRE' }
    );

    expect(result.image_url_base).toBeUndefined();
    expect(result.image_url_nv1).toBe(`https://cdn.test/card-1/nv1.png?v=${NOW}`);
    expect(result.image_url_nv2).toBe(`https://cdn.test/card-1/nv2.png?v=${NOW}`);
    // Un stade dont l'illustration a échoué n'écrit ni image ni détourage.
    expect(result.cutout_url_base).toBeUndefined();
    expect(result.cutout_url_nv1).toContain('nv1-cutout.webp');
  });

  it('échec total (génération) → objet vide, pas d\'exception', async () => {
    generateCardImage.mockResolvedValue({ ok: false, error: 'tous les providers ont échoué' });
    const supabase = makeSupabaseStorage();

    const result = await generateAndStoreCardImages(
      supabase,
      'card-1',
      { base: 'prompt base' },
      { family: 'animal-reel', register: 'mignon', type: 'FIRE' }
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
