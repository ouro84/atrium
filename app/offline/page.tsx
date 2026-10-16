import type { Metadata } from 'next';
import { Logo } from '@/components/ui/Logo';

export const metadata: Metadata = { title: 'Hors ligne' };

export default function OfflinePage() {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-4 px-6 py-24 text-center">
      <Logo size={48} decorative={false} className="text-primary" />
      <h1 className="font-display text-xl font-semibold text-ink">Pas de connexion</h1>
      <p className="text-sm text-muted">
        Atrium a besoin d’une connexion pour afficher tes cartes. Réessaie une fois reconnecté.
      </p>
    </div>
  );
}
