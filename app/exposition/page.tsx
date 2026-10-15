// app/exposition/page.tsx
import { createClient } from '@/lib/supabase/server';
import { ExpositionClient } from '@/components/card/ExpositionClient';
import { dormantDaysById } from '@/lib/dormancy';
import { countPhotosByCard } from '@/lib/journal';
import type { Card, Quest, QuestStep, Material } from '@/types';

// Les Server Actions invoquées depuis cette page (generateMissingStage,
// regenerateCardImage, regenerateCard, et l'after() RG-20 d'addQuest)
// héritent de ce plafond : leurs échéances de 270 s (LLM) et 290 s (images)
// le supposent, comme pour /api/generate (issues #150, #158).
export const maxDuration = 300;

type CardFull = Card & {
  quests: Quest[];
  materials: Material[];
};

async function getExpositionData(): Promise<{
  cards: CardFull[];
  dormantDaysById: Record<string, number>;
  photoCountById: Record<string, number>;
}> {
  const supabase = await createClient();

  const { data: cards, error: cardsError } = await supabase
    .from('cards')
    .select('*')
    .eq('status', 'HAND')
    .order('created_at', { ascending: true });

  if (cardsError) throw new Error(cardsError.message);
  if (!cards?.length) return { cards: [], dormantDaysById: {}, photoCountById: {} };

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
  if (questsError) throw new Error(questsError.message);
  if (materialsError) throw new Error(materialsError.message);
  if (photosError) throw new Error(photosError.message);

  const questsWithSteps = (quests ?? []).map(q => {
    const { quest_steps, ...rest } = q as Quest & { quest_steps?: QuestStep[] };
    return { ...(rest as Quest), steps: quest_steps ?? [] };
  });

  const full = cards.map(c => ({
    ...(c as Card),
    quests: questsWithSteps.filter(q => q.card_id === c.id),
    materials: (materials ?? []).filter(m => m.card_id === c.id) as Material[],
  }));
  // RG-22 : « maintenant » vient du serveur (pas de Date.now() au rendu client).
  return {
    cards: full,
    dormantDaysById: dormantDaysById(full, Date.now()),
    photoCountById: countPhotosByCard(photos ?? []),
  };
}

export default async function ExpositionPage() {
  const { cards, dormantDaysById, photoCountById } = await getExpositionData();
  return <ExpositionClient initialCards={cards} dormantDaysById={dormantDaysById} photoCountById={photoCountById} />;
}
