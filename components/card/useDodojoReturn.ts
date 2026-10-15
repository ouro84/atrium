// components/card/useDodojoReturn.ts
// RG-26 : au chargement de l'Exposition, toast des éléments cochés via Dodojo
// depuis la dernière visite et célébration rejouée sur une montée de stade.
// localStorage peut être indisponible (navigation privée) : jamais d'erreur.
'use client';

import { useEffect, useRef } from 'react';
import {
  LAST_VISIT_KEY, SEEN_STAGES_KEY, parseSeenStages, stageRises, syncReturnMessage, type SyncEvent,
} from '@/lib/dodojo/return';
import type { CardStage } from '@/types';

const RETURN_TOAST_MS = 8000;

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    console.warn('[useDodojoReturn] lecture localStorage', error instanceof Error ? error.message : error);
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch (error) {
    console.warn('[useDodojoReturn] écriture localStorage', error instanceof Error ? error.message : error);
  }
}

export function useDodojoReturn({
  stages,
  events,
  celebrate,
  showToast,
}: {
  stages: Record<string, CardStage>;
  events: SyncEvent[];
  celebrate: (cardId: string) => void;
  showToast: (message: string, options?: { durationMs?: number }) => void;
}): void {
  const done = useRef(false);
  const stagesKey = JSON.stringify(stages);
  // Valeurs courantes lues par l'effet de montage, sans en faire des dépendances.
  const latest = useRef({ stages, events, celebrate, showToast });
  useEffect(() => {
    latest.current = { stages, events, celebrate, showToast };
  });

  // Une fois par chargement : comparer AVANT de mémoriser.
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const current = latest.current;
    const message = syncReturnMessage(current.events, readStorage(LAST_VISIT_KEY));
    if (message) current.showToast(message, { durationMs: RETURN_TOAST_MS });
    for (const cardId of stageRises(parseSeenStages(readStorage(SEEN_STAGES_KEY)), current.stages)) {
      current.celebrate(cardId);
    }
    writeStorage(LAST_VISIT_KEY, new Date().toISOString());
  }, []);

  // Stades vus mémorisés à chaque changement : une coche faite pendant la
  // visite ne rejouera pas sa célébration au prochain chargement.
  useEffect(() => {
    writeStorage(SEEN_STAGES_KEY, stagesKey);
  }, [stagesKey]);
}
