// lib/card-creation.ts
// Orchestration de création de carte (LLM → insert card/quests/quest_steps/
// materials, tout-ou-rien, placement HAND/DECK, génération d'images
// différée). Extrait de app/api/generate/route.ts (issue #107) pour être
// réutilisable par regenerateCard (lib/actions.ts).

import { after } from 'next/server';
import { generateCard, type GenerateOptions } from '@/lib/gemini';
import { generateAndStoreCardImages } from '@/lib/image-storage';
import { resolveCreatureDesign } from '@/lib/creature-design';
import type { createClient } from '@/lib/supabase/server';
import type { CardType } from '@/types';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type CreateCardResult =
  | { cardId: string; status: 'HAND' | 'DECK' }
  | { error: string; step: 'llm' | 'card' | 'quests' | 'quest_steps' | 'materials' };

// Issue #142, RG-17 : l'identité est fusionnée EN CODE dans les 3 colonnes de
// prompt au moment de l'insert. C'est le cœur du fil conducteur d'évolution :
// avant, la cohérence entre stades reposait sur une consigne de prompt
// (« répète les traits distinctifs »), donc elle cassait. Une concaténation ne
// peut pas casser. Effet de bord voulu : regenerateCardImage relit une colonne
// déjà complète (lib/actions.ts), donc le retry manuel reste cohérent sans
// aucune colonne supplémentaire, et une carte déjà générée garde SON identité
// même si la charte est révisée plus tard.
export function fuseCreatureIdentity(
  identity: string,
  prompt: string | null | undefined
): string | null {
  if (!prompt) return null;
  const head = identity.trim().replace(/[,\s]+$/, '');
  const tail = prompt.trim().replace(/^[,\s]+/, '');
  return `${head}, ${tail}`;
}

export async function createCardRecord(
  supabase: SupabaseClient,
  userId: string,
  title: string,
  category: string,
  element: CardType,
  opts: GenerateOptions,
  modelsOverride?: string[]
): Promise<CreateCardResult> {
  // Issue #142 : les deux axes de design sont tirés en code (jamais par le
  // LLM, cf. lib/creature-design.ts) ou forcés par l'utilisateur à l'Atelier.
  const design = resolveCreatureDesign({
    title,
    element,
    familyOverride: opts.creatureFamily ?? null,
    registerOverride: opts.creatureRegister ?? null,
  });
  console.log(
    `[card-creation] design créature — élément=${element} famille=${design.family}` +
      `${opts.creatureFamily ? ' (forcée)' : ''} registre=${design.register}` +
      `${opts.creatureRegister ? ' (forcé)' : ''}`
  );

  let generated;
  try {
    generated = await generateCard(title, category, element, design, opts, modelsOverride);
  } catch (err) {
    console.error('[card-creation] LLM error:', err);
    return { error: 'Génération échouée après 2 tentatives. Réessaie dans quelques secondes.', step: 'llm' };
  }

  // RG-01/RG-02 (issue #104) : la carte s'expose directement si une place
  // HAND est libre, sinon elle part en DECK.
  const { count: handCount } = await supabase
    .from('cards')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'HAND');
  const status: 'HAND' | 'DECK' = (handCount ?? 0) < 5 ? 'HAND' : 'DECK';

  // `creature_identity` ne va JAMAIS en base : elle est fusionnée dans les 3
  // colonnes de prompt puis retirée du spread, exactement comme
  // `quests[].steps` (cf. app/api/generate/CLAUDE.md). La laisser passer
  // ferait échouer l'insert : column "creature_identity" does not exist.
  const { creature_identity: identity, ...cardColumns } = generated.card;
  const fusedPrompts = {
    image_prompt_base: fuseCreatureIdentity(identity, cardColumns.image_prompt_base) ?? cardColumns.image_prompt_base,
    image_prompt_nv1: fuseCreatureIdentity(identity, cardColumns.image_prompt_nv1),
    image_prompt_nv2: fuseCreatureIdentity(identity, cardColumns.image_prompt_nv2),
  };

  const { data: card, error: cardError } = await supabase
    .from('cards')
    .insert({
      ...cardColumns,
      ...fusedPrompts,
      type: element,
      category,
      origin_title: title,
      origin_rarity_override: opts.rarity ?? null,
      origin_duration_hours: opts.durationHours ?? null,
      origin_comment: opts.comment ?? null,
      origin_creature_family: opts.creatureFamily ?? null,
      origin_creature_register: opts.creatureRegister ?? null,
      status,
      user_id: userId,
    })
    .select()
    .single();

  if (cardError || !card) {
    console.error('[card-creation] card insert error:', cardError);
    return { error: 'Erreur base de données (carte)', step: 'card' };
  }

  const questsToInsert = generated.quests.map(q => ({
    sequence_order: q.sequence_order,
    title: q.title,
    instruction_details: q.instruction_details,
    card_id: card.id,
  }));

  const { data: insertedQuests, error: questsError } = await supabase
    .from('quests')
    .insert(questsToInsert)
    .select();

  if (questsError || !insertedQuests) {
    console.error('[card-creation] quests insert error:', questsError);
    await supabase.from('cards').delete().eq('id', card.id);
    return { error: 'Erreur base de données (quêtes)', step: 'quests' };
  }

  const stepsToInsert = generated.quests.flatMap(q => {
    const insertedQuest = insertedQuests.find(iq => iq.sequence_order === q.sequence_order);
    if (!insertedQuest || !q.steps?.length) return [];
    return q.steps.map(s => ({ ...s, quest_id: insertedQuest.id }));
  });

  if (stepsToInsert.length > 0) {
    const { error: stepsError } = await supabase.from('quest_steps').insert(stepsToInsert);
    if (stepsError) {
      console.error('[card-creation] quest_steps insert error:', stepsError);
      await supabase.from('cards').delete().eq('id', card.id);
      return { error: 'Erreur base de données (sous-étapes)', step: 'quest_steps' };
    }
  }

  const { error: materialsError } = await supabase
    .from('materials')
    .insert(generated.materials.map(m => ({ ...m, card_id: card.id })));

  if (materialsError) {
    console.error('[card-creation] materials insert error:', materialsError);
    await supabase.from('cards').delete().eq('id', card.id);
    return { error: 'Erreur base de données (matériaux)', step: 'materials' };
  }

  // Génération d'images best-effort, différée via after() (issue #94) — la
  // réponse n'attend jamais ce bloc, un échec ici ne déclenche jamais le
  // rollback ci-dessus (déjà tous répondus à ce stade).
  after(async () => {
    try {
      const imageUpdates = await generateAndStoreCardImages(
        supabase,
        card.id,
        {
          base: fusedPrompts.image_prompt_base,
          nv1: fusedPrompts.image_prompt_nv1,
          nv2: fusedPrompts.image_prompt_nv2,
        },
        { family: design.family, register: design.register }
      );
      if (Object.keys(imageUpdates).length > 0) {
        const { error: imageUpdateError } = await supabase.from('cards').update(imageUpdates).eq('id', card.id);
        if (imageUpdateError) {
          console.error('[card-creation] image url update error:', imageUpdateError);
        }
      }
    } catch (err) {
      console.error('[card-creation] image generation error (best-effort, carte conservée):', err);
    }
  });

  return { cardId: card.id, status };
}
