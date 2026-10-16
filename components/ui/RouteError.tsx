'use client';

// components/ui/RouteError.tsx
// État d'erreur partagé des salles (error.tsx, issue #187).
import { useEffect } from 'react';

interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export function RouteError({ error, reset }: RouteErrorProps) {
  useEffect(() => {
    console.error('[RouteError]', error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-xl font-semibold text-ink">Cette salle n&apos;a pas pu s&apos;ouvrir</h1>
      <p className="text-sm text-muted">Une erreur est survenue. Réessaie dans un instant.</p>
      <button
        type="button"
        onClick={reset}
        className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90"
      >
        Réessayer
      </button>
    </div>
  );
}
