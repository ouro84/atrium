// lib/journal-upload.ts
// Envoi d'une photo du journal (RG-23) : compression → URL d'envoi signée →
// envoi direct à Storage → ligne en base. Dépendances injectées : le
// composant fournit les vraies (canvas, Server Actions, client Supabase),
// les tests des doublures. Ne lève jamais : renvoie un UploadOutcome.

import { UnsupportedImageError, isDefinitiveRefusal, type PhotoFormat } from '@/lib/journal';
import type { CompressedPhoto } from '@/lib/photo-compress';

export type UploadStep = 'compressing' | 'uploading' | 'saving';
export type UploadOutcome =
  | { status: 'done' }
  | { status: 'unsupported' }
  | { status: 'rejected'; error: string }
  | { status: 'failed'; error: string };

/** Refus serveur définitif → « rejected » (pas de nouvel essai) ; sinon erreur passagère → « failed ». */
function serverRefusal(error: string): UploadOutcome {
  return isDefinitiveRefusal(error) ? { status: 'rejected', error } : { status: 'failed', error };
}

export type UploadDeps = {
  compress: (file: File) => Promise<CompressedPhoto>;
  prepare: (cardId: string, format: PhotoFormat) => Promise<{ photoId: string; path: string; token: string } | { error: string }>;
  upload: (path: string, token: string, blob: Blob) => Promise<{ error?: string }>;
  add: (cardId: string, photoId: string, format: PhotoFormat, width: number, height: number) => Promise<{ error?: string }>;
};

export async function uploadPhoto(
  cardId: string,
  file: File,
  deps: UploadDeps,
  onStep?: (step: UploadStep) => void
): Promise<UploadOutcome> {
  onStep?.('compressing');
  let compressed: CompressedPhoto;
  try {
    compressed = await deps.compress(file);
  } catch (error) {
    if (error instanceof UnsupportedImageError) return { status: 'unsupported' };
    console.error('[uploadPhoto] compress', error);
    return { status: 'failed', error: 'compression' };
  }

  try {
    onStep?.('uploading');
    const ticket = await deps.prepare(cardId, compressed.format);
    if ('error' in ticket) return serverRefusal(ticket.error);
    const sent = await deps.upload(ticket.path, ticket.token, compressed.blob);
    if (sent.error) return { status: 'failed', error: sent.error };

    onStep?.('saving');
    const added = await deps.add(cardId, ticket.photoId, compressed.format, compressed.width, compressed.height);
    if (added.error) return serverRefusal(added.error);
    return { status: 'done' };
  } catch (error) {
    // Server Action rejetée (réseau, timeout Vercel).
    console.error('[uploadPhoto]', error);
    return { status: 'failed', error: 'network' };
  }
}
