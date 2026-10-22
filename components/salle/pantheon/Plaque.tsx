// components/salle/pantheon/Plaque.tsx
// Légende d'une planche du Panthéon (#193 ; prototype d/boucle-11 pantheon.html `.plaque`) : numéro de
// catalogue, projet d'origine, date d'achèvement, durée du chantier, stades atteints, cachet. Aucune
// donnée inventée : sans `archived_at` pas de date ni de durée, sans `origin_title` pas d'en-tête
// (répéter le nom de la carte rendrait `getByText(nom)` ambigu en e2e). Seule action : « Ouvrir la
// fiche » ; « Supprimer » vit UNIQUEMENT dans le menu ⋯ de l'inspecteur (décision du propriétaire
// 2026-10-21). Les stades sont un `role="group"` de `span`, jamais un `ul`/`li` : un `li` de plus
// fausserait `getAllByRole('listitem')` et les comptages `main [role="list"] > li` des specs.

import { STAGE_LABELS } from '@/components/card/CardBase';
import { Button } from '@/components/ui/Button';
import { Cachet } from '@/components/salle/pantheon/Cachet';
import {
  PLAQUE_RARITY_LABELS,
  achievedYear,
  formatAchievedDate,
  formatDuration,
  projectDurationDays,
  reachedStages,
} from '@/lib/pantheon-plaque';
import type { Card } from '@/types';

export interface PlaqueProps {
  card: Pick<Card, 'id' | 'name_base' | 'rarity' | 'origin_title' | 'created_at' | 'archived_at'>;
  catalogueNo: number;
  questsTotal: number;
  /** Planche hors-texte (UR, LR) : papier sombre. */
  ht: boolean;
  onOpen: () => void;
}

// Souligné du stade courant, en classes littérales (Tailwind ne lit pas une classe interpolée).
const CURRENT = 'shadow-[inset_0_-2px_0_var(--color-mat-stamp)]';
const CURRENT_HT = 'shadow-[inset_0_-2px_0_var(--color-mat-stamp-ht)]';

export function Plaque({ card, catalogueNo, questsTotal, ht, onOpen }: PlaqueProps) {
  const project = card.origin_title?.trim() ?? '';
  const date = formatAchievedDate(card.archived_at);
  const duration = formatDuration(projectDurationDays(card.created_at, card.archived_at));
  const stages = reachedStages(questsTotal);

  const rule = ht ? 'border-mat-plate-rule' : 'border-mat-rule';
  const muted = ht ? 'text-mat-plate-muted' : 'text-muted';
  const buttonTone = ht
    ? 'text-mat-plate-ink! hover:bg-mat-plate-rule! hover:text-mat-plate-ink! focus-visible:outline-mat-plate-ink!'
    : 'text-ink! hover:bg-mat-rule!';

  return (
    <div
      data-plaque
      className={`relative flex min-h-[7.5rem] min-w-0 flex-1 flex-col border-t pb-4 pl-4 pr-[5.25rem] pt-3 ${rule}`}
    >
      <p className={`break-words text-xs italic ${muted}`}>
        {`N° ${catalogueNo} du catalogue · ${PLAQUE_RARITY_LABELS[card.rarity]}`}
      </p>
      {project && (
        <h3 className="mt-0.5 break-words font-display text-lg leading-tight tracking-wide">{project}</h3>
      )}
      {(date || duration) && (
        <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-sm">
          {date && (
            <div className="flex items-baseline gap-1.5">
              <dt className={muted}>Achevé le</dt>
              <dd className="font-bold">{date}</dd>
            </div>
          )}
          {duration && (
            <div className="flex items-baseline gap-1.5">
              <dt className={muted}>Durée</dt>
              <dd className="font-bold">{duration}</dd>
            </div>
          )}
        </dl>
      )}
      <div role="group" aria-label="Stades atteints" className={`mt-2.5 flex max-w-[17.5rem] border text-sm ${rule}`}>
        {stages.map((stage, i) => {
          const current = i === stages.length - 1;
          return (
            <span
              key={stage}
              aria-current={current ? 'true' : undefined}
              className={`flex flex-1 flex-col items-center px-2 py-1 font-bold ${i > 0 ? `border-l ${rule}` : ''} ${
                current ? (ht ? CURRENT_HT : CURRENT) : ''
              }`}
            >
              {STAGE_LABELS[stage]}
              <em className={`text-xs font-normal not-italic ${current && ht ? 'text-mat-plate-ink' : muted}`}>
                {current ? 'final' : 'atteint'}
              </em>
            </span>
          );
        })}
      </div>
      <div className="mt-auto pt-3">
        <Button variant="quiet" onClick={onOpen} className={`-ml-4 ${buttonTone}`}>
          Ouvrir la fiche
        </Button>
      </div>
      <Cachet
        year={achievedYear(card.archived_at)}
        ht={ht}
        seed={card.id}
        className="absolute bottom-2.5 right-3 size-16"
      />
    </div>
  );
}
