import { createClient } from '@/lib/supabase/server';
import { CardBase } from '@/components/card/CardBase';
import type { Card } from '@/types';

export default async function PantheonPage() {
  const supabase = await createClient();

  const { data: cards, error } = await supabase
    .from('cards')
    .select('*')
    .eq('status', 'ARCHIVED')
    .order('created_at', { ascending: false });

  if (error) {
    return (
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Panthéon</h1>
        <p role="alert" className="text-sm text-red-600">Erreur de chargement. Réessaie.</p>
      </div>
    );
  }

  if (!cards?.length) {
    return (
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <h1 className="font-display mb-4 text-xl font-semibold text-ink">Panthéon</h1>
        <p className="text-sm text-muted">
          Aucune carte terminée pour l&apos;instant. Complète toutes les quêtes d&apos;une carte pour la voir ici.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-ink">Panthéon</h1>
        <span className="font-mono text-xs text-muted">
          {cards.length} carte{cards.length > 1 ? 's' : ''} terminée{cards.length > 1 ? 's' : ''}
        </span>
      </div>

      <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" role="list">
        {cards.map(card => (
          <li key={card.id} aria-label={(card as Card).name_base}>
            <CardBase
              card={card as Card}
              questsCompleted={1}
              questsTotal={1}
              stage="shiny"
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
