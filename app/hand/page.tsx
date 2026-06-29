// app/hand/page.tsx
import { createClient } from '@/lib/supabase/server';
import { HandClient } from '@/components/card/HandClient';
import type { Card, Quest, Material } from '@/types';

type CardFull = Card & {
  quests: Quest[];
  materials: Material[];
};

async function getHandData(): Promise<CardFull[]> {
  const supabase = await createClient();

  const { data: cards, error: cardsError } = await supabase
    .from('cards')
    .select('*')
    .eq('status', 'HAND')
    .order('created_at', { ascending: true });

  if (cardsError) throw new Error(cardsError.message);
  if (!cards?.length) return [];

  const cardIds = cards.map(c => c.id);

  const [{ data: quests, error: questsError }, { data: materials, error: materialsError }] = await Promise.all([
    supabase.from('quests').select('*').in('card_id', cardIds).order('sequence_order'),
    supabase.from('materials').select('*').in('card_id', cardIds),
  ]);
  if (questsError) throw new Error(questsError.message);
  if (materialsError) throw new Error(materialsError.message);

  return cards.map(c => ({
    ...(c as Card),
    quests: (quests ?? []).filter(q => q.card_id === c.id) as Quest[],
    materials: (materials ?? []).filter(m => m.card_id === c.id) as Material[],
  }));
}

export default async function HandPage() {
  const cards = await getHandData();
  return <HandClient initialCards={cards} />;
}
