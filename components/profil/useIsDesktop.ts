// components/profil/useIsDesktop.ts
// Vrai dès 48rem (768 px). Lu par useSyncExternalStore : le rendu serveur et l'hydratation partent
// de `false` (aucun écart d'hydratation), le client se corrige ensuite. Sans `window.matchMedia`
// (jsdom) : `false`.
import { useSyncExternalStore } from 'react';

const QUERY = '(min-width: 48rem)';

function hasMatchMedia(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function';
}

function subscribe(onChange: () => void): () => void {
  if (!hasMatchMedia()) return () => {};
  const mql = window.matchMedia(QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

function getSnapshot(): boolean {
  return hasMatchMedia() ? window.matchMedia(QUERY).matches : false;
}

export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
