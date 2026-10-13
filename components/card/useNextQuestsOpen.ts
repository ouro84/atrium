// components/card/useNextQuestsOpen.ts
'use client';

import { useState, useSyncExternalStore } from 'react';

// État replié/déplié du bandeau « Prochaines quêtes » (RG-21, issue #159).
export const NEXT_QUESTS_OPEN_KEY = 'atrium.nextQuests.open';
const DESKTOP_QUERY = '(min-width: 768px)';

const noopSubscribe = () => () => {};

function readStored(): boolean | null {
  try {
    const raw = window.localStorage.getItem(NEXT_QUESTS_OPEN_KEY);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return null;
  } catch (error) {
    console.warn('[NextQuests] lecture de localStorage impossible', error);
    return null;
  }
}

function writeStored(open: boolean): void {
  try {
    window.localStorage.setItem(NEXT_QUESTS_OPEN_KEY, String(open));
  } catch (error) {
    console.warn('[NextQuests] écriture dans localStorage impossible', error);
  }
}

// Replié par défaut sur desktop (md:), déplié sur mobile. Sans matchMedia
// (jsdom), replié : les tests qui ne stubbent rien voient la grille seule.
function defaultOpen(): boolean {
  if (typeof window.matchMedia !== 'function') return false;
  return !window.matchMedia(DESKTOP_QUERY).matches;
}

export function useNextQuestsOpen(): { open: boolean | null; toggle: () => void } {
  // false au rendu serveur et à l'hydratation, true ensuite : le serveur ne
  // connaît ni le viewport ni le stockage.
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [open, setOpen] = useState<boolean | null>(null);
  if (hydrated && open === null) {
    setOpen(readStored() ?? defaultOpen());
  }

  function toggle() {
    const next = !(open ?? false);
    setOpen(next);
    writeStored(next);
  }

  return { open, toggle };
}
