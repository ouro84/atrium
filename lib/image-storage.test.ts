// lib/image-storage.test.ts
// Orchestration multi-stades (issue #25) : 3 générations en parallèle,
// prompts nv1/nv2 absents → pas d'appel, échec partiel n'affecte pas les
// autres stades, échec total → objet vide (jamais d'exception propagée).

import { describe, it, expect, vi, beforeEach } from 'vitest';

const { cutoutFromChroma } = vi.hoisted(() => ({ cutoutFromChroma: vi.fn() }));
vi.mock('@/lib/chroma-key', () => ({ cutoutFromChroma }));

import { cutoutAndStore, uploadCardImage } from './image-storage';

function makeSupabaseStorage(uploadError: unknown = null) {
  const upload = vi.fn(async () => ({ error: uploadError }));
  const getPublicUrl = vi.fn((path: string) => ({ data: { publicUrl: `https://cdn.test/${path}` } }));
  const from = vi.fn(() => ({ upload, getPublicUrl }));
  return { storage: { from } } as unknown as Parameters<typeof uploadCardImage>[0];
}

const NOW = 1700000000000;

beforeEach(() => {
  cutoutFromChroma.mockReset();
  cutoutFromChroma.mockResolvedValue({ ok: true, buffer: Buffer.from('cutout') });
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
});

// Le pipeline par stade (génération -> upload -> détourage -> update) est testé
// dans lib/stage-image.test.ts ; ici, le seul détourage best-effort (#188).
describe('cutoutAndStore', () => {
  it('détourage réussi → URL versionnée du WebP détouré', async () => {
    const supabase = makeSupabaseStorage();
    expect(await cutoutAndStore(supabase, 'card-1', 'base', Buffer.from('x'))).toBe(
      `https://cdn.test/card-1/base-cutout.webp?v=${NOW}`
    );
  });

  it('détourage refusé par la clé → null, jamais une erreur', async () => {
    cutoutFromChroma.mockResolvedValue({ ok: false, reason: 'background' });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(await cutoutAndStore(makeSupabaseStorage(), 'card-1', 'base', Buffer.from('x'))).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('détourage base : background'));
    warn.mockRestore();
  });

  it('upload du détourage en échec → null, jamais une erreur de génération', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const upload = vi.fn().mockResolvedValue({ error: { message: 'storage down' } });
    const getPublicUrl = vi.fn((path: string) => ({ data: { publicUrl: `https://cdn.test/${path}` } }));
    const supabase = { storage: { from: () => ({ upload, getPublicUrl }) } } as unknown as Parameters<
      typeof uploadCardImage
    >[0];

    expect(await cutoutAndStore(supabase, 'card-1', 'base', Buffer.from('x'))).toBeNull();
    expect(upload).toHaveBeenLastCalledWith('card-1/base-cutout.webp', expect.any(Buffer), {
      contentType: 'image/webp',
      upsert: true,
    });
    error.mockRestore();
    warn.mockRestore();
  });
});

describe('uploadCardImage — URL versionnée (D5, issue #156)', () => {
  it('ajoute ?v=<horodatage> : une régénération qui garde le même chemin ne sert pas l’image en cache', async () => {
    const url = await uploadCardImage(makeSupabaseStorage(), 'card-1', 'base', Buffer.from('x'), 'image/png');

    expect(url).toBe(`https://cdn.test/card-1/base.png?v=${NOW}`);
  });
});
