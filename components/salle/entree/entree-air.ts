// components/salle/entree/entree-air.ts
// Zones d'air de l'Entrée (Cabinet des feuilles, PR 4, issue #197 ; prototype d/boucle-11
// entree.html, boucles 10 et 11). Trois zones dans les marges du mur, côté vestibule, jamais sur la
// colonne du billet ni sur le tiers bas du téléphone : le feuillage du tilleul (jour), la lampe du
// vestibule et sa poussière (nuit). Avec la couronne de la feuille accrochée (une couche, hors
// Air, voir HungSheet), le budget est de 3 couches animées sur téléphone (feuillage ou lampe, +
// couronne ; la poussière est retirée) et 4 sur bureau (limite : 6).
// Positions en % du conteneur RoomShell, tailles en px à l'aspect de l'image (pas de position
// absolue par largeur d'écran comme dans le prototype). Les numéros restent à valider par la
// mesure d'idle (scripts/salles/measure-idle.mjs) et les captures jour/nuit (spec §9).
// Fermé (/offline) : la lampe baisse sur bureau, le musée est fermé (boucle 11).
// AUCUNE zone sous un texte posé sur le mur (logo, ATRIUM, devise, horaires) : la nuit, la lampe et
// sa poussière tombent d'en haut sur le mur AU-DESSUS du vestibule (bureau : boîte centrée sur le
// haut de la porte, Air coupe sa moitié haute, et jamais plus bas que 545 px au-dessus du milieu de la
// porte, de sorte que le bas de course reste au-dessus du logo, posé à 50 % − 155 px). Téléphone : la lampe éclaire la feuille accrochée et s'arrête
// au-dessus du logo (262 px). Dimensions à l'aspect de lamp.webp (512 × 448) : jamais étirée.

import type { AirZone } from '@/lib/salle-air';

export function entreeAir(closed: boolean): AirZone[] {
  return [
    {
      layer: 'leaves',
      x: '20%',
      y: '-1%',
      w: '400px',
      h: '288px',
      lo: 0.05,
      hi: 0.55,
      period: 7.1,
      delay: 1.8,
      mobile: { x: 'calc(50% - 150px)', y: '0px', w: '300px', h: '216px' },
    },
    {
      layer: 'lamp',
      x: '26%',
      y: 'min(-175px, calc(50% - 545px))',
      w: '400px',
      h: '350px',
      lo: closed ? 0.04 : 0.06,
      hi: closed ? 0.44 : 0.66,
      period: 6.7,
      delay: 3.35,
      mobile: { x: 'calc(50% - 150px)', y: '0px', w: '300px', h: '236px', lo: 0.08, hi: 0.4 },
    },
    {
      layer: 'motes',
      x: '30%',
      y: 'min(0px, calc(50% - 440px))',
      w: '300px',
      h: '200px',
      lo: 0.4,
      hi: 0.95,
      period: 8.3,
      delay: 4.1,
      mobile: null,
    },
  ];
}
