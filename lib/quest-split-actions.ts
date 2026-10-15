// lib/quest-split-actions.ts
// Proposition de découpage IA d'une quête (RG-24, issue #162). AUCUNE
// écriture : la proposition n'est jamais persistée, l'enregistrement passe par
// splitQuest (lib/quest-edit-actions.ts). Pas de relance automatique côté
// interface : un échec renvoie le message de la fiche, l'utilisateur relance
// s'il le souhaite (le retry/bascule interne de la cascade reste actif).
// Appelée depuis /exposition, dont elle hérite maxDuration = 300.
'use server';

import { createClient } from '@/lib/supabase/server';
import { getUserOrError } from '@/lib/auth-user';
import { generateQuestSplit } from '@/lib/llm';
import { guardSplittableQuest } from '@/lib/quest-guards';
import { SPLIT_MESSAGES, splitContextFrom } from '@/lib/quest-split';

export type SplitProposal = { steps: string[] } | { error: string };

export async function proposeQuestSplit(questId: string, cardId: string): Promise<SplitProposal> {
  const startedAt = Date.now();
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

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
