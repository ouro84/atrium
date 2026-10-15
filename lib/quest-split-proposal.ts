// lib/quest-split-proposal.ts
// Proposition de découpage IA d'une quête (RG-24, issue #162). AUCUNE écriture :
// la proposition n'est jamais persistée, l'enregistrement passe par splitQuest
// (lib/quest-edit-actions.ts). Servie par POST /api/quest-split, volontairement
// PAS une Server Action : Next exécute les Server Actions d'un client une par
// une, une proposition de 90 s (SPLIT_BUDGET_MS) bloquerait coches, édition,
// envoi Dodojo et journal, et ne pourrait pas être annulée ; un fetch vers un
// Route Handler n'est pas mis en file et s'annule (AbortController).
// Module ordinaire (jamais 'use server'). Pas de relance automatique : un échec
// renvoie le message de la fiche (le retry/bascule de la cascade reste actif).
import { generateQuestSplit } from '@/lib/llm';
import { guardSplittableQuest, type ServerSupabase } from '@/lib/quest-guards';
import { SPLIT_MESSAGES, splitContextFrom } from '@/lib/quest-split';

export type SplitProposal = { steps: string[] } | { error: string };

export async function proposeQuestSplit(
  supabase: ServerSupabase,
  questId: string,
  cardId: string,
  startedAt: number = Date.now()
): Promise<SplitProposal> {
  const guard = await guardSplittableQuest(supabase, questId, cardId);
  if ('error' in guard) return { error: guard.error };

  const { data: quests, error } = await supabase
    .from('quests')
    .select('id, title')
    .eq('card_id', cardId)
    .order('sequence_order');
  if (error || !quests) {
    console.error('[proposeQuestSplit] quests:', error);
    return { error: SPLIT_MESSAGES.failed };
  }

  const ctx = splitContextFrom(
    guard.quest.card,
    { id: questId, title: guard.quest.title, instruction_details: guard.quest.instruction_details },
    quests as Array<{ id: string; title: string }>
  );
  try {
    return { steps: await generateQuestSplit(ctx, { startedAt }) };
  } catch (err) {
    console.error('[proposeQuestSplit] LLM:', err instanceof Error ? err.message : err);
    return { error: SPLIT_MESSAGES.failed };
  }
}
