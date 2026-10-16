'use client';

// app/global-error.tsx
// Dernier filet : remplace le layout racine, donc ses propres <html>/<body> et
// l'import de globals.css. Actif seulement en build de prod (en dev, Next affiche
// son overlay). Le contenu vit dans GlobalErrorContent (testé par rendu unitaire).
import { GlobalErrorContent } from '@/components/ui/GlobalErrorContent';
import './globals.css';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="fr">
      <body>
        <GlobalErrorContent error={error} reset={reset} />
      </body>
    </html>
  );
}
