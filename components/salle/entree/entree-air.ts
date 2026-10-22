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
// Fermé (/offline) : la lampe baisse, le musée est fermé (contraste de « réouverture avec le
// réseau » sous la lampe, boucle 11).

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
      y: '34%',
      w: '400px',
      h: '350px',
      lo: closed ? 0.08 : 0.12,
      hi: closed ? 0.4 : 0.6,
      period: 6.7,
      delay: 3.35,
      mobile: { x: 'calc(50% - 150px)', y: '200px', w: '300px', h: '262px', hi: 0.3 },
    },
    {
      layer: 'motes',
      x: '30%',
      y: '38%',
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
