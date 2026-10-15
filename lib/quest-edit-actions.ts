// lib/quest-edit-actions.ts
// Server Actions d'édition des quêtes (RG-19), de découpage IA validé (RG-24, #162)
// et de génération d'un stade manquant (RG-20), issue #158. Chaque action relit le statut HAND en base
// (jamais déduit de l'UI), recalcule l'état dérivé (RG-07), archive si tout
// est coché et met à jour last_activity_at (RG-22).
'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getUserOrError } from '@/lib/auth-user';
import { isStageReachable } from '@/lib/card-evolution';
import {
  EDIT_MESSAGES,
  MAX_QUESTS,
  MIN_QUESTS,
  missingReachableStages,
  nextSequenceOrder,
  validateQuestDetails,
  validateQuestTitle,
  validateStepLabel,
  type EditResult,
  type MissingStage,
} from '@/lib/quest-edit';
import {
  guardCardInHand,
  guardQuestStep,
  guardSplittableQuest,
  loadQuestGuard,
  maybeArchiveCard,
  syncQuestCompletion,
  touchCardActivity,
} from '@/lib/quest-guards';
import { validateSplitSteps } from '@/lib/quest-split';
import { generateAndStoreStage, scheduleMissingStages } from '@/lib/stage-backfill';

const DB_ERROR = 'Erreur base de données';

// L'écriture principale a réussi mais un recalcul qui la suit (RG-07,
// archivage) a échoué : on revalide quand même, sinon le retour arrière
// optimiste réafficherait un élément pourtant supprimé/ajouté en base.
function failAfterWrite(error: string): EditResult {
  revalidatePath('/exposition');
  return { error };
}

export async function addQuest(cardId: string, title: string): Promise<EditResult> {
  const v = validateQuestTitle(title);
  if ('error' in v) return { error: v.error };

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardCardInHand(supabase, cardId);
  if ('error' in guard) return { error: guard.error };

  const { data: existing, error: listError } = await supabase
    .from('quests')
    .select('sequence_order')
    .eq('card_id', cardId);
  if (listError || !existing) {
    console.error('[addQuest] list error:', listError);
    return { error: DB_ERROR };
  }
  if (existing.length >= MAX_QUESTS) return { error: EDIT_MESSAGES.maxQuests };

  const { error } = await supabase.from('quests').insert({
    card_id: cardId,
    title: v.value,
    instruction_details: '',
    sequence_order: nextSequenceOrder(existing as Array<{ sequence_order: number }>),
  });
  if (error) {
    console.error('[addQuest]', error);
    return { error: DB_ERROR };
  }

  await touchCardActivity(supabase, cardId);
  // RG-20 : un ajout peut rendre un stade atteignable sur une ancienne carte.
  const missing = missingReachableStages(guard.card, existing.length + 1);
  if (missing.length > 0) scheduleMissingStages(supabase, cardId, missing);
  revalidatePath('/exposition');
  return {};
}

export async function updateQuest(questId: string, cardId: string, title: string, details: string): Promise<EditResult> {
  const t = validateQuestTitle(title);
  if ('error' in t) return { error: t.error };
  const d = validateQuestDetails(details);
  if ('error' in d) return { error: d.error };

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await loadQuestGuard(supabase, questId, cardId);
  if (guard.error) return { error: guard.error };

  const { error, count } = await supabase
    .from('quests')
    .update({ title: t.value, instruction_details: d.value }, { count: 'exact' })
    .eq('id', questId);
  if (error) {
    console.error('[updateQuest]', error);
    return { error: DB_ERROR };
  }
  if (!count) return { error: 'Quête introuvable' };

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return {};
}

export async function deleteQuest(questId: string, cardId: string): Promise<EditResult> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await loadQuestGuard(supabase, questId, cardId);
  if (guard.error) return { error: guard.error };

  const { count: total, error: countError } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId);
  if (countError || total === null) {
    console.error('[deleteQuest] count error:', countError);
    return { error: DB_ERROR };
  }
  if (total <= MIN_QUESTS) return { error: EDIT_MESSAGES.minQuests };

  // Les sous-étapes partent en cascade (FK on delete cascade).
  const { error, count } = await supabase.from('quests').delete({ count: 'exact' }).eq('id', questId);
  if (error) {
    console.error('[deleteQuest]', error);
    return { error: DB_ERROR };
  }
  if (!count) return { error: 'Quête introuvable' };

  // Supprimer la seule quête non cochée complète la carte (RG-19).
  const archive = await maybeArchiveCard(supabase, cardId);
  if (archive.error) return failAfterWrite(archive.error);

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return archive.archived ? { archived: true } : {};
}

export async function addQuestStep(questId: string, cardId: string, label: string): Promise<EditResult> {
  const v = validateStepLabel(label);
  if ('error' in v) return { error: v.error };

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await loadQuestGuard(supabase, questId, cardId);
  if (guard.error) return { error: guard.error };

  const { data: existing, error: listError } = await supabase
    .from('quest_steps')
    .select('sequence_order')
    .eq('quest_id', questId);
  if (listError || !existing) {
    console.error('[addQuestStep] list error:', listError);
    return { error: DB_ERROR };
  }

  const { error } = await supabase.from('quest_steps').insert({
    quest_id: questId,
    label: v.value,
    sequence_order: nextSequenceOrder(existing as Array<{ sequence_order: number }>),
    is_completed: false,
  });
  if (error) {
    console.error('[addQuestStep]', error);
    return { error: DB_ERROR };
  }

  // Une sous-étape non cochée décoche une quête cochée (RG-19). Aucun
  // archivage possible : la quête ne peut que perdre sa coche.
  const sync = await syncQuestCompletion(supabase, questId);
  if (sync.error) return failAfterWrite(sync.error);

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return {};
}

export async function updateQuestStep(stepId: string, questId: string, cardId: string, label: string): Promise<EditResult> {
  const v = validateStepLabel(label);
  if ('error' in v) return { error: v.error };

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardQuestStep(supabase, stepId, questId, cardId);
  if (guard.error) return guard;

  const { error, count } = await supabase
    .from('quest_steps')
    .update({ label: v.value }, { count: 'exact' })
    .eq('id', stepId);
  if (error) {
    console.error('[updateQuestStep]', error);
    return { error: DB_ERROR };
  }
  if (!count) return { error: 'Sous-étape introuvable' };

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return {};
}

export async function deleteQuestStep(stepId: string, questId: string, cardId: string): Promise<EditResult> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardQuestStep(supabase, stepId, questId, cardId);
  if (guard.error) return guard;

  const { error, count } = await supabase.from('quest_steps').delete({ count: 'exact' }).eq('id', stepId);
  if (error) {
    console.error('[deleteQuestStep]', error);
    return { error: DB_ERROR };
  }
  if (!count) return { error: 'Sous-étape introuvable' };

  const sync = await syncQuestCompletion(supabase, questId);
  if (sync.error) return failAfterWrite(sync.error);

  const archive = await maybeArchiveCard(supabase, cardId);
  if (archive.error) return failAfterWrite(archive.error);

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return archive.archived ? { archived: true } : {};
}

// RG-24 (issue #162) : enregistre en une seule requête la liste relue par
// l'utilisateur. Jamais N appels à addQuestStep : la condition « sans
// sous-étape » tomberait dès le premier insert, et un échec au milieu
// laisserait un découpage partiel. L'éligibilité est relue en base : la quête
// a pu être cochée, découpée ou sa carte remisée depuis la proposition.
export async function splitQuest(questId: string, cardId: string, labels: string[]): Promise<EditResult> {
  const v = validateSplitSteps(labels);
  if ('error' in v) return { error: v.error };

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardSplittableQuest(supabase, questId, cardId);
  if ('error' in guard) return { error: guard.error };

  const { error } = await supabase.from('quest_steps').insert(
    v.steps.map((label, index) => ({ quest_id: questId, label, sequence_order: index + 1, is_completed: false }))
  );
  if (error) {
    console.error('[splitQuest]', error);
    return { error: DB_ERROR };
  }

  // RG-07 : la quête passe sous sous-étapes (toutes non cochées).
  const sync = await syncQuestCompletion(supabase, questId);
  if (sync.error) return failAfterWrite(sync.error);

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return {};
}

export async function generateMissingStage(cardId: string, stage: MissingStage): Promise<EditResult> {
  const startedAt = Date.now();
  if (stage !== 'nv1' && stage !== 'nv2') return { error: 'Stade invalide' };

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardCardInHand(supabase, cardId);
  if ('error' in guard) return { error: guard.error };

  const { count: total, error: countError } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId);
  if (countError || total === null) {
    console.error('[generateMissingStage] count error:', countError);
    return { error: DB_ERROR };
  }
  if (!isStageReachable(stage, total)) return { error: "Ce stade n'est pas encore atteignable." };

  const result = await generateAndStoreStage(supabase, cardId, stage, { startedAt });
  if (result.error) return result;

  revalidatePath('/exposition');
  return {};
}
