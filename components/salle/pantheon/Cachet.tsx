// components/salle/pantheon/Cachet.tsx
// Cachet de collection d'une planche du Panthéon (#193 ; prototype d/boucle-11 pantheon.html `seal`,
// salles.css) : un tampon à l'encre « ATRIUM · CATALOGUE » et l'année d'achèvement. Volontairement
// DISTINCT du sceau « Achevée » de la carte (issue #153) : il ne dit pas « achevé ». Décoratif
// (`aria-hidden`) : le numéro, la date et la durée sont écrits en clair dans la plaque. Usure de
// l'encre décalée par un hash de `seed` (deux cachets n'ont pas la même). Sans directive : utilisable
// dans un composant serveur (état vide).

import { useId, type CSSProperties } from 'react';
import { fnv1a } from '@/lib/texture-placement';
import styles from './Cachet.module.css';

/** Côté de la tuile du masque d'encre (px), identique à `Cachet.module.css`. */
const INK_TILE = 150;
/** Anneau de texte : une seule passe, qui tient sur la circonférence du cercle de rayon 35. */
const RING_TEXT = 'ATRIUM · CATALOGUE ·';
const RING_LENGTH = 214;

export function Cachet({
  year,
  ht = false,
  seed,
  className,
}: {
  year: string | null;
  ht?: boolean;
  /** Identifiant qui décale l'usure de l'encre (par défaut l'année). */
  seed?: string;
  className?: string;
}) {
  // `useId` rend « :r1: » : les deux-points sont écartés pour un fragment d'URL sûr dans `href`.
  const ringId = `cachet-${useId().replace(/:/g, '')}`;
  const h = fnv1a(seed ?? year ?? '—');
  const style = { '--ink-x': `${h % INK_TILE}px`, '--ink-y': `${(h >>> 9) % INK_TILE}px` } as CSSProperties;
  const classes = [styles.cachet, ht ? styles.ht : '', className].filter(Boolean).join(' ');
  return (
    <svg data-cachet aria-hidden="true" focusable="false" viewBox="0 0 100 100" className={classes} style={style}>
      <defs>
        <path id={ringId} d="M50 50 m-35 0 a35 35 0 1 1 70 0 a35 35 0 1 1 -70 0" />
      </defs>
      <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="3" />
      <circle cx="50" cy="50" r="25" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <text fontSize="11" letterSpacing="2">
        <textPath href={`#${ringId}`} textLength={RING_LENGTH} lengthAdjust="spacing">
          {RING_TEXT}
        </textPath>
      </text>
      <text x="50" y="56" fontSize="17" textAnchor="middle">
        {year ?? '—'}
      </text>
    </svg>
  );
}
