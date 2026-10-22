// lib/exposition-carousel.test.ts
// Arithmétique du carrousel mobile de l'Exposition (#190) : bornes, index depuis le défilement.
import { describe, it, expect } from 'vitest';
import { clampSlot, slotFromScroll, slotScrollLeft, stepSlot } from './exposition-carousel';

describe('clampSlot', () => {
  it('borne dans [0, count - 1]', () => {
    expect(clampSlot(5, 3)).toBe(2);
    expect(clampSlot(-1, 3)).toBe(0);
    expect(clampSlot(1, 3)).toBe(1);
  });
  it('aucune carte : 0', () => expect(clampSlot(0, 0)).toBe(0));
});

describe('slotFromScroll', () => {
  it('arrondit au plus proche', () => {
    expect(slotFromScroll(300, 150, 5)).toBe(2);
    expect(slotFromScroll(200, 150, 5)).toBe(1);
  });
  it('pas nul : 0 (pas de division par zéro)', () => expect(slotFromScroll(10, 0, 5)).toBe(0));
  it('borné à count - 1', () => expect(slotFromScroll(9999, 150, 5)).toBe(4));
});

describe('slotScrollLeft', () => {
  it('index × pas', () => expect(slotScrollLeft(2, 150, 5)).toBe(300));
  it('borné à count - 1', () => expect(slotScrollLeft(9, 150, 5)).toBe(600));
});

describe('stepSlot', () => {
  it('inerte aux deux bouts', () => {
    expect(stepSlot(0, -1, 5)).toBe(0);
    expect(stepSlot(4, 1, 5)).toBe(4);
  });
  it('avance et recule', () => {
    expect(stepSlot(2, 1, 5)).toBe(3);
    expect(stepSlot(2, -1, 5)).toBe(1);
  });
});
