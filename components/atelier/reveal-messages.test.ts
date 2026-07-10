import { describe, it, expect } from 'vitest';
import { REVEAL_MESSAGES, pickRevealSteps } from './reveal-messages';

describe('REVEAL_MESSAGES', () => {
  it('contient au moins 15 messages uniques', () => {
    expect(REVEAL_MESSAGES.length).toBeGreaterThanOrEqual(15);
    expect(new Set(REVEAL_MESSAGES).size).toBe(REVEAL_MESSAGES.length);
  });
});

describe('pickRevealSteps', () => {
  it('retourne le nombre de messages demandé', () => {
    expect(pickRevealSteps(5).length).toBe(5);
    expect(pickRevealSteps(4).length).toBe(4);
  });

  it('ne retourne jamais deux fois le même message', () => {
    const picked = pickRevealSteps(5);
    expect(new Set(picked).size).toBe(picked.length);
  });

  it('est déterministe avec un random injecté (idx=0 à chaque tirage)', () => {
    const picked = pickRevealSteps(3, () => 0);
    expect(picked).toEqual(REVEAL_MESSAGES.slice(0, 3));
  });

  it('ne dépasse jamais la taille du pool', () => {
    expect(pickRevealSteps(999).length).toBe(REVEAL_MESSAGES.length);
  });
});
