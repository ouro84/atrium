// Le mur du cabinet des feuilles (issue #194, PR c) : enduit bas, enduit haut, atelier flou (respiration
// finie) et vignette. Partagé par la scène du reveal (RevealScene) et l'établi de l'Atelier pour que
// le décor ne bouge pas à la soumission. Décoratif : `aria-hidden`. Les états de pause (état final,
// mouvement réduit) sont lus sur un ancêtre (`data-step`, `data-reduced`), voir CabinetWall.module.css.
// `still` : l'atelier ne respire pas et reste à son état de repos (la première image de la
// respiration). L'établi et la passation le posent : la scène, qui commence sa respiration à cette
// même image, prend leur place sans écart d'échelle.

import styles from './CabinetWall.module.css';

export function CabinetWall({ className, still = false }: { className?: string; still?: boolean }) {
  return (
    <div
      className={className ? `${styles.wall} ${className}` : styles.wall}
      data-still={still ? '' : undefined}
      aria-hidden="true"
    >
      <i className={styles.plasterLo} />
      <i className={styles.plasterHi} />
      <i className={styles.room} />
      <i className={styles.vignette} />
    </div>
  );
}
