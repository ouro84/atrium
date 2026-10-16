// app/reserve/page.tsx
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { ReserveClient } from '@/components/card/ReserveClient';
import type { Card } from '@/types';
import { MAX_HAND } from '@/lib/hand';
import { countPhotosByCard } from '@/lib/journal';

type CardWithProgress = Card & { questsTotal: number; questsCompleted: number };

async function getReserveData(): Promise<{ cards: CardWithProgress[]; expositionCount: number; photoCountById: Record<string, number> }> {
  const supabase = await createClient();

  const [
    { data: reserveCards, error: cardsError },
    { count: expositionCount, error: countError },
  ] = await Promise.all([
    supabase.from('cards').select('*').eq('status', 'DECK').order('created_at', { ascending: false }),
    supabase.from('cards').select('*', { count: 'exact', head: true }).eq('status', 'HAND'),
  ]);

  // D4 (issue #156) : une erreur ne doit jamais passer pour une Réserve vide.
  if (cardsError) throw new Error(cardsError.message);
  if (countError) throw new Error(countError.message);
  if (!reserveCards?.length) return { cards: [], expositionCount: expositionCount ?? 0, photoCountById: {} };

  const cardIds = reserveCards.map(c => c.id);
  const { data: quests, error: questsError } = await supabase
    .from('quests')
    .select('card_id, is_completed')
    .in('card_id', cardIds);
  if (questsError) throw new Error(questsError.message);

  // RG-23 : nombre de photos du journal, annoncé dans la confirmation de suppression.
  const { data: photos, error: photosError } = await supabase
    .from('card_photos')
    .select('card_id')
    .in('card_id', cardIds);
  if (photosError) throw new Error(photosError.message);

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

  return { cards, expositionCount: expositionCount ?? 0, photoCountById: countPhotosByCard(photos ?? []) };
}

export const metadata: Metadata = { title: 'Réserve' };

export default async function ReservePage() {
  const { cards, expositionCount, photoCountById } = await getReserveData();
  return <ReserveClient initialCards={cards} expositionFull={expositionCount >= MAX_HAND} photoCountById={photoCountById} />;
}
