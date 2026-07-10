import { describe, it, expect } from 'vitest';
import { REVEAL_MESSAGES, createRevealCycle } from './reveal-messages';

describe('REVEAL_MESSAGES', () => {
  it('contient au moins 25 messages uniques', () => {
    expect(REVEAL_MESSAGES.length).toBeGreaterThanOrEqual(25);
    expect(new Set(REVEAL_MESSAGES).size).toBe(REVEAL_MESSAGES.length);
  });

  it('tous les messages se terminent par "..."', () => {
    for (const m of REVEAL_MESSAGES) {
      expect(m.endsWith('...')).toBe(true);
    }
  });
});

describe('createRevealCycle', () => {
  it('ne répète jamais deux messages consécutifs, sur plusieurs tours complets du pool', () => {
    const next = createRevealCycle();
    let previous: string | null = null;
    for (let i = 0; i < REVEAL_MESSAGES.length * 4; i++) {
      const message = next();
      expect(message).not.toBe(previous);
      previous = message;
    }
  });

  it('chaque tour complet (longueur du pool) contient chaque message exactement une fois', () => {
    const next = createRevealCycle();
    const firstPass = new Set(Array.from({ length: REVEAL_MESSAGES.length }, () => next()));
    expect(firstPass.size).toBe(REVEAL_MESSAGES.length);
  });

  it('est déterministe avec un random injecté (deux cycleurs, même seed → même séquence)', () => {
    const seed = () => 0;
    const a = createRevealCycle(seed);
    const b = createRevealCycle(seed);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).toEqual(seqB);
  });
});
