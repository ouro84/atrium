// lib/photo-compress.test.ts
// Décodage seul (decodeImage) : createImageBitmap est stubbé, jsdom n'en a pas.
// Compression complète (canvas, WebP) couverte par e2e/journal.spec.ts.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { decodeImage } from './photo-compress';
import { UnsupportedImageError } from '@/lib/journal';

const file = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
const bitmap = { width: 10, height: 20, close: vi.fn() } as unknown as ImageBitmap;

describe('decodeImage', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    errorSpy.mockRestore();
  });

  it('décode avec imageOrientation quand le navigateur le supporte', async () => {
    const stub = vi.fn().mockResolvedValue(bitmap);
    vi.stubGlobal('createImageBitmap', stub);

    await expect(decodeImage(file)).resolves.toBe(bitmap);
    expect(stub).toHaveBeenCalledTimes(1);
    expect(stub).toHaveBeenCalledWith(file, { imageOrientation: 'from-image' });
  });

  it('TypeError (option non supportée) : réessaie une fois sans options', async () => {
    const stub = vi.fn()
      .mockRejectedValueOnce(new TypeError('unsupported option'))
      .mockResolvedValueOnce(bitmap);
    vi.stubGlobal('createImageBitmap', stub);

    await expect(decodeImage(file)).resolves.toBe(bitmap);
    expect(stub).toHaveBeenCalledTimes(2);
    expect(stub).toHaveBeenLastCalledWith(file);
  });

  it('échec aussi sans options : UnsupportedImageError, erreur loggée', async () => {
    const stub = vi.fn().mockRejectedValue(new TypeError('nope'));
    vi.stubGlobal('createImageBitmap', stub);

    await expect(decodeImage(file)).rejects.toBeInstanceOf(UnsupportedImageError);
    expect(stub).toHaveBeenCalledTimes(2);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('autre erreur (fichier illisible) : pas de second essai', async () => {
    const stub = vi.fn().mockRejectedValue(new DOMException('bad image', 'InvalidStateError'));
    vi.stubGlobal('createImageBitmap', stub);

    await expect(decodeImage(file)).rejects.toBeInstanceOf(UnsupportedImageError);
    expect(stub).toHaveBeenCalledTimes(1);
  });
});
