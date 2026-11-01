'use client';

// Attente de l'illustration de base du reveal (issue #194, PR a). Dévoiler une
// carte dont la créature surgit quelques secondes plus tard tue le moment : on
// attend donc que les images du stade de base soient chargées ET décodées, sous
// un plafond de REVEAL_ART_TIMEOUT_MS : 45 s de temps VISIBLE pour le sondage
// (pause onglet caché, voir lib/card-art-poll.ts), tandis que le préchargement
// garde 45 s en temps réel depuis l'arrivée du cardId. Au plafond, ou si une
// image échoue, la carte est dévoilée quand même : CardBase gère le repli
// (RG-10, onError).

import { useEffect, useRef, useState } from 'react';
import { useCardImagePoll } from '@/components/card/useCardImagePoll';
import { REVEAL_ART_TIMEOUT_MS, revealArtUrls } from '@/lib/reveal';
import { REVEAL_SCHEDULE } from '@/lib/card-art-poll';
import type { Card } from '@/types';

/** Résout quand chaque image est décodée ou en échec, ou au bout de timeoutMs. Ne rejette jamais. */
export function preloadImages(urls: string[], timeoutMs: number): Promise<void> {
  if (urls.length === 0) return Promise.resolve();
  const loads = urls.map(
    url =>
      new Promise<void>(resolve => {
        const img = new Image();
        const done = () => resolve();
        if (typeof img.decode === 'function') {
          img.src = url;
          img.decode().then(done, done);
        } else {
          img.onload = done;
          img.onerror = done;
          img.src = url;
        }
      })
  );
  return new Promise(resolve => {
    const timer = setTimeout(resolve, timeoutMs);
    Promise.allSettled(loads).then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

export function useRevealArt(cardId: string | null): { card: Card | null; artReady: boolean } {
  const poll = useCardImagePoll(cardId, { timeoutMs: REVEAL_ART_TIMEOUT_MS, schedule: REVEAL_SCHEDULE });
  const startedAtRef = useRef(0);
  const [preloadedKey, setPreloadedKey] = useState<string | null>(null);

  useEffect(() => {
    if (cardId) startedAtRef.current = Date.now();
  }, [cardId]);

  const card = poll.card;
  const id = card?.id;
  const type = card?.type;
  const imageUrl = card?.image_url_base ?? null;
  const cutoutUrl = card?.cutout_url_base ?? null;
  const urls = id && type ? revealArtUrls({ id, type, image_url_base: imageUrl, cutout_url_base: cutoutUrl }) : [];
  const key = urls.join('|');

  useEffect(() => {
    if (!id || !type || !imageUrl) return;
    let cancelled = false;
    const toLoad = revealArtUrls({ id, type, image_url_base: imageUrl, cutout_url_base: cutoutUrl });
    const remaining = Math.max(0, startedAtRef.current + REVEAL_ART_TIMEOUT_MS - Date.now());
    preloadImages(toLoad, remaining).then(() => {
      if (!cancelled) setPreloadedKey(toLoad.join('|'));
    });
    return () => {
      cancelled = true;
    };
  }, [id, type, imageUrl, cutoutUrl]);

  // Plafond atteint sans carte lisible (fetch en échec) : prête quand même, le
  // conteneur mène alors à la salle plutôt que d'attendre sans fin.
  const artReady = imageUrl ? preloadedKey === key : poll.ready;
  return { card, artReady };
}
