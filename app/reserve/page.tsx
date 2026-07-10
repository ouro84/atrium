// app/reserve/page.tsx
import { createClient } from '@/lib/supabase/server';
import { ReserveClient } from '@/components/card/ReserveClient';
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

export default async function ReservePage() {
  const { cards, expositionCount } = await getReserveData();
  return <ReserveClient initialCards={cards} expositionFull={expositionCount >= 5} />;
}
