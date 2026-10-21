// components/salle/entree/Stamp.tsx
// Tampon à l'encre de l'Entrée (Cabinet des feuilles, PR 4, issue #197 ; prototype d/boucle-11
// salles.css §12) : décoratif (`aria-hidden`), l'état réel est dit par le texte du corps du
// billet. Le masque d'encre (`--mat-ink`) est décalé par un hash du texte, pour que deux tampons
// n'aient pas la même usure. Sans hook ni directive : utilisable dans un composant serveur.

import type { CSSProperties } from 'react';
import { fnv1a } from '@/lib/texture-placement';
import styles from './Stamp.module.css';

/** Côté de la tuile du masque d'encre (px), identique à `Stamp.module.css`. */
const INK_TILE = 180;

export function Stamp({ children }: { children: string }) {
  const h = fnv1a(children);
  const style = { '--ink-x': `${h % INK_TILE}px`, '--ink-y': `${(h >>> 9) % INK_TILE}px` } as CSSProperties;
  return (
    <span aria-hidden="true" className={styles.stamp} style={style}>
      {children}
    </span>
  );
}
