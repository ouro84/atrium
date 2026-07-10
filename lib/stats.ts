import type { CardRarity } from '@/types';

export type StatCardInput = {
  status: 'HAND' | 'DECK' | 'ARCHIVED';
  rarity: CardRarity;
  hp: number;
  category?: string | null;
};

export interface CategoryStat {
  category: string;
  count: number;
}

export interface CardStats {
  totalCreated: number;
  totalArchived: number;
  byRarity: Record<CardRarity, number>;
  byCategory: CategoryStat[];
  totalHours: number;
}

const UNCATEGORIZED_LABEL = 'Sans catégorie';

export function computeCardStats(cards: StatCardInput[]): CardStats {
  const archived = cards.filter(c => c.status === 'ARCHIVED');

  const byRarity: Record<CardRarity, number> = { SR: 0, SSR: 0, UR: 0, LR: 0 };
  for (const c of archived) byRarity[c.rarity]++;

  const byCategoryMap = new Map<string, number>();
  for (const c of archived) {
    const key = c.category ?? UNCATEGORIZED_LABEL;
    byCategoryMap.set(key, (byCategoryMap.get(key) ?? 0) + 1);
  }
  const byCategory = Array.from(byCategoryMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const totalHours = Math.round((archived.reduce((sum, c) => sum + c.hp, 0) / 10) * 10) / 10;

  return {
    totalCreated: cards.length,
    totalArchived: archived.length,
    byRarity,
    byCategory,
    totalHours,
  };
}
