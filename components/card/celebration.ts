// components/card/celebration.ts
// Célébrations de stade et de complétion (issues #44, #97/#98, #159). Le timer
// ne fait que retirer la classe d'animation : il ne retarde jamais la mutation.
import styles from './celebration.module.css';

export type CelebrationKind = 'stage' | 'complete';

export const STAGE_CELEBRATION_MS = 1400;
export const COMPLETE_CELEBRATION_MS = 1600;

export function celebrationClass(kind: CelebrationKind | null): string {
  if (kind === 'stage') return styles.celebrateStage;
  if (kind === 'complete') return styles.celebrateComplete;
  return '';
}
