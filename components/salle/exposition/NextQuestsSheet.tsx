// components/salle/exposition/NextQuestsSheet.tsx
// Tiroir « Prochaines quêtes » (RG-21 réécrite, #190) : sur téléphone, le bandeau repliable devient un
// tiroir `Dialog` fermé par défaut, ouvert par le bouton de l'en-tête. Présentationnel : la coche est
// orchestrée par useExpositionChecks (état `pending` partagé avec le cartel : la même action ne se coche
// pas deux fois). Plus de mémorisation `localStorage` : une clé `atrium.nextQuests.open` laissée par
// l'ancien bandeau est ignorée. Le tiroir reste ouvert après une coche.
'use client';

import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { useHydrated } from '@/components/salle/exposition/useHydrated';
import { checkAriaLabel, type NextAction } from '@/lib/next-quests';
import styles from './NextQuestsSheet.module.css';

/** Badges de ligne : « Assoupie » (RG-22, #160), « Dans Dodojo » (RG-25, #151). */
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

export interface NextQuestsSheetProps {
  open: boolean;
  onClose: () => void;
  rows: NextQuestRow[];
  pendingCardIds: ReadonlySet<string>;
  onCheck: (row: NextQuestRow) => void;
  onOpenCard: (cardId: string) => void;
}

export function NextQuestsSheet({ open, onClose, rows, pendingCardIds, onCheck, onOpenCard }: NextQuestsSheetProps) {
  return (
    <Dialog open={open} onClose={onClose} label="Prochaines quêtes" panelClassName={styles.sheet}>
      <div className={styles.head}>
        <h2 className="font-display text-base font-semibold text-ink">Prochaines quêtes</h2>
        <Button variant="quiet" onClick={onClose}>
          Fermer
        </Button>
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-sm text-muted">Aucune quête à cocher.</p>
      ) : (
        <ul>
          {rows.map(row => {
            const pending = pendingCardIds.has(row.cardId);
            return (
              <li key={row.cardId} className={styles.row}>
                {/* aria-disabled, pas disabled : désactiver le bouton focalisé renverrait le focus sur <body>. */}
                <button
                  type="button"
                  className={styles.check}
                  aria-label={checkAriaLabel(row.action.label, row.projectLabel)}
                  aria-disabled={pending || undefined}
                  onClick={() => {
                    if (!pending) onCheck(row);
                  }}
                >
                  <span aria-hidden="true" className={styles.box} />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCard(row.cardId)}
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
    </Dialog>
  );
}

/**
 * Bouton d'ouverture du tiroir, dans l'en-tête de la salle, téléphone seulement. `aria-expanded` n'est posé
 * qu'après l'hydratation : c'est le signal que les e2e attendent avant de cliquer.
 */
export function NextQuestsOpener({ onClick, expanded }: { onClick: () => void; expanded: boolean }) {
  const hydrated = useHydrated();
  return (
    <Button
      variant="secondary"
      className="md:hidden"
      aria-label="Prochaines quêtes"
      aria-haspopup="dialog"
      aria-expanded={hydrated ? expanded : undefined}
      onClick={onClick}
    >
      Quêtes
    </Button>
  );
}
