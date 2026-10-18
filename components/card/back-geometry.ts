// components/card/back-geometry.ts
// Géométrie du dos de carte (#215, PR c) : chemins SVG purs, en unités du viewBox
// 100 × 140 (1 unité = 1cqi, la plaque est toujours en 5:7). Le centre du cintre est
// à y 50 (contre 68 au recto : module distinct, duplication assumée). Toute coordonnée
// calculée passe par un arrondi au centième : `50 - 43.4` vaut `6.600000000000001` en JS.

const round2 = (v: number): number => Math.round(v * 100) / 100;

/** Centre du cintre (naissance de l'arc). */
export const BACK_CY = 50;

/** Arche fermée par une base droite (stèle). */
export function backArch(r: number, base: number): string {
  const left = round2(50 - r);
  const right = round2(50 + r);
  return `M${left} ${base} L${left} ${BACK_CY} A${r} ${r} 0 0 1 ${right} ${BACK_CY} L${right} ${base} Z`;
}

/** Chambranle ouvert jusqu'au pied (porte). */
export function backJamb(r: number): string {
  const left = round2(50 - r);
  const right = round2(50 + r);
  return `M${left} 141 L${left} ${BACK_CY} A${r} ${r} 0 0 1 ${right} ${BACK_CY} L${right} 141`;
}

export const BACK_BEAD = backArch(42, 132);
export const BACK_FILLET = backArch(44, 134);
/** Creux de la niche : tout l'intérieur du cintre. */
export const BACK_INTERIOR = BACK_BEAD;
/** Cadre extérieur de l'anneau evenodd du creux (ombre et lumière). */
export const BACK_SHADE_FRAME = 'M-10 -10 H110 V150 H-10 Z';

export const BACK_JAMB_BAND_R = 44.5;
export const BACK_JAMB_GROOVES_R = [43.4, 45.6] as const;

export const BACK_KEY = 'M46 3.6 L54 3.6 L52.8 10.6 L47.2 10.6 Z';
export const BACK_KEY_GEM = 'M50 5.1 L51.3 7.1 L50 9.1 L48.7 7.1 Z';
/** Arête haute de la clef (éclat statique). */
export const BACK_KEY_LIT = 'M46.6 4.2 L53.2 4.2';

// Masque des rais UR : intérieur du cintre (couche 1) + fondu radial central (couche 2,
// en % de l'élément, jamais en cqi). « white » / « black » sont des valeurs d'alpha de
// masque dans une chaîne TS, pas des couleurs du CSS module (même précédent que les
// masques data-URI du recto).
const RAYS_SVG =
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 140' preserveAspectRatio='none'>` +
  `<path d='${BACK_INTERIOR}' fill='white'/></svg>`;

export const BACK_RAYS_MASK =
  `url("data:image/svg+xml,${encodeURIComponent(RAYS_SVG)}"), ` +
  'radial-gradient(50% 35.71% at 50% 35.71%, transparent 30%, black 50%)';
