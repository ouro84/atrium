// lib/hand.test.ts
import { describe, it, expect } from 'vitest';
import { MAX_HAND } from './hand';

describe('MAX_HAND', () => {
  it('RG-01 : l’Exposition contient 5 cartes au maximum', () => {
    expect(MAX_HAND).toBe(5);
  });
});
