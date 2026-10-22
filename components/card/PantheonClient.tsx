// components/card/PantheonClient.tsx
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CardInspector } from '@/components/card/CardInspector';
import { RoomHead } from '@/components/salle/RoomHead';
import { RoomShell } from '@/components/salle/RoomShell';
import { useHydrated } from '@/components/salle/exposition/useHydrated';
import { airVariantFor, pantheonAirZones } from '@/components/salle/pantheon/air';
import { PantheonEmptyBody } from '@/components/salle/pantheon/PantheonEmpty';
import { Planche } from '@/components/salle/pantheon/Planche';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { archivedSortKey, catalogueNumbers } from '@/lib/pantheon-plaque';
import { VALID_RARITIES } from '@/lib/rarity';
import type { CardStats } from '@/lib/stats';
import type { Card, CardRarity, Quest, Material } from '@/types';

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

function sortCards(cards: CardFull[], sortKey: SortKey): CardFull[] {
  const sorted = [...cards];
  sorted.sort((a, b) => {
    switch (sortKey) {
      case 'archived_asc':
        return archivedSortKey(a).localeCompare(archivedSortKey(b));
      case 'archived_desc':
        return archivedSortKey(b).localeCompare(archivedSortKey(a));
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
  const rootRef = useRef<HTMLDivElement>(null);

  // La carte ouverte a quitté la liste (« Supprimer » depuis la fiche, puis revalidation) : l'inspecteur
  // se démonte et son bouton d'ouverture n'existe plus, donc `Dialog` ne peut pas rendre le focus (il
  // retomberait sur <body>). Repli simple : le premier « Ouvrir la fiche » restant, sinon le titre.
  const vanished = selectedId !== null && selected === null;
  useEffect(() => {
    if (!vanished) return;
    const next = rootRef.current?.querySelector<HTMLElement>('[data-plaque] button');
    if (next) {
      next.focus();
      return;
    }
    const title = rootRef.current?.querySelector<HTMLElement>('h1');
    if (title) {
      title.tabIndex = -1;
      title.focus();
    }
  }, [vanished, initialCards.length]);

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
  // Numéro de catalogue = rang d'archivage sur TOUTE la collection : calculé avant filtre et tri.
  const catalogueNo = useMemo(() => catalogueNumbers(initialCards), [initialCards]);
  const airZones = useMemo(() => pantheonAirZones(airVariantFor(displayCards)), [displayCards]);

  const hydrated = useHydrated();
  const total = initialCards.length;
  // Vide (aucune carte, aucune rareté comptée) : l'en-tête est celui de l'ancien état vide serveur, le titre seul.
  const showHeadExtras = total > 0 || VALID_RARITIES.some(r => stats.byRarity[r] > 0);
  const plural = total > 1 ? 's' : '';

  function renderPlanche(card: CardFull) {
    return (
      <Planche
        key={card.id}
        card={card}
        catalogueNo={catalogueNo[card.id]}
        onOpen={() => setSelectedId(card.id)}
      />
    );
  }

  const gridClasses = 'grid grid-cols-1 gap-7 md:grid-cols-2 md:gap-8 lg:grid-cols-3 min-[88rem]:grid-cols-4';

  return (
    <>
      <RoomShell salle="pantheon" air={airZones}>
        <div ref={rootRef}>
          <RoomHead
            className="mb-6 md:mb-8"
            title="Panthéon"
            meta={total > 0 ? `${total} carte${plural} terminée${plural}` : undefined}
          >
            {showHeadExtras && (
              <div className="flex flex-wrap gap-3">
                {VALID_RARITIES.map(r => (
                  <span key={r} className="rounded-md border border-mat-rule px-2.5 py-1 text-xs text-muted">
                    <span className="font-mono font-semibold text-ink">{stats.byRarity[r]}</span> {r}
                  </span>
                ))}
              </div>
            )}
            {total > 0 && (
              <p className="mt-3 hidden max-w-[34ch] text-sm text-muted md:block">
                Le catalogue des projets menés à leur terme : chaque carte y a sa planche et sa légende.
              </p>
            )}
          </RoomHead>

          {total === 0 ? (
            <PantheonEmptyBody />
          ) : (
            <>
              <div className="mb-6 flex flex-wrap items-center gap-3 md:mb-8">
                <label className="flex items-center gap-2 text-xs text-muted">
                  Trier par
                  <Select
                    value={sortKey}
                    onChange={e => setSortKey(e.target.value as SortKey)}
                    className="w-auto!"
                  >
                    <option value="archived_desc">Date d&apos;archivage (récent d&apos;abord)</option>
                    <option value="archived_asc">Date d&apos;archivage (ancien d&apos;abord)</option>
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
              </div>

              {displayCards.length === 0 ? (
                <div
                  role="status"
                  className="flex max-w-xl flex-col items-start gap-3 rounded-md bg-surface p-5 shadow-[0_0_0_1px_var(--color-mat-rule)]"
                >
                  <p className="text-sm text-muted">Aucune carte dans cette catégorie.</p>
                  <Button variant="secondary" onClick={() => setFilterCategory(ALL_CATEGORIES)}>
                    Afficher toutes les catégories
                  </Button>
                </div>
              ) : sortKey === 'rarity' ? (
                raritySections.map(section => (
                  <section key={section.rarity} className="mt-10 first-of-type:mt-0">
                    <h2 className="mb-4 font-display text-xs uppercase tracking-widest text-muted">
                      {RARITY_SECTION_LABELS[section.rarity]}
                    </h2>
                    <ul className={gridClasses} role="list" data-hydrated={hydrated ? 'true' : undefined}>
                      {section.cards.map(renderPlanche)}
                    </ul>
                  </section>
                ))
              ) : (
                <ul className={gridClasses} role="list" data-hydrated={hydrated ? 'true' : undefined}>
                  {displayCards.map(renderPlanche)}
                </ul>
              )}
            </>
          )}
        </div>
      </RoomShell>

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
