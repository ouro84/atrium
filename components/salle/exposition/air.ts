// components/salle/exposition/air.ts
// Air de l'Exposition (#190 ; contrat de la brique commune §6, prototype d/boucle-11 exposition.html).
// Trois zones, TÉLÉPHONE SEULEMENT : chacune porte `desktop: null` (0b : retrait dès 768 px, symétrique de
// `mobile: null` ; `display: none` coupe aussi l'animation). Sur bureau la lumière est celle des
// couronnes des montages (jour : 5 carreaux moins les assoupies, nuit : 3), aucune zone d'air.
// Budget d'idle : téléphone de jour 1 zone + 1 couronne = 2, de nuit 2 zones + 1 couronne = 3.
// Longueurs RELATIVES au conteneur (RoomShell) : `%` ou `min()`/`calc()`, jamais un pixel absolu seul
// (anti-but spec §3). Les zones vivent dans les marges et la bande de mur sous l'en-tête, SOUS le contenu
// (--z-air) : jamais sur un recto ni sur du texte. Valeurs initiales à valider sur capture (spec §9) et par
// la mesure d'idle bloquante (scripts/salles/measure-idle.mjs). Aucune zone `sun` : le soleil du tilleul de
// la boucle 12 n'est pas repris en Exposition. `delay` est POSITIF : Air l'écrit en animation-delay négatif.

import type { AirZone } from '@/lib/salle-air';

export const EXPOSITION_AIR_MOBILE: readonly AirZone[] = [
  // Jour : l'ombre du tilleul de la cour, entrée par la verrière, se balance dans la bande de mur.
  { layer: 'leaves', x: '6%', y: '0%', w: '88%', h: 'min(63vw, 290px)', lo: 0, hi: 0.9, period: 9.7, delay: 2.2, desktop: null },
  // Nuit : la lampe de salle respire au-dessus de la carte courante.
  { layer: 'lamp', x: '8%', y: '-8%', w: '84%', h: 'min(74vw, 310px)', lo: 0.1, hi: 0.36, period: 6.7, delay: 1.4, desktop: null },
  // Nuit : la poussière dérive dans sa lumière.
  { layer: 'motes', x: '22%', y: '1%', w: '56%', h: 'min(37vw, 160px)', lo: 0.1, hi: 0.5, period: 11.3, delay: 6.1, desktop: null },
];
