// components/card/ReserveClient.tsx
'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { PendingCardArt } from '@/components/card/PendingCardArt';
import { getStage } from '@/lib/card-evolution';
import { pickCard, deleteCard } from '@/lib/actions';
import { useToast } from '@/components/ui/ToastProvider';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { RoomTitle } from '@/components/ui/RoomTitle';
import { VALID_RARITIES } from '@/lib/rarity';
import { deleteCardDescription } from '@/lib/journal';
import type { Card } from '@/types';

type CardWithProgress = Card & { questsTotal: number; questsCompleted: number };
type SortKey = 'created_desc' | 'created_asc' | 'rarity' | 'category';

const ALL_CATEGORIES = '__all__';
const UNCATEGORIZED = '__none__';

function sortCards(cards: CardWithProgress[], sortKey: SortKey): CardWithProgress[] {
  const sorted = [...cards];
  sorted.sort((a, b) => {
    switch (sortKey) {
      case 'created_asc':
        return (a.created_at ?? '').localeCompare(b.created_at ?? '');
      case 'created_desc':
        return (b.created_at ?? '').localeCompare(a.created_at ?? '');
      case 'rarity':
        return VALID_RARITIES.indexOf(a.rarity) - VALID_RARITIES.indexOf(b.rarity);
      case 'category':
        return (a.category ?? '').localeCompare(b.category ?? '');
    }
  });
  return sorted;
}

export function ReserveClient({
  initialCards,
  expositionFull,
  photoCountById = {},
}: {
  initialCards: CardWithProgress[];
  expositionFull: boolean;
  photoCountById?: Record<string, number>;
}) {
  const [, startTransition] = useTransition();
  const { showToast } = useToast();
  const [sortKey, setSortKey] = useState<SortKey>('created_desc');
  const [filterCategory, setFilterCategory] = useState(ALL_CATEGORIES);
  const [groupByCategory, setGroupByCategory] = useState(false);
  const [confirmingCard, setConfirmingCard] = useState<CardWithProgress | null>(null);

  const categories = useMemo(
    () =>
      Array.from(new Set(initialCards.map(c => c.category).filter((c): c is string => !!c))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [initialCards]
  );

  const displayCards = useMemo(() => {
    const filtered = initialCards.filter(c => {
      if (filterCategory === ALL_CATEGORIES) return true;
      if (filterCategory === UNCATEGORIZED) return !c.category;
      return c.category === filterCategory;
    });
    return sortCards(filtered, sortKey);
  }, [initialCards, filterCategory, sortKey]);

  const groups = useMemo(() => {
    if (!groupByCategory) return null;
    const map = new Map<string, CardWithProgress[]>();
    for (const c of displayCards) {
      const key = c.category ?? UNCATEGORIZED;
      map.set(key, [...(map.get(key) ?? []), c]);
    }
    return Array.from(map.entries()).sort(([a], [b]) => {
      if (a === UNCATEGORIZED) return 1;
      if (b === UNCATEGORIZED) return -1;
      return a.localeCompare(b);
    });
  }, [displayCards, groupByCategory]);

  function handleExpose(cardId: string) {
    startTransition(async () => {
      const result = await pickCard(cardId);
      showToast(result.error ?? 'Carte exposée en Exposition');
    });
  }

  function handleConfirmDelete() {
    if (!confirmingCard) return;
    const card = confirmingCard;
    setConfirmingCard(null);
    startTransition(async () => {
      const result = await deleteCard(card.id);
      if (result.error) showToast(result.error);
    });
  }

  function renderCard(card: CardWithProgress) {
    return (
      <li key={card.id} className="flex flex-col gap-3">
        <PendingCardArt
          card={card}
          questsCompleted={card.questsCompleted}
          questsTotal={card.questsTotal}
          stage={getStage(card.questsCompleted, card.questsTotal)}
        />
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => handleExpose(card.id)}
            disabled={expositionFull}
            aria-label={expositionFull ? "Exposition pleine — impossible d'exposer" : `Exposer ${card.name_base}`}
            className={
              expositionFull
                ? 'flex min-h-11 w-full cursor-not-allowed items-center justify-center rounded-md border border-surface-raised bg-surface-raised px-3 text-xs font-semibold text-muted'
                : 'flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-3 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90'
            }
          >
            {expositionFull ? 'Exposition pleine' : 'Exposer'}
          </button>
          <button
            type="button"
            onClick={() => setConfirmingCard(card)}
            aria-label={`Supprimer ${card.name_base}`}
            className="flex min-h-11 w-full items-center justify-center rounded-md border border-surface-raised px-3 text-xs text-muted transition-colors hover:border-danger-dim hover:text-danger"
          >
            Supprimer
          </button>
        </div>
      </li>
    );
  }

  if (initialCards.length === 0) {
    return (
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <RoomTitle className="mb-8" title="Réserve" />
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted">Ta réserve est vide.</p>
          <Link
            href="/atelier"
            className="flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90"
          >
            Invoque une carte
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="mb-6 flex flex-col items-center gap-3">
        <RoomTitle
          title="Réserve"
          subtitle={initialCards.length === 1 ? '1 carte' : `${initialCards.length} cartes`}
        />
        {expositionFull && (
          <p role="status" className="rounded-md bg-surface px-3 py-1.5 text-xs text-muted">
            Exposition pleine — libère une place.{' '}
            <Link href="/exposition" className="font-semibold text-primary underline-offset-2 hover:underline">
              Voir l’Exposition
            </Link>
          </p>
        )}
      </div>

      <div className="mb-8 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-muted">
          Trier par
          <select
            value={sortKey}
            onChange={e => setSortKey(e.target.value as SortKey)}
            className="rounded-md border border-border-input bg-surface px-2 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
          >
            <option value="created_desc">Date (récent d&apos;abord)</option>
            <option value="created_asc">Date (ancien d&apos;abord)</option>
            <option value="rarity">Rareté</option>
            <option value="category">Catégorie</option>
          </select>
        </label>

        <label className="flex items-center gap-2 text-xs text-muted">
          Filtrer
          <select
            value={filterCategory}
            onChange={e => setFilterCategory(e.target.value)}
            className="rounded-md border border-border-input bg-surface px-2 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
          >
            <option value={ALL_CATEGORIES}>Toutes les catégories</option>
            {categories.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
            <option value={UNCATEGORIZED}>Sans catégorie</option>
          </select>
        </label>

        <label className="flex items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={groupByCategory}
            onChange={e => setGroupByCategory(e.target.checked)}
            className="h-4 w-4 rounded border-border-input accent-primary"
          />
          Grouper par catégorie
        </label>
      </div>

      {groups ? (
        <div className="flex flex-col gap-8">
          {groups.map(([key, cards]) => (
            <section key={key}>
              <h2 className="font-display mb-3 text-xs font-medium uppercase tracking-wider text-muted">
                {key === UNCATEGORIZED ? 'Sans catégorie' : key}
              </h2>
              <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" role="list">
                {cards.map(renderCard)}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" role="list">
          {displayCards.map(renderCard)}
        </ul>
      )}
    </div>
    {confirmingCard && (
      <ConfirmDialog
        open
        title={`Supprimer ${confirmingCard.name_base} ?`}
        description={deleteCardDescription(photoCountById[confirmingCard.id] ?? 0)}
        confirmLabel="Supprimer définitivement"
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmingCard(null)}
      />
    )}
    </>
  );
}
