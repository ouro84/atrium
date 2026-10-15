// lib/quest-split-client.test.ts
// RG-24 (issue #162) : appel navigateur de POST /api/quest-split — corps,
// signal d'interruption, traduction des réponses. fetch est remplacé.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { requestQuestSplit } from '@/lib/quest-split-client';
import { SPLIT_MESSAGES } from '@/lib/quest-split';

const fetchMock = vi.fn();
const json = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('requestQuestSplit', () => {
  it('POST JSON { questId, cardId } avec le signal ; 200 → { steps }', async () => {
    fetchMock.mockResolvedValue(json(200, { steps: ['Poncer', 'Coller'] }));
    const controller = new AbortController();
    await expect(requestQuestSplit('q1', 'c1', controller.signal)).resolves.toEqual({ steps: ['Poncer', 'Coller'] });
    expect(fetchMock).toHaveBeenCalledWith('/api/quest-split', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questId: 'q1', cardId: 'c1' }),
      signal: controller.signal,
    });
  });

  it('422 → le texte de la réponse tel quel', async () => {
    fetchMock.mockResolvedValue(json(422, { error: SPLIT_MESSAGES.ineligible }));
    await expect(requestQuestSplit('q1', 'c1', new AbortController().signal)).resolves.toEqual({ error: SPLIT_MESSAGES.ineligible });
  });

  it.each([
    ['400', json(400, { error: 'questId et cardId sont requis' })],
    ['401', json(401, { error: 'Non authentifié' })],
    ['500', json(500, { error: 'boom' })],
    ['200 sans steps', json(200, { autre: true })],
    ['200 steps non textuels', json(200, { steps: ['Poncer', 3] })],
    ['corps illisible', { ok: true, status: 200, json: async () => { throw new SyntaxError('bad'); } } as unknown as Response],
  ])('%s → « Découpage impossible pour le moment — réessaie. », loggé', async (_label, response) => {
    fetchMock.mockResolvedValue(response);
    await expect(requestQuestSplit('q1', 'c1', new AbortController().signal)).resolves.toEqual({ error: SPLIT_MESSAGES.failed });
    expect(console.error).toHaveBeenCalled();
  });

  it('erreur réseau → message d’échec, loggé', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(requestQuestSplit('q1', 'c1', new AbortController().signal)).resolves.toEqual({ error: SPLIT_MESSAGES.failed });
    expect(console.error).toHaveBeenCalled();
  });

  it('requête interrompue → l’erreur est relancée (l’appelant l’ignore)', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(async () => {
      controller.abort();
      throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    });
    await expect(requestQuestSplit('q1', 'c1', controller.signal)).rejects.toThrow('aborted');
  });
});
