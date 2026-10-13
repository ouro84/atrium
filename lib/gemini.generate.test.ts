// lib/gemini.generate.test.ts
// Client Gemini : retry (ADR-04, 1 retry/2s par modèle) + cascade multi-modèles
// (bascule au modèle suivant sur quota 429 / modèle absent 404). Mock du SDK.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const generateContent = vi.fn();

vi.mock('@google/genai', () => ({
  // Fonction classique (constructable) — une arrow ne peut pas être `new`.
  GoogleGenAI: vi.fn(function () {
    return { models: { generateContent } };
  }),
}));

import { generateCard } from './gemini';
import { resolveCreatureDesign } from '@/lib/creature-design';

const DESIGN = resolveCreatureDesign({ title: 't', element: 'FIRE' });

const VALID = {
  card: {
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    name_base: 'Titan',
    lore_base: 'Lore',
    name_nv1: 'Titan II',
    lore_nv1: 'Lore 2',
    image_prompt_nv1: 'larger',
    name_nv2: 'Titan III',
    lore_nv2: 'Lore 3',
    image_prompt_nv2: 'huge',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    creature_identity: 'stocky ember-scaled creature with a glowing tail flame',
  },
  quests: Array.from({ length: 3 }, (_, i) => ({
    sequence_order: i + 1,
    title: `Q${i + 1}`,
    instruction_details: 'D',
  })),
  materials: [{ name: 'Perceuse', quantity: '1' }],
};

const ok = () => ({ text: JSON.stringify(VALID) });
const quotaError = () => Object.assign(new Error('429 RESOURCE_EXHAUSTED quota'), { status: 429 });
const notFoundError = () => Object.assign(new Error('NOT_FOUND'), { status: 404 });
const unavailableError = () => Object.assign(new Error('UNAVAILABLE high demand'), { status: 503 });
const lastModelOf = () => generateContent.mock.calls.at(-1)?.[0]?.model;
const modelOfCall = (i: number) => generateContent.mock.calls[i]?.[0]?.model;

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  delete process.env.GEMINI_MODEL;
  delete process.env.GEMINI_MODELS;
});

// --- Retry transitoire, isolé sur un modèle unique (GEMINI_MODEL) ------------
describe('generateCard — retry (modèle unique)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    process.env.GEMINI_MODEL = 'gemini-2.5-flash';
  });

  it('I-20 : 1er appel échoue (transitoire), 2e réussit → 2 tentatives même modèle', async () => {
    generateContent.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(ok());

    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    await vi.runAllTimersAsync();

    await expect(p).resolves.toMatchObject({ card: { rarity: 'SSR' } });
    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(modelOfCall(0)).toBe('gemini-2.5-flash');
    expect(modelOfCall(1)).toBe('gemini-2.5-flash');
  });

  it('I-21 : les 2 tentatives échouent → erreur propagée', async () => {
    generateContent.mockRejectedValue(new Error('down'));

    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    const assertion = expect(p).rejects.toThrow('down');
    await vi.runAllTimersAsync();
    await assertion;

    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it('I-22 : réponse vide → « empty response » après retry', async () => {
    generateContent.mockResolvedValue({ text: '' });

    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    const assertion = expect(p).rejects.toThrow('Gemini returned empty response');
    await vi.runAllTimersAsync();
    await assertion;

    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it('I-23 : JSON malformé au 1er appel → retry → 2e appel valide', async () => {
    generateContent.mockResolvedValueOnce({ text: '{bad json' }).mockResolvedValueOnce(ok());

    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    await vi.runAllTimersAsync();

    await expect(p).resolves.toMatchObject({ card: { type: 'FIRE' } });
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it('I-24 : réponse invalide (validation) → « failed validation »', async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify({ card: {}, quests: [], materials: [] }) });

    const p = generateCard('t', 'c', 'FIRE', DESIGN);
    const assertion = expect(p).rejects.toThrow('Gemini response failed validation');
    await vi.runAllTimersAsync();
    await assertion;

    expect(generateContent).toHaveBeenCalledTimes(2);
  });
});

// --- Modèle par défaut ------------------------------------------------------
describe('generateCard — modèle par défaut', () => {
  it('I-26 : premier modèle du défaut = le plus récent gemini-3.5-flash (jamais gemini-2.0-flash)', async () => {
    generateContent.mockResolvedValueOnce(ok());

    await generateCard('t', 'c', 'FIRE', DESIGN);

    expect(modelOfCall(0)).toBe('gemini-3.5-flash');
    expect(generateContent).not.toHaveBeenCalledWith(
      expect.objectContaining({ model: 'gemini-2.0-flash' })
    );
  });
});

// --- Cascade multi-modèles (quota / modèle absent) --------------------------
describe('generateCard — fallback multi-modèles', () => {
  beforeEach(() => {
    process.env.GEMINI_MODELS = 'model-a,model-b';
  });

  it('I-27 : quota 429 sur model-a → bascule immédiate sur model-b (pas de retry)', async () => {
    generateContent.mockRejectedValueOnce(quotaError()).mockResolvedValueOnce(ok());

    await expect(generateCard('t', 'c', 'FIRE', DESIGN)).resolves.toMatchObject({ card: { rarity: 'SSR' } });

    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(modelOfCall(0)).toBe('model-a');
    expect(modelOfCall(1)).toBe('model-b');
  });

  it('I-28 : modèle absent 404 → bascule sur le suivant', async () => {
    generateContent.mockRejectedValueOnce(notFoundError()).mockResolvedValueOnce(ok());

    await expect(generateCard('t', 'c', 'FIRE', DESIGN)).resolves.toBeTruthy();
    expect(modelOfCall(0)).toBe('model-a');
    expect(lastModelOf()).toBe('model-b');
  });

  it('I-30 : modèle surchargé 503 UNAVAILABLE → bascule immédiate (pas de retry)', async () => {
    generateContent.mockRejectedValueOnce(unavailableError()).mockResolvedValueOnce(ok());

    await expect(generateCard('t', 'c', 'FIRE', DESIGN)).resolves.toBeTruthy();
    expect(generateContent).toHaveBeenCalledTimes(2); // pas de retry sur model-a
    expect(modelOfCall(0)).toBe('model-a');
    expect(modelOfCall(1)).toBe('model-b');
  });

  it('I-29 : tous les modèles en quota → échec après avoir tout tenté', async () => {
    generateContent.mockRejectedValue(quotaError());

    await expect(generateCard('t', 'c', 'FIRE', DESIGN)).rejects.toThrow(/RESOURCE_EXHAUSTED|quota/);
    // 2 modèles, bascule immédiate sur quota → 1 appel par modèle
    expect(generateContent).toHaveBeenCalledTimes(2);
  });
});

// --- modelsOverride (issue #58 : isolation smoke test) ----------------------
describe('generateCard — modelsOverride (issue #58)', () => {
  it('I-31 : modelsOverride prioritaire sur GEMINI_MODELS/défaut', async () => {
    process.env.GEMINI_MODELS = 'model-a,model-b';
    generateContent.mockResolvedValueOnce(ok());

    await generateCard('t', 'c', 'FIRE', DESIGN, undefined, ['gemini-3.1-flash-lite']);

    expect(modelOfCall(0)).toBe('gemini-3.1-flash-lite');
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('I-32 : modelsOverride vide → retombe sur la résolution normale', async () => {
    generateContent.mockResolvedValueOnce(ok());

    await generateCard('t', 'c', 'FIRE', DESIGN, undefined, []);

    expect(modelOfCall(0)).toBe('gemini-3.5-flash');
  });
});
