// components/card/inspector/InspectorAction.tsx
// Une action principale par état de la fiche (#195 ; prototype d/boucle-11 inspecteur.html
// `actHTML`). Présentationnel : CardInspector choisit le `kind` et branche les gestionnaires.
// - next : « Cocher la prochaine quête » (Exposition), avec la fiche « Assoupie · N j » et
//   « Remiser la carte » en secondaire pour une carte assoupie (RG-22) ;
// - expose : le bloc « Exposer » de la Réserve (0c, #192), textes et noms de INSPECTOR_MESSAGES ;
// - achieved : cachet du catalogue (décoratif) et ligne d'achèvement (Panthéon), aucun bouton ;
// - none : rien (édition en cours, carte complétée pendant la visite…).
// Pendant un envoi, « Cocher la prochaine quête » passe en `aria-disabled` + garde, jamais
// `disabled` : un bouton désactivé perd le focus (renvoyé sur <body>).
'use client';

import { useId } from 'react';
import Link from 'next/link';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Cachet } from '@/components/salle/pantheon/Cachet';
import { dormantLabel } from '@/lib/dormancy';
import { INSPECTOR_MESSAGES } from '@/lib/inspector-rules';
import { NEXT_QUEST_LABEL, READ_ONLY_NOTE } from '@/lib/inspector-sheet';
import type { NextAction } from '@/lib/next-quests';
import { LockGlyph } from './StageTabs';
import styles from '../CardInspector.module.css';

export type InspectorActionProps =
  | {
      kind: 'next';
      next: NextAction;
      pending: boolean;
      onCheck: () => void;
      dormant: { days: number; onRemiser: () => void } | null;
    }
  | { kind: 'expose'; cardName: string; done: number; total: number; full: boolean; pending: boolean; onExpose: () => void }
  | { kind: 'achieved'; line: string | null; year: string | null }
  | { kind: 'none' };

const BOX = 'bg-surface px-3.5 pb-3.5 pt-3 shadow-[0_0_0_1px_var(--color-mat-rule-strong)]';

function nextLabel(next: NextAction): string {
  return next.kind === 'step' ? `${next.label} · ${next.questTitle}` : next.label;
}

function CheckGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="flex-shrink-0">
      <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LampOffGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 3h8l3 9H5l3-9Z" />
      <path d="M12 12v4M9 20h6M4 4l16 16" />
    </svg>
  );
}

function NextQuestAction({ next, pending, onCheck, dormant }: Extract<InspectorActionProps, { kind: 'next' }>) {
  return (
    <div>
      {dormant && (
        <div className="mb-2 flex items-center gap-x-2.5 gap-y-1 md:mb-2.5 md:flex-wrap">
          <span className={styles.slip}>
            <LampOffGlyph />
            {dormantLabel(dormant.days)}
          </span>
          <p className="text-sm italic leading-snug text-muted">
            Aucune activité depuis {dormant.days} jours. La remiser libère une place dans l’Exposition.
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          className="min-h-14 flex-[1_1_120px] flex-col gap-0! py-1.5"
          aria-disabled={pending || undefined}
          onClick={() => {
            if (!pending) onCheck();
          }}
        >
          <span className="flex items-center gap-2">
            <CheckGlyph />
            {NEXT_QUEST_LABEL}
          </span>
          <small className="text-sm font-medium leading-snug">{nextLabel(next)}</small>
        </Button>
        {dormant && (
          <Button variant="secondary" onClick={dormant.onRemiser} className="flex-shrink-0">
            Remiser la carte
          </Button>
        )}
      </div>
    </div>
  );
}

function ExposeAction({ cardName, done, total, full, pending, onExpose }: Extract<InspectorActionProps, { kind: 'expose' }>) {
  const fullReasonId = useId();
  if (full) {
    return (
      <div className={BOX}>
        <p id={fullReasonId} className="flex items-start gap-2 text-sm leading-normal text-ink">
          <LockGlyph className="mt-[3px] flex-shrink-0 text-primary" />
          <span>{INSPECTOR_MESSAGES.fullReason}</span>
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Button
            aria-label={INSPECTOR_MESSAGES.exposeFullLabel(cardName)}
            aria-disabled="true"
            aria-describedby={fullReasonId}
            locked
            onClick={onExpose}
            className="flex-[1_1_120px]"
          >
            {INSPECTOR_MESSAGES.exposeFull}
          </Button>
          <Link href="/exposition" className={buttonClasses({ variant: 'secondary' })}>
            {INSPECTOR_MESSAGES.seeExposition}
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div className={BOX}>
      <p className="text-sm leading-normal text-muted">{INSPECTOR_MESSAGES.frozenNote(done, total)}</p>
      {/* Pas de `disabled` ni d'`aria-disabled` pendant l'envoi (0c) : la garde est dans CardInspector. */}
      <Button
        aria-label={INSPECTOR_MESSAGES.exposeLabel(cardName)}
        aria-busy={pending || undefined}
        onClick={onExpose}
        className="mt-2.5 w-full"
      >
        {pending ? INSPECTOR_MESSAGES.exposePending : INSPECTOR_MESSAGES.expose}
      </Button>
    </div>
  );
}

function AchievedAction({ line, year }: Extract<InspectorActionProps, { kind: 'achieved' }>) {
  return (
    <div className={BOX}>
      <div className="flex items-center gap-3">
        <Cachet year={year} className="h-14 w-14 flex-shrink-0" />
        {line && <p className="font-bold leading-snug text-ink">{line}</p>}
      </div>
      <p className="mt-2 text-sm leading-normal text-muted">{READ_ONLY_NOTE}</p>
    </div>
  );
}

export function InspectorAction(props: InspectorActionProps) {
  switch (props.kind) {
    case 'next':
      return <NextQuestAction {...props} />;
    case 'expose':
      return <ExposeAction {...props} />;
    case 'achieved':
      return <AchievedAction {...props} />;
    case 'none':
      return null;
  }
}
