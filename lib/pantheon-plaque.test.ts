// lib/pantheon-plaque.test.ts
// Logique pure de la plaque du Panthéon (#193) : durée, date, numéro de catalogue, papier.
import { describe, it, expect } from 'vitest';
import {
  PLAQUE_RARITY_LABELS,
  projectDurationDays,
  formatDuration,
  formatAchievedDate,
  achievedYear,
  archivedSortKey,
  catalogueNumbers,
  isHorsTexte,
  sheetIndex,
  plateVariant,
  reachedStages,
} from './pantheon-plaque';

describe('PLAQUE_RARITY_LABELS', () => {
  it('libellés singuliers, jamais ceux des sections', () => {
    expect(PLAQUE_RARITY_LABELS).toEqual({
      SR: 'Super rare',
      SSR: 'Super rare spéciale',
      UR: 'Ultra rare',
      LR: 'Légendaire',
    });
  });
});

describe('projectDurationDays', () => {
  it('jours entiers entre création et archivage', () => {
    expect(projectDurationDays('2026-08-03T10:00:00Z', '2026-09-14T10:00:00Z')).toBe(42);
  });
  it('même instant et moins de 24 h : 0', () => {
    expect(projectDurationDays('2026-08-03T10:00:00Z', '2026-08-03T10:00:00Z')).toBe(0);
    expect(projectDurationDays('2026-08-03T10:00:00Z', '2026-08-04T09:00:00Z')).toBe(0);
  });
  it('47 h : 1 jour', () => {
    expect(projectDurationDays('2026-08-03T10:00:00Z', '2026-08-05T09:00:00Z')).toBe(1);
  });
  it('une date absente : null', () => {
    expect(projectDurationDays(undefined, '2026-09-14T10:00:00Z')).toBeNull();
    expect(projectDurationDays(null, '2026-09-14T10:00:00Z')).toBeNull();
    expect(projectDurationDays('2026-08-03T10:00:00Z', null)).toBeNull();
    expect(projectDurationDays('2026-08-03T10:00:00Z', undefined)).toBeNull();
  });
  it('archivage avant la création : null, jamais négatif', () => {
    expect(projectDurationDays('2026-09-14T10:00:00Z', '2026-08-03T10:00:00Z')).toBeNull();
  });
  it('chaîne illisible : null', () => {
    expect(projectDurationDays('pas une date', 'pas une date')).toBeNull();
    expect(projectDurationDays('2026-08-03T10:00:00Z', 'pas une date')).toBeNull();
  });
});

describe('formatDuration', () => {
  it('formats', () => {
    expect(formatDuration(null)).toBeNull();
    expect(formatDuration(0)).toBe('moins d’un jour');
    expect(formatDuration(1)).toBe('1 jour');
    expect(formatDuration(2)).toBe('2 jours');
    expect(formatDuration(42)).toBe('42 jours');
  });
});

describe('formatAchievedDate', () => {
  it('jour, mois court, année', () => {
    expect(formatAchievedDate('2026-09-14T10:00:00Z')).toMatch(/^14 sept\.? 2026$/);
  });
  it('absente ou illisible : null', () => {
    expect(formatAchievedDate(null)).toBeNull();
    expect(formatAchievedDate(undefined)).toBeNull();
    expect(formatAchievedDate('x')).toBeNull();
  });
  it('fuseau Europe/Paris : 23 h 30 UTC le 31 décembre est le 1er janvier', () => {
    expect(formatAchievedDate('2026-12-31T23:30:00Z')).toMatch(/^1(er)? janv\.? 2027$/);
  });
});

describe('achievedYear', () => {
  it('année', () => {
    expect(achievedYear('2026-09-14T10:00:00Z')).toBe('2026');
  });
  it('absente ou illisible : null', () => {
    expect(achievedYear(null)).toBeNull();
    expect(achievedYear(undefined)).toBeNull();
    expect(achievedYear('x')).toBeNull();
  });
});

describe('archivedSortKey', () => {
  it('archived_at, sinon created_at, sinon chaîne vide', () => {
    expect(archivedSortKey({ archived_at: 'A', created_at: 'C' })).toBe('A');
    expect(archivedSortKey({ archived_at: null, created_at: 'C' })).toBe('C');
    expect(archivedSortKey({ archived_at: undefined, created_at: undefined })).toBe('');
  });
});

describe('catalogueNumbers', () => {
  it('1 = la plus ancienne', () => {
    const nos = catalogueNumbers([
      { id: 'b', archived_at: '2026-09-01T00:00:00Z' },
      { id: 'a', archived_at: '2026-08-01T00:00:00Z' },
      { id: 'c', archived_at: '2026-10-01T00:00:00Z' },
    ]);
    expect(nos).toEqual({ a: 1, b: 2, c: 3 });
  });
  it('repli sur created_at sans archived_at', () => {
    const nos = catalogueNumbers([
      { id: 'a', archived_at: '2026-09-01T00:00:00Z' },
      { id: 'b', archived_at: null, created_at: '2026-01-01T00:00:00Z' },
    ]);
    expect(nos).toEqual({ b: 1, a: 2 });
  });
  it('égalité de clé départagée par id', () => {
    const nos = catalogueNumbers([
      { id: 'z', archived_at: '2026-09-01T00:00:00Z' },
      { id: 'a', archived_at: '2026-09-01T00:00:00Z' },
    ]);
    expect(nos).toEqual({ a: 1, z: 2 });
  });
  it('indépendant de l’ordre d’entrée', () => {
    const cards = [
      { id: 'a', archived_at: '2026-08-01T00:00:00Z' },
      { id: 'b', archived_at: '2026-09-01T00:00:00Z' },
      { id: 'c', archived_at: '2026-10-01T00:00:00Z' },
    ];
    expect(catalogueNumbers([...cards].reverse())).toEqual(catalogueNumbers(cards));
  });
  it('collection vide : {}', () => {
    expect(catalogueNumbers([])).toEqual({});
  });
});

describe('isHorsTexte', () => {
  it('UR et LR seulement', () => {
    expect(isHorsTexte('UR')).toBe(true);
    expect(isHorsTexte('LR')).toBe(true);
    expect(isHorsTexte('SR')).toBe(false);
    expect(isHorsTexte('SSR')).toBe(false);
  });
});

describe('sheetIndex / plateVariant', () => {
  const ids = Array.from({ length: 200 }, (_, i) => `card-${i}`);
  it('sheetIndex : stable, 1..4, les quatre valeurs atteintes', () => {
    expect(sheetIndex('x')).toBe(sheetIndex('x'));
    const seen = new Set(ids.map(sheetIndex));
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
  });
  it('plateVariant : stable, 1..2, les deux valeurs atteintes', () => {
    expect(plateVariant('x')).toBe(plateVariant('x'));
    const seen = new Set(ids.map(plateVariant));
    expect([...seen].sort()).toEqual([1, 2]);
  });
});

describe('reachedStages', () => {
  it('0 et 3 quêtes : base seule', () => {
    expect(reachedStages(0)).toEqual(['base']);
    expect(reachedStages(3)).toEqual(['base']);
  });
  it('4 à 9 : base et nv1', () => {
    expect(reachedStages(4)).toEqual(['base', 'nv1']);
    expect(reachedStages(9)).toEqual(['base', 'nv1']);
  });
  it('10 et plus : les trois', () => {
    expect(reachedStages(10)).toEqual(['base', 'nv1', 'nv2']);
    expect(reachedStages(15)).toEqual(['base', 'nv1', 'nv2']);
  });
});
