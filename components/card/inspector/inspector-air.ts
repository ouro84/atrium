// components/card/inspector/inspector-air.ts
// Lumière de la fiche de conservation (#195 ; verdict boucle 11, défauts 4 et 8 ; consigne :
// sur téléphone RETIRER plutôt qu'ajouter). Zones déclarées en longueurs RELATIVES à la boîte
// `.sheetLight` (CardInspector.module.css), jamais à la page. La boîte couvre la colonne de la
// carte ET déborde dans la marge de la fiche (gauche, haut) et dans la gouttière, jusqu'au bord de
// la colonne de texte, jamais au-delà : Air coupe ce qui dépasse (`overflow: hidden`), donc la
// lumière ne passe jamais sous la progression, les onglets, la note, l'action ni les outils, et
// rien ne monte au-dessus du haut de la fiche (l'en-tête est hors de la grille). Le cœur de chaque
// image est derrière la carte (peinte par-dessus) : seul son halo se voit, dans la marge et la
// gouttière, comme la lampe `.s-desk` du prototype.
//   1. `sun` — soleil du tilleul (boucle 12), bureau de jour seulement (`mobile: null` : aucune
//      lumière animée sur téléphone de jour, décision §10.12).
//   2. `lamp` — lampe de la table d'étude, la nuit, bureau et téléphone.
// Taille : l'image de la lampe (lamp.webp) tombe à ~70 % d'opacité au tiers de son rayon et à ~35 %
// aux deux tiers ; la carte en couvre le cœur, donc la lampe est grande (≈ 2,5 fois la boîte) pour que
// la marge et la gouttière tombent vers 0,4 de son rayon : le halo se voit (mesuré sur capture, #195).
// Au plus une couche animée par thème et par largeur. `delay` est POSITIF (Air l'écrit en
// animation-delay négatif) ; périodes premières entre elles. Visée par left/top/width/height
// (variables d'Air), jamais par un translate ou un scale statique. Valeurs à valider par
// scripts/salles/measure-idle.mjs et sur capture (spec §9).

import type { AirZone } from '@/lib/salle-air';

/**
 * Géométrie nominale (px) de la boîte `.sheetLight`, miroir de CardInspector.module.css (marges
 * négatives et colonnes de la grille ; vérifié par inspector-air.test.ts). Hauteur nominale : la
 * carte seule (la colonne de droite peut l'allonger, la lumière s'étire avec elle).
 * - téléphone : marge 14 px + carte 206 px + gouttière 10 px ; marge haute 14 px, écart bas 8 px ;
 * - bureau : marge 28 px + carte 272 px + gouttière 26 px ; marge haute 26 px, écart bas 14 px.
 * Les bords droit et bas s'éteignent sur la gouttière et l'écart bas (masque de la boîte).
 */
export const SHEET_LIGHT_BOX = {
  phone: { width: 230, height: 310, card: { left: 14, right: 220, top: 14, bottom: 302 }, textColumnLeft: 230 },
  desktop: { width: 326, height: 421, card: { left: 28, right: 300, top: 26, bottom: 407 }, textColumnLeft: 326 },
} as const;

export const INSPECTOR_AIR: readonly AirZone[] = [
  {
    layer: 'sun',
    x: '-30%',
    y: '-10%',
    w: '160%',
    h: '120%',
    lo: 0.15,
    hi: 0.9,
    period: 7.3,
    delay: 2.1,
    mobile: null,
  },
  {
    layer: 'lamp',
    x: '-75%',
    y: '-79%',
    w: '250%',
    h: '265%',
    lo: 0.3,
    hi: 0.9,
    period: 8.9,
    delay: 3.7,
    mobile: { x: '-75%', y: '-76%', w: '252%', h: '255%', lo: 0.35, hi: 0.95, period: 7.1, delay: 2.2 },
  },
];
