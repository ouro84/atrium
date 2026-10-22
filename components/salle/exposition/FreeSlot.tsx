// components/salle/exposition/FreeSlot.tsx
// Emplacement libre de l'Exposition (#190 ; prototype d/boucle-11 exposition.html, `.hole`) : un montage
// fixe sans carte, sous sa lampe allumée (jamais de couronne : la lumière « attend »). Sert à l'état
// vide, au chargement et aux emplacements restants de la grille dès 768 px. Le parent le pose dans un
// `li aria-hidden` (la grille) ou dans un groupe nommé (états vide et chargement).

import { Mount } from '@/components/salle/exposition/Mount';
import styles from './FreeSlot.module.css';

export function FreeSlot({ index }: { index: number }) {
  return (
    <Mount id={`free-${index}`} index={index} still>
      <div className={styles.hole}>
        <span>Emplacement libre</span>
      </div>
    </Mount>
  );
}
