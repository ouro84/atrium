// app/reserve/page.tsx
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { ReserveClient } from '@/components/card/ReserveClient';
import type { Card, Material, Quest, QuestStep, ReserveCard } from '@/types';
import { MAX_HAND } from '@/lib/hand';
import { countPhotosByCard } from '@/lib/journal';

async function getReserveData(): Promise<{ cards: ReserveCard[]; expositionCount: number; photoCountById: Record<string, number> }> {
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

  // #192 : la fiche en lecture seule montre quêtes (avec sous-étapes) et matériel ;
  // RG-23 : nombre de photos du journal (onglet « Journal (n) », confirmation de suppression).
  const [
    { data: quests, error: questsError },
    { data: materials, error: materialsError },
    { data: photos, error: photosError },
  ] = await Promise.all([
    supabase
      .from('quests')
      .select('*, quest_steps(*)')
      .in('card_id', cardIds)
      .order('sequence_order')
      .order('sequence_order', { foreignTable: 'quest_steps' }),
    supabase.from('materials').select('*').in('card_id', cardIds),
    supabase.from('card_photos').select('card_id').in('card_id', cardIds),
  ]);
  if (questsError) throw new Error(questsError.message);
  if (materialsError) throw new Error(materialsError.message);
  if (photosError) throw new Error(photosError.message);

  const questsWithSteps = (quests ?? []).map(q => {
    const { quest_steps, ...rest } = q as Quest & { quest_steps?: QuestStep[] };
    return { ...(rest as Quest), steps: quest_steps ?? [] };
  });

  const cards: ReserveCard[] = reserveCards.map(c => ({
    ...(c as Card),
    quests: questsWithSteps.filter(q => q.card_id === c.id),
    materials: (materials ?? []).filter(m => m.card_id === c.id) as Material[],
  }));

  return { cards, expositionCount: expositionCount ?? 0, photoCountById: countPhotosByCard(photos ?? []) };
}

export const metadata: Metadata = { title: 'Réserve' };

export default async function ReservePage() {
  const { cards, expositionCount, photoCountById } = await getReserveData();
  return <ReserveClient initialCards={cards} expositionFull={expositionCount >= MAX_HAND} photoCountById={photoCountById} />;
}
