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

export function useCardImagePoll(cardId: string | null): CardImagePoll {
  const [card, setCard] = useState<Card | null>(null);
  const [ready, setReady] = useState(false);
  const skippedRef = useRef(false);

  useEffect(() => {
    setCard(null);
    setReady(false);
    if (!cardId) return;

    skippedRef.current = false;
    let cancelled = false;
    const supabase = createClient();
    const deadline = Date.now() + IMAGE_POLL_TIMEOUT_MS;

    async function tick(): Promise<void> {
      if (cancelled || skippedRef.current) return;
      const { data } = await supabase.from('cards').select('*').eq('id', cardId).single();
      if (cancelled || skippedRef.current) return;

      const fetched = (data as Card | null) ?? null;
      setCard(fetched);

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
  }, [cardId]);

  function skip() {
    skippedRef.current = true;
    setReady(true);
  }

  return { card, ready, skip };
}
