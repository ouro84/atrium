import { createClient } from '@/lib/supabase/server';
import { CardBase } from '@/components/card/CardBase';
import { getStage } from '@/lib/card-evolution';
import type { Card } from '@/types';

type CardWithProgress = Card & { questsTotal: number; questsCompleted: number };

async function getPantheonData(): Promise<{ cards: CardWithProgress[]; error: boolean }> {
  const supabase = await createClient();

  const { data: cards, error } = await supabase
    .from('cards')
    .select('*')
    .eq('status', 'ARCHIVED')
    .order('created_at', { ascending: false });

  if (error) return { cards: [], error: true };
  if (!cards?.length) return { cards: [], error: false };

  const cardIds = cards.map(c => c.id);
  const { data: quests } = await supabase
    .from('quests')
    .select('card_id, is_completed')
    .in('card_id', cardIds);

  const questMap = new Map<string, { total: number; completed: number }>();
  for (const q of quests ?? []) {
    const entry = questMap.get(q.card_id) ?? { total: 0, completed: 0 };
    entry.total++;
    if (q.is_completed) entry.completed++;
    questMap.set(q.card_id, entry);
  }

  return {
    error: false,
    cards: cards.map(c => ({
      ...(c as Card),
      questsTotal: questMap.get(c.id)?.total ?? 0,
      questsCompleted: questMap.get(c.id)?.completed ?? 0,
    })),
  };
}

export default async function PantheonPage() {
  const { cards, error } = await getPantheonData();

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
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Panthéon</h1>
        <div className="flex flex-col items-start gap-1">
          <p className="text-sm text-muted">Aucune carte terminée pour l&apos;instant.</p>
          <p className="text-sm text-muted">Complète toutes les quêtes d&apos;une carte pour la voir ici.</p>
        </div>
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
          <li key={card.id} aria-label={card.name_base}>
            <CardBase
              card={card}
              questsCompleted={card.questsCompleted}
              questsTotal={card.questsTotal}
              stage={getStage(card.questsCompleted, card.questsTotal)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
