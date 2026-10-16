import styles from './AtriumBackdrop.module.css';

/**
 * Décor de l'atrium (issue #186) : fond fixe derrière toutes les pages connectées,
 * jour ou nuit selon les variables `--atrium-*` de app/globals.css (basculées par
 * les deux blocs nuit, donc par le réglage Auto / Jour / Nuit, sans JS). Composant
 * SERVEUR, markup statique, purement décoratif (`aria-hidden`). La pause hors onglet
 * est posée par `IdlePause` ; `prefers-reduced-motion` coupe tout dans le CSS.
 */
export function AtriumBackdrop() {
  return (
    <div className={styles.backdrop} aria-hidden="true" data-testid="atrium-backdrop">
      <div className={styles.image} />
      <div className={styles.leaves} />
      <div className={styles.sunbeam} />
      <div className={styles.water} />
      <div className={styles.spots} />
    </div>
  );
}
