// components/card/inspector/inspector-air.ts
// Lumière de la fiche de conservation (#195 ; verdict boucle 11, défauts 4 et 8 ; consigne :
// sur téléphone RETIRER plutôt qu'ajouter). Zones déclarées en longueurs RELATIVES à la boîte
// `.sheetLight` de la grille (carte et sa colonne : téléphone = rangées carte + outils sur toute la
// largeur ; bureau = rangées carte, note, action et outils), jamais à la page ; la boîte coupe ce qui
// dépasse (`overflow: hidden` de Air), donc rien ne monte au-dessus du haut de la fiche. Posées
// SOUS le contenu (contexte isolé de `.sheet`, --z-air) : la carte et le texte sont peints
// par-dessus. Aucune zone dans l'en-tête : « ⋯ » et « × » ne sont jamais devant une lumière.
//   1. `sun` — soleil du tilleul (boucle 12) derrière la colonne de la carte, bureau de jour
//      seulement (`mobile: null` : aucune lumière animée sur téléphone de jour, décision §10.12).
//   2. `lamp` — lampe de la table d'étude derrière la carte, la nuit, bureau et téléphone ; sur
//      téléphone, cadrée sur la colonne de la carte (elle s'arrête avant « Retourner / Agrandir »).
// Au plus une couche animée par thème et par largeur. `delay` est POSITIF (Air l'écrit en
// animation-delay négatif) ; périodes premières entre elles. Valeurs de départ, à valider par
// scripts/salles/measure-idle.mjs et sur capture (spec §9).

import type { AirZone } from '@/lib/salle-air';

export const INSPECTOR_AIR: readonly AirZone[] = [
  {
    layer: 'sun',
    x: '-8%',
    y: '18%',
    w: '62%',
    h: '90%',
    lo: 0.12,
    hi: 0.85,
    period: 7.3,
    delay: 2.1,
    mobile: null,
  },
  {
    layer: 'lamp',
    x: '-10%',
    y: '-6%',
    w: '58%',
    h: '96%',
    lo: 0.15,
    hi: 0.6,
    period: 8.9,
    delay: 3.7,
    mobile: { x: '-14%', y: '-8%', w: '72%', h: '116%', lo: 0.2, hi: 0.8, period: 7.1, delay: 2.2 },
  },
];
