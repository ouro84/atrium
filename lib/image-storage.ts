// lib/image-storage.ts
// Tout ce qui touche Supabase pour les illustrations de cartes (issue #25),
// séparé de lib/image-gen.ts (pur, sans dépendance Supabase) pour que les
// tests de route/actions puissent mocker ce module sans jamais construire un
// mock de supabase.storage dans le helper partagé lib/__tests__/supabase-mock.ts.

import type { createClient } from '@/lib/supabase/server';
import { generateCardImage, type ImageStage } from '@/lib/image-gen';
import type { CreatureFamily, CreatureRegister } from '@/lib/creature-design';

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

type ImageUrlUpdates = Partial<{
  image_url_base: string;
  image_url_nv1: string;
  image_url_nv2: string;
}>;

// Génère et stocke les 3 illustrations en parallèle (Promise.allSettled : la
// latence ne s'additionne pas, et un échec sur un stade n'affecte pas les
// autres). Retourne uniquement les colonnes à écrire (stades réussis) — un
// stade absent du retour reste `null` en base, sans update séparé par stade.
export async function generateAndStoreCardImages(
  supabase: SupabaseClient,
  cardId: string,
  prompts: { base: string; nv1?: string | null; nv2?: string | null },
  design: { family: CreatureFamily; register: CreatureRegister },
  run: { startedAt?: number } = {}
): Promise<ImageUrlUpdates> {
  const stages: Array<[ImageStage, string | null | undefined]> = [
    ['base', prompts.base],
    ['nv1', prompts.nv1],
    ['nv2', prompts.nv2],
  ];

  const settled = await Promise.allSettled(
    stages.map(async ([stage, prompt]) => {
      if (!prompt) return null;
      const result = await generateCardImage(
        prompt,
        { stage, family: design.family, register: design.register },
        run
      );
      if (!result.ok) {
        console.warn(`[image-storage] génération ${stage} échouée: ${result.error}`);
        return null;
      }
      const url = await uploadCardImage(supabase, cardId, stage, result.buffer, result.contentType);
      return url ? { stage, url } : null;
    })
  );

  const updates: ImageUrlUpdates = {};
  for (const s of settled) {
    if (s.status === 'fulfilled' && s.value) {
      updates[`image_url_${s.value.stage}`] = s.value.url;
    }
  }
  return updates;
}
