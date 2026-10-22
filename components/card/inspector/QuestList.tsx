// components/card/inspector/QuestList.tsx
// Liste des quêtes de la fiche (#195) : lignes, sous-étapes, menus « ⋯ » (Dodojo RG-25,
// découpage RG-24), panneau de découpage et badges Dodojo (RG-26). Présentationnel : les coches,
// l'optimisme et le focus du découpage sont orchestrés par CardInspector.
'use client';

import { DodojoSendMenu } from '@/components/card/DodojoSendMenu';
import { QuestActionsMenu, type QuestMenuItem } from '@/components/card/QuestActionsMenu';
import { QuestSplitPanel } from '@/components/card/QuestSplitPanel';
import { isSplitEligible, SPLIT_MESSAGES } from '@/lib/quest-split';
import { isTempId } from '@/lib/quest-edit';
import { isSent } from '@/lib/dodojo/send';
import { DODOJO_MESSAGES, type DodojoStatus } from '@/lib/dodojo/shared';
import type { CardStatus, Quest } from '@/types';

export interface QuestListProps {
  cardId: string;
  cardStatus: CardStatus;
  quests: Quest[];
  canEdit: boolean;
  /** `celebration === 'complete' || !canEdit` (0c) : cases désactivées. */
  checksDisabled: boolean;
  pending: boolean;
  /** Menu « ⋯ » Dodojo (RG-25) ; null si Dodojo est absent ou la carte non modifiable. */
  dodojoMenu: { status: Exclude<DodojoStatus, 'absent'>; url: string } | null;
  splittingQuestId: string | null;
  onToggleQuest: (questId: string, current: boolean) => void;
  onToggleStep: (stepId: string, questId: string, current: boolean) => void;
  onStartSplit: (questId: string) => void;
  onCloseSplit: () => void;
  onSplitSaved: () => void;
}

const badgeClass = 'flex-shrink-0 rounded-full bg-surface-raised px-2 py-0.5 text-[0.6875rem] font-medium text-muted no-underline';

// RG-26 : « Coché via Dodojo » remplace « Dans Dodojo » sur une feuille
// cochée et synchronisée ; un marqueur périmé sur un élément décoché est ignoré.
function dodojoBadgeFor(leaf: { dodojo_task_id?: string | null; synced_from_dodojo_at?: string | null; is_completed: boolean }) {
  if (leaf.is_completed && leaf.synced_from_dodojo_at) {
    return <span className={badgeClass}>{DODOJO_MESSAGES.syncedViaDodojo}</span>;
  }
  return leaf.dodojo_task_id ? <span className={badgeClass}>{DODOJO_MESSAGES.inDodojo}</span> : null;
}

export function QuestList({
  cardId, cardStatus, quests, canEdit, checksDisabled, pending, dodojoMenu, splittingQuestId,
  onToggleQuest, onToggleStep, onStartSplit, onCloseSplit, onSplitSaved,
}: QuestListProps) {
  return (
    <ul className="flex flex-col gap-2" role="list">
      {[...quests]
        .sort((a, b) => a.sequence_order - b.sequence_order)
        .flatMap((quest, index) => {
          const steps = quest.steps ?? [];
          const hasSteps = steps.length > 0;
          const questChecked = quest.is_completed;
          const nodes = [];
          // RG-24 : entrée « Découper avec l'IA » sur une quête
          // éligible, avec ou sans Dodojo ; jamais sur un id tmp-.
          const splitItems: QuestMenuItem[] =
            canEdit && !isTempId(quest.id) &&
            isSplitEligible({ cardStatus, isCompleted: questChecked, stepCount: steps.length })
              ? [{ id: 'split', label: SPLIT_MESSAGES.menuEntry, onSelect: () => onStartSplit(quest.id) }]
              : [];
          const splitting = splittingQuestId === quest.id;

          // Regroupement visuel des listes longues (issue #42, RG-04b
          // autorise jusqu'à 15 quêtes) — simple espaceur toutes les 5
          // quêtes, indépendant des seuils de stade réels.
          if (index > 0 && index % 5 === 0) {
            nodes.push(
              <li key={`divider-${quest.id}`} aria-hidden="true">
                <hr className="my-1 border-t border-surface-raised" />
              </li>
            );
          }

          nodes.push(
            <li
              key={quest.id}
              id={`inspector-quest-${quest.id}`}
              tabIndex={-1}
              className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="flex items-start gap-1">
              <label
                className={[
                  'flex min-h-11 min-w-0 flex-1 items-start gap-3 rounded-md p-2 transition-colors',
                  hasSteps ? '' : 'cursor-pointer hover:bg-surface',
                ].join(' ')}
              >
                <input
                  type="checkbox"
                  checked={questChecked}
                  // Pendant l'envoi : `aria-disabled` et non `disabled`. Une case qui devient
                  // `disabled` perd le focus (renvoyé sur <body>) : au clavier, on perdait sa
                  // place dans l'inspecteur à chaque coche (#187). Le second clic est ignoré.
                  disabled={hasSteps || checksDisabled}
                  aria-disabled={pending || undefined}
                  onChange={() => {
                    if (canEdit && !hasSteps && !pending) onToggleQuest(quest.id, quest.is_completed);
                  }}
                  className="mt-0.5 h-4 w-4 flex-shrink-0 rounded border-border-input accent-primary"
                  aria-label={quest.title}
                />
                <div className="min-w-0 flex-1">
                  <p className={['flex items-center gap-1.5 text-sm leading-snug', questChecked ? 'text-muted line-through' : 'text-ink'].join(' ')}>
                    {quest.title}
                    {hasSteps && (
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="flex-shrink-0 text-muted">
                        <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="2.4" />
                        <path d="M8 11V7a4 4 0 0 1 8 0v4" stroke="currentColor" strokeWidth="2.4" />
                      </svg>
                    )}
                    {hasSteps ? (quest.dodojo_task_id ? <span className={badgeClass}>{DODOJO_MESSAGES.inDodojo}</span> : null) : dodojoBadgeFor(quest)}
                  </p>
                  {!questChecked && (
                    <p className="mt-0.5 text-xs text-muted">{quest.instruction_details}</p>
                  )}
                </div>
              </label>
              {dodojoMenu && !questChecked && !isTempId(quest.id) ? (
                <DodojoSendMenu
                  cardId={cardId}
                  target={{ kind: 'quest', questId: quest.id }}
                  label={quest.title}
                  status={dodojoMenu.status}
                  sent={isSent(quest, { kind: 'quest', questId: quest.id })}
                  sentAt={quest.dodojo_sent_at ?? null}
                  dodojoUrl={dodojoMenu.url}
                  extraItems={splitItems}
                  disabled={splitting}
                />
              ) : splitItems.length > 0 ? (
                <QuestActionsMenu label={quest.title} items={splitItems} disabled={splitting} />
              ) : null}
              </div>
              {splitting && splitItems.length > 0 && (
                <QuestSplitPanel
                  cardId={cardId}
                  questId={quest.id}
                  questTitle={quest.title}
                  inDodojo={Boolean(quest.dodojo_task_id)}
                  onCancel={onCloseSplit}
                  onSaved={onSplitSaved}
                />
              )}
              {hasSteps && (
                <ul className="mt-1 flex flex-col gap-1.5 pl-8" role="list">
                  {[...steps]
                    .sort((a, b) => a.sequence_order - b.sequence_order)
                    .map(s => {
                      const stepChecked = s.is_completed;
                      return (
                        <li key={s.id}>
                          <div className="flex items-start gap-1">
                          <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md p-1 transition-colors hover:bg-surface">
                            <input
                              type="checkbox"
                              checked={stepChecked}
                              disabled={checksDisabled}
                              aria-disabled={pending || undefined}
                              onChange={() => {
                                if (canEdit && !pending) onToggleStep(s.id, quest.id, s.is_completed);
                              }}
                              className="h-3.5 w-3.5 flex-shrink-0 rounded border-border-input accent-primary"
                              aria-label={s.label}
                            />
                            <span className={['flex items-center gap-1.5 text-xs leading-snug', stepChecked ? 'text-muted line-through' : 'text-ink'].join(' ')}>
                              {s.label}
                              {dodojoBadgeFor(s)}
                            </span>
                          </label>
                          {dodojoMenu && !stepChecked && !isTempId(s.id) && (
                            <DodojoSendMenu
                              cardId={cardId}
                              target={{ kind: 'step', questId: quest.id, stepId: s.id }}
                              label={s.label}
                              status={dodojoMenu.status}
                              sent={isSent(quest, { kind: 'step', questId: quest.id, stepId: s.id })}
                              sentAt={s.dodojo_sent_at ?? null}
                              dodojoUrl={dodojoMenu.url}
                            />
                          )}
                          </div>
                        </li>
                      );
                    })}
                </ul>
              )}
            </li>
          );

          return nodes;
        })}
    </ul>
  );
}
