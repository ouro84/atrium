// lib/actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { getUserOrError } from '@/lib/auth-user';
import { revalidatePath } from 'next/cache';
import { generateCardImage } from '@/lib/image-gen';
import { uploadCardImage, type ImageStage } from '@/lib/image-storage';
import { replaceCardContent } from '@/lib/card-creation';
import type { GenerateOptions } from '@/lib/llm-card';
import type { CardRarity, CardType } from '@/types';
import { resolveCreatureDesign, type CreatureFamily, type CreatureRegister } from '@/lib/creature-design';
import { MAX_HAND } from '@/lib/hand';

export async function pickCard(cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { count } = await supabase
    .from('cards')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'HAND');

  if ((count ?? 0) >= MAX_HAND) {
    return { error: "Exposition pleine — libère un emplacement avant d'exposer." };
  }

  // D3 (issue #156) : comme delete, un update qui ne matche aucune ligne
  // renvoie { error: null } — count exact obligatoire pour ne pas annoncer
  // un succès sur une carte qui n'était pas en Réserve.
  const { error, count: updated } = await supabase
    .from('cards')
    .update({ status: 'HAND' }, { count: 'exact' })
    .eq('id', cardId)
    .eq('status', 'DECK');

  if (error) {
    console.error('[pickCard]', error);
    return { error: 'Erreur base de données' };
  }
  if (!updated) return { error: 'Carte introuvable ou déjà exposée.' };

  revalidatePath('/reserve');
  revalidatePath('/exposition');
  return {};
}

export async function pauseCard(cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error, count: updated } = await supabase
    .from('cards')
    .update({ status: 'DECK' }, { count: 'exact' })
    .eq('id', cardId)
    .eq('status', 'HAND');

  if (error) {
    console.error('[pauseCard]', error);
    return { error: 'Erreur base de données' };
  }
  if (!updated) return { error: 'Carte introuvable ou déjà remisée.' };

  revalidatePath('/exposition');
  revalidatePath('/reserve');
  return {};
}

async function maybeArchiveCard(
  supabase: Awaited<ReturnType<typeof createClient>>,
  cardId: string
): Promise<{ error?: string }> {
  const { count: total } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId);

  const { count: done } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId)
    .eq('is_completed', true);

  if (total !== null && done !== null && done >= total && total > 0) {
    const { error: archiveError } = await supabase
      .from('cards')
      .update({ status: 'ARCHIVED', archived_at: new Date().toISOString() })
      .eq('id', cardId);
    if (archiveError) {
      console.error('[maybeArchiveCard]', archiveError);
      return { error: 'Erreur archivage automatique' };
    }
    revalidatePath('/pantheon');
    revalidatePath('/reserve');
  }
  return {};
}

const NOT_IN_HAND = "Cette carte n'est plus dans l'Exposition.";

// D1 (issue #156) : RG-03 (Réserve gelée) et RG-06 (Panthéon en lecture seule)
// ne doivent pas reposer sur l'UI seule. La garde relit la quête avec le statut
// de sa carte AVANT toute écriture, et refuse les ids incohérents (une requête
// forgée pourrait annoncer une carte HAND pour une quête d'une autre carte).
async function guardQuest(
  supabase: Awaited<ReturnType<typeof createClient>>,
  questId: string,
  cardId: string
): Promise<{ error?: string }> {
  const { data, error } = await supabase
    .from('quests')
    .select('card_id, cards!inner(status), quest_steps(id)')
    .eq('id', questId)
    .single();
  const row = data as { card_id: string; cards: { status: string }; quest_steps: unknown[] } | null;
  if (error || !row || row.card_id !== cardId) return { error: 'Quête introuvable' };
  if (row.cards.status !== 'HAND') return { error: NOT_IN_HAND };
  // RG-07 : avec sous-étapes, is_completed est dérivé — jamais coché à la main.
  if (row.quest_steps.length > 0) return { error: 'Cette quête se coche via ses sous-étapes.' };
  return {};
}

async function guardQuestStep(
  supabase: Awaited<ReturnType<typeof createClient>>,
  stepId: string,
  questId: string,
  cardId: string
): Promise<{ error?: string }> {
  const { data, error } = await supabase
    .from('quest_steps')
    .select('quest_id, quests!inner(card_id, cards!inner(status))')
    .eq('id', stepId)
    .single();
  const row = data as { quest_id: string; quests: { card_id: string; cards: { status: string } } } | null;
  if (error || !row || row.quest_id !== questId || row.quests.card_id !== cardId) {
    return { error: 'Sous-étape introuvable' };
  }
  if (row.quests.cards.status !== 'HAND') return { error: NOT_IN_HAND };
  return {};
}

export async function toggleQuest(
  questId: string,
  cardId: string,
  completed: boolean
): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardQuest(supabase, questId, cardId);
  if (guard.error) return guard;

  const { error } = await supabase
    .from('quests')
    .update({ is_completed: completed })
    .eq('id', questId);

  if (error) {
    console.error('[toggleQuest]', error);
    return { error: 'Erreur base de données' };
  }

  const archiveResult = await maybeArchiveCard(supabase, cardId);
  if (archiveResult.error) return archiveResult;

  revalidatePath('/exposition');
  return {};
}

export async function toggleQuestStep(
  stepId: string,
  questId: string,
  cardId: string,
  completed: boolean
): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardQuestStep(supabase, stepId, questId, cardId);
  if (guard.error) return guard;

  const { error: stepError } = await supabase
    .from('quest_steps')
    .update({ is_completed: completed })
    .eq('id', stepId);

  if (stepError) {
    console.error('[toggleQuestStep]', stepError);
    return { error: 'Erreur base de données' };
  }

  const { data: steps, error: stepsError } = await supabase
    .from('quest_steps')
    .select('is_completed')
    .eq('quest_id', questId);

  if (stepsError) {
    console.error('[toggleQuestStep] steps fetch error:', stepsError);
    return { error: 'Erreur base de données' };
  }

  if (steps && steps.length > 0) {
    const allCompleted = (steps as Array<{ is_completed: boolean }>).every(s => s.is_completed);
    const { error: questError } = await supabase
      .from('quests')
      .update({ is_completed: allCompleted })
      .eq('id', questId);

    if (questError) {
      console.error('[toggleQuestStep] quest update error:', questError);
      return { error: 'Erreur base de données' };
    }
  }

  const archiveResult = await maybeArchiveCard(supabase, cardId);
  if (archiveResult.error) return archiveResult;

  revalidatePath('/exposition');
  return {};
}

export async function regenerateCardImage(
  cardId: string,
  stage: ImageStage
): Promise<{ error?: string }> {
  const startedAt = Date.now();
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const promptColumn = `image_prompt_${stage}` as const;
  const { data: cardRow, error: fetchError } = await supabase
    .from('cards')
    .select(`${promptColumn}, type, origin_title, origin_creature_family, origin_creature_register`)
    .eq('id', cardId)
    .single();

  if (fetchError || !cardRow) return { error: 'Carte introuvable' };
  const row = cardRow as Record<string, string | null>;
  const prompt = row[promptColumn];
  if (!prompt) return { error: 'Aucun prompt disponible pour ce stade' };

  // Le design est re-dérivable : le hash est une fonction pure de
  // (origin_title, type), et une surcharge éventuelle est persistée (#142).
  // Les cartes créées avant l'issue #133 n'ont pas d'origin_title — on retombe
  // alors sur le prompt stocké seul, avec un registre neutre plutôt que de
  // refuser le retry.
  const design = resolveCreatureDesign({
    title: row.origin_title ?? '',
    element: row.type as CardType,
    familyOverride: (row.origin_creature_family as CreatureFamily | null) ?? null,
    registerOverride: (row.origin_creature_register as CreatureRegister | null) ?? null,
  });

  const result = await generateCardImage(
    prompt,
    { stage, family: design.family, register: design.register },
    { startedAt }
  );
  if (!result.ok) return { error: 'Génération image échouée — réessaie plus tard' };

  const url = await uploadCardImage(supabase, cardId, stage, result.buffer, result.contentType);
  if (!url) return { error: "Échec de sauvegarde de l'image" };

  const { error: updateError } = await supabase
    .from('cards')
    .update({ [`image_url_${stage}`]: url })
    .eq('id', cardId);

  if (updateError) {
    console.error('[regenerateCardImage]', updateError);
    return { error: 'Erreur base de données' };
  }

  revalidatePath('/exposition');
  revalidatePath('/reserve');
  return {};
}

export async function deleteCard(cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error, count } = await supabase
    .from('cards')
    .delete({ count: 'exact' })
    .eq('id', cardId)
    .in('status', ['DECK', 'ARCHIVED']); // RG-06 : suppression Réserve + Panthéon, jamais en Exposition

  if (error) {
    console.error('[deleteCard]', error);
    return { error: 'Erreur base de données' };
  }
  if (count === null || count === 0) {
    return { error: 'Carte introuvable ou non supprimable.' };
  }

  revalidatePath('/reserve');
  revalidatePath('/pantheon');
  return {};
}

export async function regenerateCard(cardId: string): Promise<{ error?: string }> {
  const startedAt = Date.now();
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { data: cardRow, error: fetchError } = await supabase
    .from('cards')
    .select('category, origin_title, origin_rarity_override, origin_duration_hours, origin_comment, origin_creature_family, origin_creature_register')
    .eq('id', cardId)
    .single();

  if (fetchError || !cardRow) return { error: 'Carte introuvable' };

  const card = cardRow as {
    category: string | null;
    origin_title: string | null;
    origin_rarity_override: CardRarity | null;
    origin_duration_hours: number | null;
    origin_comment: string | null;
    origin_creature_family: CreatureFamily | null;
    origin_creature_register: CreatureRegister | null;
  };

  if (!card.origin_title || !card.category) {
    return { error: 'Cette carte a été créée avant la fonctionnalité de régénération.' };
  }

  const { count: completedCount } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId)
    .eq('is_completed', true);

  if ((completedCount ?? 0) > 0) {
    return { error: 'Impossible de régénérer : au moins une quête est déjà cochée.' };
  }

  // Re-résout catégorie → élément (RG-04c) : la catégorie a pu être renommée/
  // désactivée/supprimée depuis la création d'origine.
  const { data: categoryRow, error: categoryError } = await supabase
    .from('categories')
    .select('element')
    .eq('name', card.category)
    .eq('is_active', true)
    .maybeSingle();

  if (categoryError) {
    console.error('[regenerateCard] category lookup error:', categoryError);
    return { error: 'Erreur base de données (catégorie)' };
  }
  if (!categoryRow) {
    return { error: "Catégorie d'origine introuvable ou désactivée." };
  }
  const element = (categoryRow as { element: CardType }).element;

  const opts: GenerateOptions = {
    rarity: card.origin_rarity_override,
    durationHours: card.origin_duration_hours,
    comment: card.origin_comment,
    creatureFamily: card.origin_creature_family,
    creatureRegister: card.origin_creature_register,
  };

  // D5 (issue #156) : même id, même statut — la carte ne quitte jamais
  // l'Exposition (RG-06) et garde ce qui est rattaché à son id.
  const result = await replaceCardContent(supabase, cardId, card.origin_title, card.category, element, opts, { startedAt });

  if ('error' in result) return { error: result.error };

  revalidatePath('/exposition');
  revalidatePath('/reserve');
  return {};
}
