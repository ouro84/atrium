// lib/quest-edit.ts
// Édition des quêtes après création (RG-19, issue #158). Module PUR : la même
// fonction décrit l'effet d'une opération côté client (mise à jour optimiste,
// confirmation, célébration) et sert de référence aux tests du serveur, qui
// applique la même règle RG-07 en base (lib/quest-guards.ts).

import type { Card, CardStage, Quest } from '@/types';
import { getStage, isStageReachable } from '@/lib/card-evolution';

export const MIN_QUESTS = 1;
export const MAX_QUESTS = 15;
export const QUEST_TITLE_MAX = 120;
export const QUEST_DETAILS_MAX = 2000;
export const STEP_LABEL_MAX = 120;

export const EDIT_MESSAGES = {
  notInHand: "Cette carte n'est plus dans l'Exposition.",
  saveFailed: 'Modification non enregistrée — réessaie.',
  maxQuests: '15 quêtes maximum',
  minQuests: 'Une carte garde au moins une quête',
  titleRequired: 'Le titre est obligatoire.',
  titleTooLong: 'Le titre dépasse 120 caractères.',
  detailsTooLong: 'Le détail dépasse 2000 caractères.',
  labelRequired: 'Le libellé est obligatoire.',
  labelTooLong: 'Le libellé dépasse 120 caractères.',
} as const;

export type FieldResult = { value: string } | { error: string };

function validateRequired(raw: unknown, max: number, required: string, tooLong: string): FieldResult {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return { error: required };
  if (value.length > max) return { error: tooLong };
  return { value };
}

export function validateQuestTitle(raw: unknown): FieldResult {
  return validateRequired(raw, QUEST_TITLE_MAX, EDIT_MESSAGES.titleRequired, EDIT_MESSAGES.titleTooLong);
}

export function validateStepLabel(raw: unknown): FieldResult {
  return validateRequired(raw, STEP_LABEL_MAX, EDIT_MESSAGES.labelRequired, EDIT_MESSAGES.labelTooLong);
}

export function validateQuestDetails(raw: unknown): FieldResult {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (value.length > QUEST_DETAILS_MAX) return { error: EDIT_MESSAGES.detailsTooLong };
  return { value };
}

export type QuestEditOp =
  | { type: 'addQuest'; tempId: string; title: string }
  | { type: 'updateQuest'; questId: string; title: string; details: string }
  | { type: 'deleteQuest'; questId: string }
  | { type: 'addStep'; questId: string; tempId: string; label: string }
  | { type: 'updateStep'; questId: string; stepId: string; label: string }
  | { type: 'deleteStep'; questId: string; stepId: string };

export type EditResult = { error?: string; archived?: boolean };

export function isTempId(id: string): boolean {
  return id.startsWith('tmp-');
}

export function nextSequenceOrder(items: ReadonlyArray<{ sequence_order: number }>): number {
  return items.reduce((max, i) => Math.max(max, i.sequence_order), 0) + 1;
}

// RG-07 : avec sous-étapes, l'état est dérivé ; sans sous-étape, la quête
// garde son is_completed du moment (passage en mode manuel).
function withDerivedCompletion(quest: Quest): Quest {
  const steps = quest.steps ?? [];
  return steps.length > 0 ? { ...quest, is_completed: steps.every(s => s.is_completed) } : quest;
}

export function applyQuestEdit(quests: Quest[], op: QuestEditOp): Quest[] {
  switch (op.type) {
    case 'addQuest':
      return [
        ...quests,
        {
          id: op.tempId,
          card_id: quests[0]?.card_id ?? '',
          title: op.title,
          instruction_details: '',
          sequence_order: nextSequenceOrder(quests),
          is_completed: false,
          steps: [],
        },
      ];
    case 'updateQuest':
      return quests.map(q => (q.id === op.questId ? { ...q, title: op.title, instruction_details: op.details } : q));
    case 'deleteQuest':
      return quests.filter(q => q.id !== op.questId);
    case 'addStep':
      return quests.map(q => {
        if (q.id !== op.questId) return q;
        const steps = q.steps ?? [];
        return withDerivedCompletion({
          ...q,
          steps: [
            ...steps,
            { id: op.tempId, quest_id: q.id, sequence_order: nextSequenceOrder(steps), label: op.label, is_completed: false },
          ],
        });
      });
    case 'updateStep':
      return quests.map(q =>
        q.id === op.questId
          ? { ...q, steps: (q.steps ?? []).map(s => (s.id === op.stepId ? { ...s, label: op.label } : s)) }
          : q
      );
    case 'deleteStep':
      return quests.map(q =>
        q.id === op.questId
          ? withDerivedCompletion({ ...q, steps: (q.steps ?? []).filter(s => s.id !== op.stepId) })
          : q
      );
  }
}

export type EditImpact = { stageBefore: CardStage; stageAfter: CardStage; completes: boolean };

function stageOf(quests: Quest[]): CardStage {
  return getStage(quests.filter(q => q.is_completed).length, quests.length);
}

export function editImpact(before: Quest[], after: Quest[]): EditImpact {
  return {
    stageBefore: stageOf(before),
    stageAfter: stageOf(after),
    completes: after.length > 0 && after.every(q => q.is_completed),
  };
}

const STAGE_RANK: Record<CardStage, number> = { base: 0, nv1: 1, nv2: 2 };
const STAGE_NAMES: Record<CardStage, string> = { base: 'Base', nv1: 'Niveau 1', nv2: 'Niveau 2' };

export function isStageRise(from: CardStage, to: CardStage): boolean {
  return STAGE_RANK[to] > STAGE_RANK[from];
}

export type EditConfirmation = { title: string; description: string; confirmLabel: string };

const FINISH_CONFIRMATION: EditConfirmation = {
  title: 'Terminer le projet ?',
  description:
    'Toutes les quêtes restantes sont cochées : cette suppression termine le projet et la carte rejoindra le Panthéon.',
  confirmLabel: 'Supprimer et terminer',
};

function deleteQuestDescription(quest: Quest): string {
  const n = quest.steps?.length ?? 0;
  if (n === 0) return `« ${quest.title} » sera supprimée.`;
  if (n === 1) return `« ${quest.title} » et sa sous-étape seront supprimées.`;
  return `« ${quest.title} » et ses ${n} sous-étapes seront supprimées.`;
}

// Tableau « Textes » de docs/features/edition-quetes.md. null = pas de
// confirmation, l'opération part immédiatement.
export function editConfirmation(before: Quest[], op: QuestEditOp): EditConfirmation | null {
  const impact = editImpact(before, applyQuestEdit(before, op));

  if (op.type === 'deleteQuest') {
    const quest = before.find(q => q.id === op.questId);
    if (!quest) return null;
    if (impact.completes) return FINISH_CONFIRMATION;
    if (quest.is_completed) {
      const downgrade = STAGE_RANK[impact.stageAfter] < STAGE_RANK[impact.stageBefore]
        ? ` La carte redescendra au stade ${STAGE_NAMES[impact.stageAfter]}.`
        : '';
      return {
        title: 'Supprimer une quête terminée ?',
        description: `« ${quest.title} » est cochée : sa progression sera perdue.${downgrade}`,
        confirmLabel: 'Supprimer',
      };
    }
    return { title: 'Supprimer la quête ?', description: deleteQuestDescription(quest), confirmLabel: 'Supprimer' };
  }

  if (op.type === 'deleteStep' || op.type === 'addStep') {
    if (op.type === 'deleteStep' && impact.completes) return FINISH_CONFIRMATION;
    if (impact.stageAfter !== impact.stageBefore) {
      const verb = isStageRise(impact.stageBefore, impact.stageAfter) ? 'montera' : 'redescendra';
      return {
        title: 'Changer de stade ?',
        description: `La carte ${verb} au stade ${STAGE_NAMES[impact.stageAfter]}.`,
        confirmLabel: 'Continuer',
      };
    }
  }
  return null;
}

export type MissingStage = 'nv1' | 'nv2';

// RG-20 : stade atteignable (total de quêtes suffisant) mais jamais généré
// (ancienne carte d'avant #150).
export function missingReachableStages(
  card: Pick<Card, 'name_nv1' | 'name_nv2'>,
  questsTotal: number
): MissingStage[] {
  return (['nv1', 'nv2'] as const).filter(s => isStageReachable(s, questsTotal) && !card[`name_${s}`]);
}
