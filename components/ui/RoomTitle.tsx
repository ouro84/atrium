import type { ReactNode } from 'react';
import styles from './RoomTitle.module.css';

interface RoomTitleProps {
  title: string;
  subtitle?: ReactNode;
  className?: string;
}

/**
 * Titre de salle en texte mural (Cabinet des feuilles, salles 0b ; prototype d/boucle-11 §9) :
 * la ligne de salle (`subtitle`, un `<p>` en italique) AU-DESSUS du `h1`, posés sur le mur sans
 * plaque ni texture. Composant sans état, utilisable côté serveur comme côté client. Le texte du
 * `h1` reste EXACTEMENT `title` (les specs e2e le cherchent par nom). L'en-tête complet d'une
 * salle (titre + bloc latéral) est `components/salle/RoomHead.tsx`.
 */
export function RoomTitle({ title, subtitle, className }: RoomTitleProps) {
  return (
    <div className={[styles.head, className].filter(Boolean).join(' ')}>
      {subtitle != null && <p className={styles.subtitle}>{subtitle}</p>}
      <h1 className={styles.title}>{title}</h1>
    </div>
  );
}
