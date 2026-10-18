// lib/stage-image.ts
// Pipeline illustration d'un stade : génération -> upload Storage -> clé chroma
// -> écriture conjointe de image_url_{stade} et cutout_url_{stade}. Partagé par regenerateCardImage (retry manuel, RG-13) et
// la génération de stade à la demande (RG-20, lib/stage-backfill.ts) — le
// module n'est PAS 'use server' : ce n'est pas une Server Action publique.

import { generateCardImage, type ImageStage } from '@/lib/image-gen';
import { cutoutAndStore, uploadCardImage } from '@/lib/image-storage';
import type { CreatureDesign } from '@/lib/creature-design';
import type { CardType } from '@/types';
import type { ServerSupabase } from '@/lib/quest-guards';

export type StageImageResult =
  | { ok: true }
  | { ok: false; reason: 'generation' | 'upload' | 'db' };

export async function renderAndStoreStageImage(
  supabase: ServerSupabase,
  cardId: string,
  stage: ImageStage,
  prompt: string,
  design: CreatureDesign & { type: CardType },
  startedAt?: number
): Promise<StageImageResult> {
  const result = await generateCardImage(
    prompt,
    { stage, family: design.family, register: design.register, type: design.type },
    { startedAt }
  );
  if (!result.ok) return { ok: false, reason: 'generation' };

  const url = await uploadCardImage(supabase, cardId, stage, result.buffer, result.contentType);
  if (!url) return { ok: false, reason: 'upload' };

  // Écriture conjointe (issue #188) : image_url_<stade> ET cutout_url_<stade>
  // (URL ou null) dans un seul update, jamais l'un sans l'autre — un null
  // invalide un ancien détourage qui montrerait l'ancienne créature.
  const cutoutUrl = await cutoutAndStore(supabase, cardId, stage, result.buffer);
  const { error } = await supabase
    .from('cards')
    .update({ [`image_url_${stage}`]: url, [`cutout_url_${stage}`]: cutoutUrl })
    .eq('id', cardId);
  if (error) {
    console.error('[stage-image] image url update error:', error);
    return { ok: false, reason: 'db' };
  }
  return { ok: true };
}
