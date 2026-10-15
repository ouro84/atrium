// lib/dodojo/sync.ts
// Synchro retour Dodojo → Atrium (RG-26). Même code pour le cron (client
// SERVICE, sans RLS) et « Synchroniser maintenant » (client de session) :
// chaque requête filtre donc explicitement l'utilisateur via la carte.
// Règles : coche seulement ; ids envoyés par Atrium ; feuilles seulement
// (quête sans sous-étape, sous-étape) ; cartes HAND ; [x] seul compte.
// Module ORDINAIRE, serveur uniquement : jamais 'use server'.

import { callDodojoTool, type ToolFailure } from '@/lib/dodojo/mcp';
import { parseListTasks } from '@/lib/dodojo/list-tasks';
import { maybeArchiveCard, syncQuestCompletion, touchCardActivity } from '@/lib/quest-guards';
import type { DodojoDb } from '@/lib/dodojo/connection';

export type SyncOutcome = { ok: true; checked: number; archivedCardIds: string[] } | { ok: false; reason: ToolFailure };

type QuestCandidate = { id: string; card_id: string; quest_steps: { id: string }[] | null };
type StepCandidate = { id: string; quest_id: string; quests: { card_id: string } };

export async function syncUserFromDodojo(db: DodojoDb, userId: string, now: Date = new Date()): Promise<SyncOutcome> {
  const listed = await callDodojoTool(db, userId, 'list_tasks', { day: 'today', include_completed: true });
  if (!listed.ok) return { ok: false, reason: listed.reason };

  const { tasks, invalidLines } = parseListTasks(listed.text);
  if (invalidLines.length > 0) {
    console.warn('[dodojo/sync] lignes list_tasks ignorées', invalidLines.length, invalidLines[0].slice(0, 120));
  }
  const doneIds = [...new Set(tasks.filter(task => task.done).map(task => task.id))];
  const stamp = now.toISOString();
  const touchedCards = new Set<string>();
  const parentQuests = new Set<string>();
  let checked = 0;
  let stepsFailed = false;

  if (doneIds.length > 0) {
    const { data: quests, error: questsError } = await db
      .from('quests')
      .select('id, card_id, quest_steps(id), cards!inner(user_id, status)')
      .in('dodojo_task_id', doneIds)
      .eq('is_completed', false)
      .eq('cards.user_id', userId)
      .eq('cards.status', 'HAND');
    if (questsError) {
      console.error('[dodojo/sync] lecture des quêtes', questsError.message);
      return { ok: false, reason: 'unavailable' };
    }
    for (const quest of (quests ?? []) as QuestCandidate[]) {
      // Feuille seulement : une quête découpée depuis l'envoi se coche via ses sous-étapes.
      if ((quest.quest_steps ?? []).length > 0) continue;
      const { count, error } = await db
        .from('quests')
        .update({ is_completed: true, synced_from_dodojo_at: stamp }, { count: 'exact' })
        .eq('id', quest.id)
        .eq('is_completed', false);
      if (error) {
        console.error('[dodojo/sync] coche de quête', error.message);
        continue;
      }
      if (count) {
        checked += 1;
        touchedCards.add(quest.card_id);
      }
    }

    const { data: steps, error: stepsError } = await db
      .from('quest_steps')
      .select('id, quest_id, quests!inner(card_id, cards!inner(user_id, status))')
      .in('dodojo_task_id', doneIds)
      .eq('is_completed', false)
      .eq('quests.cards.user_id', userId)
      .eq('quests.cards.status', 'HAND');
    if (stepsError) {
      // Des quêtes ont pu être cochées : on termine leur archivage/activité avant de rendre l'échec.
      console.error('[dodojo/sync] lecture des sous-étapes', stepsError.message);
      stepsFailed = true;
    }
    for (const step of stepsFailed ? [] : ((steps ?? []) as unknown as StepCandidate[])) {
      const { count, error } = await db
        .from('quest_steps')
        .update({ is_completed: true, synced_from_dodojo_at: stamp }, { count: 'exact' })
        .eq('id', step.id)
        .eq('is_completed', false);
      if (error) {
        console.error('[dodojo/sync] coche de sous-étape', error.message);
        continue;
      }
      if (count) {
        checked += 1;
        parentQuests.add(step.quest_id);
        touchedCards.add(step.quests.card_id);
      }
    }
  }

  // RG-07 : la quête parente se déduit de ses sous-étapes.
  for (const questId of parentQuests) {
    const result = await syncQuestCompletion(db, questId);
    if (result.error) console.error('[dodojo/sync] recalcul de quête', questId);
  }
  const archivedCardIds: string[] = [];
  for (const cardId of touchedCards) {
    const archive = await maybeArchiveCard(db, cardId);
    if (archive.error) console.error('[dodojo/sync] archivage', cardId);
    if (archive.archived) archivedCardIds.push(cardId);
    await touchCardActivity(db, cardId);
  }

  const { error: stampError } = await db
    .from('dodojo_connections')
    .update({ last_synced_at: stamp })
    .eq('user_id', userId);
  if (stampError) console.error('[dodojo/sync] last_synced_at', stampError.message);

  if (stepsFailed) return { ok: false, reason: 'unavailable' };
  return { ok: true, checked, archivedCardIds };
}
