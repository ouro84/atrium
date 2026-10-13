import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const generateContent = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn(function () { return { models: { generateContent } }; }),
}));

import { GoogleGenAI } from '@google/genai';
import { callGemini, callGlm, extractJson, LlmCallError, GLM_ENDPOINT } from './llm-providers';

const fetchMock = vi.fn();
const SCHEMA = { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] };
const signal = new AbortController().signal;

function glmResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  process.env.GLM_API_KEY = 'test-key';
  process.env.GEMINI_API_KEY = 'test-gemini-key';
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.GLM_API_KEY;
  delete process.env.GEMINI_API_KEY;
});

describe('callGemini sans clé', () => {
  it('GEMINI_API_KEY absente → bascule immédiate, SDK jamais appelé', async () => {
    delete process.env.GEMINI_API_KEY;
    await expect(callGemini('m', 'p', SCHEMA, signal)).rejects.toMatchObject({ switchNow: true });
    expect(GoogleGenAI).not.toHaveBeenCalled();
    expect(generateContent).not.toHaveBeenCalled();
  });
});

describe('extractJson', () => {
  it('parse un JSON brut', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
  });
  it('contenu entouré de balises markdown → JSON extrait', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });
  it('texte illisible → LlmCallError transitoire (retry)', () => {
    expect(() => extractJson('pas du json')).toThrow(LlmCallError);
    try { extractJson('pas du json'); } catch (e) { expect((e as LlmCallError).switchNow).toBe(false); }
  });
});

describe('callGemini', () => {
  it('transmet modèle, schéma et signal au SDK, renvoie le texte', async () => {
    generateContent.mockResolvedValue({ text: '{"name":"x"}' });
    await expect(callGemini('gemini-2.5-flash', 'p', SCHEMA, signal)).resolves.toBe('{"name":"x"}');
    expect(generateContent).toHaveBeenCalledWith({
      model: 'gemini-2.5-flash',
      contents: 'p',
      config: { responseMimeType: 'application/json', responseSchema: SCHEMA, abortSignal: signal },
    });
  });

  it.each([
    [Object.assign(new Error('quota'), { status: 429 }), true],
    [Object.assign(new Error('NOT_FOUND'), { status: 404 }), true],
    [new Error('503 UNAVAILABLE high demand'), true],
    [new Error('socket hang up'), false],
  ])('classe l’erreur SDK %s → switchNow=%s', async (err, switchNow) => {
    generateContent.mockRejectedValue(err);
    await expect(callGemini('m', 'p', SCHEMA, signal)).rejects.toMatchObject({ name: 'LlmCallError', switchNow });
  });

  it('réponse vide → erreur transitoire', async () => {
    generateContent.mockResolvedValue({ text: '' });
    await expect(callGemini('m', 'p', SCHEMA, signal)).rejects.toMatchObject({ switchNow: false });
  });
});

describe('callGlm', () => {
  it('POST json_object, thinking désactivé, schéma dans le prompt, clé en Bearer', async () => {
    fetchMock.mockResolvedValue(glmResponse(200, { choices: [{ message: { content: '{"name":"x"}' } }] }));
    await expect(callGlm('glm-4.5-flash', 'Génère', SCHEMA, signal)).resolves.toBe('{"name":"x"}');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(GLM_ENDPOINT);
    expect(init.headers.Authorization).toBe('Bearer test-key');
    expect(init.signal).toBe(signal);
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      model: 'glm-4.5-flash',
      response_format: { type: 'json_object' },
      thinking: { type: 'disabled' },
    });
    expect(body.messages[0].content).toContain('Génère');
    expect(body.messages[0].content).toContain(JSON.stringify(SCHEMA));
  });

  it.each([
    [429, { error: { code: '1305', message: 'overloaded' } }],
    [400, { error: { code: '1211', message: 'Unknown Model' } }],
    [401, { error: { code: '1000', message: 'Authentication Failed' } }],
    [500, { error: { code: '500', message: 'internal' } }],
  ])('HTTP %i → bascule immédiate, code z.ai dans le message', async (status, body) => {
    fetchMock.mockResolvedValue(glmResponse(status, body));
    await expect(callGlm('m', 'p', SCHEMA, signal)).rejects.toMatchObject({
      switchNow: true,
      message: expect.stringContaining(body.error.code),
    });
  });

  it('GLM_API_KEY absente → bascule immédiate sans requête', async () => {
    delete process.env.GLM_API_KEY;
    await expect(callGlm('m', 'p', SCHEMA, signal)).rejects.toMatchObject({ switchNow: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('erreur réseau → transitoire', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(callGlm('m', 'p', SCHEMA, signal)).rejects.toMatchObject({ switchNow: false });
  });

  it('abort (timeout posé par l’orchestrateur) → propagé tel quel', async () => {
    const abortErr = Object.assign(new Error('aborted'), { name: 'AbortError' });
    fetchMock.mockRejectedValue(abortErr);
    await expect(callGlm('m', 'p', SCHEMA, signal)).rejects.toBe(abortErr);
  });

  it('contenu vide → transitoire', async () => {
    fetchMock.mockResolvedValue(glmResponse(200, { choices: [{ message: { content: '' } }] }));
    await expect(callGlm('m', 'p', SCHEMA, signal)).rejects.toMatchObject({ switchNow: false });
  });
});
