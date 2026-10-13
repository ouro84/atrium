// lib/stage-image.ts
// Pipeline illustration d'un stade : génération -> upload Storage -> écriture
// de image_url_{stade}. Partagé par regenerateCardImage (retry manuel, RG-13) et
// la génération de stade à la demande (RG-20, lib/stage-backfill.ts) — le
// module n'est PAS 'use server' : ce n'est pas une Server Action publique.

import { generateCardImage, type ImageStage } from '@/lib/image-gen';
import { uploadCardImage } from '@/lib/image-storage';
import type { CreatureDesign } from '@/lib/creature-design';
import type { ServerSupabase } from '@/lib/quest-guards';

export type StageImageResult =
  | { ok: true }
  | { ok: false; reason: 'generation' | 'upload' | 'db' };

export async function renderAndStoreStageImage(
  supabase: ServerSupabase,
  cardId: string,
  stage: ImageStage,
  prompt: string,
  design: CreatureDesign,
  startedAt: number
): Promise<StageImageResult> {
  const result = await generateCardImage(
    prompt,
    { stage, family: design.family, register: design.register },
    { startedAt }
  );
  if (!result.ok) return { ok: false, reason: 'generation' };

  const url = await uploadCardImage(supabase, cardId, stage, result.buffer, result.contentType);
  if (!url) return { ok: false, reason: 'upload' };

  const { error } = await supabase
    .from('cards')
    .update({ [`image_url_${stage}`]: url })
    .eq('id', cardId);
  if (error) {
    console.error('[stage-image] image url update error:', error);
    return { ok: false, reason: 'db' };
  }
  return { ok: true };
}
