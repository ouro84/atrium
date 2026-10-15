// lib/dodojo-send-actions.ts
// Server Action d'envoi vers Dodojo (RG-25, ADR-09). Seul export exécutable :
// sendToDodojo (chaque export d'un module 'use server' est un endpoint public).
'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getUserOrError } from '@/lib/auth-user';
import { EDIT_MESSAGES } from '@/lib/quest-edit';
import { addTask, type ToolFailure } from '@/lib/dodojo/mcp';
import { buildSendPlan, type SendMode, type SendTarget } from '@/lib/dodojo/send';
import { DODOJO_MESSAGES } from '@/lib/dodojo/shared';
import type { Quest, QuestStep } from '@/types';

export type SendResult = { ok: true; sent: number } | { ok: false; sent: number; total: number; error: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QUEST_COLUMNS =
  'id, card_id, title, instruction_details, sequence_order, is_completed, dodojo_task_id, dodojo_sent_at, ' +
  'cards!inner(status, origin_title, name_base), ' +
  'quest_steps(id, quest_id, label, sequence_order, is_completed, dodojo_task_id, dodojo_sent_at)';

type QuestRow = Omit<Quest, 'steps'> & {
  cards: { status: string; origin_title: string | null; name_base: string };
  quest_steps: QuestStep[] | null;
};

function failureMessage(reason: ToolFailure, sent: number, total: number): string {
  if (sent > 0) return DODOJO_MESSAGES.partial(sent, total);
  if (reason === 'reconnect') return DODOJO_MESSAGES.expired;
  if (reason === 'absent') return DODOJO_MESSAGES.notConnected;
  return DODOJO_MESSAGES.sendFailed;
}

export async function sendToDodojo(cardId: string, target: SendTarget, mode: SendMode): Promise<SendResult> {
  const refuse = (error: string): SendResult => ({ ok: false, sent: 0, total: 0, error });
  const ids = target.kind === 'step' ? [cardId, target.questId, target.stepId] : [cardId, target.questId];
  if (!ids.every(id => typeof id === 'string' && UUID_RE.test(id)) || (mode !== 'send' && mode !== 'resend')) {
    return refuse(DODOJO_MESSAGES.sendFailed);
  }

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error !== undefined) return refuse(auth.error);

  // RG-25 : statut HAND et coche relus en base, jamais déduits de l'UI.
  const { data, error } = await supabase.from('quests').select(QUEST_COLUMNS).eq('id', target.questId).single();
  const row = data as QuestRow | null;
  if (error || !row || row.card_id !== cardId) return refuse('Quête introuvable');
  if (row.cards.status !== 'HAND') return refuse(EDIT_MESSAGES.notInHand);

  const { cards: card, quest_steps: steps, ...questFields } = row;
  const quest: Quest = { ...questFields, steps: steps ?? [] };
  const plan = buildSendPlan(card, quest, target, mode);
  if (!plan.ok) {
    if (plan.reason === 'completed') return refuse(DODOJO_MESSAGES.completed);
    if (plan.reason === 'alreadySent') return refuse(DODOJO_MESSAGES.alreadySent);
    return refuse('Sous-étape introuvable');
  }

  const total = plan.tasks.length;
  let parentTaskId = mode === 'resend' ? null : quest.dodojo_task_id ?? null;
  let sent = 0;
  let questRecreated = false;
  const stop = async (message: string, index: number): Promise<SendResult> => {
    // Renvoi interrompu après recréation de la quête : les sous-étapes restantes
    // gardent l'id de l'ancienne tâche parente, donc « Réessayer » (send) les
    // croirait déjà envoyées. On les remet à null pour les rattacher à la nouvelle.
    if (mode === 'resend' && questRecreated) {
      const remainingIds = plan.tasks.slice(index).filter(t => t.table === 'quest_steps').map(t => t.id);
      if (remainingIds.length > 0) {
        const { error: resetError } = await supabase
          .from('quest_steps')
          .update({ dodojo_task_id: null, dodojo_sent_at: null })
          .in('id', remainingIds);
        if (resetError) console.error('[sendToDodojo] réinitialisation des sous-étapes', resetError.message);
      }
    }
    if (sent > 0) revalidatePath('/exposition');
    return { ok: false, sent, total, error: message };
  };

  // Séquentiel : arrêt au premier échec, les ids déjà créés restent enregistrés
  // et la relance n'enverra que le manquant.
  for (const [index, task] of plan.tasks.entries()) {
    if (task.underQuest && !parentTaskId) {
      console.error('[sendToDodojo] tâche parente absente pour une sous-tâche');
      return stop(failureMessage('tool_error', sent, total), index);
    }
    const created = await addTask(supabase, auth.userId, {
      title: task.title,
      parentId: task.underQuest ? parentTaskId ?? undefined : undefined,
    });
    if (!created.ok) return stop(failureMessage(created.reason, sent, total), index);

    const { error: writeError, count } = await supabase
      .from(task.table)
      .update({ dodojo_task_id: created.taskId, dodojo_sent_at: new Date().toISOString() }, { count: 'exact' })
      .eq('id', task.id);
    if (writeError || count === 0) {
      // La tâche existe dans Dodojo sans id enregistré : une relance la doublera.
      console.error('[sendToDodojo] id de tâche non enregistré', task.table, writeError?.message ?? 'aucune ligne');
      return stop(failureMessage('tool_error', sent, total), index);
    }
    if (task.table === 'quests') {
      parentTaskId = created.taskId;
      questRecreated = true;
    }
    sent++;
  }

  revalidatePath('/exposition');
  return { ok: true, sent };
}
