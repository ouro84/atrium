// components/card/inspector/QuestList.tsx
// Quêtes de la fiche de conservation (#195 ; prototype d/boucle-11 inspecteur.html `questsHTML`) :
// ligne de gel (Réserve, Panthéon), quêtes OUVERTES d'abord, terminées repliées dans un <details>
// (ouvert d'office au Panthéon), case 22 px dessinée sur jetons, case d'une quête à sous-étapes
// verrouillée et expliquée (RG-07), détails vides masqués. La partition est figée à l'ouverture
// (`doneAtOpen`) : une quête cochée pendant la visite reste à sa place, sa case garde le focus.
// Menus « ⋯ » (Dodojo RG-25, découpage RG-24), panneau de découpage et badges (RG-26) inchangés.
// Présentationnel : coches, optimisme et focus du découpage sont orchestrés par CardInspector.
'use client';

import { DodojoSendMenu } from '@/components/card/DodojoSendMenu';
import { QuestActionsMenu, type QuestMenuItem } from '@/components/card/QuestActionsMenu';
import { QuestSplitPanel } from '@/components/card/QuestSplitPanel';
import { isSplitEligible, SPLIT_MESSAGES } from '@/lib/quest-split';
import { isTempId } from '@/lib/quest-edit';
import { isSent } from '@/lib/dodojo/send';
import { DODOJO_MESSAGES, type DodojoStatus } from '@/lib/dodojo/shared';
import { getNextAction } from '@/lib/next-quests';
import { doneSummary, FROZEN_MESSAGES, lockedQuestHint, partitionQuests } from '@/lib/inspector-sheet';
import type { CardStatus, Quest } from '@/types';
import { LockGlyph } from './StageTabs';
import styles from '../CardInspector.module.css';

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
  /** Quêtes cochées à l'ouverture de la fiche (partition figée, voir partitionQuests). */
  doneAtOpen: ReadonlySet<string>;
  /** Ligne de gel sous l'en-tête : Réserve (RG-03) ou Panthéon (RG-06). */
  frozen: 'deck' | 'archived' | null;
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

type RowProps = Omit<QuestListProps, 'quests' | 'doneAtOpen' | 'frozen'> & {
  quest: Quest;
  /** Ligne du repli « terminées » : détails masqués. */
  inFold: boolean;
  /** Prochaine quête (getNextAction) : ses détails s'affichent en entier. */
  isNext: boolean;
};

function QuestRow({
  cardId, cardStatus, quest, canEdit, checksDisabled, pending, dodojoMenu, splittingQuestId, inFold, isNext,
  onToggleQuest, onToggleStep, onStartSplit, onCloseSplit, onSplitSaved,
}: RowProps) {
  const steps = quest.steps ?? [];
  const hasSteps = steps.length > 0;
  const questChecked = quest.is_completed;
  const details = quest.instruction_details?.trim() ?? '';
  const hintId = `inspector-quest-lock-${quest.id}`;
  // RG-24 : entrée « Découper avec l'IA » sur une quête
  // éligible, avec ou sans Dodojo ; jamais sur un id tmp-.
  const splitItems: QuestMenuItem[] =
    canEdit && !isTempId(quest.id) &&
    isSplitEligible({ cardStatus, isCompleted: questChecked, stepCount: steps.length })
      ? [{ id: 'split', label: SPLIT_MESSAGES.menuEntry, onSelect: () => onStartSplit(quest.id) }]
      : [];
  const splitting = splittingQuestId === quest.id;

  const box = (
    <input
      type="checkbox"
      checked={questChecked}
      // Pendant l'envoi : `aria-disabled` et non `disabled`. Une case qui devient
      // `disabled` perd le focus (renvoyé sur <body>) : au clavier, on perdait sa
      // place dans l'inspecteur à chaque coche (#187). Le second clic est ignoré.
      disabled={hasSteps || checksDisabled}
      aria-disabled={pending || undefined}
      aria-describedby={hasSteps ? hintId : undefined}
      onChange={() => {
        if (canEdit && !hasSteps && !pending) onToggleQuest(quest.id, quest.is_completed);
      }}
      className={hasSteps ? `${styles.check} ${styles.checkLocked}` : styles.check}
      aria-label={quest.title}
    />
  );

  return (
    <li
      id={`inspector-quest-${quest.id}`}
      tabIndex={-1}
      className="border-b border-mat-rule outline-none last:border-b-0 focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className="flex items-start gap-0.5">
        <label
          className={[
            'flex min-h-11 min-w-0 flex-1 items-start gap-2.5 px-1 py-2 transition-colors md:py-2.5',
            hasSteps ? 'cursor-default' : 'cursor-pointer hover:bg-surface',
          ].join(' ')}
        >
          {hasSteps ? (
            // Case dérivée de ses sous-étapes (RG-07) : dessinée en tirets avec un cadenas.
            <span className="relative flex flex-shrink-0">
              {box}
              {!questChecked && (
                <LockGlyph className="pointer-events-none absolute left-1/2 top-[calc(50%+0.5px)] h-3 w-3 -translate-x-1/2 -translate-y-1/2 text-muted" />
              )}
            </span>
          ) : box}
          <div className="min-w-0 flex-1">
            <p className={['flex flex-wrap items-center gap-1.5 leading-snug', questChecked ? 'text-muted line-through' : 'text-ink'].join(' ')}>
              {quest.title}
              {hasSteps ? (quest.dodojo_task_id ? <span className={badgeClass}>{DODOJO_MESSAGES.inDodojo}</span> : null) : dodojoBadgeFor(quest)}
            </p>
            {hasSteps && (
              <p id={hintId} className="mt-0.5 text-sm leading-snug text-muted">{lockedQuestHint(steps)}</p>
            )}
            {!inFold && !questChecked && details !== '' && (
              <p data-quest-details="" className={['mt-0.5 text-sm leading-snug text-muted', isNext ? '' : 'line-clamp-2'].filter(Boolean).join(' ')}>
                {quest.instruction_details}
              </p>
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
        <ul className="mb-1.5 flex flex-col pl-8" role="list">
          {[...steps]
            .sort((a, b) => a.sequence_order - b.sequence_order)
            .map(s => {
              const stepChecked = s.is_completed;
              return (
                <li key={s.id}>
                  <div className="flex items-start gap-0.5">
                  <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-1 py-1.5 transition-colors hover:bg-surface">
                    <input
                      type="checkbox"
                      checked={stepChecked}
                      disabled={checksDisabled}
                      aria-disabled={pending || undefined}
                      onChange={() => {
                        if (canEdit && !pending) onToggleStep(s.id, quest.id, s.is_completed);
                      }}
                      className={styles.check}
                      aria-label={s.label}
                    />
                    <span className={['flex flex-wrap items-center gap-1.5 text-sm leading-snug', stepChecked ? 'text-muted line-through' : 'text-ink'].join(' ')}>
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
}

export function QuestList({ quests, doneAtOpen, frozen, ...rowProps }: QuestListProps) {
  const { open, done } = partitionQuests(quests, doneAtOpen);
  const nextQuestId = getNextAction(quests)?.questId ?? null;
  return (
    <>
      {frozen && (
        <p className="my-1 flex items-start gap-2 text-sm leading-normal text-muted">
          <LockGlyph className="mt-[3px] h-4 w-4 flex-shrink-0" />
          <span>{FROZEN_MESSAGES[frozen]}</span>
        </p>
      )}
      {(open.length > 0 || done.length === 0) && (
        <ul className="flex flex-col" role="list">
          {open.map(quest => (
            <QuestRow key={quest.id} {...rowProps} quest={quest} inFold={false} isNext={quest.id === nextQuestId} />
          ))}
        </ul>
      )}
      {done.length > 0 && (
        // Fermé par défaut ; ouvert d'office au Panthéon (rien d'autre à lire). Attribut posé au
        // montage seulement : un repli ouvert ou fermé à la main le reste au rendu suivant.
        <details className={styles.doneList} open={frozen === 'archived'}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-bold text-muted">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className={styles.chevron}>
              <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {doneSummary(done.length)}
          </summary>
          <ul className="flex flex-col" role="list">
            {done.map(quest => (
              <QuestRow key={quest.id} {...rowProps} quest={quest} inFold isNext={false} />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
