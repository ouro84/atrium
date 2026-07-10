import { describe, it, expect } from 'vitest';
import { computeCardStats } from './stats';

function card(overrides: Partial<{ status: 'HAND' | 'DECK' | 'ARCHIVED'; rarity: 'SR' | 'SSR' | 'UR' | 'LR'; hp: number; category: string | null }> = {}) {
  return { status: 'ARCHIVED' as const, rarity: 'SR' as const, hp: 40, category: 'Bricolage', ...overrides };
}

describe('computeCardStats', () => {
  it('compte le total de toutes les cartes, quel que soit le statut', () => {
    const stats = computeCardStats([card({ status: 'HAND' }), card({ status: 'DECK' }), card({ status: 'ARCHIVED' })]);
    expect(stats.totalCreated).toBe(3);
  });

  it('compte le total archivé séparément', () => {
    const stats = computeCardStats([card({ status: 'HAND' }), card({ status: 'ARCHIVED' }), card({ status: 'ARCHIVED' })]);
    expect(stats.totalArchived).toBe(2);
  });

  it('répartit par rareté, uniquement sur les cartes archivées', () => {
    const stats = computeCardStats([
      card({ status: 'ARCHIVED', rarity: 'UR' }),
      card({ status: 'ARCHIVED', rarity: 'UR' }),
      card({ status: 'HAND', rarity: 'LR' }), // non archivée, exclue
    ]);
    expect(stats.byRarity).toEqual({ SR: 0, SSR: 0, UR: 2, LR: 0 });
  });

  it('répartit par catégorie, avec bucket "Sans catégorie" pour category=null, trié par count décroissant', () => {
    const stats = computeCardStats([
      card({ category: 'Jardinage' }),
      card({ category: 'Jardinage' }),
      card({ category: null }),
      card({ category: 'Tech' }),
    ]);
    expect(stats.byCategory).toEqual([
      { category: 'Jardinage', count: 2 },
      { category: 'Sans catégorie', count: 1 },
      { category: 'Tech', count: 1 },
    ]);
  });

  it('calcule le temps total investi (somme HP archivées / 10), arrondi à 1 décimale', () => {
    const stats = computeCardStats([
      card({ status: 'ARCHIVED', hp: 45 }),
      card({ status: 'ARCHIVED', hp: 30 }),
      card({ status: 'HAND', hp: 100 }), // exclue
    ]);
    expect(stats.totalHours).toBe(7.5);
  });

  it('retourne des stats à zéro sur une collection vide', () => {
    const stats = computeCardStats([]);
    expect(stats).toEqual({
      totalCreated: 0,
      totalArchived: 0,
      byRarity: { SR: 0, SSR: 0, UR: 0, LR: 0 },
      byCategory: [],
      totalHours: 0,
    });
  });
});
