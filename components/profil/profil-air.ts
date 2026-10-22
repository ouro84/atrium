// components/profil/profil-air.ts
// Zone d'air du Profil (#196, Cabinet des feuilles, PR 5). Longueurs relatives au conteneur
// RoomShell et ancrées sur le centre du carnet (1080 px au plus), jamais sur la largeur de la page.
// Toutes dans les marges ou derrière le bord du carnet : l'air est sous le contenu, le carnet opaque
// cache ce qui le recouvre. Jour : deux soleils du tilleul sur bureau, AUCUNE zone sur téléphone
// (spec §8 choix 3 : on retire, on n'ajoute pas de mouvement). Nuit : la lampe et la poussière.
// `delay` est positif : lib/salle-air.ts le rend en `animation-delay` négatif.
import type { AirZone } from '@/components/salle/Air';

export const PROFIL_AIR: AirZone[] = [
  { layer: 'sun', x: 'calc(50% + 400px)', y: '160px', w: '560px', h: '420px', lo: 0.02, hi: 1, period: 9, mobile: null },
  {
    layer: 'sun',
    x: 'calc(50% - 960px)',
    y: '140px',
    w: '420px',
    h: '420px',
    lo: 0.02,
    hi: 1,
    period: 11,
    delay: 4,
    mobile: null,
  },
  {
    layer: 'lamp',
    x: 'calc(50% + 330px)',
    y: '40px',
    w: '560px',
    h: '600px',
    lo: 0.07,
    hi: 0.72,
    period: 9,
    mobile: { x: 'calc(50% - 150px)', y: '-110px', w: '300px', h: '300px', lo: 0.28, hi: 0.66 },
  },
  {
    layer: 'motes',
    x: 'calc(50% + 480px)',
    y: '160px',
    w: '340px',
    h: '230px',
    lo: 0.4,
    hi: 0.95,
    period: 9.3,
    mobile: { x: 'calc(50% - 110px)', y: '20px', w: '220px', h: '150px' },
  },
];
