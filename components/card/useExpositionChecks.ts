// components/card/useExpositionChecks.ts
'use client';

import { useOptimistic, useRef, useState, useTransition } from 'react';
import { toggleQuest, toggleQuestStep } from '@/lib/actions';
import { applyQuestToggle, checkOutcome, checkedToastMessage, toggleFor, type NextAction, type QuestToggle } from '@/lib/next-quests';
import { COMPLETE_CELEBRATION_MS, STAGE_CELEBRATION_MS, type CelebrationKind } from '@/components/card/celebration';
import { STAGE_LABELS } from '@/components/card/CardBase';
import { useToast } from '@/components/ui/ToastProvider';
import type { Card, Material, Quest } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };
type CardToggle = { cardId: string; toggle: QuestToggle };
// Carte archivée par une coche du cartel ou du tiroir : gardée à sa place dans la grille
// le temps de sa célébration, alors qu'initialCards (filtre HAND) ne la
// contient plus après revalidation.
type Retained = { card: CardFull; index: number };

export const UNDO_TOAST_MS = 5000;
export const CHECK_FAILED = 'Coche non enregistrée — réessaie.';
export const ARCHIVED_TOAST = 'Projet terminé — la carte a rejoint le Panthéon';

function applyCardToggle(cards: CardFull[], { cardId, toggle }: CardToggle): CardFull[] {
  return cards.map(c => (c.id === cardId ? { ...c, quests: applyQuestToggle(c.quests, toggle) } : c));
}

function sendToggle(cardId: string, toggle: QuestToggle): Promise<{ error?: string }> {
  return toggle.type === 'toggleQuest'
    ? toggleQuest(toggle.questId, cardId, toggle.completed)
    : toggleQuestStep(toggle.stepId, toggle.questId, cardId, toggle.completed);
}

function withoutKey<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  const next = { ...record };
  delete next[key];
  return next;
}

// Coches depuis le cartel et le tiroir « Prochaines quêtes » (RG-21, issues #159, #190). L'état
// optimiste vit ici, au niveau de l'Exposition, pour que le cartel, le tiroir et la
// progression de la grille bougent ensemble. Célébration et toast partent
// après la réponse serveur : jamais de fausse célébration sur un refus.
// `dormantDaysById` (RG-22) : une coche sur une carte assoupie le dit dans le toast (la revalidation
// serveur la réveille). `pulses` (#190) : compteur par carte, incrémenté APRÈS succès serveur d'une coche
// simple (jamais sur archivage, montée de stade, « Annuler » ni refus) ; l'Exposition le passe au montage
// (pulsation de la couleur du type) et au cartel (étincelle du trait).
export function useExpositionChecks(initialCards: CardFull[], dormantDaysById: Readonly<Record<string, number>> = {}) {
  const [liveCards, applyOptimistic] = useOptimistic(initialCards, applyCardToggle);
  const [, startTransition] = useTransition();
  const [pendingCardIds, setPendingCardIds] = useState<ReadonlySet<string>>(new Set());
  const [celebrations, setCelebrations] = useState<Readonly<Record<string, CelebrationKind>>>({});
  const [retained, setRetained] = useState<Retained[]>([]);
  const [pulses, setPulses] = useState<Readonly<Record<string, number>>>({});
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const { showToast } = useToast();

  function celebrate(cardId: string, kind: CelebrationKind) {
    const previous = timers.current.get(cardId);
    if (previous) clearTimeout(previous);
    setCelebrations(c => ({ ...c, [cardId]: kind }));
    timers.current.set(cardId, setTimeout(() => {
      timers.current.delete(cardId);
      setCelebrations(c => withoutKey(c, cardId));
      if (kind === 'complete') setRetained(r => r.filter(x => x.card.id !== cardId));
    }, kind === 'complete' ? COMPLETE_CELEBRATION_MS : STAGE_CELEBRATION_MS));
  }

  function run(cardId: string, toggle: QuestToggle, onSuccess: () => void) {
    setPendingCardIds(p => new Set(p).add(cardId));
    startTransition(async () => {
      applyOptimistic({ cardId, toggle });
      let result: { error?: string };
      try {
        result = await sendToggle(cardId, toggle);
      } catch (error) {
        // Rejet (réseau coupé) : sans ce catch, React 19 remonte l'erreur à
        // l'error boundary. Le retour arrière optimiste est automatique.
        console.error('[Exposition] toggle from next quests failed', error);
        result = { error: CHECK_FAILED };
      }
      setPendingCardIds(p => {
        const next = new Set(p);
        next.delete(cardId);
        return next;
      });
      if (result.error) showToast(result.error);
      else onSuccess();
    });
  }

  function check(cardId: string, action: NextAction) {
    const index = liveCards.findIndex(c => c.id === cardId);
    const card = liveCards[index];
    if (!card) return;
    const toggle = toggleFor(action, true);
    const after = applyQuestToggle(card.quests, toggle);
    const outcome = checkOutcome(card.quests, after);
    const wakes = dormantDaysById[cardId] !== undefined ? card.name_base : undefined;

    run(cardId, toggle, () => {
      if (outcome.kind === 'archive') {
        setRetained(r => [...r.filter(x => x.card.id !== cardId), { card: { ...card, quests: after }, index }]);
        celebrate(cardId, 'complete');
        showToast(ARCHIVED_TOAST);
      } else if (outcome.kind === 'stage') {
        celebrate(cardId, 'stage');
        showToast(`Évolution : ${STAGE_LABELS[outcome.stage]}`);
      } else {
        setPulses(p => ({ ...p, [cardId]: (p[cardId] ?? 0) + 1 }));
        showToast(checkedToastMessage(action.label, wakes), {
          durationMs: UNDO_TOAST_MS,
          action: { label: 'Annuler', onClick: () => run(cardId, toggleFor(action, false), () => {}) },
        });
      }
    });
  }

  const gridCards = [...liveCards];
  for (const r of retained) {
    if (!gridCards.some(c => c.id === r.card.id)) gridCards.splice(Math.min(r.index, gridCards.length), 0, r.card);
  }
  const retainedIds: ReadonlySet<string> = new Set(
    retained.map(r => r.card.id).filter(id => !liveCards.some(c => c.id === id))
  );

  return { liveCards, gridCards, retainedIds, celebrations, pendingCardIds, pulses, check, celebrate };
}
