// components/salle/RoomHead.tsx
// En-tête de salle (Cabinet des feuilles, PR 0b ; spec §6, prototype d/boucle-11 salles.css §9,
// `.room-head`) : RoomTitle (ligne de salle `meta` au-dessus du h1 au texte exact) puis, s'ils
// existent, `children` dans un bloc latéral (intro, statut) à filet sur bureau. Un `<header>` dans
// `<main>` n'est pas un landmark `banner`. Sans hook ni directive : utilisable côté serveur.

import type { ReactNode } from 'react';
import { RoomTitle } from '@/components/ui/RoomTitle';
import styles from './RoomHead.module.css';

export function RoomHead({
  title,
  meta,
  children,
  className,
}: {
  title: string;
  meta?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={[styles.head, className].filter(Boolean).join(' ')}>
      <RoomTitle title={title} subtitle={meta} className={styles.titles} />
      {children != null && <div className={styles.aside}>{children}</div>}
    </header>
  );
}
