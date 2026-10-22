// lib/exposition-carousel.ts
// Arithmétique du carrousel mobile de l'Exposition (#190) : bornes et index depuis le défilement.
// Module PUR, aucun accès au DOM.

/** Borne un index dans [0, count - 1] ; 0 s'il n'y a aucune carte. */
export function clampSlot(index: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(Math.max(Math.trunc(index) || 0, 0), count - 1);
}

/** Index de la carte au plus près d'une position de défilement ; `step` nul : 0. */
export function slotFromScroll(scrollLeft: number, step: number, count: number): number {
  if (step <= 0) return 0;
  return clampSlot(Math.round(scrollLeft / step), count);
}

/** Position de défilement qui amène la carte `index` au centre. */
export function slotScrollLeft(index: number, step: number, count: number): number {
  return clampSlot(index, count) * step;
}

/** Carte voisine, inerte aux deux bouts. */
export function stepSlot(current: number, delta: -1 | 1, count: number): number {
  return clampSlot(current + delta, count);
}
