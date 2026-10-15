// lib/journal-storage.ts
// Module ORDINAIRE, jamais 'use server' (toute fonction exportée d'un module
// 'use server' devient un endpoint public, voir lib/quest-guards.ts) : garde
// de statut et accès Storage du journal photo (RG-23, ADR-10), partagés par
// lib/journal-actions.ts et deleteCard (lib/actions.ts).

import type { ServerSupabase } from '@/lib/quest-guards';
import { JOURNAL_BUCKET, JOURNAL_MESSAGES, SIGNED_URL_TTL_S, cardFolder } from '@/lib/journal';
import type { CardStatus, JournalPhoto } from '@/types';

export type PhotoRow = Omit<JournalPhoto, 'url'> & { storage_path: string };
export const PHOTO_COLUMNS = 'id, card_id, storage_path, caption, width, height, created_at';

/** RG-23 : écriture autorisée en HAND et ARCHIVED, jamais en DECK (RG-03). Statut relu en base. */
export async function guardJournalCard(supabase: ServerSupabase, cardId: string): Promise<{ error?: string }> {
  const { data, error } = await supabase.from('cards').select('status').eq('id', cardId).maybeSingle();
  if (error) {
    console.error('[guardJournalCard]', error);
    return { error: JOURNAL_MESSAGES.db };
  }
  if (!data) return { error: JOURNAL_MESSAGES.notFound };
  if ((data as { status: CardStatus }).status === 'DECK') return { error: JOURNAL_MESSAGES.frozen };
  return {};
}

/** URL signées de lecture. Une ligne dont l'objet manque est écartée (loggée), jamais affichée cassée. */
export async function signPhotos(
  supabase: ServerSupabase,
  rows: PhotoRow[]
): Promise<{ photos: JournalPhoto[] } | { error: string }> {
  if (rows.length === 0) return { photos: [] };
  const { data, error } = await supabase.storage
    .from(JOURNAL_BUCKET)
    .createSignedUrls(rows.map(r => r.storage_path), SIGNED_URL_TTL_S);
  if (error || !data) {
    console.error('[signPhotos]', error);
    return { error: JOURNAL_MESSAGES.storage };
  }
  const urlByPath = new Map<string, string>();
  for (const entry of data) {
    if (entry.path && entry.signedUrl && !entry.error) urlByPath.set(entry.path, entry.signedUrl);
  }
  const photos: JournalPhoto[] = [];
  for (const { storage_path, ...photo } of rows) {
    const url = urlByPath.get(storage_path);
    if (!url) {
      console.error('[signPhotos] missing object', storage_path);
      continue;
    }
    photos.push({ ...photo, url });
  }
  return { photos };
}

/**
 * ADR-10 : purge explicite du dossier de la carte avant la suppression de sa
 * ligne (une cascade SQL ne supprime pas les objets). Liste le DOSSIER, pas
 * les lignes : efface aussi l'objet orphelin d'un envoi interrompu.
 */
export async function purgeCardPhotos(
  supabase: ServerSupabase,
  userId: string,
  cardId: string
): Promise<{ error?: string }> {
  const folder = cardFolder(userId, cardId);
  const bucket = supabase.storage.from(JOURNAL_BUCKET);
  const { data, error } = await bucket.list(folder, { limit: 1000 });
  if (error) {
    console.error('[purgeCardPhotos] list', error);
    return { error: JOURNAL_MESSAGES.purge };
  }
  const paths = (data ?? []).map(object => `${folder}/${object.name}`);
  if (paths.length === 0) return {};
  const { error: removeError } = await bucket.remove(paths);
  if (removeError) {
    console.error('[purgeCardPhotos] remove', removeError);
    return { error: JOURNAL_MESSAGES.purge };
  }
  return {};
}
