// Placement déterministe du grain des salles (Cabinet des feuilles, PR 0a ; contrat §6 de
// docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md).
// À partir d'un identifiant (id de carte, nom de salle, 'wall'…) et d'une matière, tire la variante
// de texture, le décalage, la taille, la rotation et le facteur d'opacité, pour que deux surfaces
// voisines n'affichent jamais la même portion du même grain.
// Module PUR : aucun import serveur ni React, utilisable côté client comme côté serveur.
//
// Le hash (`fnv1a(`${kind}:${id}`)` puis `mulberry32`) et l'ORDRE des tirages ne doivent jamais
// changer de valeur d'une version à l'autre : sinon tous les grains de toutes les salles bougent.

import { fnv1a, mulberry32 } from './texture-placement';

export type GrainKind = 'paper' | 'cloth' | 'plaster' | 'badigeon';

/** Nombre de variantes de chaque matière (`public/salles/tex/<kind>-<n>.webp`, n à partir de 1). */
export const GRAIN_VARIANTS: Record<GrainKind, number> = { paper: 6, cloth: 5, plaster: 5, badigeon: 5 };

export interface GrainPlacement {
  kind: GrainKind;
  /** Variante de texture, de 1 à GRAIN_VARIANTS[kind]. */
  variant: number;
  /** Chemin public absolu de la texture. */
  src: string;
  /** Décalage horizontal en px entiers, dans [0, size]. */
  x: number;
  /** Décalage vertical en px entiers, dans [0, size]. */
  y: number;
  /** Côté de la tuile en px entiers. */
  size: number;
  /** Rotation en degrés entiers, dans [0, 360). */
  rotate: number;
  /** Facteur appliqué à la variable d'opacité de la matière, dans [0,8, 1,15], arrondi au centième. */
  opacity: number;
}

/** Taille de tuile : minimum et amplitude, en px (valeurs du prototype, `common.js:232-234`). */
const SIZE: Record<GrainKind, readonly [min: number, amp: number]> = {
  paper: [200, 190],
  cloth: [200, 190],
  plaster: [520, 360],
  badigeon: [760, 520],
};

/** Variable d'opacité de chaque matière (`app/globals.css`, surchargée en nuit). */
const OPACITY_VAR: Record<GrainKind, string> = {
  paper: '--mat-grain-opacity',
  cloth: '--mat-cloth-opacity',
  plaster: '--mat-plaster-opacity',
  badigeon: '--mat-badigeon-opacity',
};

export function grainPlacement(id: string, kind: GrainKind): GrainPlacement {
  const r = mulberry32(fnv1a(`${kind}:${id}`));
  // Ordre des tirages fixé : variante, taille, x, y, rotation, opacité.
  const variant = 1 + Math.floor(r() * GRAIN_VARIANTS[kind]);
  const [min, amp] = SIZE[kind];
  const size = Math.round(min + r() * amp);
  const x = Math.round(r() * size);
  const y = Math.round(r() * size);
  const rotate = Math.floor(r() * 360);
  const opacity = Math.round((0.8 + r() * 0.35) * 100) / 100;
  return { kind, variant, src: `/salles/tex/${kind}-${variant}.webp`, x, y, size, rotate, opacity };
}

/** Variables CSS lues par `components/salle/Grain.module.css`. */
export function grainStyle(id: string, kind: GrainKind): Record<string, string> {
  const p = grainPlacement(id, kind);
  return {
    '--g-img': `url("${p.src}")`,
    '--g-x': `${p.x}px`,
    '--g-y': `${p.y}px`,
    '--g-size': `${p.size}px`,
    '--g-rot': `${p.rotate}deg`,
    '--g-op': `calc(var(${OPACITY_VAR[kind]}) * ${p.opacity})`,
  };
}
