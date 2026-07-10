// app/pantheon/page.tsx
import { createClient } from '@/lib/supabase/server';
import { PantheonClient } from '@/components/card/PantheonClient';
import { computeCardStats } from '@/lib/stats';
import type { Card, Quest, QuestStep, Material } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

async function getPantheonData(): Promise<{ cards: CardFull[]; error: boolean }> {
  const supabase = await createClient();

  const { data: cards, error: cardsError } = await supabase
    .from('cards')
    .select('*')
    .eq('status', 'ARCHIVED')
    .order('created_at', { ascending: false });

  if (cardsError) return { cards: [], error: true };
  if (!cards?.length) return { cards: [], error: false };

  const cardIds = cards.map(c => c.id);

  const [{ data: quests, error: questsError }, { data: materials, error: materialsError }] = await Promise.all([
    supabase
      .from('quests')
      .select('*, quest_steps(*)')
      .in('card_id', cardIds)
      .order('sequence_order')
      .order('sequence_order', { foreignTable: 'quest_steps' }),
    supabase.from('materials').select('*').in('card_id', cardIds),
  ]);
  if (questsError || materialsError) return { cards: [], error: true };

  const questsWithSteps = (quests ?? []).map(q => {
    const { quest_steps, ...rest } = q as Quest & { quest_steps?: QuestStep[] };
    return { ...(rest as Quest), steps: quest_steps ?? [] };
  });

  return {
    error: false,
    cards: cards.map(c => ({
      ...(c as Card),
      quests: questsWithSteps.filter(q => q.card_id === c.id),
      materials: (materials ?? []).filter(m => m.card_id === c.id) as Material[],
    })),
  };
}

export default async function PantheonPage() {
  const { cards, error } = await getPantheonData();

  if (error) {
    return (
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Panthéon</h1>
        <p role="alert" className="text-sm text-danger">Erreur de chargement. Réessaie.</p>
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

  return <PantheonClient initialCards={cards} stats={computeCardStats(cards)} />;
}
