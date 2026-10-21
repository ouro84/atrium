// components/salle/Grain.tsx
// Couche de grain des salles (Cabinet des feuilles, PR 0a) : papier, toile, enduit ou badigeon,
// placé de façon déterministe à partir d'un identifiant (lib/salle-grain.ts). Calque statique et
// décoratif. Sans hook ni 'use client' : utilisable dans un composant serveur.

import type { CSSProperties } from 'react';
import { grainStyle, type GrainKind } from '@/lib/salle-grain';
import styles from './Grain.module.css';

/**
 * Grain d'une surface de salle.
 *
 * Contrat du parent : il est positionné (`relative` ou `absolute`) et crée un contexte
 * d'empilement (`isolation: isolate`), sinon le grain (`z-index: -1`) passe sous le mur.
 * `data-grain` est posé sur le span du grain lui-même, pas sur le parent : ne pas porter la règle
 * `[data-grain] { position: relative; isolation: isolate }` du prototype, elle annulerait le
 * `position: absolute` du grain.
 */
export function Grain({ id, kind, className }: { id: string; kind: GrainKind; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-grain={kind}
      className={className ? `${styles.grain} ${className}` : styles.grain}
      style={grainStyle(id, kind) as CSSProperties}
    />
  );
}
