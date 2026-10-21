// components/card/ReserveClient.tsx
'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { PendingCardArt } from '@/components/card/PendingCardArt';
import { CardInspector } from '@/components/card/CardInspector';
import { getStage } from '@/lib/card-evolution';
import { RoomHead } from '@/components/salle/RoomHead';
import { RoomShell } from '@/components/salle/RoomShell';
import { buttonClasses } from '@/components/ui/Button';
import { CheckboxField, Select } from '@/components/ui/Field';
import { VALID_RARITIES } from '@/lib/rarity';
import type { ReserveCard } from '@/types';
type SortKey = 'created_desc' | 'created_asc' | 'rarity' | 'category';

const ALL_CATEGORIES = '__all__';
const UNCATEGORIZED = '__none__';

function sortCards(cards: ReserveCard[], sortKey: SortKey): ReserveCard[] {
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
  initialCards: ReserveCard[];
  expositionFull: boolean;
  photoCountById?: Record<string, number>;
}) {
  // #192 (patron PantheonClient) : seul l'id est retenu, la carte est redérivée
  // de la liste vivante ; exposée ou supprimée, elle en sort et la fiche se démonte.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = initialCards.find(c => c.id === selectedId) ?? null;
  const [sortKey, setSortKey] = useState<SortKey>('created_desc');
  const [filterCategory, setFilterCategory] = useState(ALL_CATEGORIES);
  const [groupByCategory, setGroupByCategory] = useState(false);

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
    const map = new Map<string, ReserveCard[]>();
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

  // #192 : la grille n'a plus de boutons d'action ; « Exposer » et « Supprimer »
  // vivent dans la fiche en lecture seule. La carte DECK reste non cliquable
  // (CardBase, RG-03) : un bouton vide, FRÈRE de la carte et superposé à elle
  // (absolute inset-0), ouvre la fiche. Jamais un bouton qui enveloppe la carte :
  // HTML invalide, et le titre, la progression et le statut seraient aplatis
  // dans le nom du bouton pour les lecteurs d'écran.
  function renderCard(card: ReserveCard) {
    const questsTotal = card.quests.length;
    const questsCompleted = card.quests.filter(q => q.is_completed).length;
    return (
      <li key={card.id} className="relative flex flex-col gap-3">
        <PendingCardArt
          card={card}
          questsCompleted={questsCompleted}
          questsTotal={questsTotal}
          stage={getStage(questsCompleted, questsTotal)}
        />
        <button
          type="button"
          aria-label={`Consulter ${card.name_base}`}
          onClick={() => setSelectedId(card.id)}
          className="absolute inset-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        />
      </li>
    );
  }

  if (initialCards.length === 0) {
    return (
      <RoomShell salle="reserve">
        <RoomHead className="mb-8" title="Réserve" />
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted">Ta réserve est vide.</p>
          <Link href="/atelier" className={buttonClasses()}>
            Invoque une carte
          </Link>
        </div>
      </RoomShell>
    );
  }

  return (
    <>
    <RoomShell salle="reserve">
      <RoomHead
        className="mb-6"
        title="Réserve"
        meta={initialCards.length === 1 ? '1 carte' : `${initialCards.length} cartes`}
      >
        {expositionFull && (
          <p role="status" className="rounded-md bg-surface px-3 py-1.5 text-xs text-muted">
            Exposition pleine — libère une place.{' '}
            <Link href="/exposition" className="font-semibold text-primary underline-offset-2 hover:underline">
              Voir l’Exposition
            </Link>
          </p>
        )}
      </RoomHead>

      <div className="mb-8 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-muted">
          Trier par
          <Select
            value={sortKey}
            onChange={e => setSortKey(e.target.value as SortKey)}
            className="w-auto!"
          >
            <option value="created_desc">Date (récent d&apos;abord)</option>
            <option value="created_asc">Date (ancien d&apos;abord)</option>
            <option value="rarity">Rareté</option>
            <option value="category">Catégorie</option>
          </Select>
        </label>

        <label className="flex items-center gap-2 text-xs text-muted">
          Filtrer
          <Select
            value={filterCategory}
            onChange={e => setFilterCategory(e.target.value)}
            className="w-auto!"
          >
            <option value={ALL_CATEGORIES}>Toutes les catégories</option>
            {categories.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
            <option value={UNCATEGORIZED}>Sans catégorie</option>
          </Select>
        </label>

        <CheckboxField
          label="Grouper par catégorie"
          labelClassName="text-xs text-muted"
          checked={groupByCategory}
          onChange={e => setGroupByCategory(e.target.checked)}
        />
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
    </RoomShell>
    {selected && (
      <CardInspector
        key={selected.id}
        card={selected}
        quests={selected.quests}
        materials={selected.materials}
        photoCount={photoCountById[selected.id]}
        expositionFull={expositionFull}
        onClose={() => setSelectedId(null)}
      />
    )}
    </>
  );
}
