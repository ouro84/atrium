// Géométrie du plein cintre (issue #215) : unités du viewBox = cqi, la face étant toujours en 5:7
// (100 × 140) ; recto (le dos a `back-geometry.ts`, PR c, même convention). Module pur, sans React.

export const NICHE_VIEW_BOX = '0 0 100 140';
export const NICHE_CENTER = { x: 50, y: 68 } as const;

/** Arrondi à 2 décimales, sans zéro superflu (3.9000000000000004 → 3.9). */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Point de l'arc de rayon r à l'angle deg (0° = droite, sens trigonométrique, y vers le bas). */
export function arcPoint(
  r: number,
  deg: number,
  cx: number = NICHE_CENTER.x,
  cy: number = NICHE_CENTER.y,
): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [round2(cx + r * Math.cos(a)), round2(cy - r * Math.sin(a))];
}

/** Plein cintre centré en x 50 : pilastres jusqu'en bas, arc de rayon r centré en (50, cy). */
export function archPath(
  r: number,
  opts: { cy?: number; bottom?: number; closed?: boolean } = {},
): string {
  const { cy = NICHE_CENTER.y, bottom = 140, closed = false } = opts;
  const left = round2(50 - r);
  const right = round2(50 + r);
  const d = `M${left} ${bottom} L${left} ${cy} A${round2(r)} ${round2(r)} 0 0 1 ${right} ${cy} L${right} ${bottom}`;
  return closed ? `${d} Z` : d;
}

/** `url("data:image/svg+xml,<encodeURIComponent(svg)>")`. */
export function svgDataUrl(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

// Niche ouverte jusqu'au bord bas : pilastres x 6 / 94, arc de rayon 44 centré en (50, 68).
export const NICHE_ARCH = archPath(44);
export const NICHE_FILLET = archPath(46.1);
// Arêtes de la moulure d'argent (de part et d'autre du bourrelet de 1,8).
export const NICHE_EDGE_OUT = archPath(44.95);
export const NICHE_EDGE_IN = archPath(43.05);

// Clef de voûte (trapèze 8 × 7 sur l'axe du cintre) et son losange.
export const NICHE_KEY = 'M46 19.5 L54 19.5 L52.8 26.5 L47.2 26.5 Z';
export const NICHE_KEY_GEM = 'M50 21 L51.3 23 L50 25 L48.7 23 Z';

const R_LINE = 51.6;
const [lx0, ly0] = arcPoint(R_LINE, 152);
const [lx1, ly1] = arcPoint(R_LINE, 98);
const [rx0, ry0] = arcPoint(R_LINE, 82);
const [rx1, ry1] = arcPoint(R_LINE, 28);
// Extrados gravé de la LR : interrompu au droit de la clef.
export const NICHE_EXTRADOS_LR =
  `M${lx0} ${ly0} A${R_LINE} ${R_LINE} 0 0 1 ${lx1} ${ly1} ` +
  `M${rx0} ${ry0} A${R_LINE} ${R_LINE} 0 0 1 ${rx1} ${ry1}`;

// Extrados continu de l'UR (pas de clef : l'arc est entier), resserré (R 49,2, sommet y 18,8)
// pour passer sous l'origine au lieu de la traverser.
const R_UR = 49.2;
const [ux0, uy0] = arcPoint(R_UR, 154);
const [ux1, uy1] = arcPoint(R_UR, 26);
export const NICHE_EXTRADOS_UR = `M${ux0} ${uy0} A${R_UR} ${R_UR} 0 0 1 ${ux1} ${uy1}`;

const HEAD = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 140' preserveAspectRatio='none'>";

// Masques de FORME (pas des textures) : la moulure découpe le calque d'éclat `.nicheLit`.
// Le bourrelet et le filet passent DERRIÈRE la clef : un masque interne retire l'intérieur de la
// clef (sinon l'éclat du bourrelet traversait la clef et coupait le losange en deux).
export const NICHE_MASK_URL_LR = svgDataUrl(
  HEAD +
    `<defs><mask id='k'><rect width='100' height='140' fill='white'/><path d='${NICHE_KEY}' fill='black'/></mask></defs>` +
    `<g fill='none' stroke='currentColor' stroke-linejoin='round'>` +
    `<g mask='url(#k)'><path d='${NICHE_ARCH}' stroke-width='2.1'/><path d='${NICHE_FILLET}' stroke-width='1'/></g>` +
    `<path d='${NICHE_KEY}' stroke-width='0.6'/></g>` +
    `<path d='${NICHE_KEY_GEM}' fill='currentColor'/></svg>`,
);

export const NICHE_MASK_URL_UR = svgDataUrl(
  HEAD +
    `<g fill='none' stroke='currentColor'>` +
    `<path d='${NICHE_ARCH}' stroke-width='1.8'/><path d='${NICHE_FILLET}' stroke-width='0.6'/></g></svg>`,
);

export const KEY_MASK_URL = svgDataUrl(
  HEAD +
    `<path d='${NICHE_KEY}' fill='none' stroke='currentColor' stroke-width='0.9' stroke-linejoin='round'/>` +
    `<path d='${NICHE_KEY_GEM}' fill='currentColor'/></svg>`,
);

/** Dégradé de moulure (lumière haut-gauche) : userSpaceOnUse, stops [offset, index de classe Stop0/1/2]. */
export const NICHE_GRADIENT = {
  x1: 10,
  y1: 10,
  x2: 90,
  y2: 135,
  stops: [
    [0, 0],
    [0.28, 1],
    [0.6, 2],
    [0.82, 1],
    [1, 2],
  ],
} as const satisfies {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stops: readonly (readonly [offset: number, stop: 0 | 1 | 2])[];
};
