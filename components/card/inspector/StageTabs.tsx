// components/card/inspector/StageTabs.tsx
// Tablist « Stade affiché » de la fiche (#84, #89, #195) : un onglet par stade atteignable ;
// rien quand il n'y en a qu'un. Présentationnel.
'use client';

import { STAGE_LABELS } from '@/components/card/CardBase';
import { isStageUnlocked } from '@/lib/card-evolution';
import type { CardStage } from '@/types';

export interface StageTabsProps {
  stages: CardStage[];
  viewStage: CardStage;
  questsCompleted: number;
  onSelect: (s: CardStage) => void;
}

export function StageTabs({ stages, viewStage, questsCompleted, onSelect }: StageTabsProps) {
  if (stages.length <= 1) return null;
  return (
    <div role="tablist" aria-label="Stade affiché" className="flex justify-center gap-1.5">
      {stages.map(s => {
        const unlocked = isStageUnlocked(s, questsCompleted);
        return (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={viewStage === s}
            disabled={!unlocked}
            onClick={() => onSelect(s)}
            className={[
              'flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors',
              viewStage === s
                ? 'border-primary bg-primary text-on-primary'
                : 'border-surface-raised text-muted hover:text-ink',
              !unlocked ? 'cursor-not-allowed opacity-50' : '',
            ].filter(Boolean).join(' ')}
          >
            {!unlocked && (
              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="2.4" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" stroke="currentColor" strokeWidth="2.4" />
              </svg>
            )}
            {STAGE_LABELS[s]}
          </button>
        );
      })}
    </div>
  );
}
