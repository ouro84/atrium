// lib/llm.split.test.ts
// Découpage IA (RG-24, issue #162) : prompt et schéma transmis, validation
// stricte traitée comme transitoire, échéance de 90 s (et non 270 s).
// Les adaptateurs fournisseurs sont moqués : aucun appel réel.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const callGemini = vi.fn();
const callGlm = vi.fn();
vi.mock('./llm-providers', async importOriginal => ({
  ...(await importOriginal<typeof import('./llm-providers')>()),
  callGemini: (...a: unknown[]) => callGemini(...a),
  callGlm: (...a: unknown[]) => callGlm(...a),
}));

import { generateQuestSplit, SPLIT_BUDGET_MS } from './llm';
import { SPLIT_RESPONSE_SCHEMA, type SplitContext } from './quest-split';

const CTX: SplitContext = {
  projectTitle: 'Refaire la salle de bain',
  category: 'Bricolage',
  questTitle: 'Poser le carrelage',
  questDetails: '',
  otherQuestTitles: [],
};
const ok = (steps: string[] = ['Poncer le mur', 'Poser la colle']) => JSON.stringify({ steps });
const never = () => new Promise<never>(() => {});
const modelsCalled = () => [...callGemini.mock.calls, ...callGlm.mock.calls].map(c => c[0]);

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(0);
  process.env.GLM_API_KEY = 'k';
});
afterEach(() => {
  vi.useRealTimers();
  for (const k of ['GEMINI_MODEL', 'GEMINI_MODELS', 'GLM_MODEL', 'GLM_API_KEY']) delete process.env[k];
});

describe('generateQuestSplit', () => {
  it('renvoie les libellés validés ; prompt du découpage et schéma { steps } transmis', async () => {
    callGemini.mockResolvedValueOnce(ok(['1. Poncer le mur', 'Poser la colle']));
    await expect(generateQuestSplit(CTX)).resolves.toEqual(['Poncer le mur', 'Poser la colle']);
    const [, prompt, schema] = callGemini.mock.calls[0];
    expect(prompt).toContain('"Poser le carrelage"');
    expect(schema).toBe(SPLIT_RESPONSE_SCHEMA);
  });

  it('sortie hors bornes → retry sur le même modèle puis modèle suivant', async () => {
    const one = ok(['Poncer le mur']);
    callGemini.mockResolvedValueOnce(one).mockResolvedValueOnce(one).mockResolvedValueOnce(ok());
    const p = generateQuestSplit(CTX);
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(p).resolves.toEqual(['Poncer le mur', 'Poser la colle']);
    expect(modelsCalled()).toEqual(['gemini-3.6-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  });

  it('échéance de 90 s : deux timeouts Gemini puis plus aucun appel, GLM compris', async () => {
    expect(SPLIT_BUDGET_MS).toBe(90_000);
    callGemini.mockImplementation(never);
    const p = generateQuestSplit(CTX);
    const assertion = expect(p).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(90_000);
    await assertion;
    expect(modelsCalled()).toEqual(['gemini-3.6-flash', 'gemini-3.5-flash-lite']);
    expect(callGlm).not.toHaveBeenCalled();
  });

  it('budgetMs: undefined explicite → garde l’échéance de 90 s (pas 270 s)', async () => {
    callGemini.mockImplementation(never);
    const p = generateQuestSplit(CTX, { budgetMs: undefined });
    const assertion = expect(p).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(90_000);
    await assertion;
    expect(modelsCalled()).toEqual(['gemini-3.6-flash', 'gemini-3.5-flash-lite']);
    expect(callGlm).not.toHaveBeenCalled();
  });

  it('run.startedAt est respecté (échéance mesurée depuis le début de la requête)', async () => {
    const p = generateQuestSplit(CTX, { startedAt: -86_000 });
    await expect(p).rejects.toThrow(/échéance/i);
    expect(modelsCalled()).toEqual([]);
  });
});
