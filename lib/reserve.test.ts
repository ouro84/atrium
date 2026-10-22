// lib/reserve.test.ts
// Logique pure de la Réserve en chemises (#191).

import { describe, it, expect } from 'vitest';
import {
  buildFolders,
  categoryKeyOf,
  categoryTabs,
  FILTER_ALL,
  FILTER_NONE,
  progressLabel,
  progressOf,
  projectLabel,
  RESERVE_SORTS,
  resolveFilter,
  stageRows,
} from './reserve';
import type { ReserveCard } from '@/types';

function makeCard(id: string, overrides: Partial<ReserveCard> = {}): ReserveCard {
  return {
    id,
    status: 'DECK',
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    image_prompt_base: 'a monster',
    name_base: `Carte ${id}`,
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    quests: [],
    materials: [],
    ...overrides,
  };
}

function quests(done: number, total: number): ReserveCard['quests'] {
  return Array.from({ length: total }, (_, i) => ({
    id: `q${i}`,
    card_id: 'c',
    title: `Quête ${i}`,
    instruction_details: '',
    sequence_order: i + 1,
    is_completed: i < done,
  }));
}

describe('RESERVE_SORTS', () => {
  it('propose trois tris avec leurs libellés', () => {
    expect(RESERVE_SORTS.map(s => s.key)).toEqual(['created_desc', 'created_asc', 'rarity']);
    expect(RESERVE_SORTS.map(s => s.label)).toEqual(['Récent d’abord', 'Ancien d’abord', 'Rareté (SR d’abord)']);
  });
});

describe('categoryTabs', () => {
  it('Toutes d’abord, catégories alphabétiques, Sans catégorie en dernier', () => {
    const cards = [
      makeCard('1', { category: 'Jardinage' }),
      makeCard('2', { category: 'Bricolage' }),
      makeCard('3', { category: null }),
    ];
    const tabs = categoryTabs(cards);
    expect(tabs.map(t => t.key)).toEqual(['all', 'cat:Bricolage', 'cat:Jardinage', 'none']);
    expect(tabs.map(t => t.count)).toEqual([3, 1, 1, 1]);
    expect(tabs[0].label).toBe('Toutes');
    expect(tabs[3].label).toBe('Sans catégorie');
  });

  it('sans carte orpheline, `none` est absent', () => {
    const tabs = categoryTabs([makeCard('1', { category: 'Tech' })]);
    expect(tabs.map(t => t.key)).toEqual(['all', 'cat:Tech']);
  });

  it('une catégorie vide ou blanche compte comme sans catégorie', () => {
    const tabs = categoryTabs([makeCard('1', { category: '   ' }), makeCard('2', { category: '' }), makeCard('3', { category: null })]);
    expect(tabs.map(t => t.key)).toEqual(['all', 'none']);
    expect(tabs[1].count).toBe(3);
  });

  it('une catégorie nommée « Sans catégorie » a une clé distincte de `none`', () => {
    const tabs = categoryTabs([makeCard('1', { category: 'Sans catégorie' }), makeCard('2', { category: null })]);
    expect(tabs.map(t => t.key)).toEqual(['all', 'cat:Sans catégorie', 'none']);
  });

  it('le nom est trimé dans la clé, jamais brut', () => {
    expect(categoryKeyOf({ category: '  Maison ' })).toBe('cat:Maison');
  });
});

describe('resolveFilter', () => {
  it('une clé qui n’existe plus revient sur `all`', () => {
    expect(resolveFilter('cat:Jardinage', [])).toBe(FILTER_ALL);
    expect(resolveFilter('none', [makeCard('1', { category: 'Tech' })])).toBe(FILTER_ALL);
  });

  it('une clé existante est conservée', () => {
    const cards = [makeCard('1', { category: 'Jardinage' }), makeCard('2')];
    expect(resolveFilter('cat:Jardinage', cards)).toBe('cat:Jardinage');
    expect(resolveFilter(FILTER_NONE, cards)).toBe(FILTER_NONE);
    expect(resolveFilter(FILTER_ALL, cards)).toBe(FILTER_ALL);
  });
});

describe('buildFolders', () => {
  const cards = [
    makeCard('t1', { category: 'Tech' }),
    makeCard('j1', { category: 'Jardinage' }),
    makeCard('m1', { category: 'Maison' }),
    makeCard('m2', { category: 'Maison' }),
  ];

  it('de la plus garnie à la moins garnie, égalité par alphabet', () => {
    expect(buildFolders(cards, FILTER_ALL, 'created_desc').map(f => f.label)).toEqual(['Maison', 'Jardinage', 'Tech']);
  });

  it('Sans catégorie toujours dernière, même la plus garnie', () => {
    const withOrphans = [...cards, makeCard('o1'), makeCard('o2'), makeCard('o3')];
    const folders = buildFolders(withOrphans, FILTER_ALL, 'created_desc');
    expect(folders.map(f => f.key)).toEqual(['cat:Maison', 'cat:Jardinage', 'cat:Tech', 'none']);
    expect(folders[3].cards).toHaveLength(3);
  });

  it('le filtre ne garde que la chemise demandée', () => {
    const folders = buildFolders(cards, 'cat:Jardinage', 'created_desc');
    expect(folders.map(f => f.key)).toEqual(['cat:Jardinage']);
  });

  it('tri par rareté dans une chemise : SR, SSR, UR, LR', () => {
    const rar = [
      makeCard('a', { category: 'X', rarity: 'LR' }),
      makeCard('b', { category: 'X', rarity: 'SR' }),
      makeCard('c', { category: 'X', rarity: 'UR' }),
      makeCard('d', { category: 'X', rarity: 'SSR' }),
    ];
    expect(buildFolders(rar, FILTER_ALL, 'rarity')[0].cards.map(c => c.rarity)).toEqual(['SR', 'SSR', 'UR', 'LR']);
  });

  it('created_asc inverse created_desc', () => {
    const dated = [
      makeCard('a', { category: 'X', created_at: '2026-01-01T00:00:00Z' }),
      makeCard('b', { category: 'X', created_at: '2026-03-01T00:00:00Z' }),
      makeCard('c', { category: 'X', created_at: '2026-02-01T00:00:00Z' }),
    ];
    expect(buildFolders(dated, FILTER_ALL, 'created_desc')[0].cards.map(c => c.id)).toEqual(['b', 'c', 'a']);
    expect(buildFolders(dated, FILTER_ALL, 'created_asc')[0].cards.map(c => c.id)).toEqual(['a', 'c', 'b']);
  });

  it('ne mute pas la liste reçue', () => {
    const input = [makeCard('a', { rarity: 'LR' }), makeCard('b', { rarity: 'SR' })];
    buildFolders(input, FILTER_ALL, 'rarity');
    expect(input.map(c => c.id)).toEqual(['a', 'b']);
  });
});

describe('stageRows', () => {
  it('(3, 12) : Base actuel, Nv. 1 à 4, Nv. 2 à 10', () => {
    const rows = stageRows(3, 12);
    expect(rows.map(r => [r.label, r.state, r.hint])).toEqual([
      ['Base', 'current', 'actuel'],
      ['Nv. 1', 'locked', 'à 4'],
      ['Nv. 2', 'locked', 'à 10'],
    ]);
  });

  it('(5, 12) : Base atteint, Nv. 1 actuel', () => {
    const rows = stageRows(5, 12);
    expect(rows.map(r => [r.state, r.hint])).toEqual([
      ['reached', 'atteint'],
      ['current', 'actuel'],
      ['locked', 'à 10'],
    ]);
  });

  it('(0, 0) : Base seul', () => {
    expect(stageRows(0, 0)).toHaveLength(1);
    expect(stageRows(0, 0)[0]).toMatchObject({ stage: 'base', state: 'current' });
  });

  it('un projet de 6 quêtes n’a pas de Nv. 2 (inatteignable)', () => {
    expect(stageRows(0, 6).map(r => r.label)).toEqual(['Base', 'Nv. 1']);
  });
});

describe('progressLabel', () => {
  it.each([
    [0, 0, 'Aucune quête'],
    [1, 4, '1 quête sur 4'],
    [0, 4, '0 quête sur 4'],
    [3, 12, '3 quêtes sur 12'],
  ])('(%i, %i) → %s', (done, total, label) => expect(progressLabel(done, total)).toBe(label));
});

describe('progressOf', () => {
  it('une carte sans quête vaut 0 sur 0, sans division par zéro', () => {
    expect(progressOf(makeCard('a'))).toEqual({ done: 0, total: 0, percent: 0 });
  });

  it('compte les quêtes cochées', () => {
    expect(progressOf(makeCard('a', { quests: quests(1, 4) }))).toEqual({ done: 1, total: 4, percent: 25 });
  });
});

describe('projectLabel', () => {
  it('null pour un titre blanc ou égal au nom', () => {
    expect(projectLabel(makeCard('a', { origin_title: '  ' }))).toBeNull();
    expect(projectLabel(makeCard('a', { origin_title: null }))).toBeNull();
    expect(projectLabel(makeCard('a', { name_base: 'Alpha', origin_title: 'Alpha' }))).toBeNull();
  });

  it('le titre trimé sinon', () => {
    expect(projectLabel(makeCard('a', { origin_title: '  Paver l’allée  ' }))).toBe('Paver l’allée');
  });
});
