'use client';

import { useEffect, useRef, useState } from 'react';
import type { Serwist as SerwistInstance } from '@serwist/window';

export function UpdateToast() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const serwistRef = useRef<SerwistInstance | null>(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let cancelled = false;
    import('@serwist/window').then(({ Serwist }) => {
      if (cancelled) return;
      const serwist = new Serwist('/sw.js');
      serwistRef.current = serwist;
      serwist.addEventListener('waiting', () => setUpdateAvailable(true));
      serwist.addEventListener('controlling', () => window.location.reload());
      serwist.register().catch(() => {
        // Pas de SW en dev sans `npm run dev:pwa` (voir CLAUDE.md) — ignorer.
      });
    });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-[var(--z-toast)] flex -translate-x-1/2 items-center gap-3 rounded-md border border-surface-raised bg-surface px-4 py-3 text-sm shadow-lg"
    >
      <span className="text-ink">Nouvelle version disponible</span>
      <button
        type="button"
        onClick={() => serwistRef.current?.messageSkipWaiting()}
        className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
      >
        Rafraîchir
      </button>
    </div>
  );
}
