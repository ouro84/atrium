// app/pantheon/page.tsx
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { PantheonClient } from '@/components/card/PantheonClient';
import { RoomTitle } from '@/components/ui/RoomTitle';
import { computeCardStats } from '@/lib/stats';
import { countPhotosByCard } from '@/lib/journal';
import type { Card, Quest, QuestStep, Material } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

async function getPantheonData(): Promise<{ cards: CardFull[]; error: boolean; photoCountById: Record<string, number> }> {
  const supabase = await createClient();

  const { data: cards, error: cardsError } = await supabase
    .from('cards')
    .select('*')
    .eq('status', 'ARCHIVED')
    .order('created_at', { ascending: false });

  if (cardsError) return { cards: [], error: true, photoCountById: {} };
  if (!cards?.length) return { cards: [], error: false, photoCountById: {} };

  const cardIds = cards.map(c => c.id);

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
    // RG-23 : compte affiché dans l'onglet « Journal (n) ».
    supabase.from('card_photos').select('card_id').in('card_id', cardIds),
  ]);
  if (questsError || materialsError || photosError) return { cards: [], error: true, photoCountById: {} };

  const questsWithSteps = (quests ?? []).map(q => {
    const { quest_steps, ...rest } = q as Quest & { quest_steps?: QuestStep[] };
    return { ...(rest as Quest), steps: quest_steps ?? [] };
  });

  return {
    error: false,
    photoCountById: countPhotosByCard(photos ?? []),
    cards: cards.map(c => ({
      ...(c as Card),
      quests: questsWithSteps.filter(q => q.card_id === c.id),
      materials: (materials ?? []).filter(m => m.card_id === c.id) as Material[],
    })),
  };
}

export const metadata: Metadata = { title: 'Panthéon' };

export default async function PantheonPage() {
  const { cards, error, photoCountById } = await getPantheonData();

  if (error) {
    return (
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <RoomTitle className="mb-8" title="Panthéon" />
        <p role="alert" className="text-sm text-danger">Erreur de chargement. Réessaie.</p>
      </div>
    );
  }

  if (!cards?.length) {
    return (
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <RoomTitle className="mb-8" title="Panthéon" />
        <div className="flex flex-col items-start gap-1">
          <p className="text-sm text-muted">Aucune carte terminée pour l&apos;instant.</p>
          <p className="text-sm text-muted">Complète toutes les quêtes d&apos;une carte pour la voir ici.</p>
        </div>
      </div>
    );
  }

  return <PantheonClient initialCards={cards} stats={computeCardStats(cards)} photoCountById={photoCountById} />;
}
