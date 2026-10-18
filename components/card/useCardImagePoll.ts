'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { Card } from '@/types';

export const IMAGE_POLL_INTERVAL_MS = 1800;
export const IMAGE_POLL_TIMEOUT_MS = 25000;

export interface CardImagePoll {
  card: Card | null;
  ready: boolean;
  skip: () => void;
}

export function useCardImagePoll(cardId: string | null, opts?: { timeoutMs?: number }): CardImagePoll {
  const timeoutMs = opts?.timeoutMs ?? IMAGE_POLL_TIMEOUT_MS;
  const [card, setCard] = useState<Card | null>(null);
  const [ready, setReady] = useState(false);
  const [trackedCardId, setTrackedCardId] = useState(cardId);
  const skippedRef = useRef(false);

  // Reset synchrone pendant le rendu (pas dans l'effet, qui déclencherait des
  // renders en cascade — même pattern que viewStage dans CardInspector.tsx).
  if (cardId !== trackedCardId) {
    setTrackedCardId(cardId);
    setCard(null);
    setReady(false);
  }

  useEffect(() => {
    if (!cardId) return;

    skippedRef.current = false;
    let cancelled = false;
    const supabase = createClient();
    const deadline = Date.now() + timeoutMs;

    async function tick(): Promise<void> {
      if (cancelled || skippedRef.current) return;
      let fetched: Card | null = null;
      try {
        const { data } = await supabase.from('cards').select('*').eq('id', cardId).single();
        fetched = (data as Card | null) ?? null;
      } catch (err) {
        // Un rejet (réseau, SW) ne doit jamais figer le poll : sans ce catch,
        // `ready` restait false pour toujours et la carte restait en attente.
        console.error('[useCardImagePoll] fetch failed', err);
      }
      if (cancelled || skippedRef.current) return;

      if (fetched) setCard(fetched);

      if (fetched?.image_url_base || Date.now() >= deadline) {
        setReady(true);
        return;
      }
      setTimeout(tick, IMAGE_POLL_INTERVAL_MS);
    }

    tick();

    return () => {
      cancelled = true;
    };
  }, [cardId, timeoutMs]);

  function skip() {
    skippedRef.current = true;
    setReady(true);
  }

  return { card, ready, skip };
}
