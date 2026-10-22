// lib/next-quests.ts
// Vue « Prochaines quêtes » (RG-21, issue #159) : logique pure, sans React ni
// Supabase. Partagée par le cartel et le tiroir de l'Exposition et la coche optimiste de
// CardInspector (applyQuestToggle).
import type { Card, CardStage, Quest } from '@/types';
import { editImpact, isStageRise } from '@/lib/quest-edit';

export const PROJECT_LABEL_MAX = 40;

export type QuestToggle =
  | { type: 'toggleQuest'; questId: string; completed: boolean }
  | { type: 'toggleStep'; stepId: string; questId: string; completed: boolean };

export type NextAction =
  | { kind: 'quest'; questId: string; label: string }
  | { kind: 'step'; questId: string; stepId: string; label: string; questTitle: string };

export type CheckOutcome =
  | { kind: 'archive' }
  | { kind: 'stage'; stage: CardStage }
  | { kind: 'plain' };

function byOrder(a: { sequence_order: number }, b: { sequence_order: number }): number {
  return a.sequence_order - b.sequence_order;
}

// RG-07 : avec sous-étapes, l'état d'une quête est dérivé de ses sous-étapes.
export function isQuestDone(quest: Quest): boolean {
  const steps = quest.steps ?? [];
  return steps.length > 0 ? steps.every(s => s.is_completed) : quest.is_completed;
}

// Première sous-étape non cochée de la première quête non cochée, sinon la
// quête elle-même. null si tout est coché (une carte HAND n'en est jamais là :
// elle aurait été archivée).
export function getNextAction(quests: Quest[]): NextAction | null {
  const quest = [...quests].sort(byOrder).find(q => !isQuestDone(q));
  if (!quest) return null;
  const step = [...(quest.steps ?? [])].sort(byOrder).find(s => !s.is_completed);
  if (step) return { kind: 'step', questId: quest.id, stepId: step.id, label: step.label, questTitle: quest.title };
  return { kind: 'quest', questId: quest.id, label: quest.title };
}

const graphemes = new Intl.Segmenter('fr', { granularity: 'grapheme' });

// Titre du projet (origin_title), repli sur name_base pour les cartes d'avant
// la migration. Tronqué par graphème (Intl.Segmenter), pas par point de code :
// un emoji composé (drapeau, teinte de peau, séquence ZWJ) n'est jamais coupé.
export function projectLabel(card: Pick<Card, 'origin_title' | 'name_base'>): string {
  const title = card.origin_title?.trim() || card.name_base;
  const chars = Array.from(graphemes.segment(title), s => s.segment);
  return chars.length > PROJECT_LABEL_MAX ? `${chars.slice(0, PROJECT_LABEL_MAX - 1).join('')}…` : title;
}

export function toggleFor(action: NextAction, completed: boolean): QuestToggle {
  return action.kind === 'quest'
    ? { type: 'toggleQuest', questId: action.questId, completed }
    : { type: 'toggleStep', stepId: action.stepId, questId: action.questId, completed };
}

// Coche optimiste — même recalcul RG-07 que syncQuestCompletion côté serveur.
export function applyQuestToggle(quests: Quest[], toggle: QuestToggle): Quest[] {
  if (toggle.type === 'toggleQuest') {
    return quests.map(q => (q.id === toggle.questId ? { ...q, is_completed: toggle.completed } : q));
  }
  return quests.map(q => {
    if (q.id !== toggle.questId) return q;
    const steps = (q.steps ?? []).map(s => (s.id === toggle.stepId ? { ...s, is_completed: toggle.completed } : s));
    return { ...q, steps, is_completed: steps.length > 0 ? steps.every(s => s.is_completed) : q.is_completed };
  });
}

// Célébration seulement sur archivage ou montée de stade (RG-21) ; une baisse
// de stade est une coche « simple ».
export function checkOutcome(before: Quest[], after: Quest[]): CheckOutcome {
  const { stageBefore, stageAfter, completes } = editImpact(before, after);
  if (completes) return { kind: 'archive' };
  if (isStageRise(stageBefore, stageAfter)) return { kind: 'stage', stage: stageAfter };
  return { kind: 'plain' };
}

// Toast d'une coche simple (#190) : nomme la quête cochée ; sur une carte assoupie,
// annonce que la lumière se rallume (la revalidation serveur réveille la carte, RG-22).
export function checkedToastMessage(label: string, wakes?: string): string {
  return wakes ? `Cochée : ${label} — la lumière se rallume sur ${wakes}` : `Cochée : ${label}`;
}

// Nom accessible de la case de coche du cartel et du tiroir (contrat e2e, texte inchangé depuis #159).
export function checkAriaLabel(label: string, projectLabel: string): string {
  return `Cocher « ${label} » — ${projectLabel}`;
}
