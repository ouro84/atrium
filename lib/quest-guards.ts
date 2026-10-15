// lib/quest-guards.ts
// Gardes et helpers serveur partagés par les coches (lib/actions.ts) et
// l'édition des quêtes (lib/quest-edit-actions.ts, issue #158). Module
// ORDINAIRE, jamais 'use server' : toute fonction exportée d'un module
// 'use server' deviendrait une Server Action appelable depuis le navigateur.

import { revalidatePath } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import { EDIT_MESSAGES } from '@/lib/quest-edit';
import { SPLIT_MESSAGES, isSplitEligible } from '@/lib/quest-split';

// Client de session (@supabase/ssr) ou client service (cron Dodojo, RG-26) :
// les deux sont des SupabaseClient.
export type ServerSupabase = SupabaseClient;
export type HandCard = { name_nv1: string | null; name_nv2: string | null };

// RG-19 : l'édition n'existe qu'en HAND, relu en base avant toute écriture.
// Renvoie aussi les noms nv1/nv2, dont addQuest a besoin pour RG-20.
export async function guardCardInHand(
  supabase: ServerSupabase,
  cardId: string
): Promise<{ error: string } | { card: HandCard }> {
  const { data, error } = await supabase
    .from('cards')
    .select('status, name_nv1, name_nv2')
    .eq('id', cardId)
    .single();
  const row = data as ({ status: string } & HandCard) | null;
  if (error || !row) return { error: 'Carte introuvable' };
  if (row.status !== 'HAND') return { error: EDIT_MESSAGES.notInHand };
  return { card: { name_nv1: row.name_nv1, name_nv2: row.name_nv2 } };
}

// D1 (issue #156) : RG-03 (Réserve gelée) et RG-06 (Panthéon en lecture seule)
// ne doivent pas reposer sur l'UI seule. La garde relit la quête avec le statut
// de sa carte AVANT toute écriture, et refuse les ids incohérents (une requête
// forgée pourrait annoncer une carte HAND pour une quête d'une autre carte).
export async function loadQuestGuard(
  supabase: ServerSupabase,
  questId: string,
  cardId: string
): Promise<{ error?: string; stepCount: number }> {
  const { data, error } = await supabase
    .from('quests')
    .select('card_id, cards!inner(status), quest_steps(id)')
    .eq('id', questId)
    .single();
  const row = data as { card_id: string; cards: { status: string }; quest_steps: unknown[] } | null;
  if (error || !row || row.card_id !== cardId) return { error: 'Quête introuvable', stepCount: 0 };
  if (row.cards.status !== 'HAND') return { error: EDIT_MESSAGES.notInHand, stepCount: 0 };
  return { stepCount: row.quest_steps.length };
}

// Garde de la coche manuelle : en plus, refuse une quête à sous-étapes.
export async function guardQuest(
  supabase: ServerSupabase,
  questId: string,
  cardId: string
): Promise<{ error?: string }> {
  const guard = await loadQuestGuard(supabase, questId, cardId);
  if (guard.error) return { error: guard.error };
  // RG-07 : avec sous-étapes, is_completed est dérivé — jamais coché à la main.
  if (guard.stepCount > 0) return { error: 'Cette quête se coche via ses sous-étapes.' };
  return {};
}

export async function guardQuestStep(
  supabase: ServerSupabase,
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
  if (row.quests.cards.status !== 'HAND') return { error: EDIT_MESSAGES.notInHand };
  return {};
}

export type SplittableQuest = {
  title: string;
  instruction_details: string;
  card: { origin_title: string | null; name_base: string; category: string | null };
};

// RG-24 : éligibilité au découpage IA relue en base, à la proposition comme à
// l'enregistrement — carte HAND, quête non cochée et sans sous-étape. Renvoie
// aussi de quoi construire le contexte du prompt, en une seule requête.
export async function guardSplittableQuest(
  supabase: ServerSupabase,
  questId: string,
  cardId: string
): Promise<{ error: string } | { quest: SplittableQuest }> {
  const { data, error } = await supabase
    .from('quests')
    .select('card_id, title, instruction_details, is_completed, cards!inner(status, origin_title, name_base, category), quest_steps(id)')
    .eq('id', questId)
    .single();
  const row = data as {
    card_id: string;
    title: string;
    instruction_details: string | null;
    is_completed: boolean;
    cards: { status: string; origin_title: string | null; name_base: string; category: string | null };
    quest_steps: unknown[];
  } | null;
  if (error || !row || row.card_id !== cardId) return { error: 'Quête introuvable' };
  const eligible = isSplitEligible({
    cardStatus: row.cards.status,
    isCompleted: row.is_completed,
    stepCount: row.quest_steps.length,
  });
  if (!eligible) return { error: SPLIT_MESSAGES.ineligible };
  return {
    quest: {
      title: row.title,
      instruction_details: row.instruction_details ?? '',
      card: { origin_title: row.cards.origin_title, name_base: row.cards.name_base, category: row.cards.category },
    },
  };
}

export async function maybeArchiveCard(
  supabase: ServerSupabase,
  cardId: string
): Promise<{ error?: string; archived?: boolean }> {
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
    return { archived: true };
  }
  return {};
}

// RG-07 : une quête qui a des sous-étapes est cochée ssi toutes le sont
// (réversible). Sans sous-étape, elle garde son is_completed du moment —
// c'est le passage en mode manuel après suppression de la dernière (RG-19).
export async function syncQuestCompletion(
  supabase: ServerSupabase,
  questId: string
): Promise<{ error?: string }> {
  const { data: steps, error: stepsError } = await supabase
    .from('quest_steps')
    .select('is_completed')
    .eq('quest_id', questId);

  if (stepsError || !steps) {
    console.error('[syncQuestCompletion] steps fetch error:', stepsError);
    return { error: 'Erreur base de données' };
  }

  if (steps.length > 0) {
    const allCompleted = (steps as Array<{ is_completed: boolean }>).every(s => s.is_completed);
    const { error: questError } = await supabase
      .from('quests')
      .update({ is_completed: allCompleted })
      .eq('id', questId);

    if (questError) {
      console.error('[syncQuestCompletion] quest update error:', questError);
      return { error: 'Erreur base de données' };
    }
  }
  return {};
}

// RG-22 : best-effort — l'opération est déjà enregistrée, un échec ici ne
// doit pas l'annoncer comme ratée.
export async function touchCardActivity(supabase: ServerSupabase, cardId: string): Promise<void> {
  const { error } = await supabase
    .from('cards')
    .update({ last_activity_at: new Date().toISOString() })
    .eq('id', cardId);
  if (error) console.error('[touchCardActivity]', error);
}
