// components/salle/reserve/StageStrip.tsx
// Bande de stades d'une pochette de la Réserve (#191 ; prototype d/boucle-11 reserve.html `.stade`) :
// Base toujours, Nv. 1 et Nv. 2 seulement si le total de quêtes permet de les atteindre (RG-04, lib/reserve.ts
// → stageRows). `<ul aria-label="Stades">` SANS attribut `role="list"` : le sélecteur e2e
// `main [role="list"] > li` ne doit compter que les pochettes. Sans hook : composant serveur ou client.

import { stageRows } from '@/lib/reserve';
import styles from './StageStrip.module.css';

/** Cadenas au trait, 12 px, décoratif. */
function LockIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={styles.lock}
      viewBox="0 0 16 16"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="7" width="10" height="7" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

export function StageStrip({ done, total }: { done: number; total: number }) {
  return (
    <ul aria-label="Stades" className={styles.strip}>
      {stageRows(done, total).map(row => (
        <li key={row.stage} className={styles.stage} data-state={row.state} aria-current={row.state === 'current' ? 'step' : undefined}>
          <span className={styles.name}>
            {row.state === 'locked' && <LockIcon />}
            {row.label}
          </span>
          <span className={styles.hint}>{row.hint}</span>
        </li>
      ))}
    </ul>
  );
}
