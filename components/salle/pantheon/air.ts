// components/salle/pantheon/air.ts
// Air du Panthéon (#193 ; contrat de la brique commune §6 ; prototype d/boucle-11 pantheon.html
// boucles 8, 9, 11 et boucle 12 pour le soleil du tilleul). Zones déclarées en unités RELATIVES au
// conteneur RoomShell (`%`, `rem`, `max()`), jamais en pixels de page (anti-but spec §3).
// BUREAU SEULEMENT : chaque zone porte `mobile: null`. Sur téléphone la planche occupe toute la
// largeur et le mur n'a pas de marge : la spec demande de retirer la zone plutôt que d'ajouter du
// mouvement (décision du propriétaire 2026-10-21 : aucune couche d'air sur téléphone). L'idle du
// Panthéon au téléphone vient donc de la seule lumière statique des planches sombres.
// Les zones vivent dans la bande de mur à droite de l'en-tête (RoomHead : titre à gauche, intro bornée
// à 34 caractères), SOUS le contenu (--z-air) : jamais sur une planche, un texte ni la barre de
// navigation. `x` vaut au moins 47 rem, de sorte que la zone reste à droite du titre, de l'intro, des puces et des
// deux sélecteurs jusqu'à 1024 px (`max(%, rem)` ; Air coupe ce qui dépasse). Valeurs de départ, à
// valider sur capture et par e2e/pantheon-air.spec.ts (spec §9). `delay` est POSITIF : Air l'écrit en
// animation-delay négatif. Périodes premières entre elles (CLAUDE.md racine).
//
// - nominal : le soleil du tilleul le jour (deux tirages qui se relaient en opacité), la lampe et sa
//   poussière la nuit. Aucune couche `leaves` : une ombre de feuillage sans source de lumière serait
//   un anti-but (spec §3), le soleil porte déjà l'ombre du tilleul dans sa tache.
// - hors-texte (liste affichée = UR et LR seulement) : « le hors-texte garde sa bande d'ombre » est
//   traduit par une zone `leaves` dans la même marge (jamais sur une planche), plus lampe et poussière.
//   Écart ASSUMÉ à l'anti-but §3 (une ombre de feuillage sans source) : ici l'ombre n'a pas de `sun`
//   voisin ; décision du lead, conforme au plan, la bande d'ombre du prototype étant conservée.

import type { AirZone } from '@/lib/salle-air';
import { isHorsTexte } from '@/lib/pantheon-plaque';
import type { CardRarity } from '@/types';

export type PantheonAirVariant = 'nominal' | 'hors-texte';

/** `hors-texte` si la liste affichée est non vide et ne contient que des UR/LR, sinon `nominal`. */
export function airVariantFor(cards: Array<{ rarity: CardRarity }>): PantheonAirVariant {
  return cards.length > 0 && cards.every(card => isHorsTexte(card.rarity)) ? 'hors-texte' : 'nominal';
}

const SUN_X = 'max(66%, 47rem)';

// Nuit : la lampe de cimaise tombe d'en haut sur le mur libre. Boîte proche de l'aspect de lamp.webp
// (512 × 448 ; étirée en 34 % × 9 rem elle se lisait en ovale à bord net, défaut 10 du verdict boucle 11)
// et CENTRÉE sur le haut du RoomShell : Air coupe la moitié haute, il reste une nappe qui descend de la
// barre du haut, sans contour fermé. La poussière dérive au cœur de cette nappe.
const LAMP: AirZone = { layer: 'lamp', x: 'max(calc(100% - 37rem), 47rem)', y: '-10.625rem', w: '34rem', h: '21.25rem', lo: 0.05, hi: 0.72, period: 9.3, delay: 3.1, mobile: null };
const MOTES: AirZone = { layer: 'motes', x: 'max(calc(100% - 28.125rem), 55.875rem)', y: '1rem', w: '16.25rem', h: '6rem', lo: 0.4, hi: 0.95, period: 10.7, delay: 5.6, mobile: null };

const NOMINAL: readonly AirZone[] = [
  // Jour : la tache de soleil du tilleul tombe sur le mur libre, à droite de l'en-tête ; deux tirages se relaient.
  { layer: 'sun', x: SUN_X, y: '0.5rem', w: '30%', h: '11rem', lo: 0.05, hi: 0.95, period: 7.3, delay: 1.8, mobile: null },
  { layer: 'sun', x: SUN_X, y: '0.5rem', w: '30%', h: '11rem', lo: 0, hi: 0.9, period: 8.1, delay: 4.7, mobile: null },
  // Nuit : la lampe de cimaise et la poussière qui dérive dans sa lumière.
  LAMP,
  MOTES,
];

const HORS_TEXTE: readonly AirZone[] = [
  // Jour : la bande d'ombre du tilleul reste dans la marge ; jamais sur une planche sombre.
  { layer: 'leaves', x: SUN_X, y: '0.5rem', w: '30%', h: '11rem', lo: 0, hi: 0.6, period: 7.3, delay: 1.8, mobile: null },
  LAMP,
  MOTES,
];

export function pantheonAirZones(variant: PantheonAirVariant): AirZone[] {
  return [...(variant === 'hors-texte' ? HORS_TEXTE : NOMINAL)];
}
