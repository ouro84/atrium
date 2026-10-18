// components/card/back-geometry.test.ts
// Géométrie du dos de carte (#215, PR c) : valeurs exactes des chemins, en unités du viewBox 100 × 140.
import { describe, it, expect } from 'vitest';
import { BACK_BEAD, BACK_FILLET, BACK_INTERIOR, BACK_KEY, BACK_RAYS_MASK, backJamb } from './back-geometry';

describe('back-geometry — arche du dos (#215, PR c)', () => {
  it('bourrelet r 42 centré (50, 50), base y 132', () => {
    expect(BACK_BEAD).toBe('M8 132 L8 50 A42 42 0 0 1 92 50 L92 132 Z');
    expect(BACK_INTERIOR).toBe(BACK_BEAD);
  });
  it('filet extérieur r 44, base y 134', () => {
    expect(BACK_FILLET).toBe('M6 134 L6 50 A44 44 0 0 1 94 50 L94 134 Z');
  });
  it('chambranle ouvert jusqu’au pied, coordonnées arrondies au centième', () => {
    expect(backJamb(43.4)).toBe('M6.6 141 L6.6 50 A43.4 43.4 0 0 1 93.4 50 L93.4 141');
    expect(backJamb(45.6)).toBe('M4.4 141 L4.4 50 A45.6 45.6 0 0 1 95.6 50 L95.6 141');
  });
  it('clef de voûte : trapèze 46–54 × 3,6–10,6', () => {
    expect(BACK_KEY).toBe('M46 3.6 L54 3.6 L52.8 10.6 L47.2 10.6 Z');
  });
  it('masque des rais UR : intérieur du cintre + fondu radial central, en %, jamais en cqi', () => {
    expect(BACK_RAYS_MASK).toContain('url("data:image/svg+xml,');
    // Seule la première couche est encodée : `decodeURIComponent` lèverait sur les « % » du dégradé.
    const encoded = BACK_RAYS_MASK.match(/^url\("data:image\/svg\+xml,([^"]*)"\)/)![1];
    expect(decodeURIComponent(encoded)).toContain("d='M8 132 L8 50 A42 42 0 0 1 92 50 L92 132 Z'");
    expect(BACK_RAYS_MASK).toContain('radial-gradient(50% 35.71% at 50% 35.71%, transparent 30%, black 50%)');
    expect(BACK_RAYS_MASK).not.toMatch(/cqi/);
  });
});
