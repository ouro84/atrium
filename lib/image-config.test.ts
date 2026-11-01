import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_IMAGE_QUALITY } from './card-image-sizes';
import { imageConfig } from './image-config';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('imageConfig : hôte distant', () => {
  it('autorise uniquement le dossier public card-art du projet Supabase', () => {
    const config = imageConfig({ NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co' });
    expect(config.remotePatterns).toEqual([
      { protocol: 'https', hostname: 'abc.supabase.co', pathname: '/storage/v1/object/public/card-art/**' },
    ]);
  });

  it('sans la variable : aucun motif, sans exception, avec un avertissement', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(imageConfig({}).remotePatterns).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('avec une URL illisible : aucun motif, sans exception, et l’URL n’est pas écrite dans le log', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const bad = 'pas-une-url-secrete';
    expect(imageConfig({ NEXT_PUBLIC_SUPABASE_URL: bad }).remotePatterns).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(bad);
  });
});

describe('imageConfig : réglages de l’optimiseur', () => {
  const config = imageConfig({ NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co' });

  it('WebP seulement (pas d’AVIF) et cache d’un an', () => {
    expect(config.formats).toEqual(['image/webp']);
    expect(config.minimumCacheTTL).toBe(31_536_000);
  });

  it('peu de largeurs : triées, sans doublon, 8 au plus au total, imageSizes sous deviceSizes', () => {
    const device = config.deviceSizes ?? [];
    const image = config.imageSizes ?? [];
    for (const list of [device, image]) {
      expect(list.length).toBeGreaterThan(0);
      expect([...list].sort((a, b) => a - b)).toEqual(list);
      expect(new Set(list).size).toBe(list.length);
    }
    expect(device.length + image.length).toBeLessThanOrEqual(8);
    expect(Math.max(...image)).toBeLessThan(Math.min(...device));
  });

  it('autorise la qualité utilisée par CardImage', () => {
    expect(CARD_IMAGE_QUALITY).toBe(75);
    expect(config.qualities).toContain(CARD_IMAGE_QUALITY);
  });
});
