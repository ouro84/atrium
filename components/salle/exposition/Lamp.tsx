// components/salle/exposition/Lamp.tsx
// Projecteur d'un montage de l'Exposition (#190 ; prototype d/boucle-11 salles.css §10 bis) : la lumière
// est une image pré-rendue à canal alpha (feston de nuit, carreau de jour), jamais un dégradé ni un
// polygone. Deux boîtes frères, une par thème, dont le thème actif s'affiche par --air-night /
// --air-day (display) : aucune règle ne lit data-theme. Les couronnes (couche qui respire) sont
// des enfants de ces boîtes ; tout est un FRÈRE du recto de carte, jamais dans un `article`.
// Sans hook ni directive : utilisable côté serveur comme côté client.

import type { CSSProperties } from 'react';
import { breathFor, lampStyle } from '@/lib/exposition-lamp';
import styles from './Lamp.module.css';

export interface LampProps {
  /** Identifiant de la carte (visée du projecteur) ou de l'emplacement. */
  id: string;
  /** Rang de l'emplacement : respiration de la couronne, variante de l'image de jour. */
  index: number;
  /** Lampe fixe, sans couronne (emplacement libre, état vide, chargement). */
  still?: boolean;
  /** Couronnes en pause (carte hors champ du carrousel, sous 768 px). */
  paused?: boolean;
}

export function Lamp({ id, index, still = false, paused = false }: LampProps) {
  const breath = breathFor(index);
  const style = {
    ...lampStyle(id),
    '--d': `${breath.period}s`,
    '--dl': `${breath.delay}s`,
  } as CSSProperties;
  return (
    <span data-lamp aria-hidden="true" data-paused={paused ? 'true' : undefined} className={styles.lamp} style={style}>
      <span data-part="spot" className={styles.spot}>
        <span className={styles.fest} />
        {!still && breath.night && <span data-crown="night" className={styles.crownNight} />}
      </span>
      <span data-part="sun" className={styles.sun}>
        <span className={styles.pane} />
        {!still && <span data-crown="sun" data-variant={index % 2 === 0 ? '1' : '2'} className={styles.crownSun} />}
      </span>
    </span>
  );
}
