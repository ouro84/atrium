// lib/card-creation.ts
// Orchestration de création de carte (LLM → insert card/quests/quest_steps/
// materials, tout-ou-rien, placement HAND/DECK, génération d'images
// différée). Extrait de app/api/generate/route.ts (issue #107). La
// régénération (regenerateCard, lib/actions.ts) passe par replaceCardContent,
// qui réécrit le contenu d'une carte existante sans changer son id ni son
// statut (D5, issue #156).

import { after } from 'next/server';
import { generateCard, type GenerationRun } from '@/lib/llm';
import type { GenerateOptions } from '@/lib/llm-card';
import { renderAndStoreStageImage } from '@/lib/stage-image';
import type { ImageStage } from '@/lib/image-gen';
import { resolveCreatureDesign, type CreatureDesign } from '@/lib/creature-design';
import type { createClient } from '@/lib/supabase/server';
import type { CardType } from '@/types';
import { MAX_HAND } from '@/lib/hand';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type FailureStep = 'llm' | 'card' | 'quests' | 'quest_steps' | 'materials' | 'cleanup';
type Failure = { error: string; step: FailureStep };

export type CreateCardResult = { cardId: string; status: 'HAND' | 'DECK' } | Failure;
export type ReplaceCardResult = { cardId: string } | Failure;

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

type Generated = Awaited<ReturnType<typeof generateCard>>;
type FusedPrompts = {
  image_prompt_base: string;
  image_prompt_nv1: string | null;
  image_prompt_nv2: string | null;
};
type Prepared = {
  generated: Generated;
  design: CreatureDesign;
  cardColumns: Omit<Generated['card'], 'creature_identity'>;
  fusedPrompts: FusedPrompts;
};

async function prepareGeneration(
  title: string,
  category: string,
  element: CardType,
  opts: GenerateOptions,
  run?: GenerationRun
): Promise<Prepared | Failure> {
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

  let generated: Generated;
  try {
    generated = await generateCard(title, category, element, design, opts, run);
  } catch (err) {
    console.error('[card-creation] LLM error:', err);
    return { error: 'Génération indisponible pour le moment (tous les modèles sont saturés). Réessaie dans quelques minutes.', step: 'llm' };
  }

  // `creature_identity` ne va JAMAIS en base : elle est fusionnée dans les 3
  // colonnes de prompt puis retirée du spread, exactement comme
  // `quests[].steps` (cf. app/api/generate/CLAUDE.md). La laisser passer
  // ferait échouer l'écriture : column "creature_identity" does not exist.
  const { creature_identity: identity, ...cardColumns } = generated.card;
  const fusedPrompts: FusedPrompts = {
    image_prompt_base: fuseCreatureIdentity(identity, cardColumns.image_prompt_base) ?? cardColumns.image_prompt_base,
    image_prompt_nv1: fuseCreatureIdentity(identity, cardColumns.image_prompt_nv1),
    image_prompt_nv2: fuseCreatureIdentity(identity, cardColumns.image_prompt_nv2),
  };
  return { generated, design, cardColumns, fusedPrompts };
}

// Insère les quêtes puis leurs sous-étapes. Ne compense rien : la reprise
// diffère selon l'appelant (création → supprimer la carte ; remplacement →
// supprimer les seules nouvelles quêtes).
async function insertQuestsAndSteps(
  supabase: SupabaseClient,
  cardId: string,
  quests: Generated['quests']
): Promise<{ questIds: string[] } | (Failure & { questIds: string[] })> {
  const { data: insertedQuests, error: questsError } = await supabase
    .from('quests')
    .insert(
      quests.map(q => ({
        sequence_order: q.sequence_order,
        title: q.title,
        instruction_details: q.instruction_details,
        card_id: cardId,
      }))
    )
    .select();

  if (questsError || !insertedQuests) {
    console.error('[card-creation] quests insert error:', questsError);
    return { error: 'Erreur base de données (quêtes)', step: 'quests', questIds: [] };
  }
  const questIds = insertedQuests.map(q => q.id as string);

  const stepsToInsert = quests.flatMap(q => {
    const insertedQuest = insertedQuests.find(iq => iq.sequence_order === q.sequence_order);
    if (!insertedQuest || !q.steps?.length) return [];
    return q.steps.map(s => ({ ...s, quest_id: insertedQuest.id }));
  });

  if (stepsToInsert.length > 0) {
    const { error: stepsError } = await supabase.from('quest_steps').insert(stepsToInsert);
    if (stepsError) {
      console.error('[card-creation] quest_steps insert error:', stepsError);
      return { error: 'Erreur base de données (sous-étapes)', step: 'quest_steps', questIds };
    }
  }
  return { questIds };
}

// Génération d'images best-effort, différée via after() (issue #94) — la
// réponse n'attend jamais ce bloc, un échec ici ne déclenche jamais de
// rollback (le texte est déjà écrit à ce stade). Les 3 stades tournent en
// parallèle et chacun écrit son illustration (et son détourage) dès qu'il est
// prêt (issue #194) : le reveal attend le seul stade de base, pas le plus lent.
function scheduleCardImages(
  supabase: SupabaseClient,
  cardId: string,
  fusedPrompts: FusedPrompts,
  design: CreatureDesign,
  element: CardType,
  startedAt?: number
): void {
  const stages: Array<[ImageStage, string | null | undefined]> = [
    ['base', fusedPrompts.image_prompt_base],
    ['nv1', fusedPrompts.image_prompt_nv1],
    ['nv2', fusedPrompts.image_prompt_nv2],
  ];
  after(async () => {
    await Promise.allSettled(
      stages.map(async ([stage, prompt]) => {
        if (!prompt) return;
        try {
          const result = await renderAndStoreStageImage(
            supabase,
            cardId,
            stage,
            prompt,
            { ...design, type: element },
            startedAt
          );
          if (!result.ok) console.warn(`[card-creation] illustration ${stage} : ${result.reason} (best-effort, carte conservée)`);
        } catch (err) {
          console.error(`[card-creation] illustration ${stage} : erreur (best-effort, carte conservée)`, err);
        }
      })
    );
  });
}

async function deleteByIds(supabase: SupabaseClient, table: 'quests' | 'materials', ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await supabase.from(table).delete().in('id', ids);
  if (error) console.error(`[card-creation] ${table} cleanup error:`, error);
}

export async function createCardRecord(
  supabase: SupabaseClient,
  userId: string,
  title: string,
  category: string,
  element: CardType,
  opts: GenerateOptions,
  run?: GenerationRun
): Promise<CreateCardResult> {
  const prepared = await prepareGeneration(title, category, element, opts, run);
  if ('error' in prepared) return prepared;
  const { generated, design, cardColumns, fusedPrompts } = prepared;

  // RG-01/RG-02 (issue #104) : la carte s'expose directement si une place
  // HAND est libre, sinon elle part en DECK.
  const { count: handCount } = await supabase
    .from('cards')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'HAND');
  const status: 'HAND' | 'DECK' = (handCount ?? 0) < MAX_HAND ? 'HAND' : 'DECK';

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

  const inserted = await insertQuestsAndSteps(supabase, card.id, generated.quests);
  if ('error' in inserted) {
    await supabase.from('cards').delete().eq('id', card.id);
    return { error: inserted.error, step: inserted.step };
  }

  const { error: materialsError } = await supabase
    .from('materials')
    .insert(generated.materials.map(m => ({ ...m, card_id: card.id })));

  if (materialsError) {
    console.error('[card-creation] materials insert error:', materialsError);
    await supabase.from('cards').delete().eq('id', card.id);
    return { error: 'Erreur base de données (matériaux)', step: 'materials' };
  }

  scheduleCardImages(supabase, card.id, fusedPrompts, design, element, run?.startedAt);
  return { cardId: card.id, status };
}

// D5 (issue #156) : régénère le contenu d'une carte EXISTANTE. L'id, le
// statut, l'origine et le créateur sont conservés — la carte ne quitte jamais
// l'Exposition (RG-06) et ce qui est rattaché à son id (journal photo à venir,
// liens Dodojo) survit. Sans transaction côté supabase-js, l'ordre garantit
// qu'un échec laisse l'ancien contenu intact : on écrit le nouveau contenu,
// puis la carte, et on ne supprime l'ancien qu'en dernier.
export async function replaceCardContent(
  supabase: SupabaseClient,
  cardId: string,
  title: string,
  category: string,
  element: CardType,
  opts: GenerateOptions,
  run?: GenerationRun
): Promise<ReplaceCardResult> {
  const prepared = await prepareGeneration(title, category, element, opts, run);
  if ('error' in prepared) return prepared;
  const { generated, design, cardColumns, fusedPrompts } = prepared;

  const { data: oldQuests, error: oldQuestsError } = await supabase.from('quests').select('id').eq('card_id', cardId);
  const { data: oldMaterials, error: oldMaterialsError } = await supabase
    .from('materials')
    .select('id')
    .eq('card_id', cardId);
  if (oldQuestsError || oldMaterialsError || !oldQuests || !oldMaterials) {
    console.error('[card-creation] replace read error:', oldQuestsError ?? oldMaterialsError);
    return { error: 'Erreur base de données (lecture)', step: 'card' };
  }

  const inserted = await insertQuestsAndSteps(supabase, cardId, generated.quests);
  if ('error' in inserted) {
    await deleteByIds(supabase, 'quests', inserted.questIds);
    return { error: inserted.error, step: inserted.step };
  }

  const { data: newMaterials, error: materialsError } = await supabase
    .from('materials')
    .insert(generated.materials.map(m => ({ ...m, card_id: cardId })))
    .select('id');
  if (materialsError || !newMaterials) {
    console.error('[card-creation] materials insert error:', materialsError);
    await deleteByIds(supabase, 'quests', inserted.questIds);
    return { error: 'Erreur base de données (matériaux)', step: 'materials' };
  }
  const newMaterialIds = newMaterials.map(m => m.id as string);

  // Les colonnes optionnelles sont remises à null explicitement : un update
  // ne touche que les clés présentes, et une ancienne attaque 2 survivrait
  // sinon à une génération qui ne la produit plus (nv1/nv2 : toujours fournis
  // depuis #150, donc écrasés par cardColumns).
  const { error: cardError, count: updated } = await supabase
    .from('cards')
    .update(
      {
        attack_2_name: null,
        attack_2_dmg: null,
        ...cardColumns,
        ...fusedPrompts,
        type: element,
        category,
        image_url_base: null,
        image_url_nv1: null,
        image_url_nv2: null,
        cutout_url_base: null,
        cutout_url_nv1: null,
        cutout_url_nv2: null,
      },
      { count: 'exact' }
    )
    .eq('id', cardId);
  if (cardError || !updated) {
    console.error('[card-creation] card update error:', cardError);
    await deleteByIds(supabase, 'quests', inserted.questIds);
    await deleteByIds(supabase, 'materials', newMaterialIds);
    return { error: 'Erreur base de données (carte)', step: 'card' };
  }

  const oldQuestIds = oldQuests.map(q => q.id as string);
  const oldMaterialIds = oldMaterials.map(m => m.id as string);
  const { error: questsCleanupError } = oldQuestIds.length
    ? await supabase.from('quests').delete().in('id', oldQuestIds)
    : { error: null };
  const { error: materialsCleanupError } = oldMaterialIds.length
    ? await supabase.from('materials').delete().in('id', oldMaterialIds)
    : { error: null };

  scheduleCardImages(supabase, cardId, fusedPrompts, design, element, run?.startedAt);

  if (questsCleanupError || materialsCleanupError) {
    console.error('[card-creation] replace cleanup error:', questsCleanupError ?? materialsCleanupError);
    return { error: "Régénération incomplète : l'ancien contenu n'a pas pu être retiré. Recharge la page.", step: 'cleanup' };
  }
  return { cardId };
}
