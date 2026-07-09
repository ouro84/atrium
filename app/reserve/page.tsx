// app/reserve/page.tsx
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { pickCard, deleteCard } from '@/lib/actions';
import { CardBase } from '@/components/card/CardBase';
import { getStage } from '@/lib/card-evolution';
import type { Card } from '@/types';

type CardWithProgress = Card & { questsTotal: number; questsCompleted: number };

async function getReserveData(): Promise<{ cards: CardWithProgress[]; expositionCount: number }> {
  const supabase = await createClient();

  const [{ data: reserveCards }, { count: expositionCount }] = await Promise.all([
    supabase.from('cards').select('*').eq('status', 'DECK').order('created_at', { ascending: false }),
    supabase.from('cards').select('*', { count: 'exact', head: true }).eq('status', 'HAND'),
  ]);

  if (!reserveCards) return { cards: [], expositionCount: 0 };

  const cardIds = reserveCards.map(c => c.id);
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

  const cards: CardWithProgress[] = reserveCards.map(c => ({
    ...(c as Card),
    questsTotal: questMap.get(c.id)?.total ?? 0,
    questsCompleted: questMap.get(c.id)?.completed ?? 0,
  }));

  return { cards, expositionCount: expositionCount ?? 0 };
}

// Server Action wrappers: form `action` must return void, not { error? }
async function exposeCardAction(cardId: string): Promise<void> {
  'use server';
  const result = await pickCard(cardId);
  if (result.error) console.error('[exposeCardAction]', result.error);
}

async function deleteCardAction(cardId: string): Promise<void> {
  'use server';
  const result = await deleteCard(cardId);
  if (result.error) console.error('[deleteCardAction]', result.error);
}

export default async function ReservePage() {
  const { cards, expositionCount } = await getReserveData();
  const expositionFull = expositionCount >= 5;

  if (cards.length === 0) {
    return (
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Réserve</h1>
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted">Ta réserve est vide.</p>
          <Link
            href="/atelier"
            className="flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            Invoque une carte
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="mb-8 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <h1 className="font-display text-xl font-semibold text-ink">Réserve</h1>
        {expositionFull && (
          <p role="status" className="rounded-md bg-surface px-3 py-1.5 text-xs text-muted">
            Exposition pleine (5/5) — libère un emplacement pour exposer
          </p>
        )}
      </div>

      <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" role="list">
        {cards.map(card => (
          <li key={card.id} className="flex flex-col gap-3">
            <CardBase
              card={card}
              questsCompleted={card.questsCompleted}
              questsTotal={card.questsTotal}
              stage={getStage(card.questsCompleted, card.questsTotal)}
            />
            <div className="flex flex-col gap-2">
              <form action={exposeCardAction.bind(null, card.id)}>
                <button
                  type="submit"
                  disabled={expositionFull}
                  aria-label={expositionFull ? "Exposition pleine — impossible d'exposer" : `Exposer ${card.name_base}`}
                  className={
                    expositionFull
                      ? 'flex min-h-11 w-full cursor-not-allowed items-center justify-center rounded-md border border-surface-raised bg-surface-raised px-3 text-xs font-semibold text-muted'
                      : 'flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90'
                  }
                >
                  {expositionFull ? 'Exposition pleine' : 'Exposer'}
                </button>
              </form>
              <form action={deleteCardAction.bind(null, card.id)}>
                <button
                  type="submit"
                  aria-label={`Supprimer ${card.name_base}`}
                  className="flex min-h-11 w-full items-center justify-center rounded-md border border-surface-raised px-3 text-xs text-muted transition-colors hover:border-danger-dim hover:text-danger"
                >
                  Supprimer
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
