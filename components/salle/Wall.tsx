// components/salle/Wall.tsx
// Le mur des salles (Cabinet des feuilles, PR 0b ; spec §6, prototype d/boucle-11 salles.css §3) :
// calque fixe derrière toutes les pages, connectées ou non, qui remplace le décor photo de
// l'atrium. Badigeon puis enduit placés par lib/salle-grain.ts (id « wall »), puis, dans
// Wall.module.css, la verrière du jour (`--mat-sky`, `none` la nuit), la vignette des bords et
// le sol. Composant SERVEUR, markup statique, jamais animé : le thème passe par les variables de
// app/globals.css, aucun attribut n'est lu ici.

import { Grain } from './Grain';
import styles from './Wall.module.css';

export function Wall() {
  return (
    <div className={styles.wall} aria-hidden="true" data-testid="salle-wall">
      <Grain id="wall" kind="badigeon" className={styles.badigeon} />
      <Grain id="wall" kind="plaster" className={styles.plaster} />
    </div>
  );
}
