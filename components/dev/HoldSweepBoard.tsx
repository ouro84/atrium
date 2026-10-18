'use client';

// components/dev/HoldSweepBoard.tsx
// Planche de contrôle « Prise en main » du card-lab (#215, PR b) : pour chaque carte, six vignettes
// figées aux positions de la planche validée (`sweep-lr.png`, `sweep-ur.png`) : repos en main
// (op 0,28), puis cinq positions du pointeur à op 1. Chaque vignette est une `CardBase` en holo
// `demo` mise en pause : le hook écrit le repos une fois puis ne fait plus rien ; un effet du
// conteneur écrit ensuite `holoVars(x, y, op)` sur l'`article` (les effets des enfants passent avant
// celui du parent). Déterministe : sert aux vérifications WebKit, mémoire et moiré, jamais aux
// utilisateurs.
//
// Limite : un changement de visibilité de l'onglet fait réécrire le repos par le hook (la carte en
// pause se « suspend » à nouveau) : ne pas changer d'onglet pendant une capture.
import { useEffect, useRef } from 'react';
import { CardBase } from '@/components/card/CardBase';
import { holoVars } from '@/lib/holo-motion';
import type { Card, CardStage } from '@/types';

/** Positions de la planche validée (x, y en %, opacité des effets), dans l'ordre des vignettes. */
export const HOLD_SWEEP: readonly (readonly [x: number, y: number, op: number])[] = [
  [50, 50, 0.28],
  [18, 14, 1],
  [34, 30, 1],
  [50, 50, 1],
  [66, 70, 1],
  [86, 88, 1],
];

export interface HoldSweepRow {
  label: string;
  card: Card;
}

export interface HoldSweepBoardProps {
  rows: HoldSweepRow[];
  /** Largeur d'une vignette en px : 306 (grand) ou 200 (aperçu de l'inspecteur, mode compact). */
  width: 306 | 200;
  stage: CardStage;
  questsCompleted: number;
  questsTotal: number;
}

export function HoldSweepBoard({ rows, width, stage, questsCompleted, questsTotal }: HoldSweepBoardProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  // Dépendances `rows` et `width` : un changement de réglage (stade, illustration, largeur) remonte
  // des cartes dont le hook réécrit le repos ; il faut alors réécrire les positions.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    for (const thumb of root.querySelectorAll<HTMLElement>('[data-sweep-index]')) {
      const [x, y, op] = HOLD_SWEEP[Number(thumb.dataset.sweepIndex)];
      const article = thumb.querySelector('article');
      if (!article) continue;
      const vars = holoVars(x, y, op);
      for (const name of Object.keys(vars) as (keyof typeof vars)[]) article.style.setProperty(name, vars[name]);
    }
  }, [rows, width]);

  return (
    <div ref={rootRef} data-testid="lab-sweep" className="mt-4 flex flex-col gap-8">
      {rows.map(row => (
        <section key={row.label} aria-label={row.label}>
          <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">{row.label}</h3>
          <div data-testid="lab-sweep-row" className="flex flex-wrap gap-4">
            {HOLD_SWEEP.map((_, index) => (
              <div key={index} data-sweep-index={index} style={{ width }}>
                <CardBase
                  card={row.card}
                  questsCompleted={questsCompleted}
                  questsTotal={questsTotal}
                  stage={stage}
                  holo="demo"
                  holoPaused
                />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
