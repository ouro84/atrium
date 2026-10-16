'use client';

// components/ui/GlobalErrorContent.tsx
// Contenu de app/global-error.tsx (issue #187), séparé de la coquille <html>/<body>
// pour pouvoir être testé sans rendre <html> dans un <div>. Pas d'accès au cookie
// de thème ici (la coquille remplace le layout racine) : rendu jour, compromis assumé.
import { useEffect } from 'react';

interface GlobalErrorContentProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export function GlobalErrorContent({ error, reset }: GlobalErrorContentProps) {
  useEffect(() => {
    console.error('[GlobalError]', error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-xl font-semibold text-ink">Atrium est indisponible</h1>
      <p className="text-sm text-muted">
        Une erreur empêche l&apos;application de s&apos;ouvrir. Réessaie dans un instant.
      </p>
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
