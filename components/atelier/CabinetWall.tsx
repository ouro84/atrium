// Le mur du cabinet des feuilles (issue #194, PR c) : enduit bas, enduit haut, atelier flou (respiration
// finie) et vignette. Partagé par la scène du reveal (RevealScene) et l'établi de l'Atelier pour que
// le décor ne bouge pas à la soumission. Décoratif : `aria-hidden`. Les états de pause (état final,
// mouvement réduit) sont lus sur un ancêtre (`data-step`, `data-reduced`), voir CabinetWall.module.css.

import styles from './CabinetWall.module.css';

export function CabinetWall({ className }: { className?: string }) {
  return (
    <div className={className ? `${styles.wall} ${className}` : styles.wall} aria-hidden="true">
      <i className={styles.plasterLo} />
      <i className={styles.plasterHi} />
      <i className={styles.room} />
      <i className={styles.vignette} />
    </div>
  );
}
