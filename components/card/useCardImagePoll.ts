'use client';

import { useEffect, useRef, useState } from 'react';
import { PENDING_SCHEDULE, getCardArtPoller } from '@/lib/card-art-poll';
import type { Card } from '@/types';

/** Premier délai du barème `PENDING_SCHEDULE` (le barème complet vit dans `lib/card-art-poll.ts`). */
export const IMAGE_POLL_INTERVAL_MS = 1800;
export const IMAGE_POLL_TIMEOUT_MS = 25000;

export interface CardImagePoll {
  card: Card | null;
  ready: boolean;
  skip: () => void;
}

export interface CardImagePollOptions {
  /** Temps visible maximal avant `ready`, même sans illustration (défaut 25 s). */
  timeoutMs?: number;
  /** Délais entre deux lectures, le dernier se répète (défaut `PENDING_SCHEDULE`). */
  schedule?: readonly number[];
}

/**
 * S'abonne au sondeur partagé de la page (`lib/card-art-poll.ts`) : toutes les
 * cartes en attente d'une même page se lisent en UNE requête groupée par
 * échéance, jamais une requête par carte.
 */
export function useCardImagePoll(cardId: string | null, opts?: CardImagePollOptions): CardImagePoll {
  const timeoutMs = opts?.timeoutMs ?? IMAGE_POLL_TIMEOUT_MS;
  // Clé de valeur : un tableau recréé à chaque rendu ne doit pas réabonner.
  // Un barème vide donnerait `[0]` (requêtes sans délai) : on retombe sur le défaut.
  const scheduleKey = (opts?.schedule?.length ? opts.schedule : PENDING_SCHEDULE).join(',');
  const [card, setCard] = useState<Card | null>(null);
  const [ready, setReady] = useState(false);
  const [trackedCardId, setTrackedCardId] = useState(cardId);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  // Reset synchrone pendant le rendu (pas dans l'effet, qui déclencherait des
  // renders en cascade — même pattern que viewStage dans CardInspector.tsx).
  if (cardId !== trackedCardId) {
    setTrackedCardId(cardId);
    setCard(null);
    setReady(false);
  }

  useEffect(() => {
    if (!cardId) return;
    const unsubscribe = getCardArtPoller().subscribe(cardId, {
      timeoutMs,
      schedule: scheduleKey.split(',').map(Number),
      // `null` = carte absente de la réponse : on garde la dernière carte lue.
      onCard: (row) => {
        if (row) setCard(row);
      },
      onReady: () => setReady(true),
    });
    unsubscribeRef.current = unsubscribe;
    return () => {
      unsubscribe();
      unsubscribeRef.current = null;
    };
  }, [cardId, timeoutMs, scheduleKey]);

  function skip() {
    unsubscribeRef.current?.();
    unsubscribeRef.current = null;
    setReady(true);
  }

  return { card, ready, skip };
}
