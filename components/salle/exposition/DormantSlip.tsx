// components/salle/exposition/DormantSlip.tsx
// Fiche « Assoupie · N j » (RG-22, #190) : collée au bord haut du carton par une charnière de toile,
// jamais sur la carte. Seul endroit de la grille où le texte « Assoupie » est écrit (le cartel dit
// « Lampe éteinte · une quête la rallume »). Le style vit dans Mount.module.css.

import { dormantLabel } from '@/lib/dormancy';
import styles from './Mount.module.css';

export function DormantSlip({ days }: { days: number }) {
  return (
    <span className={styles.slip}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 3h8l3 9H5l3-9Z" />
        <path d="M12 12v4M9 20h6M4 4l16 16" />
      </svg>
      {dormantLabel(days)}
    </span>
  );
}
