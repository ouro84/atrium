// components/salle/exposition/Cartel.tsx
// Cartel de papier sous une carte de l'Exposition (#190 ; prototype d/boucle-11 salles.css §11) : projet,
// prochaine quête cochable SANS ouvrir l'inspecteur, traits de progression, menu « ⋯ » (Ouvrir la fiche,
// Remiser). Présentationnel : la coche est orchestrée par useExpositionChecks, le cartel ne parle jamais
// à Supabase. Aucun texte dupliqué dans la salle : le titre du projet n'est écrit que s'il existe
// (`projectTitle` null sinon : le nom de la carte est déjà écrit par CardBase) et « Assoupie · N j »
// n'est écrit que par la fiche du montage (DormantSlip), le cartel dit « Lampe éteinte ».
'use client';

import type { CSSProperties } from 'react';
import { TYPE_COLOR_VAR, TYPE_INK_VAR } from '@/components/card/CardBase';
import { QuestActionsMenu, type QuestMenuItem } from '@/components/card/QuestActionsMenu';
import type { NextQuestRow } from '@/components/salle/exposition/NextQuestsSheet';
import { Grain } from '@/components/salle/Grain';
import { checkAriaLabel } from '@/lib/next-quests';
import type { Card } from '@/types';
import styles from './Cartel.module.css';

export interface CartelProps {
  cardId: string;
  cardName: string;
  /** Titre du projet d'origine (déjà tronqué) ; `null` sans `origin_title`. */
  projectTitle: string | null;
  type: Card['type'];
  /** Prochaine quête ; `null` : pas de case de coche. */
  row: NextQuestRow | null;
  /** Carte archivée retenue le temps de sa célébration : ni menu ⋯, ni case. */
  retained?: boolean;
  completed: number;
  total: number;
  dormant: boolean;
  /** Coche en cours sur cette carte : la case est inerte. */
  pending: boolean;
  /** Compteur de coches réussies : rejoue le trait de progression qui vient de s'allumer. */
  pulseKey: number;
  onCheck: (row: NextQuestRow) => void;
  onRemiser: () => void;
  onOpen: () => void;
}

export function Cartel({
  cardId,
  cardName,
  projectTitle,
  type,
  row,
  retained = false,
  completed,
  total,
  dormant,
  pending,
  pulseKey,
  onCheck,
  onRemiser,
  onOpen,
}: CartelProps) {
  const style = { '--t': TYPE_COLOR_VAR[type], '--ti': TYPE_INK_VAR[type] } as CSSProperties;
  const items: QuestMenuItem[] = [
    { id: 'open', label: 'Ouvrir la fiche', onSelect: onOpen },
    { id: 'remiser', label: 'Remiser', ariaLabel: `Remiser ${cardName}`, onSelect: onRemiser },
  ];
  const badges = row?.badges.filter(badge => badge.id === 'dodojo') ?? [];

  return (
    <div className={styles.cartel} style={style}>
      <Grain id={`tag-${cardId}`} kind="paper" />
      <div className="flex items-start gap-1.5">
        {projectTitle ? <p className={styles.project}>{projectTitle}</p> : <span className="flex-1" />}
        {!retained && (
          <QuestActionsMenu
            label={cardName}
            items={items}
            triggerClassName="-mr-1.5 text-muted hover:bg-surface-raised hover:text-ink"
          />
        )}
      </div>

      {row ? (
        <div className="mt-1.5 flex items-center gap-2.5">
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
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <span className={styles.pencil}>{dormant ? 'Lampe éteinte · une quête la rallume' : 'Prochaine quête'}</span>
            <p className={styles.quest}>
              {row.action.label}
              {row.action.kind === 'step' && <span className="text-muted"> · {row.action.questTitle}</span>}
            </p>
            {badges.length > 0 && (
              <span className="mt-1 flex flex-wrap gap-1">
                {badges.map(badge => (
                  <span key={badge.id} className={styles.badge}>
                    {badge.label}
                  </span>
                ))}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className={styles.restSpace} />
      )}

      <div className={styles.ticks} aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <i
            key={i === completed - 1 ? `${i}-${pulseKey}` : i}
            data-tick
            data-on={i < completed ? 'true' : undefined}
            data-just={pulseKey > 0 && i === completed - 1 ? 'true' : undefined}
          />
        ))}
        <span className={styles.count}>
          {completed}/{total}
        </span>
      </div>
    </div>
  );
}
