// lib/dormancy.test.ts
// RG-22 (issue #160) : carte HAND sans activité depuis 14 jours.
import { describe, it, expect } from 'vitest';
import { DORMANT_AFTER_DAYS, dormantDays, isDormant, dormantDaysById, dormantLabel } from './dormancy';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 9, 13, 12, 0, 0);
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe('dormantDays (RG-22)', () => {
  it('seuil fixe de 14 jours', () => {
    expect(DORMANT_AFTER_DAYS).toBe(14);
  });

  it('13 j 23 h 59 → pas assoupie', () => {
    expect(dormantDays({ status: 'HAND', last_activity_at: ago(14 * DAY - 60_000) }, NOW)).toBeNull();
  });

  it('14 j pile → assoupie depuis 14 j', () => {
    expect(dormantDays({ status: 'HAND', last_activity_at: ago(14 * DAY) }, NOW)).toBe(14);
  });

  it('jours arrondis à l’inférieur : 20 j 23 h → 20', () => {
    expect(dormantDays({ status: 'HAND', last_activity_at: ago(20 * DAY + 23 * 60 * 60 * 1000) }, NOW)).toBe(20);
  });

  it('carte hors HAND (DECK, ARCHIVED) → jamais assoupie', () => {
    expect(dormantDays({ status: 'DECK', last_activity_at: ago(90 * DAY) }, NOW)).toBeNull();
    expect(dormantDays({ status: 'ARCHIVED', last_activity_at: ago(90 * DAY) }, NOW)).toBeNull();
  });

  it('last_activity_at absente, illisible ou future → jamais assoupie', () => {
    expect(dormantDays({ status: 'HAND' }, NOW)).toBeNull();
    expect(dormantDays({ status: 'HAND', last_activity_at: 'pas une date' }, NOW)).toBeNull();
    expect(dormantDays({ status: 'HAND', last_activity_at: new Date(NOW + 30 * DAY).toISOString() }, NOW)).toBeNull();
  });

  it('isDormant suit dormantDays', () => {
    expect(isDormant({ status: 'HAND', last_activity_at: ago(15 * DAY) }, NOW)).toBe(true);
    expect(isDormant({ status: 'HAND', last_activity_at: ago(DAY) }, NOW)).toBe(false);
  });
});

describe('dormantDaysById', () => {
  it('ne garde que les cartes assoupies', () => {
    const cards = [
      { id: 'a', status: 'HAND' as const, last_activity_at: ago(30 * DAY) },
      { id: 'b', status: 'HAND' as const, last_activity_at: ago(2 * DAY) },
    ];
    expect(dormantDaysById(cards, NOW)).toEqual({ a: 30 });
  });
});

describe('dormantLabel', () => {
  it('libellé exact du badge', () => {
    expect(dormantLabel(14)).toBe('Assoupie · 14 j');
  });
});
