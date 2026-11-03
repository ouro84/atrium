import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DECOR_FILES, decorIndexFor, decorUrlFor } from '@/lib/card-decor';
import type { CardType } from '@/types';

const TYPES = Object.keys(DECOR_FILES) as CardType[];
const DECORS_DIR = join(process.cwd(), 'public', 'decors');

describe('decorIndexFor', () => {
  it('est déterministe', () => {
    const id = randomUUID();
    expect(decorIndexFor({ id, type: 'FIRE' })).toBe(decorIndexFor({ id, type: 'FIRE' }));
  });

  it('valeurs figées : le hash ne change jamais entre deux versions', () => {
    expect(decorUrlFor({ id: 'lab-fire-SR', type: 'FIRE' })).toBe('/decors/fire-11.webp');
    expect(decorUrlFor({ id: 'lab-lightning-UR', type: 'LIGHTNING' })).toBe('/decors/lightning-5.webp');
  });

  it.each(TYPES)('%s : reste dans DECOR_FILES et atteint chaque fichier sur 600 UUID', type => {
    const seen = new Set<number>();
    for (let i = 0; i < 600; i++) {
      const n = decorIndexFor({ id: randomUUID(), type });
      expect(DECOR_FILES[type]).toContain(n);
      seen.add(n);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([...DECOR_FILES[type]].sort((a, b) => a - b));
  });
});

describe('DECOR_FILES (#243)', () => {
  it('10 décors pour Foudre, 8 pour les autres types, sans doublon', () => {
    for (const type of TYPES) {
      expect(new Set(DECOR_FILES[type]).size).toBe(DECOR_FILES[type].length);
      expect(DECOR_FILES[type]).toHaveLength(type === 'LIGHTNING' ? 10 : 8);
    }
  });

  it('chaque fichier listé existe dans public/decors', () => {
    for (const type of TYPES) {
      for (const n of DECOR_FILES[type]) {
        expect(existsSync(join(DECORS_DIR, `${type.toLowerCase()}-${n}.webp`)), `${type}-${n}`).toBe(true);
      }
    }
  });

  it('aucun fichier orphelin dans public/decors', () => {
    const listed = new Set(TYPES.flatMap(type => DECOR_FILES[type].map(n => `${type.toLowerCase()}-${n}.webp`)));
    const orphans = readdirSync(DECORS_DIR).filter(f => !listed.has(f));
    expect(orphans).toEqual([]);
  });
});

describe('decorUrlFor', () => {
  it('pointe sur le décor du type, en minuscules', () => {
    const url = decorUrlFor({ id: randomUUID(), type: 'LIGHTNING' });
    expect(url).toMatch(/^\/decors\/lightning-\d+\.webp$/);
  });

  it('est identique pour un même id (même décor aux 3 stades)', () => {
    const id = randomUUID();
    expect(decorUrlFor({ id, type: 'FIRE' })).toBe(decorUrlFor({ id, type: 'FIRE' }));
  });
});
