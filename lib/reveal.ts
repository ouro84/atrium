// lib/reveal.ts
// Logique pure du reveal de l'Atelier (issue #194, PR a), testable sans
// navigateur : la séquence attente → dévoilement → état final, l'effet d'Échap
// selon la phase, et les images que la carte affichera au stade de base (à
// précharger avant de la dévoiler, pour qu'aucune créature ne surgisse après).

import type { Card, CardRarity } from '@/types';
import { decorUrlFor } from '@/lib/card-decor';

/** Indice affiché sur le cartel avant que la carte soit connue (l'établi le fournit). */
export type RevealHint = { typeLabel: string; rarity?: CardRarity };

/** Plafond d'attente de l'illustration de base, compté depuis l'arrivée du cardId. */
export const REVEAL_ART_TIMEOUT_MS = 45_000;

export type RevealPhase = 'waiting' | 'unveiling' | 'revealed';
export type RevealEvent = 'ready' | 'unveilEnd' | 'skipToEnd';

export function revealReducer(phase: RevealPhase, event: RevealEvent): RevealPhase {
  if (phase === 'waiting' && event === 'ready') return 'unveiling';
  if (phase === 'unveiling' && (event === 'unveilEnd' || event === 'skipToEnd')) return 'revealed';
  return phase;
}

export type EscapeAction = 'none' | 'skip' | 'toEnd' | 'continue';

export function escapeAction(phase: RevealPhase, hasResult: boolean): EscapeAction {
  if (phase === 'unveiling') return 'toEnd';
  if (phase === 'revealed') return 'continue';
  return hasResult ? 'skip' : 'none';
}

// Même choix que CardBase au stade de base : la créature détourée sur son décor
// de type, sinon l'illustration brute. Avec un détourage, l'illustration brute
// est préchargée aussi : c'est le repli de CardBase si le détourage ou le décor
// échoue, et elle ne doit pas surgir après le dévoilement.
export function revealArtUrls(
  card: Pick<Card, 'id' | 'type' | 'image_url_base' | 'cutout_url_base'>
): string[] {
  const raw = card.image_url_base ? [card.image_url_base] : [];
  if (card.cutout_url_base) return [card.cutout_url_base, decorUrlFor(card), ...raw];
  return raw;
}
