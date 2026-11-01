// components/card/ExpositionClient.tsx
'use client';

import { useState, useTransition, type CSSProperties } from 'react';
import Link from 'next/link';
import { PendingCardArt } from '@/components/card/PendingCardArt';
import { CardInspector } from '@/components/card/CardInspector';
import { TYPE_COLOR_VAR } from '@/components/card/CardBase';
import { CarouselNav } from '@/components/salle/exposition/CarouselNav';
import { Cartel } from '@/components/salle/exposition/Cartel';
import { EXPOSITION_AIR_MOBILE } from '@/components/salle/exposition/air';
import { FreeSlot } from '@/components/salle/exposition/FreeSlot';
import { Mount } from '@/components/salle/exposition/Mount';
import { NextQuestsOpener, NextQuestsSheet, type NextQuestRow } from '@/components/salle/exposition/NextQuestsSheet';
import { useCarousel } from '@/components/salle/exposition/useCarousel';
import { useHydrated } from '@/components/salle/exposition/useHydrated';
import hang from '@/components/salle/exposition/Hang.module.css';
import { useExpositionChecks } from '@/components/card/useExpositionChecks';
import { useDodojoReturn } from '@/components/card/useDodojoReturn';
import { celebrationClass } from '@/components/card/celebration';
import { getStage } from '@/lib/card-evolution';
import { CARD_IMAGE_SIZES } from '@/lib/card-image-sizes';
import { getNextAction, projectLabel } from '@/lib/next-quests';
import { dormantLabel } from '@/lib/dormancy';
import { nextActionInDodojo } from '@/lib/dodojo/send';
import { DODOJO_MESSAGES, type DodojoStatus } from '@/lib/dodojo/shared';
import type { SyncEvent } from '@/lib/dodojo/return';
import { pauseCard } from '@/lib/actions';
import { useToast } from '@/components/ui/ToastProvider';
import { RoomHead } from '@/components/salle/RoomHead';
import { RoomShell } from '@/components/salle/RoomShell';
import { buttonClasses } from '@/components/ui/Button';
import type { Card, Quest, Material } from '@/types';
import { MAX_HAND } from '@/lib/hand';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

// En-tête au-dessus des lampes : la lumière passe sous le texte mural, jamais dessus.
const HEAD_CLASSES = 'relative z-[var(--z-dropdown)] mb-8';

interface CelebrationStyle extends CSSProperties {
  '--card-type-color'?: string;
}

// Reflet local de l'archivage (RG-06) : statut ARCHIVED et quêtes finales
// toutes cochées — l'inspecteur passe en lecture seule. Les quêtes finales
// viennent de l'inspecteur (issue #158) : une suppression peut avoir archivé
// la carte, et le snapshot date d'avant cette suppression.
function markArchived(card: CardFull, finalQuests: Quest[]): CardFull {
  return {
    ...card,
    status: 'ARCHIVED',
    quests: finalQuests.map(q => ({
      ...q,
      is_completed: true,
      steps: q.steps?.map(st => ({ ...st, is_completed: true })),
    })),
  };
}

export function ExpositionClient({
  initialCards,
  dormantDaysById = {},
  photoCountById = {},
  dodojo,
  syncEvents = [],
  reserveCount,
}: {
  initialCards: CardFull[];
  /** RG-22 : jours d'inactivité des cartes assoupies, calculés côté serveur. */
  dormantDaysById?: Record<string, number>;
  /** RG-23 : nombre de photos du journal par carte, calculé côté serveur. */
  photoCountById?: Record<string, number>;
  /** RG-25 : état de la connexion Dodojo et URL de Dodojo, lus côté serveur. */
  dodojo?: { status: DodojoStatus; url: string };
  /** RG-26 : éléments cochés via Dodojo récemment, lus côté serveur. */
  syncEvents?: SyncEvent[];
  /**
   * Nombre de cartes `DECK`, lu côté serveur seulement quand l'Exposition est vide. Absent = on ne sait pas
   * (lecture en échec ou Exposition non vide) : le lien reste celui de la Réserve, jamais l'Atelier par défaut.
   */
  reserveCount?: number;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Snapshot de secours (issue #98) : une fois la carte archivée, elle
  // disparaît de `initialCards` (filtre status='HAND') après revalidation —
  // sans ce filet, l'inspecteur se fermerait tout seul en pleine célébration.
  // Tant que la carte reste listée, on la resynchronise à chaque revalidation
  // (issue #110) pour que `useOptimistic` reparte d'une base à jour au lieu
  // d'un snapshot figé au moment du clic, qui faisait revenir la coche en
  // arrière une fois la Server Action résolue.
  const [snapshot, setSnapshot] = useState<CardFull | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Carte dont la dernière coche ou édition a été acceptée par le serveur, avec
  // ses quêtes finales. Le snapshot date d'AVANT cette opération : sans ce
  // marqueur, useOptimistic retomberait dessus une fois l'action résolue et la
  // dernière quête se décocherait à l'écran alors que la carte est bien
  // archivée.
  const [completed, setCompleted] = useState<{ id: string; quests: Quest[] } | null>(null);
  const [, startTransition] = useTransition();
  const { showToast } = useToast();
  const checks = useExpositionChecks(initialCards, dormantDaysById);
  const hydrated = useHydrated();
  const { listRef, current: currentSlot, goTo } = useCarousel(checks.gridCards.length);
  // RG-26 : stades courants (pour rejouer une célébration de stade manquée).
  const stages = Object.fromEntries(
    initialCards.map(card => [card.id, getStage(card.quests.filter(q => q.is_completed).length, card.quests.length)])
  );
  useDodojoReturn({ stages, events: syncEvents, celebrate: id => checks.celebrate(id, 'stage'), showToast });
  // RG-21 : une ligne par carte HAND, dans l'ordre de la grille. Badge
  // « Assoupie » (RG-22) et « Dans Dodojo » (RG-25).
  const rows: NextQuestRow[] = checks.liveCards.flatMap(card => {
    const action = getNextAction(card.quests);
    if (!action) return [];
    const days = dormantDaysById[card.id];
    const badges: NextQuestRow['badges'] = days !== undefined ? [{ id: 'dormant', label: dormantLabel(days) }] : [];
    if (nextActionInDodojo(card.quests, action)) badges.push({ id: 'dodojo', label: DODOJO_MESSAGES.inDodojo });
    return [{ cardId: card.id, projectLabel: projectLabel(card), action, badges }];
  });

  const liveCard = selectedId ? (initialCards.find(c => c.id === selectedId) ?? null) : null;
  if (selectedId && liveCard && liveCard !== snapshot) {
    setSnapshot(liveCard);
  }
  if (!selectedId && snapshot) {
    setSnapshot(null);
  }
  const archivedSnapshot =
    !liveCard && snapshot && completed && snapshot.id === completed.id ? markArchived(snapshot, completed.quests) : null;
  const selectedCard = selectedId ? (liveCard ?? archivedSnapshot ?? snapshot) : null;

  function handleRemiser(cardId: string) {
    startTransition(async () => {
      const result = await pauseCard(cardId);
      showToast(result.error ?? 'Carte remisée en Réserve');
    });
  }

  const gridCards = checks.gridCards;
  const rowById = new Map(rows.map(row => [row.cardId, row]));
  const emptyCount = Math.max(0, MAX_HAND - gridCards.length);

  return (
    <>
      {gridCards.length === 0 ? (
        <RoomShell salle="exposition" air={EXPOSITION_AIR_MOBILE}>
          <RoomHead className={HEAD_CLASSES} title="Exposition" />
          <div className={hang.hangWrap}>
            <div className={hang.hang} data-static="true" role="group" aria-label="Cinq emplacements libres">
              {Array.from({ length: MAX_HAND }, (_, index) => (
                <div key={index} className={hang.slot}>
                  <FreeSlot index={index} />
                </div>
              ))}
            </div>
          </div>
          <div className="mx-auto mt-8 flex max-w-lg flex-col items-start gap-3 rounded-md bg-surface p-5 shadow-[0_0_0_1px_var(--color-mat-rule)]">
            <p className="text-sm text-muted">Ton exposition est vide.</p>
            {reserveCount === 0 && (
              <p className="text-sm text-muted">La Réserve est vide elle aussi : commence un premier projet à l’Atelier.</p>
            )}
            {/* Réserve vide : l'Atelier. Réserve pleine ou illisible (reserveCount absent) : la Réserve. */}
            {reserveCount === 0 ? (
              <Link href="/atelier" className={buttonClasses()}>
                Ouvrir l’Atelier
              </Link>
            ) : (
              <Link href="/reserve" className={buttonClasses()}>
                Expose une carte depuis ta Réserve
              </Link>
            )}
          </div>
        </RoomShell>
      ) : (
        <RoomShell salle="exposition" air={EXPOSITION_AIR_MOBILE}>
          <RoomHead
            className={HEAD_CLASSES}
            title="Exposition"
            meta={`${initialCards.length}/${MAX_HAND} cartes actives`}
          >
            {rows.length > 0 && <NextQuestsOpener expanded={sheetOpen} onClick={() => setSheetOpen(true)} />}
          </RoomHead>

          <div className={hang.hangWrap}>
            <ul ref={listRef} className={hang.hang} role="list" data-hydrated={hydrated ? 'true' : undefined}>
              {gridCards.map((card, index) => {
                const questsCompleted = card.quests.filter(q => q.is_completed).length;
                const questsTotal = card.quests.length;
                const retained = checks.retainedIds.has(card.id);
                const celebrationStyle: CelebrationStyle = { '--card-type-color': TYPE_COLOR_VAR[card.type] };
                const dormant = dormantDaysById[card.id];
                return (
                  <li key={card.id} className={hang.slot} data-current={index === currentSlot ? 'true' : 'false'}>
                    <Mount
                      id={card.id}
                      index={index}
                      rarity={card.rarity}
                      type={card.type}
                      current={index === currentSlot}
                      dormantDays={dormant}
                      pulseKey={checks.pulses[card.id] ?? 0}
                    >
                      <div className={celebrationClass(checks.celebrations[card.id] ?? null)} style={celebrationStyle}>
                        <PendingCardArt
                          card={card}
                          questsCompleted={questsCompleted}
                          questsTotal={questsTotal}
                          stage={getStage(questsCompleted, questsTotal)}
                          imageSizes={CARD_IMAGE_SIZES.exposition}
                          imagePriority={index < 2}
                          onClick={retained ? undefined : () => setSelectedId(card.id)}
                        />
                      </div>
                    </Mount>
                    <Cartel
                      cardId={card.id}
                      cardName={card.name_base}
                      projectTitle={card.origin_title?.trim() ? projectLabel(card) : null}
                      type={card.type}
                      row={rowById.get(card.id) ?? null}
                      retained={retained}
                      completed={questsCompleted}
                      total={questsTotal}
                      dormant={dormant !== undefined}
                      pending={checks.pendingCardIds.has(card.id)}
                      pulseKey={checks.pulses[card.id] ?? 0}
                      onCheck={row => checks.check(row.cardId, row.action)}
                      onRemiser={() => handleRemiser(card.id)}
                      onOpen={() => setSelectedId(card.id)}
                    />
                  </li>
                );
              })}
              {/* Dès 768 px les cinq emplacements sont toujours visibles ; sous 768 px le carrousel ne compte que les cartes. */}
              {Array.from({ length: emptyCount }, (_, i) => (
                <li key={`free-${i}`} aria-hidden="true" className={`${hang.slot} hidden md:block`}>
                  <FreeSlot index={gridCards.length + i} />
                </li>
              ))}
            </ul>
            <CarouselNav
              names={gridCards.map(card => card.name_base)}
              types={gridCards.map(card => card.type)}
              progress={gridCards.map(card =>
                card.quests.length ? card.quests.filter(q => q.is_completed).length / card.quests.length : 0,
              )}
              current={currentSlot}
              onGo={goTo}
            />
          </div>

          <NextQuestsSheet
            open={sheetOpen && rows.length > 0}
            onClose={() => setSheetOpen(false)}
            rows={rows}
            pendingCardIds={checks.pendingCardIds}
            onCheck={row => checks.check(row.cardId, row.action)}
            onOpenCard={id => {
              setSheetOpen(false);
              setSelectedId(id);
            }}
          />
        </RoomShell>
      )}

      {selectedCard && (
        <CardInspector
          key={selectedCard.id}
          card={selectedCard}
          quests={selectedCard.quests}
          materials={selectedCard.materials}
          onClose={() => setSelectedId(null)}
          onCompleted={finalQuests => setCompleted({ id: selectedCard.id, quests: finalQuests })}
          archivedNotice={archivedSnapshot !== null}
          dormantDays={dormantDaysById[selectedCard.id]}
          photoCount={photoCountById[selectedCard.id]}
          dodojo={dodojo}
          onRemiser={() => {
            handleRemiser(selectedCard.id);
            setSelectedId(null);
          }}
        />
      )}
    </>
  );
}
