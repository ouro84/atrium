// lib/llm.generate.test.ts
// Cascade LLM (issue #150) : ordre, bascule, retry, timeouts, échéance.
// Les adaptateurs fournisseurs sont moqués : on teste l'orchestration seule.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const callGemini = vi.fn();
const callGlm = vi.fn();
vi.mock('./llm-providers', async importOriginal => ({
  ...(await importOriginal<typeof import('./llm-providers')>()),
  callGemini: (...a: unknown[]) => callGemini(...a),
  callGlm: (...a: unknown[]) => callGlm(...a),
}));

import { generateCard, generateStage, resolveCascade, DEFAULT_CASCADE, SMOKE_TEST_MODEL, SMOKE_TEST_CASCADE } from './llm';
import { LlmCallError } from './llm-providers';
import { resolveCreatureDesign } from '@/lib/creature-design';

const DESIGN = resolveCreatureDesign({ title: 't', element: 'FIRE' });
const VALID = {
  card: {
    rarity: 'SSR', hp: 40, name_base: 'Titan', lore_base: 'Lore',
    name_nv1: 'Titan II', lore_nv1: 'Lore 2', image_prompt_nv1: 'larger',
    name_nv2: 'Titan III', lore_nv2: 'Lore 3', image_prompt_nv2: 'huge',
    attack_1_name: 'Frappe', attack_1_dmg: 20,
    creature_identity: 'stocky ember-scaled creature', image_prompt_base: 'small',
  },
  quests: Array.from({ length: 3 }, (_, i) => ({ sequence_order: i + 1, title: `Q${i + 1}`, instruction_details: 'D' })),
  materials: [{ name: 'Perceuse', quantity: '1' }],
};
const ok = () => JSON.stringify(VALID);
const switchErr = () => new LlmCallError('quota', true);
const transientErr = () => new LlmCallError('réseau', false);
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

describe('resolveCascade', () => {
  it('cascade par défaut : 4 Gemini non dépréciés puis 2 GLM gratuits', () => {
    expect(resolveCascade().map(m => `${m.provider}:${m.id}`)).toEqual([
      'gemini:gemini-3.6-flash', 'gemini:gemini-3.5-flash-lite', 'gemini:gemini-2.5-flash',
      'gemini:gemini-2.5-flash-lite', 'glm:glm-4.7-flash', 'glm:glm-4.5-flash',
    ]);
    expect(resolveCascade()).toEqual(DEFAULT_CASCADE);
  });

  it('aucun modèle déprécié, smoke compris', () => {
    const deprecated = ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-3.1-flash-lite-preview'];
    for (const id of deprecated) expect(DEFAULT_CASCADE.map(m => m.id)).not.toContain(id);
    expect(SMOKE_TEST_MODEL).toEqual({ provider: 'gemini', id: 'gemini-3.5-flash-lite' });
  });

  it('sans GLM_API_KEY → maillons GLM retirés', () => {
    delete process.env.GLM_API_KEY;
    expect(resolveCascade().every(m => m.provider === 'gemini')).toBe(true);
  });

  it('GEMINI_MODEL force un Gemini unique', () => {
    process.env.GEMINI_MODEL = 'gemini-2.5-flash';
    expect(resolveCascade()).toEqual([{ provider: 'gemini', id: 'gemini-2.5-flash' }]);
  });

  it('GLM_MODEL force un GLM unique', () => {
    process.env.GLM_MODEL = 'glm-4.5-flash';
    expect(resolveCascade()).toEqual([{ provider: 'glm', id: 'glm-4.5-flash' }]);
  });

  it('GEMINI_MODELS remplace la partie Gemini, GLM conservé en queue', () => {
    process.env.GEMINI_MODELS = 'a, b';
    expect(resolveCascade().map(m => m.id)).toEqual(['a', 'b', 'glm-4.7-flash', 'glm-4.5-flash']);
  });
});

describe('generateCard — cascade', () => {
  it('premier modèle valide → une seule requête', async () => {
    callGemini.mockResolvedValueOnce(ok());
    await expect(generateCard('t', 'c', 'FIRE', DESIGN)).resolves.toMatchObject({ card: { rarity: 'SSR' } });
    expect(modelsCalled()).toEqual(['gemini-3.6-flash']);
  });

  it('bascule immédiate sur les 4 Gemini, GLM 4.7 répond', async () => {
    callGemini.mockRejectedValue(switchErr());
    callGlm.mockResolvedValueOnce(ok());
    await expect(generateCard('t', 'c', 'FIRE', DESIGN)).resolves.toBeDefined();
    expect(modelsCalled()).toEqual([
      'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'glm-4.7-flash',
    ]);
  });

  it('tous les modèles en bascule immédiate → rejet sans attendre l’échéance', async () => {
    callGemini.mockRejectedValue(switchErr());
    callGlm.mockRejectedValue(switchErr());
    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    const assertion = expect(p).rejects.toThrow('quota');
    await vi.advanceTimersByTimeAsync(0);
    await assertion;
    expect(Date.now()).toBe(0);
  });

  it('erreur transitoire → 1 retry après 2 s sur le même modèle', async () => {
    callGemini.mockRejectedValueOnce(transientErr()).mockResolvedValueOnce(ok());
    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(p).resolves.toBeDefined();
    expect(modelsCalled()).toEqual(['gemini-3.6-flash', 'gemini-3.6-flash']);
  });

  it('validation échouée → traitée comme transitoire (retry puis modèle suivant)', async () => {
    const invalid = JSON.stringify({ ...VALID, materials: [] });
    callGemini.mockResolvedValueOnce(invalid).mockResolvedValueOnce(invalid).mockResolvedValueOnce(ok());
    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(p).resolves.toBeDefined();
    expect(modelsCalled()).toEqual(['gemini-3.6-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  });

  it('timeout Gemini à 45 s → bascule sans retry', async () => {
    callGemini.mockImplementationOnce(never).mockResolvedValueOnce(ok());
    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    await vi.advanceTimersByTimeAsync(45_000);
    await expect(p).resolves.toBeDefined();
    expect(modelsCalled()).toEqual(['gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  });

  it('timeout GLM à 120 s (et non 45 s)', async () => {
    process.env.GLM_MODEL = 'glm-4.5-flash';
    callGlm.mockImplementationOnce((_m: string, _p: string, _s: object, signal: AbortSignal) =>
      new Promise((resolve, reject) => {
        setTimeout(() => resolve(ok()), 100_000);
        signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      })
    );
    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    await vi.advanceTimersByTimeAsync(100_000);
    await expect(p).resolves.toBeDefined();
  });

  it('l’appel reçoit le temps restant quand il est inférieur au timeout', async () => {
    callGemini.mockImplementation(never);
    const p = generateCard('t', 'c', 'FIRE', DESIGN, undefined, { startedAt: -240_000 });
    const assertion = expect(p).rejects.toThrow();
    // Il reste 30 s sur 270 s : le 1er appel est coupé à 30 s, plus aucun ensuite.
    await vi.advanceTimersByTimeAsync(30_000);
    await assertion;
    expect(callGemini).toHaveBeenCalledTimes(1);
  });

  it('échéance quasi épuisée (< 5 s) → aucun appel, erreur explicite', async () => {
    const p = generateCard('t', 'c', 'FIRE', DESIGN, undefined, { startedAt: -266_000 });
    await expect(p).rejects.toThrow(/échéance/i);
    expect(modelsCalled()).toEqual([]);
  });

  it('run.models (smoke) remplace la cascade', async () => {
    callGemini.mockResolvedValueOnce(ok());
    await generateCard('t', 'c', 'FIRE', DESIGN, undefined, { models: [SMOKE_TEST_MODEL] });
    expect(modelsCalled()).toEqual(['gemini-3.5-flash-lite']);
  });

  it('smoke : 3 tentatives sur le même modèle, 5 s de pause après un 503', async () => {
    callGemini.mockRejectedValueOnce(switchErr()).mockRejectedValueOnce(switchErr()).mockResolvedValueOnce(ok());
    const p = generateCard('t', 'c', 'FIRE', DESIGN, undefined, { models: [...SMOKE_TEST_CASCADE] });
    await vi.advanceTimersByTimeAsync(4_999);
    expect(callGemini).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5_001);
    await expect(p).resolves.toBeDefined();
    expect(modelsCalled()).toEqual(['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite']);
  });

  it('smoke : modèle retiré (404 à chaque tentative) → toujours en échec', async () => {
    callGemini.mockRejectedValue(new LlmCallError('Gemini gemini-3.5-flash-lite : 404 NOT_FOUND', true));
    const p = generateCard('t', 'c', 'FIRE', DESIGN, undefined, { models: [...SMOKE_TEST_CASCADE] });
    const assertion = expect(p).rejects.toThrow('404');
    await vi.advanceTimersByTimeAsync(10_000);
    await assertion;
    expect(callGemini).toHaveBeenCalledTimes(3);
  });

  it('overrides appliqués AVANT validation (RG-04a/RG-05)', async () => {
    callGemini.mockResolvedValueOnce(JSON.stringify({ ...VALID, card: { ...VALID.card, hp: 0 } }));
    const card = await generateCard('t', 'c', 'FIRE', DESIGN, { rarity: 'LR', durationHours: 2 });
    expect(card.card).toMatchObject({ rarity: 'LR', hp: 20 });
  });

  it('ne demande jamais le type au LLM (RG-04c)', async () => {
    callGemini.mockResolvedValueOnce(ok());
    await generateCard('t', 'c', 'FIRE', DESIGN);
    const [, , schema] = callGemini.mock.calls[0];
    const cardProps = (schema as { properties: { card: { properties: Record<string, unknown> } } }).properties.card.properties;
    expect(cardProps).not.toHaveProperty('type');
  });
});

describe('generateStage', () => {
  const req = {
    stage: 'nv1' as const, title: 't', category: 'c', element: 'FIRE' as const, design: DESIGN,
    creatureIdentity: 'ember lizard', previous: { name: 'Braise', lore: 'Petit.' },
  };
  it('parcourt la même cascade et renvoie le stade validé', async () => {
    callGemini.mockRejectedValueOnce(switchErr()).mockResolvedValueOnce(
      JSON.stringify({ name: 'Brasier', lore: 'Plus grand.', image_prompt: 'bigger flames' })
    );
    await expect(generateStage(req)).resolves.toEqual({ name: 'Brasier', lore: 'Plus grand.', image_prompt: 'bigger flames' });
    expect(modelsCalled()).toEqual(['gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  });
  it('stade incomplet → retry puis modèle suivant', async () => {
    callGemini.mockResolvedValue(JSON.stringify({ name: 'x', lore: '', image_prompt: 'y' }));
    callGlm.mockResolvedValue(JSON.stringify({ name: 'x', lore: 'ok', image_prompt: 'y' }));
    const p = generateStage(req);
    await vi.advanceTimersByTimeAsync(4 * 2_000);
    await expect(p).resolves.toMatchObject({ lore: 'ok' });
  });
});
