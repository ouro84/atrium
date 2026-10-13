// lib/stage-backfill.ts
// RG-20 (issue #158) : génère à la demande le stade Nv1/Nv2 d'une ANCIENNE
// carte (d'avant #150) quand une édition le rend atteignable. Best-effort,
// jamais bloquant : l'édition est déjà enregistrée.
//
// Identité : creature_identity n'est stockée nulle part (fusionnée dans les
// prompts, absente avant #142). Décision #158 : image_prompt_base entier sert
// d'identité — transmis au LLM et préfixé au prompt du nouveau stade.

import { after } from 'next/server';
import { generateStage, type GenerationRun } from '@/lib/llm';
import { generateCardImage } from '@/lib/image-gen';
import { uploadCardImage } from '@/lib/image-storage';
import { fuseCreatureIdentity } from '@/lib/card-creation';
import { resolveCreatureDesign, type CreatureFamily, type CreatureRegister } from '@/lib/creature-design';
import type { ServerSupabase } from '@/lib/quest-guards';
import type { MissingStage } from '@/lib/quest-edit';
import type { CardType } from '@/types';

export const STAGE_GENERATION_FAILED = 'Génération du stade indisponible — réessaie plus tard.';

type StageSourceRow = {
  type: CardType;
  category: string | null;
  origin_title: string | null;
  origin_creature_family: CreatureFamily | null;
  origin_creature_register: CreatureRegister | null;
  image_prompt_base: string;
  name_base: string;
  lore_base: string;
  name_nv1: string | null;
  lore_nv1: string | null;
  name_nv2: string | null;
};

export async function generateAndStoreStage(
  supabase: ServerSupabase,
  cardId: string,
  stage: MissingStage,
  run?: GenerationRun
): Promise<{ error?: string }> {
  const { data, error } = await supabase
    .from('cards')
    .select('type, category, origin_title, origin_creature_family, origin_creature_register, image_prompt_base, name_base, lore_base, name_nv1, lore_nv1, name_nv2')
    .eq('id', cardId)
    .single();
  const row = data as StageSourceRow | null;
  if (error || !row) return { error: 'Carte introuvable' };
  if (row[`name_${stage}`]) return {};

  // Stade précédent : la base pour Nv1 ; pour Nv2, Nv1 s'il existe.
  const previous =
    stage === 'nv2' && row.name_nv1
      ? { name: row.name_nv1, lore: row.lore_nv1 ?? row.lore_base }
      : { name: row.name_base, lore: row.lore_base };
  const title = row.origin_title ?? row.name_base;
  const design = resolveCreatureDesign({
    title: row.origin_title ?? '',
    element: row.type,
    familyOverride: row.origin_creature_family,
    registerOverride: row.origin_creature_register,
  });

  let generated: Awaited<ReturnType<typeof generateStage>>;
  try {
    generated = await generateStage(
      {
        stage,
        title,
        category: row.category ?? '',
        element: row.type,
        design,
        creatureIdentity: row.image_prompt_base,
        previous,
      },
      run
    );
  } catch (err) {
    console.error('[stage-backfill] LLM error:', err);
    return { error: STAGE_GENERATION_FAILED };
  }

  const prompt = fuseCreatureIdentity(row.image_prompt_base, generated.image_prompt) ?? generated.image_prompt;

  // Gardé par name_nvX IS NULL : si un after() et un retry manuel se croisent,
  // le second n'écrase pas le premier.
  const { error: updateError, count } = await supabase
    .from('cards')
    .update(
      { [`name_${stage}`]: generated.name, [`lore_${stage}`]: generated.lore, [`image_prompt_${stage}`]: prompt },
      { count: 'exact' }
    )
    .eq('id', cardId)
    .is(`name_${stage}`, null);
  if (updateError) {
    console.error('[stage-backfill] card update error:', updateError);
    return { error: 'Erreur base de données' };
  }
  if (!count) return {};

  // Illustration best-effort (RG-10) : un échec laisse le bouton
  // « Générer l'illustration » de l'inspecteur (RG-13).
  const image = await generateCardImage(
    prompt,
    { stage, family: design.family, register: design.register },
    { startedAt: run?.startedAt ?? Date.now() }
  );
  if (!image.ok) {
    console.warn(`[stage-backfill] image ${stage} non générée:`, image.error);
    return {};
  }
  const url = await uploadCardImage(supabase, cardId, stage, image.buffer, image.contentType);
  if (!url) return {};
  const { error: imageUpdateError } = await supabase
    .from('cards')
    .update({ [`image_url_${stage}`]: url })
    .eq('id', cardId);
  if (imageUpdateError) console.error('[stage-backfill] image url update error:', imageUpdateError);
  return {};
}

export function scheduleMissingStages(supabase: ServerSupabase, cardId: string, stages: MissingStage[]): void {
  if (stages.length === 0) return;
  after(async () => {
    for (const stage of stages) {
      try {
        const result = await generateAndStoreStage(supabase, cardId, stage, { startedAt: Date.now() });
        if (result.error) console.warn(`[stage-backfill] ${stage} non généré (bouton « Générer le stade »):`, result.error);
      } catch (err) {
        console.error(`[stage-backfill] ${stage} erreur inattendue:`, err);
      }
    }
  });
}
