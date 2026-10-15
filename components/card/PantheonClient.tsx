// components/card/PantheonClient.tsx
'use client';

import { useMemo, useState } from 'react';
import { CardBase } from '@/components/card/CardBase';
import { CardInspector } from '@/components/card/CardInspector';
import { getStage } from '@/lib/card-evolution';
import { VALID_RARITIES } from '@/lib/rarity';
import type { CardStats } from '@/lib/stats';
import type { Card, CardRarity, Quest, Material } from '@/types';
import styles from './PantheonClient.module.css';

type CardFull = Card & { quests: Quest[]; materials: Material[] };
type SortKey = 'archived_desc' | 'archived_asc' | 'rarity' | 'category';

const ALL_CATEGORIES = '__all__';
const UNCATEGORIZED = '__none__';

export const RARITY_SECTION_ORDER: CardRarity[] = ['LR', 'UR', 'SSR', 'SR'];

export const RARITY_SECTION_LABELS: Record<CardRarity, string> = {
  LR: 'Légendaires (LR)',
  UR: 'Ultra Rares (UR)',
  SSR: 'Super Rares Spéciales (SSR)',
  SR: 'Super Rares (SR)',
};

export function groupByRarity(cards: CardFull[]): { rarity: CardRarity; cards: CardFull[] }[] {
  return RARITY_SECTION_ORDER
    .map(rarity => ({ rarity, cards: cards.filter(c => c.rarity === rarity) }))
    .filter(group => group.cards.length > 0);
}

function archivedKey(card: Card): string {
  return card.archived_at ?? card.created_at ?? '';
}

function sortCards(cards: CardFull[], sortKey: SortKey): CardFull[] {
  const sorted = [...cards];
  sorted.sort((a, b) => {
    switch (sortKey) {
      case 'archived_asc':
        return archivedKey(a).localeCompare(archivedKey(b));
      case 'archived_desc':
        return archivedKey(b).localeCompare(archivedKey(a));
      case 'rarity':
        return VALID_RARITIES.indexOf(a.rarity) - VALID_RARITIES.indexOf(b.rarity);
      case 'category':
        return (a.category ?? '').localeCompare(b.category ?? '');
    }
  });
  return sorted;
}


export function PantheonClient({
  initialCards,
  stats,
  photoCountById = {},
}: {
  initialCards: CardFull[];
  stats: CardStats;
  photoCountById?: Record<string, number>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('archived_desc');
  const [filterCategory, setFilterCategory] = useState(ALL_CATEGORIES);
  const selected = initialCards.find(c => c.id === selectedId) ?? null;

  const categories = useMemo(
    () =>
      Array.from(new Set(initialCards.map(c => c.category).filter((c): c is string => !!c))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [initialCards]
  );

  const filteredCards = useMemo(
    () =>
      initialCards.filter(c => {
        if (filterCategory === ALL_CATEGORIES) return true;
        if (filterCategory === UNCATEGORIZED) return !c.category;
        return c.category === filterCategory;
      }),
    [initialCards, filterCategory]
  );

  const displayCards = useMemo(() => sortCards(filteredCards, sortKey), [filteredCards, sortKey]);
  const raritySections = useMemo(
    () => (sortKey === 'rarity' ? groupByRarity(filteredCards) : []),
    [filteredCards, sortKey]
  );

  function renderCard(card: CardFull) {
    const questsCompleted = card.quests.filter(q => q.is_completed).length;
    const questsTotal = card.quests.length;
    return (
      <li key={card.id} aria-label={card.name_base}>
        <CardBase
          card={card}
          questsCompleted={questsCompleted}
          questsTotal={questsTotal}
          stage={getStage(questsCompleted, questsTotal)}
          onClick={() => setSelectedId(card.id)}
        />
      </li>
    );
  }

  return (
    <>
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <div className={styles.hero}>
          <div className="flex items-center justify-between">
            <h1 className={`font-display text-xl font-semibold text-ink ${styles.heroTitle}`}>Panthéon</h1>
            <span className="font-mono text-xs text-muted">
              {initialCards.length} carte{initialCards.length > 1 ? 's' : ''} terminée{initialCards.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            {VALID_RARITIES.map(r => (
              <span key={r} className="rounded-md border border-surface-raised bg-surface px-2.5 py-1 text-xs text-muted">
                <span className="font-mono font-semibold text-ink">{stats.byRarity[r]}</span> {r}
              </span>
            ))}
          </div>
        </div>

        <div className="mb-8 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-muted">
            Trier par
            <select
              value={sortKey}
              onChange={e => setSortKey(e.target.value as SortKey)}
              className="rounded-md border border-surface-raised bg-surface px-2 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
            >
              <option value="archived_desc">Date d&apos;archivage (récent d&apos;abord)</option>
              <option value="archived_asc">Date d&apos;archivage (ancien d&apos;abord)</option>
              <option value="rarity">Rareté</option>
              <option value="category">Catégorie</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs text-muted">
            Filtrer
            <select
              value={filterCategory}
              onChange={e => setFilterCategory(e.target.value)}
              className="rounded-md border border-surface-raised bg-surface px-2 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
            >
              <option value={ALL_CATEGORIES}>Toutes les catégories</option>
              {categories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
              <option value={UNCATEGORIZED}>Sans catégorie</option>
            </select>
          </label>
        </div>

        {sortKey === 'rarity' ? (
          raritySections.map(section => (
            <section key={section.rarity} className={styles.raritySection}>
              <h2 className={styles.raritySectionHeader}>{RARITY_SECTION_LABELS[section.rarity]}</h2>
              <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" role="list">
                {section.cards.map(renderCard)}
              </ul>
            </section>
          ))
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" role="list">
            {displayCards.map(renderCard)}
          </ul>
        )}
      </div>

      {selected && (
        <CardInspector
          key={selected.id}
          card={selected}
          quests={selected.quests}
          materials={selected.materials}
          photoCount={photoCountById[selected.id]}
          onClose={() => setSelectedId(null)}
        />
      )}
    </>
  );
}
