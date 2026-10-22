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
// Nuit : la lampe de table éclaire le coin droit de la table, et la poussière dérive dans sa lumière.
// Budget d'idle : téléphone de jour 0 couche, de nuit 2 (lampe, poussière) ; bureau de jour 2, de nuit 2.

import type { AirZone } from '@/lib/salle-air';

export const RESERVE_AIR: readonly AirZone[] = [
  // Jour, bureau : soleil du tilleul, premier tirage.
  {
    layer: 'sun',
    x: 'calc(100% - 32.5rem)',
    y: '5rem',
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
    y: '5rem',
    w: '25rem',
    h: '18rem',
    lo: 0,
    hi: 0.9,
    period: 6.7,
    delay: 4.7,
    mobile: null,
  },
  // Nuit : la lampe de table, au-dessus des chemises, loin du bouton Atelier.
  {
    layer: 'lamp',
    x: 'calc(100% - 41rem)',
    y: '5.5rem',
    w: '38.5rem',
    h: '12.5rem',
    lo: 0.42,
    hi: 1,
    period: 6.7,
    delay: 3.35,
    mobile: { x: 'calc(100% - 22rem)', y: '-2rem', w: '22rem', h: '16.8rem', lo: 0.26, hi: 0.62 },
  },
  // Nuit : la poussière dérive dans la lumière de la lampe.
  {
    layer: 'motes',
    x: 'calc(100% - 32.5rem)',
    y: '7rem',
    w: '16.25rem',
    h: '9.375rem',
    lo: 0.4,
    hi: 0.95,
    period: 8.3,
    delay: 4.1,
    mobile: { x: 'calc(100% - 17rem)', y: '0rem' },
  },
];
