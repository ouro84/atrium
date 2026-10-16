import type { CSSProperties, ReactNode } from 'react';
import { texturePlacementStyle } from '@/lib/texture-placement';
import styles from './RoomTitle.module.css';

interface RoomTitleProps {
  title: string;
  subtitle?: ReactNode;
  className?: string;
}

/**
 * Frise gravée d'une salle (issue #186) : le `h1` de la page dans une plaque de
 * pierre veinée. Composant sans état, utilisable côté serveur comme côté client.
 * Le texte du `h1` reste EXACTEMENT `title` (les specs e2e le cherchent par nom).
 * La texture est la pierre procédurale `public/textures/stone.png`, placée par
 * `texturePlacementStyle(title)` : chaque salle montre un autre morceau de pierre.
 */
export function RoomTitle({ title, subtitle, className }: RoomTitleProps) {
  const placement = texturePlacementStyle(title) as CSSProperties;
  return (
    <div className={[styles.frieze, className].filter(Boolean).join(' ')} style={placement}>
      <h1 className={styles.title}>{title}</h1>
      {subtitle != null && <p className={styles.subtitle}>{subtitle}</p>}
    </div>
  );
}
