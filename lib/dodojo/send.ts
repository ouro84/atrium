// lib/dodojo/send.ts
// Envoi vers Dodojo (RG-25) : logique pure — titres, état « déjà envoyé »,
// plan des tâches à créer. Importable côté client : aucun import serveur.

import { projectLabel, type NextAction } from '@/lib/next-quests';
import type { Card, Quest, QuestStep } from '@/types';

// Limite de Dodojo, comptée en unités UTF-16 (`.length` JS) comme côté Dodojo.
export const DODOJO_TITLE_MAX = 140;
const SEPARATOR = ' · ';
const graphemes = new Intl.Segmenter('fr', { granularity: 'grapheme' });
const sentDateFormat = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Paris',
});

export type SendTarget = { kind: 'quest'; questId: string } | { kind: 'step'; questId: string; stepId: string };
export type SendMode = 'send' | 'resend';
/** underQuest : sous-tâche rattachée à la tâche Dodojo de la quête. */
export type PlannedTask = { table: 'quests' | 'quest_steps'; id: string; title: string; underQuest: boolean };
export type SendPlan = { ok: true; tasks: PlannedTask[] } | { ok: false; reason: 'completed' | 'alreadySent' | 'notFound' };

function byOrder(a: QuestStep, b: QuestStep): number {
  return a.sequence_order - b.sequence_order;
}

// Coupe par graphème (jamais au milieu d'un emoji composé) jusqu'à tenir en
// `max` unités UTF-16, « … » compris.
export function truncateToLength(text: string, max: number): string {
  if (max < 1) return '';
  if (text.length <= max) return text;
  let out = '';
  for (const { segment } of graphemes.segment(text)) {
    if (out.length + segment.length + 1 > max) break;
    out += segment;
  }
  return `${out.trimEnd()}…`;
}

// Premier niveau : « <libellé> · <projet> ». Sous-tâche (project = null) :
// libellé seul, sa tâche parente porte déjà le projet.
// Le projet est borné en unités UTF-16 (et non seulement en graphèmes, cf.
// projectLabel) : suffixe ` · <projet>` ≤ 64 unités, la tâche garde ≥ 76 unités.
const PROJECT_MAX_UNITS = 61;

export function taskTitle(label: string, project: string | null): string {
  const task = label.trim();
  if (project === null) return truncateToLength(task, DODOJO_TITLE_MAX);
  const suffix = `${SEPARATOR}${truncateToLength(project, PROJECT_MAX_UNITS)}`;
  return `${truncateToLength(task, DODOJO_TITLE_MAX - suffix.length)}${suffix}`;
}

function openSteps(quest: Quest): QuestStep[] {
  return [...(quest.steps ?? [])].sort(byOrder).filter(s => !s.is_completed);
}

// Envoyé = id présent ; une quête à sous-étapes l'est si elle ET toutes ses
// sous-étapes non cochées le sont. Sinon « Envoyer » reprend ce qui manque.
export function isSent(quest: Quest, target: SendTarget): boolean {
  if (target.kind === 'step') {
    return Boolean((quest.steps ?? []).find(s => s.id === target.stepId)?.dodojo_task_id);
  }
  return Boolean(quest.dodojo_task_id) && openSteps(quest).every(s => Boolean(s.dodojo_task_id));
}

export function buildSendPlan(
  card: Pick<Card, 'origin_title' | 'name_base'>,
  quest: Quest,
  target: SendTarget,
  mode: SendMode
): SendPlan {
  const project = projectLabel(card);
  const resend = mode === 'resend';

  if (target.kind === 'step') {
    const step = (quest.steps ?? []).find(s => s.id === target.stepId);
    if (!step) return { ok: false, reason: 'notFound' };
    if (step.is_completed) return { ok: false, reason: 'completed' };
    if (!resend && step.dodojo_task_id) return { ok: false, reason: 'alreadySent' };
    return { ok: true, tasks: [{ table: 'quest_steps', id: step.id, title: taskTitle(step.label, project), underQuest: false }] };
  }

  const steps = quest.steps ?? [];
  const done = steps.length > 0 ? steps.every(s => s.is_completed) : quest.is_completed;
  if (done) return { ok: false, reason: 'completed' };

  const tasks: PlannedTask[] = [];
  if (resend || !quest.dodojo_task_id) {
    tasks.push({ table: 'quests', id: quest.id, title: taskTitle(quest.title, project), underQuest: false });
  }
  for (const step of openSteps(quest)) {
    if (resend || !step.dodojo_task_id) {
      tasks.push({ table: 'quest_steps', id: step.id, title: taskTitle(step.label, null), underQuest: true });
    }
  }
  if (tasks.length === 0) return { ok: false, reason: 'alreadySent' };
  return { ok: true, tasks };
}

// Badge « Dans Dodojo » du cartel et du tiroir « Prochaines quêtes » (RG-21/RG-25).
export function nextActionInDodojo(quests: Quest[], action: NextAction): boolean {
  const quest = quests.find(q => q.id === action.questId);
  if (!quest) return false;
  if (action.kind === 'quest') return Boolean(quest.dodojo_task_id);
  return Boolean((quest.steps ?? []).find(s => s.id === action.stepId)?.dodojo_task_id);
}

export function formatSentDate(iso: string): string {
  return sentDateFormat.format(new Date(iso));
}
