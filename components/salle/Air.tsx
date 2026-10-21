// components/salle/Air.tsx
// Couches d'air des salles (Cabinet des feuilles, PR 0b ; spec §6, prototype d/boucle-11
// salles.css §5 bis, boucle 12 pour le soleil du tilleul) : lumière pré-rendue qui respire dans
// les marges du mur, posée SOUS le contenu (RoomShell isolé, z-index --z-air). Le thème, la pause
// hors onglet et le mouvement réduit sont dans Air.module.css ; la logique (style, visibilité,
// budget) dans lib/salle-air.ts. Sans hook ni directive : utilisable dans un composant serveur.

import type { CSSProperties } from 'react';
import { airBudgetWarnings, airZoneStyle, type AirZone } from '@/lib/salle-air';
import styles from './Air.module.css';

export type { AirLayer, AirZone } from '@/lib/salle-air';

/** Jeux de zones déjà signalés (clé = zones sérialisées) : un avertissement par jeu, pas par rendu. */
const warnedZoneSets = new Set<string>();

function warnOverBudget(zones: readonly AirZone[]): void {
  const key = JSON.stringify(zones);
  if (warnedZoneSets.has(key)) return;
  warnedZoneSets.add(key);
  airBudgetWarnings(zones).forEach(w => console.warn(w));
}

export function Air({ zones }: { zones: readonly AirZone[] }) {
  if (zones.length === 0) return null;
  if (process.env.NODE_ENV !== 'production') warnOverBudget(zones);

  // Les zones `sun` alternent les deux images du soleil du tilleul, dans leur ordre de déclaration.
  const sunRank = (i: number) => zones.slice(0, i).filter(z => z.layer === 'sun').length;
  return (
    <div className={styles.air} aria-hidden="true" data-testid="salle-air">
      {zones.map((zone, i) => {
        const variant = zone.layer === 'sun' ? String((sunRank(i) % 2) + 1) : undefined;
        return (
          <span
            key={i}
            data-air={zone.layer}
            data-mobile={zone.mobile === null ? 'off' : undefined}
            data-desktop={zone.desktop === null ? 'off' : undefined}
            data-variant={variant}
            style={airZoneStyle(zone) as CSSProperties}
          />
        );
      })}
    </div>
  );
}
