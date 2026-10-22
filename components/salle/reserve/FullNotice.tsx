// components/salle/reserve/FullNotice.tsx
// Message unique d'Exposition pleine, en haut de la Réserve (#191 ; prototype `.full-msg`) : cadre de papier,
// cadenas décoratif, texte et lien exacts de l'ancienne grille (US-03). `role="status"` : annoncé à l'apparition.
// Un seul message dans la salle, quel que soit le filtre ; la raison détaillée (« 5 sur 5 ») vit dans la fiche (0c).

import Link from 'next/link';
import { Grain } from '@/components/salle/Grain';
import styles from './FullNotice.module.css';

export function FullNotice() {
  return (
    <div className={styles.notice}>
      <Grain id="full-notice" kind="paper" />
      <svg
        aria-hidden="true"
        focusable="false"
        className={styles.lock}
        viewBox="0 0 16 16"
        width="22"
        height="22"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="7" width="10" height="7" rx="1.5" />
        <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
      </svg>
      <p role="status" className={styles.text}>
        Exposition pleine — libère une place.{' '}
        <Link href="/exposition" className={styles.link}>
          Voir l’Exposition
        </Link>
      </p>
    </div>
  );
}
