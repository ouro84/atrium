// components/card/ExpositionClient.tsx
'use client';

import { useState, useTransition, type CSSProperties } from 'react';
import Link from 'next/link';
import { PendingCardArt } from '@/components/card/PendingCardArt';
import { CardInspector } from '@/components/card/CardInspector';
import { TYPE_COLOR_VAR } from '@/components/card/CardBase';
import { NextQuestsPanel, type NextQuestRow } from '@/components/card/NextQuestsPanel';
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
  // Carte dont la dernière coche ou édition a été acceptée par le serveur, avec
  // ses quêtes finales. Le snapshot date d'AVANT cette opération : sans ce
  // marqueur, useOptimistic retomberait dessus une fois l'action résolue et la
  // dernière quête se décocherait à l'écran alors que la carte est bien
  // archivée.
  const [completed, setCompleted] = useState<{ id: string; quests: Quest[] } | null>(null);
  const [, startTransition] = useTransition();
  const { showToast } = useToast();
  const checks = useExpositionChecks(initialCards);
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
        <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
          <h1 className="font-display mb-8 text-xl font-semibold text-ink">Exposition</h1>
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-muted">Ton exposition est vide.</p>
            <Link
              href="/reserve"
              className="flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90"
            >
              Expose une carte depuis ta Réserve
            </Link>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
          <div className="mb-8 flex items-center justify-between">
            <h1 className="font-display text-xl font-semibold text-ink">Exposition</h1>
            <span className="font-mono text-xs text-muted">{initialCards.length}/{MAX_HAND} cartes actives</span>
          </div>

          <NextQuestsPanel
            rows={rows}
            pendingCardIds={checks.pendingCardIds}
            onCheck={row => checks.check(row.cardId, row.action)}
            onOpen={setSelectedId}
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
                    <button
                      type="button"
                      onClick={() => handleRemiser(card.id)}
                      aria-label={`Remiser ${card.name_base}`}
                      className="flex min-h-11 w-full items-center justify-center rounded-md bg-primary/10 px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
                    >
                      Remiser
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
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
