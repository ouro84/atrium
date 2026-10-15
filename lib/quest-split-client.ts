// lib/quest-split-client.ts
// Appel navigateur de la proposition de découpage IA (RG-24, issue #162) :
// POST /api/quest-split par fetch, interruptible (AbortController). Route
// Handler et non Server Action : une proposition de 90 s ne doit pas bloquer
// les coches et l'édition (voir lib/CLAUDE.md, entrée RG-24).
import type { SplitProposal } from '@/lib/quest-split-proposal';
import { SPLIT_MESSAGES } from '@/lib/quest-split';

type SplitResponseBody = { steps?: unknown; error?: unknown } | null;

// Ne lève que si `signal` a été interrompu : l'appelant ignore alors la
// réponse. Tout autre échec devient le message de la fiche, sauf une 422,
// dont le texte (inéligibilité, quête introuvable, échec LLM) est affiché tel quel.
export async function requestQuestSplit(questId: string, cardId: string, signal: AbortSignal): Promise<SplitProposal> {
  let res: Response;
  try {
    res = await fetch('/api/quest-split', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questId, cardId }),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    console.error('[requestQuestSplit] réseau', error instanceof Error ? error.message : error);
    return { error: SPLIT_MESSAGES.failed };
  }

  let body: SplitResponseBody = null;
  try {
    body = (await res.json()) as SplitResponseBody;
  } catch (error) {
    if (signal.aborted) throw error;
    console.error('[requestQuestSplit] réponse illisible', res.status);
    return { error: SPLIT_MESSAGES.failed };
  }

  const steps = body?.steps;
  if (res.ok && Array.isArray(steps) && steps.every((s): s is string => typeof s === 'string')) {
    return { steps };
  }
  if (res.status === 422 && typeof body?.error === 'string') return { error: body.error };
  console.error('[requestQuestSplit] réponse inattendue', res.status);
  return { error: SPLIT_MESSAGES.failed };
}
