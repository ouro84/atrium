// components/card/NextQuestsPanel.tsx
'use client';

import type { NextAction } from '@/lib/next-quests';
import { useNextQuestsOpen } from '@/components/card/useNextQuestsOpen';

/** Emplacement des badges de ligne : « Assoupie » (RG-22, #160), « Dans Dodojo » (RG-25, #151). Vide dans #159. */
export interface NextQuestBadge {
  id: 'dormant' | 'dodojo';
  label: string;
}

export interface NextQuestRow {
  cardId: string;
  projectLabel: string;
  action: NextAction;
  badges: NextQuestBadge[];
}

interface NextQuestsPanelProps {
  rows: NextQuestRow[];
  pendingCardIds: ReadonlySet<string>;
  onCheck: (row: NextQuestRow) => void;
  onOpen: (cardId: string) => void;
}

// Bandeau « Prochaines quêtes » (RG-21, issue #159) : présentationnel, la coche
// est orchestrée par useExpositionChecks. Le <ul> n'a PAS de role="list"
// explicite : e2e/responsive.spec.ts compte les colonnes de la grille via
// `main [role="list"] > li`.
export function NextQuestsPanel({ rows, pendingCardIds, onCheck, onOpen }: NextQuestsPanelProps) {
  const { open, toggle } = useNextQuestsOpen();
  if (rows.length === 0) return null;

  return (
    <section aria-labelledby="next-quests-title" className="mb-6 rounded-lg bg-surface p-2 md:mb-8">
      <h2 id="next-quests-title" className="font-display text-base font-semibold text-ink">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open ?? undefined}
          aria-controls={open ? 'next-quests-list' : undefined}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-2 text-left transition-colors hover:bg-surface-raised"
        >
          Prochaines quêtes
          <svg
            width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"
            className={[
              'flex-shrink-0 text-muted transition-transform',
              open === null ? 'max-md:rotate-180' : open ? 'rotate-180' : '',
            ].join(' ')}
          >
            <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </h2>

      {/* open === null (rendu serveur, hydratation) : la liste est rendue et
          le défaut RG-21 est appliqué en CSS (déplié mobile, replié md:) —
          sinon elle surgirait à l'hydratation et ferait sauter la grille. */}
      {open !== false && (
        <ul id="next-quests-list" className={['mt-1 flex flex-col', open === null ? 'md:hidden' : ''].join(' ')}>
          {rows.map(row => {
            const pending = pendingCardIds.has(row.cardId);
            return (
              <li key={row.cardId} className="flex items-center gap-2">
                {/* aria-disabled, pas disabled : désactiver le bouton focalisé
                    renverrait le focus sur <body> à chaque coche au clavier. */}
                <button
                  type="button"
                  onClick={() => {
                    if (!pending) onCheck(row);
                  }}
                  aria-disabled={pending || undefined}
                  aria-label={`Cocher « ${row.action.label} » — ${row.projectLabel}`}
                  className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-md transition-colors hover:bg-primary/10 aria-disabled:opacity-50"
                >
                  <span aria-hidden="true" className="h-5 w-5 rounded border-2 border-primary" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpen(row.cardId)}
                  className="flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center rounded-md px-1 text-left transition-colors hover:bg-surface-raised"
                >
                  <span className="flex max-w-full items-center gap-2 text-xs font-semibold text-muted">
                    <span className="truncate">{row.projectLabel}</span>
                    {row.badges.map(badge => (
                      <span key={badge.id} className="flex-shrink-0 rounded-full bg-surface-raised px-2 py-0.5 text-[0.6875rem] font-medium">
                        {badge.label}
                      </span>
                    ))}
                  </span>
                  <span className="max-w-full text-sm text-ink">
                    {row.action.label}
                    {row.action.kind === 'step' && <span className="text-muted"> · {row.action.questTitle}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
