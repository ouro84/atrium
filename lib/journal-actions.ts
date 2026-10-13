// lib/journal-actions.ts
// Server Actions du journal photo (RG-23, issue #161, ADR-10). Envoi en deux
// temps : preparePhotoUpload émet une URL d'envoi signée (aucune ligne), le
// navigateur envoie le fichier à Storage, addPhoto insère la ligne — le
// trigger SQL card_photos_quota garantit les 12 photos même en concurrence.
'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { getUserOrError } from '@/lib/auth-user';
import { touchCardActivity } from '@/lib/quest-guards';
import {
  JOURNAL_BUCKET, JOURNAL_MESSAGES, MAX_PHOTOS, MAX_PHOTO_EDGE, PHOTO_FORMATS,
  normalizeCaption, photoPath, type PhotoFormat,
} from '@/lib/journal';
import { guardJournalCard, signPhotos, PHOTO_COLUMNS, type PhotoRow } from '@/lib/journal-storage';
import type { JournalPhoto } from '@/types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isDimension(value: number): boolean {
  return Number.isInteger(value) && value > 0 && value <= MAX_PHOTO_EDGE;
}

export async function listCardPhotos(cardId: string): Promise<{ photos: JournalPhoto[] } | { error: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error !== undefined) return { error: auth.error };

  // Lecture non gardée par statut : lire n'est pas une interaction (RG-03).
  const { data, error } = await supabase
    .from('card_photos')
    .select(PHOTO_COLUMNS)
    .eq('card_id', cardId)
    .order('created_at', { ascending: true });
  if (error) {
    console.error('[listCardPhotos]', error);
    return { error: JOURNAL_MESSAGES.db };
  }
  return signPhotos(supabase, (data ?? []) as PhotoRow[]);
}

export async function preparePhotoUpload(
  cardId: string,
  format: PhotoFormat
): Promise<{ photoId: string; path: string; token: string } | { error: string }> {
  if (!PHOTO_FORMATS.includes(format)) return { error: JOURNAL_MESSAGES.invalid };
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error !== undefined) return { error: auth.error };

  const guard = await guardJournalCard(supabase, cardId);
  if (guard.error) return { error: guard.error };

  // Pré-contrôle : évite un envoi inutile. La garantie reste le trigger SQL.
  const { count, error: countError } = await supabase
    .from('card_photos')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId);
  if (countError) {
    console.error('[preparePhotoUpload] count', countError);
    return { error: JOURNAL_MESSAGES.db };
  }
  if ((count ?? 0) >= MAX_PHOTOS) return { error: JOURNAL_MESSAGES.quota };

  const photoId = crypto.randomUUID();
  const path = photoPath(auth.userId, cardId, photoId, format);
  const { data, error } = await supabase.storage.from(JOURNAL_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error('[preparePhotoUpload] sign', error);
    return { error: JOURNAL_MESSAGES.storage };
  }
  return { photoId, path, token: data.token };
}

export async function addPhoto(
  cardId: string,
  photoId: string,
  format: PhotoFormat,
  width: number,
  height: number
): Promise<{ error?: string }> {
  if (!UUID_RE.test(photoId) || !PHOTO_FORMATS.includes(format) || !isDimension(width) || !isDimension(height)) {
    return { error: JOURNAL_MESSAGES.invalid };
  }
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error !== undefined) return { error: auth.error };

  // Chemin recalculé ici, jamais reçu du client.
  const path = photoPath(auth.userId, cardId, photoId, format);
  const discardUpload = async () => {
    const { error } = await supabase.storage.from(JOURNAL_BUCKET).remove([path]);
    if (error) console.error('[addPhoto] discard upload', path, error);
  };

  const guard = await guardJournalCard(supabase, cardId);
  if (guard.error) {
    await discardUpload();
    return { error: guard.error };
  }

  const { error } = await supabase
    .from('card_photos')
    .insert({ id: photoId, card_id: cardId, user_id: auth.userId, storage_path: path, width, height });
  if (error) {
    console.error('[addPhoto] insert', error);
    await discardUpload();
    const quota = typeof error.message === 'string' && error.message.includes('card_photos_quota_exceeded');
    return { error: quota ? JOURNAL_MESSAGES.quota : JOURNAL_MESSAGES.db };
  }

  // RG-22 : un ajout de photo est une activité. Best-effort.
  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  revalidatePath('/pantheon');
  return {};
}

export async function updatePhotoCaption(photoId: string, cardId: string, caption: string): Promise<{ error?: string }> {
  const normalized = normalizeCaption(caption);
  if ('error' in normalized) return { error: normalized.error };
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error !== undefined) return { error: auth.error };

  const guard = await guardJournalCard(supabase, cardId);
  if (guard.error) return { error: guard.error };

  const { error, count } = await supabase
    .from('card_photos')
    .update({ caption: normalized.caption }, { count: 'exact' })
    .eq('id', photoId)
    .eq('card_id', cardId);
  if (error) {
    console.error('[updatePhotoCaption]', error);
    return { error: JOURNAL_MESSAGES.db };
  }
  if (!count) return { error: JOURNAL_MESSAGES.photoNotFound };
  return {};
}

export async function deletePhoto(photoId: string, cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error !== undefined) return { error: auth.error };

  const guard = await guardJournalCard(supabase, cardId);
  if (guard.error) return { error: guard.error };

  const { data, error: readError } = await supabase
    .from('card_photos')
    .select('storage_path')
    .eq('id', photoId)
    .eq('card_id', cardId)
    .maybeSingle();
  if (readError) {
    console.error('[deletePhoto] read', readError);
    return { error: JOURNAL_MESSAGES.db };
  }
  if (!data) return { error: JOURNAL_MESSAGES.photoNotFound };

  // Objet d'abord : en cas d'échec, la ligne reste et la photo reste visible.
  const { error: removeError } = await supabase.storage
    .from(JOURNAL_BUCKET)
    .remove([(data as { storage_path: string }).storage_path]);
  if (removeError) {
    console.error('[deletePhoto] storage', removeError);
    return { error: JOURNAL_MESSAGES.storage };
  }

  const { error, count } = await supabase
    .from('card_photos')
    .delete({ count: 'exact' })
    .eq('id', photoId)
    .eq('card_id', cardId);
  if (error) {
    console.error('[deletePhoto] delete', error);
    return { error: JOURNAL_MESSAGES.db };
  }
  if (!count) return { error: JOURNAL_MESSAGES.photoNotFound };

  revalidatePath('/exposition');
  revalidatePath('/pantheon');
  return {};
}
