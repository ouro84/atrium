import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { DECORS_PER_TYPE, decorIndexFor, decorUrlFor } from '@/lib/card-decor';

describe('decorIndexFor', () => {
  it('est déterministe', () => {
    const id = randomUUID();
    expect(decorIndexFor(id)).toBe(decorIndexFor(id));
  });

  it('reste dans 1..5 et atteint chaque valeur sur 200 UUID', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const n = decorIndexFor(randomUUID());
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(DECORS_PER_TYPE);
      seen.add(n);
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('decorUrlFor', () => {
  it('pointe sur le décor du type, en minuscules', () => {
    const url = decorUrlFor({ id: randomUUID(), type: 'LIGHTNING' });
    expect(url.startsWith('/decors/lightning-')).toBe(true);
    expect(url.endsWith('.webp')).toBe(true);
  });

  it('est identique pour un même id (même décor aux 3 stades)', () => {
    const id = randomUUID();
    expect(decorUrlFor({ id, type: 'FIRE' })).toBe(decorUrlFor({ id, type: 'FIRE' }));
  });
});
