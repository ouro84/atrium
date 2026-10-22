// components/card/ReserveClient.tsx
// Réserve en chemises par catégorie (Cabinet des feuilles, PR 2, issue #191). Ce fichier garde son chemin
// (app/reserve/page.tsx et son test le mockent) et ASSEMBLE : RoomShell + RoomHead + filtres + chemises
// (components/salle/reserve/) + CardInspector. La logique de tri, de filtre, de regroupement et de stades
// est pure (lib/reserve.ts). Données et ouverture de la fiche appartiennent à 0c (#192) : `selectedId`
// retenu, carte redérivée de la liste vivante (exposée ou supprimée, elle en sort et la fiche se démonte).
// Aucun bouton « Exposer » ni « Supprimer » ici : ils vivent dans la fiche. La carte DECK n'a jamais de
// `onClick` (RG-03, E-08) ; l'ouverture passe par le bouton `Consulter {nom}` de chaque pochette.
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CardInspector } from '@/components/card/CardInspector';
import { RoomHead } from '@/components/salle/RoomHead';
import { RoomShell } from '@/components/salle/RoomShell';
import { useHydrated } from '@/components/salle/exposition/useHydrated';
import { Folder } from '@/components/salle/reserve/Folder';
import { FullNotice } from '@/components/salle/reserve/FullNotice';
import { ReserveEmpty } from '@/components/salle/reserve/ReserveEmpty';
import { ReserveFilters } from '@/components/salle/reserve/ReserveFilters';
import { RESERVE_AIR } from '@/components/salle/reserve/reserve-air';
import {
  buildFolders,
  categoryTabs,
  FILTER_ALL,
  resolveFilter,
  type ReserveSortKey,
} from '@/lib/reserve';
import type { ReserveCard } from '@/types';

/** Sélecteur du premier focusable d'un repli : un bouton d'ouverture de pochette, sinon un lien (état vide). */
const FOCUS_FALLBACK = '[data-reserve-open], a[href]';

export function ReserveClient({
  initialCards,
  expositionFull,
  photoCountById = {},
}: {
  initialCards: ReserveCard[];
  expositionFull: boolean;
  photoCountById?: Record<string, number>;
}) {
  // Signal e2e : `data-hydrated` n'apparaît qu'une fois React monté (un clic avant part dans le vide).
  const hydrated = useHydrated();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = initialCards.find(c => c.id === selectedId) ?? null;
  const [filter, setFilter] = useState(FILTER_ALL);
  const [sort, setSort] = useState<ReserveSortKey>('created_desc');

  // Filtre périmé (la dernière carte de la catégorie est exposée ou supprimée) : retour à « Toutes »,
  // calculé pendant le rendu (jamais dans un effet : pas de salle vide avec un onglet fantôme).
  const effectiveFilter = resolveFilter(filter, initialCards);
  if (effectiveFilter !== filter) setFilter(effectiveFilter);

  const tabs = useMemo(() => categoryTabs(initialCards), [initialCards]);
  const folders = useMemo(() => buildFolders(initialCards, effectiveFilter, sort), [initialCards, effectiveFilter, sort]);

  // Focus après « Exposer » ou « Supprimer » depuis la fiche : la carte quitte la liste, son bouton
  // d'ouverture est démonté avec elle et le Dialog ne rend le focus qu'à un élément encore dans le document.
  // On le pose sur la pochette qui prend sa place (ou la dernière), sinon sur le lien de l'état vide.
  const bodyRef = useRef<HTMLDivElement>(null);
  const openedAt = useRef(0);
  const [focusRequest, setFocusRequest] = useState(0);
  if (selectedId !== null && selected === null) {
    // Carte partie : on oublie son id (jamais de fiche qui se rouvre si elle revenait) et on demande le focus.
    setSelectedId(null);
    setFocusRequest(n => n + 1);
  }

  useEffect(() => {
    if (focusRequest === 0) return;
    const targets = bodyRef.current?.querySelectorAll<HTMLElement>(FOCUS_FALLBACK);
    if (targets && targets.length > 0) targets[Math.min(openedAt.current, targets.length - 1)].focus();
  }, [focusRequest]);

  function open(id: string) {
    openedAt.current = Math.max(0, folders.flatMap(f => f.cards).findIndex(c => c.id === id));
    setSelectedId(id);
  }

  const inspector = selected && (
    <CardInspector
      key={selected.id}
      card={selected}
      quests={selected.quests}
      materials={selected.materials}
      photoCount={photoCountById[selected.id]}
      expositionFull={expositionFull}
      onClose={() => setSelectedId(null)}
    />
  );

  if (initialCards.length === 0) {
    return (
      <>
        <RoomShell salle="reserve">
          <RoomHead className="mb-8" title="Réserve" />
          <div ref={bodyRef} data-reserve-body data-hydrated={hydrated ? 'true' : undefined}>
            <ReserveEmpty />
          </div>
        </RoomShell>
        {inspector}
      </>
    );
  }

  const count = initialCards.length;
  return (
    <>
      <RoomShell salle="reserve" air={RESERVE_AIR}>
        <RoomHead className="mb-8" title="Réserve" meta={count === 1 ? '1 carte' : `${count} cartes`}>
          {/* Plafonné à 52ch (prototype) : le texte s'arrête avant les zones d'air de la bande de mur à droite. */}
          <p className="max-w-[52ch] text-sm text-muted">
            Les cartes remisées reposent à plat, par catégorie. Ouvre une fiche pour la relire ou l’exposer.
          </p>
        </RoomHead>

        {expositionFull && <FullNotice />}

        {/* Au-dessus des chemises : le menu de tri ouvert recouvre leurs onglets. */}
        <div className="relative z-[var(--z-dropdown)]">
          <ReserveFilters tabs={tabs} value={effectiveFilter} onValueChange={setFilter} sort={sort} onSortChange={setSort} />
        </div>

        <div
          ref={bodyRef}
          data-reserve-body
          data-hydrated={hydrated ? 'true' : undefined}
          className="flex flex-col gap-[46px] pt-8 lg:flex-row lg:flex-wrap lg:items-start lg:gap-x-7 lg:gap-y-[58px]"
        >
          {folders.map(folder => (
            <Folder key={folder.key} folder={folder} onOpen={open} />
          ))}
        </div>
      </RoomShell>
      {inspector}
    </>
  );
}
