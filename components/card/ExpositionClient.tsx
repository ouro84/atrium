// components/card/ExpositionClient.tsx
'use client';

import { useState, useTransition, type CSSProperties } from 'react';
import Link from 'next/link';
import { PendingCardArt } from '@/components/card/PendingCardArt';
import { CardInspector } from '@/components/card/CardInspector';
import { TYPE_COLOR_VAR } from '@/components/card/CardBase';
import { NextQuestsOpener, NextQuestsSheet, type NextQuestRow } from '@/components/salle/exposition/NextQuestsSheet';
import { useExpositionChecks } from '@/components/card/useExpositionChecks';
import { useDodojoReturn } from '@/components/card/useDodojoReturn';
import { celebrationClass } from '@/components/card/celebration';
import { getStage } from '@/lib/card-evolution';
import { getNextAction, projectLabel } from '@/lib/next-quests';
import { dormantLabel } from '@/lib/dormancy';
import { nextActionInDodojo } from '@/lib/dodojo/send';
import { DODOJO_MESSAGES, type DodojoStatus } from '@/lib/dodojo/shared';
import type { SyncEvent } from '@/lib/dodojo/return';
import { pauseCard } from '@/lib/actions';
import { useToast } from '@/components/ui/ToastProvider';
import { RoomHead } from '@/components/salle/RoomHead';
import { RoomShell } from '@/components/salle/RoomShell';
import { Button, buttonClasses } from '@/components/ui/Button';
import type { Card, Quest, Material } from '@/types';
import { MAX_HAND } from '@/lib/hand';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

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

  return (
    <>
      {checks.gridCards.length === 0 ? (
        <RoomShell salle="exposition">
          <RoomHead className="mb-8" title="Exposition" />
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-muted">Ton exposition est vide.</p>
            <Link href="/reserve" className={buttonClasses()}>
              Expose une carte depuis ta Réserve
            </Link>
          </div>
        </RoomShell>
      ) : (
        <RoomShell salle="exposition">
          <RoomHead
            className="mb-8"
            title="Exposition"
            meta={`${initialCards.length}/${MAX_HAND} cartes actives`}
          >
            {rows.length > 0 && <NextQuestsOpener expanded={sheetOpen} onClick={() => setSheetOpen(true)} />}
          </RoomHead>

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

          <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" role="list">
            {checks.gridCards.map(card => {
              const questsCompleted = card.quests.filter(q => q.is_completed).length;
              const questsTotal = card.quests.length;
              const retained = checks.retainedIds.has(card.id);
              const celebrationStyle: CelebrationStyle = { '--card-type-color': TYPE_COLOR_VAR[card.type] };
              const dormant = dormantDaysById[card.id];
              return (
                <li key={card.id} className="flex flex-col gap-1.5 rounded-lg bg-surface p-2">
                  <div
                    data-dormant={dormant !== undefined ? 'true' : undefined}
                    className={`${celebrationClass(checks.celebrations[card.id] ?? null)} motion-safe:transition-[filter] motion-safe:duration-500 ${dormant !== undefined ? 'saturate-50' : ''}`}
                    style={celebrationStyle}
                  >
                    <PendingCardArt
                      card={card}
                      questsCompleted={questsCompleted}
                      questsTotal={questsTotal}
                      stage={getStage(questsCompleted, questsTotal)}
                      onClick={retained ? undefined : () => setSelectedId(card.id)}
                    />
                  </div>
                  {dormant !== undefined && (
                    <span className="self-start rounded-full bg-surface-raised px-2 py-0.5 text-[0.6875rem] font-medium text-muted">
                      {dormantLabel(dormant)}
                    </span>
                  )}
                  {!retained && (
                    <Button
                      variant="quiet"
                      tone="primary"
                      fullWidth
                      className="bg-primary/10"
                      onClick={() => handleRemiser(card.id)}
                      aria-label={`Remiser ${card.name_base}`}
                    >
                      Remiser
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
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
