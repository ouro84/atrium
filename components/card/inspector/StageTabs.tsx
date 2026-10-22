// components/card/inspector/StageTabs.tsx
// Tablist « Stade affiché » de la fiche (#84, #89, #195) : un onglet par stade atteignable (un
// stade inatteignable n'a pas d'onglet, décision #89 : la note l'explique) ; rien quand il n'y en
// a qu'un. Onglets discrets (fond `surface`, sélection = texte `ink` + barre `primary`), jamais un
// bouton plein. Nom accessible exact `Base` / `Nv. 1` / `Nv. 2` : l'état (atteint, actuel, à venir)
// est écrit dans un `<small aria-hidden>`, visible sur téléphone seulement. Présentationnel.
'use client';

import { STAGE_LABELS } from '@/components/card/CardBase';
import { isStageUnlocked } from '@/lib/card-evolution';
import { stageState, type StageState } from '@/lib/inspector-sheet';
import type { CardStage } from '@/types';

export interface StageTabsProps {
  stages: CardStage[];
  viewStage: CardStage;
  questsCompleted: number;
  questsTotal: number;
  onSelect: (s: CardStage) => void;
}

/** Panneau commun des onglets de stade (la note, StageNote). */
export const STAGE_PANEL_ID = 'inspector-stage-panel';

export function stageTabId(stage: CardStage): string {
  return `inspector-stage-${stage}`;
}

const STATE_LABELS: Record<StageState, string> = { reached: 'atteint', current: 'actuel', upcoming: 'à venir' };

export function LockGlyph({ className }: { className?: string }) {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function StageTabs({ stages, viewStage, questsCompleted, questsTotal, onSelect }: StageTabsProps) {
  if (stages.length <= 1) return null;
  return (
    <div
      role="tablist"
      aria-label="Stade affiché"
      className="flex flex-col bg-surface shadow-[0_0_0_1px_var(--color-mat-rule-strong)] md:flex-row"
    >
      {stages.map(s => {
        const unlocked = isStageUnlocked(s, questsCompleted);
        const selected = viewStage === s;
        return (
          <button
            key={s}
            id={stageTabId(s)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={STAGE_PANEL_ID}
            disabled={!unlocked}
            onClick={() => onSelect(s)}
            className={[
              'flex min-h-11 min-w-11 items-center gap-1.5 border-b border-mat-rule px-2 text-left font-display text-sm font-semibold tracking-[0.04em] transition-colors last:border-b-0',
              'md:flex-1 md:justify-center md:border-b-0 md:border-r md:last:border-r-0',
              selected
                ? 'text-ink shadow-[inset_3px_0_0_var(--color-primary)] md:shadow-[inset_0_-2px_0_var(--color-primary)]'
                : 'text-muted hover:text-ink',
              unlocked ? '' : 'cursor-not-allowed hover:text-muted',
            ].filter(Boolean).join(' ')}
          >
            {!unlocked && <LockGlyph className="flex-shrink-0" />}
            {STAGE_LABELS[s]}
            <small aria-hidden="true" className="ml-auto whitespace-nowrap font-body text-xs font-medium italic tracking-normal md:hidden">
              {STATE_LABELS[stageState(s, questsCompleted, questsTotal)]}
            </small>
          </button>
        );
      })}
    </div>
  );
}
