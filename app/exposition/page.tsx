// app/exposition/page.tsx
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { ExpositionClient } from '@/components/card/ExpositionClient';
import { dormantDaysById } from '@/lib/dormancy';
import { countPhotosByCard } from '@/lib/journal';
import { getDodojoStatus } from '@/lib/dodojo/connection';
import { dodojoBaseUrl } from '@/lib/dodojo/oauth';
import { getRecentSyncEvents } from '@/lib/dodojo/sync-events';
import type { SyncEvent } from '@/lib/dodojo/return';
import type { DodojoStatus } from '@/lib/dodojo/shared';
import type { Card, Quest, QuestStep, Material } from '@/types';

export const metadata: Metadata = { title: 'Exposition' };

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

// Réserve vide ou non (état vide de l'Exposition, #190) : sans cartes exposées, le lien mène à l'Atelier si
// la Réserve est vide aussi. Lecture accessoire : en échec, on renvoie undefined (inconnu) et le lien
// reste celui de la Réserve, jamais l'Atelier par défaut.
async function getReserveCount(): Promise<number | undefined> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from('cards')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'DECK');
  if (error) {
    console.error('[exposition] compte de la Réserve illisible', error.message);
    return undefined;
  }
  return count ?? undefined;
}

// RG-25 : Dodojo est accessoire ici — une erreur de lecture masque le menu
// d'envoi (état « absent ») au lieu de faire échouer toute l'Exposition.
async function getDodojoView(): Promise<{ status: DodojoStatus; url: string }> {
  const url = dodojoBaseUrl();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'absent', url };
  try {
    return { status: await getDodojoStatus(supabase, user.id), url };
  } catch (error) {
    console.error('[exposition] statut Dodojo illisible', error instanceof Error ? error.message : error);
    return { status: 'absent', url };
  }
}

const SYNC_EVENTS_WINDOW_MS = 30 * 24 * 3600 * 1000;

// RG-26 : accessoire aussi — getRecentSyncEvents ne lève jamais ; le catch
// couvre la création du client.
async function getSyncEvents(): Promise<SyncEvent[]> {
  try {
    const supabase = await createClient();
    return await getRecentSyncEvents(supabase, new Date(Date.now() - SYNC_EVENTS_WINDOW_MS).toISOString());
  } catch (error) {
    console.error('[exposition] événements Dodojo illisibles', error instanceof Error ? error.message : error);
    return [];
  }
}

export default async function ExpositionPage() {
  const [{ cards, dormantDaysById, photoCountById }, dodojo, syncEvents] = await Promise.all([
    getExpositionData(),
    getDodojoView(),
    getSyncEvents(),
  ]);
  const reserveCount = cards.length === 0 ? await getReserveCount() : undefined;
  return (
    <ExpositionClient
      initialCards={cards}
      reserveCount={reserveCount}
      dormantDaysById={dormantDaysById}
      photoCountById={photoCountById}
      dodojo={dodojo}
      syncEvents={syncEvents}
    />
  );
}
