// components/salle/reserve/reserve-air.ts
// Air de la Réserve (#191 ; contrat de la brique commune §6, prototype d/boucle-11 reserve.html + gain de la
// boucle 12 pour le soleil du tilleul). Longueurs RELATIVES au conteneur (RoomShell), en `rem` ou `calc()`
// ancré sur le bord droit : jamais un pixel absolu par page ou par largeur (anti-but spec §3). Les zones
// vivent dans la bande de mur à droite de l'en-tête, SOUS le contenu (--z-air) ; aucune sur un recto, un
// onglet ou le surtitre. Valeurs de départ à valider sur captures (spec §9) et par measure-idle.mjs.
// `delay` est POSITIF : Air l'écrit en animation-delay négatif.
//
// Jour, bureau : le soleil du tilleul (boucle 12) = deux tirages de la même fenêtre de lumière, dans la même
// boîte, qui se relaient en opacité (la brise déplace les feuilles dans le soleil) ; ce sont les deux zones
// `sun` (Air alterne soleil-tilleul.webp puis soleil-tilleul-2.webp). TÉLÉPHONE DE JOUR : aucune zone
// (`mobile: null`, spec §8.3 : l'ombre passait derrière le titre ; on RETIRE, on n'ajoute pas de mouvement).
// Nuit : la lampe tombe de la corniche sur le mur à droite de l'en-tête, et la poussière dérive dans sa lumière.
// Placement : coordonnées du prototype converties au RoomShell (le prototype compte la barre du haut de 64 px dans
// ses `y` de bureau, l'application non) ; l'intro de RoomHead est plafonnée à 52ch comme dans le prototype, de sorte
// que le texte s'arrête avant la zone (dès ≈ 1320 px de salle) ; sur téléphone les zones restent dans le coin haut
// droit, à droite du h1 et du surtitre (x ≥ 11rem) et au-dessus de l'intro.
// Budget d'idle : téléphone de jour 0 couche, de nuit 2 (lampe, poussière) ; bureau de jour 2, de nuit 2.

import type { AirZone } from '@/lib/salle-air';

export const RESERVE_AIR: readonly AirZone[] = [
  // Jour, bureau : soleil du tilleul, premier tirage.
  {
    layer: 'sun',
    x: 'calc(100% - 32.5rem)',
    y: '0.875rem',
    w: '25rem',
    h: '18rem',
    lo: 0.05,
    hi: 0.95,
    period: 7.3,
    delay: 1.8,
    mobile: null,
  },
  // Jour, bureau : relais (même boîte, tirage 2, déphasé).
  {
    layer: 'sun',
    x: 'calc(100% - 32.5rem)',
    y: '0.875rem',
    w: '25rem',
    h: '18rem',
    lo: 0,
    hi: 0.9,
    period: 6.7,
    delay: 4.7,
    mobile: null,
  },
  // Nuit : la lampe tombe de la corniche sur le mur libre à droite de l'en-tête. Boîte à l'aspect de
  // lamp.webp (512 × 448, jamais étirée : étirée en 520 × 200 elle se lisait en ovale flottant à bord net,
  // défaut 10 du verdict boucle 11) et CENTRÉE sur le haut du RoomShell : Air coupe la moitié haute, il reste
  // une nappe qui descend de la barre du haut, sans contour fermé. `x` vaut au moins 47rem : jamais sous l'intro.
  {
    layer: 'lamp',
    x: 'max(calc(100% - 31rem), 47rem)',
    y: '-12.25rem',
    w: '28rem',
    h: '24.5rem',
    lo: 0.12,
    hi: 0.72,
    period: 6.7,
    delay: 3.35,
    mobile: { x: 'max(11rem, calc(100% - 12rem))', y: '-2.5rem', w: '12rem', h: '8rem', lo: 0.26, hi: 0.62 },
  },
  // Nuit : la poussière dérive dans la lumière de la lampe.
  {
    layer: 'motes',
    x: 'max(calc(100% - 25.125rem), 52.875rem)',
    y: '2rem',
    w: '16.25rem',
    h: '9.375rem',
    lo: 0.4,
    hi: 0.95,
    period: 8.3,
    delay: 4.1,
    mobile: { x: 'max(11rem, calc(100% - 9rem))', y: '0rem', w: '9rem', h: '5rem' },
  },
];
