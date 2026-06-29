// app/deck/page.tsx
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { pickCard, deleteCard } from '@/lib/actions';
import { CardBase } from '@/components/card/CardBase';
import { getStage } from '@/lib/card-evolution';
import type { Card } from '@/types';

type CardWithProgress = Card & { questsTotal: number; questsCompleted: number };

async function getDeckData(): Promise<{ cards: CardWithProgress[]; handCount: number }> {
  const supabase = await createClient();

  const [{ data: deckCards }, { count: handCount }] = await Promise.all([
    supabase.from('cards').select('*').eq('status', 'DECK').order('created_at', { ascending: false }),
    supabase.from('cards').select('*', { count: 'exact', head: true }).eq('status', 'HAND'),
  ]);

  if (!deckCards) return { cards: [], handCount: 0 };

  const cardIds = deckCards.map(c => c.id);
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

  const cards: CardWithProgress[] = deckCards.map(c => ({
    ...(c as Card),
    questsTotal: questMap.get(c.id)?.total ?? 0,
    questsCompleted: questMap.get(c.id)?.completed ?? 0,
  }));

  return { cards, handCount: handCount ?? 0 };
}

// Server Action wrappers: form `action` must return void, not { error? }
async function pickCardAction(cardId: string): Promise<void> {
  'use server';
  const result = await pickCard(cardId);
  if (result.error) console.error('[pickCardAction]', result.error);
}

async function deleteCardAction(cardId: string): Promise<void> {
  'use server';
  const result = await deleteCard(cardId);
  if (result.error) console.error('[deleteCardAction]', result.error);
}

export default async function DeckPage() {
  const { cards, handCount } = await getDeckData();
  const handFull = handCount >= 5;

  if (cards.length === 0) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-12">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Deck</h1>
        <p className="text-sm text-muted">
          Ton deck est vide.{' '}
          <Link href="/lab" className="text-primary underline">Invoque une carte</Link>.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-12">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-ink">Deck</h1>
        {handFull && (
          <p role="status" className="rounded-md bg-surface px-3 py-1.5 text-xs text-muted">
            Main pleine (5/5) — libère un emplacement pour piocher
          </p>
        )}
      </div>

      <ul className="grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-4" role="list">
        {cards.map(card => (
          <li key={card.id} className="flex flex-col gap-3">
            <CardBase
              card={card}
              questsCompleted={card.questsCompleted}
              questsTotal={card.questsTotal}
              stage={getStage(card.questsCompleted, card.questsTotal)}
            />
            <div className="flex flex-col gap-2">
              <form action={pickCardAction.bind(null, card.id)}>
                <button
                  type="submit"
                  disabled={handFull}
                  aria-label={handFull ? 'Main pleine — impossible de piocher' : `Piocher ${card.name_base}`}
                  className="w-full rounded-md bg-primary px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {handFull ? 'Main pleine' : 'Piocher'}
                </button>
              </form>
              <form action={deleteCardAction.bind(null, card.id)}>
                <button
                  type="submit"
                  aria-label={`Supprimer ${card.name_base}`}
                  className="w-full rounded-md border border-surface-raised px-3 py-1.5 text-xs text-muted transition-colors hover:border-red-300 hover:text-red-600"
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
