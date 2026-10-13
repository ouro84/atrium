// lib/mock-generate.ts
// Mode mock dev de /api/generate (GENERATE_MOCK_MODE=true, jamais actif en
// build de prod — voir app/api/generate/route.ts) : duplique un fixture
// synthétique (scripts/dev-mock/mock-cards.json, texte Lorem Ipsum + logo
// Atrium en guise d'illustration — un par rareté SR/SSR/UR/LR) au lieu
// d'appeler Gemini/image-gen. Permet de rejouer le reveal (Atelier) et
// d'évaluer le rendu holo/holo-suprême sans consommer de quota LLM/image.
import mockCards from '@/scripts/dev-mock/mock-cards.json';
import type { createClient } from '@/lib/supabase/server';
import type { CardType, CardRarity } from '@/types';
import { MAX_HAND } from '@/lib/hand';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type MockCardResult =
  | { cardId: string; status: 'HAND' | 'DECK' }
  | { error: string };

export async function createMockCardRecord(
  supabase: SupabaseClient,
  userId: string,
  category: string,
  element: CardType,
  rarity?: CardRarity
): Promise<MockCardResult> {
  // Respecte la rareté forcée par l'utilisateur (Options avancées) si fournie —
  // un seul fixture par rareté, donc le tirage devient déterministe dans ce cas.
  const candidates = rarity ? mockCards.filter(f => f.card.rarity === rarity) : mockCards;
  const pool = candidates.length > 0 ? candidates : mockCards;
  const fixture = pool[Math.floor(Math.random() * pool.length)];

  // Même règle RG-01a que createCardRecord (lib/card-creation.ts).
  const { count: handCount } = await supabase
    .from('cards')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'HAND');
  const status: 'HAND' | 'DECK' = (handCount ?? 0) < MAX_HAND ? 'HAND' : 'DECK';

  const { data: card, error: cardError } = await supabase
    .from('cards')
    .insert({ ...fixture.card, type: element, category, status, user_id: userId })
    .select()
    .single();
  if (cardError || !card) return { error: 'Mock : insert carte échoué' };

  const { data: insertedQuests, error: questsError } = await supabase
    .from('quests')
    .insert(
      fixture.quests.map(q => ({
        sequence_order: q.sequence_order,
        title: q.title,
        instruction_details: q.instruction_details,
        card_id: card.id,
        is_completed: false, // reveal "frais" : progression repart de zéro
      }))
    )
    .select();
  if (questsError || !insertedQuests) {
    await supabase.from('cards').delete().eq('id', card.id);
    return { error: 'Mock : insert quêtes échoué' };
  }

  if (fixture.steps.length > 0) {
    const stepsToInsert = fixture.steps.flatMap(s => {
      const quest = (insertedQuests as { id: string; sequence_order: number }[]).find(
        q => q.sequence_order === s.quest_sequence_order
      );
      if (!quest) return [];
      return [{ quest_id: quest.id, sequence_order: s.sequence_order, label: s.label, is_completed: false }];
    });
    const { error: stepsError } = await supabase.from('quest_steps').insert(stepsToInsert);
    if (stepsError) {
      await supabase.from('cards').delete().eq('id', card.id);
      return { error: 'Mock : insert sous-étapes échoué' };
    }
  }

  const { error: materialsError } = await supabase
    .from('materials')
    .insert(fixture.materials.map(m => ({ ...m, card_id: card.id })));
  if (materialsError) {
    await supabase.from('cards').delete().eq('id', card.id);
    return { error: 'Mock : insert matériaux échoué' };
  }

  return { cardId: card.id, status };
}
