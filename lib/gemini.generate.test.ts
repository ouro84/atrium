// lib/gemini.generate.test.ts
// Client Gemini : logique de retry (ADR-04) — exactement 1 retry, délai 2000 ms.
// Mock du SDK @google/genai + fake timers pour le délai.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const generateContent = vi.fn();

vi.mock('@google/genai', () => ({
  // Fonction classique (constructable) — une arrow ne peut pas être `new`.
  GoogleGenAI: vi.fn(function () {
    return { models: { generateContent } };
  }),
}));

import { generateCard } from './gemini';

const VALID = {
  card: {
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    name_base: 'Titan',
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
  },
  quests: Array.from({ length: 3 }, (_, i) => ({
    sequence_order: i + 1,
    title: `Q${i + 1}`,
    instruction_details: 'D',
  })),
  materials: [{ name: 'Perceuse', quantity: '1' }],
};

const ok = () => ({ text: JSON.stringify(VALID) });

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('generateCard — retry', () => {
  it('I-20 : 1er appel échoue, 2e réussit → carte retournée (exactement 2 tentatives)', async () => {
    generateContent.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(ok());

    const p = generateCard('t', 'c');
    await vi.runAllTimersAsync();

    await expect(p).resolves.toMatchObject({ card: { rarity: 'SSR' } });
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it('I-26 : utilise un modèle free-tier par défaut (pas gemini-2.0-flash)', async () => {
    generateContent.mockResolvedValueOnce(ok());

    const p = generateCard('t', 'c');
    await vi.runAllTimersAsync();
    await p;

    expect(generateContent).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'gemini-2.5-flash' })
    );
    expect(generateContent).not.toHaveBeenCalledWith(
      expect.objectContaining({ model: 'gemini-2.0-flash' })
    );
  });

  it('I-21 : les 2 appels échouent → erreur propagée', async () => {
    generateContent.mockRejectedValue(new Error('down'));

    const p = generateCard('t', 'c');
    const assertion = expect(p).rejects.toThrow('down');
    await vi.runAllTimersAsync();
    await assertion;

    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it('I-22 : réponse vide → throw puis retry (2e vide → « empty response »)', async () => {
    generateContent.mockResolvedValue({ text: '' });

    const p = generateCard('t', 'c');
    const assertion = expect(p).rejects.toThrow('Gemini returned empty response');
    await vi.runAllTimersAsync();
    await assertion;

    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it('I-23 : JSON malformé au 1er appel → retry → 2e appel valide réussit', async () => {
    generateContent.mockResolvedValueOnce({ text: '{bad json' }).mockResolvedValueOnce(ok());

    const p = generateCard('t', 'c');
    await vi.runAllTimersAsync();

    await expect(p).resolves.toMatchObject({ card: { type: 'FIRE' } });
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it('I-24 : réponse invalide (validation) → throw « failed validation »', async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify({ card: {}, quests: [], materials: [] }) });

    const p = generateCard('t', 'c');
    const assertion = expect(p).rejects.toThrow('Gemini response failed validation');
    await vi.runAllTimersAsync();
    await assertion;

    expect(generateContent).toHaveBeenCalledTimes(2);
  });
});
