// lib/photo-compress.ts
// Compression côté navigateur (RG-23) : décodage natif, réduction à 1600 px
// sur le grand côté, encodage WebP — repli JPEG si le navigateur n'encode pas
// le WebP (canvas.toBlob renvoie alors un autre type, ex. anciens Safari).
// Navigateur uniquement : jsdom n'a ni createImageBitmap ni canvas (decodeImage est
// testé avec un stub, lib/photo-compress.test.ts) ; le reste est couvert par
// e2e/journal.spec.ts. Le canvas efface l'EXIF (d'où la date d'ajout).

import { fitWithin, UnsupportedImageError, type PhotoFormat } from '@/lib/journal';

export type CompressedPhoto = { blob: Blob; format: PhotoFormat; width: number; height: number };

const QUALITY = 0.82;

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, type, QUALITY));
}

// `imageOrientation` n'est pas supporté partout (Safari/iOS < 16, Chrome < 112,
// Firefox < 111) : createImageBitmap lève alors un TypeError. Un seul repli sans
// option ; si lui aussi échoue, le fichier est jugé illisible.
export async function decodeImage(file: File): Promise<ImageBitmap> {
  try {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      return await createImageBitmap(file);
    }
  } catch (error) {
    console.error('[compressPhoto] decode failed', file.type, error);
    throw new UnsupportedImageError(file.name);
  }
}

export async function compressPhoto(file: File): Promise<CompressedPhoto> {
  const bitmap = await decodeImage(file);

  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas 2d context unavailable');
    context.drawImage(bitmap, 0, 0, width, height);

    const webp = await encode(canvas, 'image/webp');
    if (webp?.type === 'image/webp') return { blob: webp, format: 'webp', width, height };
    const jpeg = await encode(canvas, 'image/jpeg');
    if (!jpeg) throw new Error('canvas encoding failed');
    return { blob: jpeg, format: 'jpeg', width, height };
  } finally {
    bitmap.close();
  }
}
