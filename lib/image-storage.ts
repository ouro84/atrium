// lib/image-storage.ts
// Tout ce qui touche Supabase pour les illustrations de cartes (issue #25),
// séparé de lib/image-gen.ts (pur, sans dépendance Supabase) pour que les
// tests de route/actions puissent mocker ce module sans jamais construire un
// mock de supabase.storage dans le helper partagé lib/__tests__/supabase-mock.ts.

import type { createClient } from '@/lib/supabase/server';
import type { ImageStage } from '@/lib/image-gen';
import { cutoutFromChroma } from '@/lib/chroma-key';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type { ImageStage };

function extensionFor(contentType: string): string {
  return contentType.includes('png') ? 'png' : 'jpg';
}

export async function uploadCardImage(
  supabase: SupabaseClient,
  cardId: string,
  stage: ImageStage,
  buffer: Buffer,
  contentType: string
): Promise<string | null> {
  const path = `${cardId}/${stage}.${extensionFor(contentType)}`;
  const { error } = await supabase.storage.from('card-art').upload(path, buffer, { contentType, upsert: true });

  if (error) {
    console.error('[image-storage] upload error:', error);
    return null;
  }

  // Chemin fixe par (carte, stade) + upsert : depuis que la régénération garde
  // l'id de la carte (D5, issue #156), une nouvelle image écrase l'ancienne au
  // même chemin. Sans version, navigateur et CDN resserviraient l'ancienne.
  const { data } = supabase.storage.from('card-art').getPublicUrl(path);
  return `${data.publicUrl}?v=${Date.now()}`;
}

// Détourage (issue #188) : WebP avec alpha, même schéma de chemin fixe + URL
// versionnée que l'illustration (upsert, donc `?v=` obligatoire).
export async function uploadCardCutout(
  supabase: SupabaseClient,
  cardId: string,
  stage: ImageStage,
  buffer: Buffer
): Promise<string | null> {
  const path = `${cardId}/${stage}-cutout.webp`;
  const { error } = await supabase.storage
    .from('card-art')
    .upload(path, buffer, { contentType: 'image/webp', upsert: true });

  if (error) {
    console.error('[image-storage] cutout upload error:', error);
    return null;
  }

  const { data } = supabase.storage.from('card-art').getPublicUrl(path);
  return `${data.publicUrl}?v=${Date.now()}`;
}

// Clé chroma puis upload, best-effort (RG-10) : un échec n'est jamais une
// erreur de génération, il laisse cutout_url_<stade> à null (repli sur
// l'illustration brute, le lot BiRefNet prendra le relais).
export async function cutoutAndStore(
  supabase: SupabaseClient,
  cardId: string,
  stage: ImageStage,
  image: Buffer
): Promise<string | null> {
  const cut = await cutoutFromChroma(image);
  if (!cut.ok) {
    console.warn(`[image-storage] détourage ${stage} : ${cut.reason}`);
    return null;
  }
  const url = await uploadCardCutout(supabase, cardId, stage, cut.buffer);
  if (!url) console.warn(`[image-storage] détourage ${stage} : upload`);
  return url;
}
