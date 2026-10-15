import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

vi.mock('@/lib/dodojo/connection', () => ({ getValidAccessToken: vi.fn() }));

import { getValidAccessToken } from '@/lib/dodojo/connection';
import { addTask, callDodojoTool, parseCreatedTaskId } from './mcp';

// Sorties réelles de Dodojo (lib/mcp-protocol.ts et lib/mcp-tools.ts de ../TODOGaming).
const TASK_ID = '3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b';
const SUBTASK_ID = '7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f';
const ADD_TASK_TEXT = `Tache ajoutee (id ${TASK_ID}) pour le 2026-10-15. Boss a 20/40 HP.`;
const ADD_SUBTASK_TEXT = `Sous-tâche ajoutée (id ${SUBTASK_ID}).`;

const db = {} as SupabaseClient;
const tokenMock = vi.mocked(getValidAccessToken);
const fetchMock = vi.fn();

function rpcResult(text: string, isError = false): Response {
  return new Response(
    JSON.stringify({ jsonrpc: '2.0', id: 'x', result: { content: [{ type: 'text', text }], isError } }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

beforeEach(() => {
  tokenMock.mockReset();
  tokenMock.mockResolvedValue({ ok: true, accessToken: 'access-1' });
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  delete process.env.DODOJO_BASE_URL;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('parseCreatedTaskId (contrat : texte de add_task)', () => {
  it('lit l’id d’une tâche et d’une sous-tâche', () => {
    expect(parseCreatedTaskId(ADD_TASK_TEXT)).toBe(TASK_ID);
    expect(parseCreatedTaskId(ADD_SUBTASK_TEXT)).toBe(SUBTASK_ID);
  });
  it('texte sans id → null', () => {
    expect(parseCreatedTaskId('invalid_title : Le nom du monstre est trop long (140 caractères max).')).toBeNull();
  });
});

describe('addTask', () => {
  it('tâche de premier niveau : tools/call add_task avec title seul, Bearer, sans day', async () => {
    fetchMock.mockResolvedValue(rpcResult(ADD_TASK_TEXT));
    await expect(addTask(db, 'user-1', { title: 'Poser le carrelage · Salle de bain' })).resolves.toEqual({
      ok: true,
      taskId: TASK_ID,
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://dodojo.vercel.app/api/mcp');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer access-1');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ jsonrpc: '2.0', method: 'tools/call' });
    expect(body.params).toEqual({ name: 'add_task', arguments: { title: 'Poser le carrelage · Salle de bain' } });
    expect(tokenMock).toHaveBeenCalledWith(db, 'user-1', { forceRefresh: false });
  });

  it('sous-tâche : parent_id transmis', async () => {
    fetchMock.mockResolvedValue(rpcResult(ADD_SUBTASK_TEXT));
    await expect(addTask(db, 'user-1', { title: 'Acheter la colle', parentId: TASK_ID })).resolves.toEqual({
      ok: true,
      taskId: SUBTASK_ID,
    });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).params.arguments).toEqual({
      title: 'Acheter la colle',
      parent_id: TASK_ID,
    });
  });

  it('réponse sans id lisible → tool_error', async () => {
    fetchMock.mockResolvedValue(rpcResult('Tache ajoutee pour le 2026-10-15.'));
    await expect(addTask(db, 'user-1', { title: 'x' })).resolves.toEqual({ ok: false, reason: 'tool_error' });
  });
});

describe('callDodojoTool', () => {
  it('connexion absente ou à reconnecter → raison propagée, aucun appel HTTP', async () => {
    tokenMock.mockResolvedValue({ ok: false, reason: 'reconnect' });
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'reconnect',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('401 → refresh forcé puis un seul rejeu avec le nouveau token', async () => {
    tokenMock
      .mockResolvedValueOnce({ ok: true, accessToken: 'access-1' })
      .mockResolvedValueOnce({ ok: true, accessToken: 'access-2' });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 })).mockResolvedValueOnce(rpcResult(ADD_TASK_TEXT));
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: true,
      text: ADD_TASK_TEXT,
    });
    expect(tokenMock).toHaveBeenNthCalledWith(2, db, 'user-1', { forceRefresh: true });
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer access-2');
  });

  it('401 deux fois → unavailable, pas de troisième appel', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }));
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('refresh forcé qui échoue après un 401 → raison du refresh', async () => {
    tokenMock
      .mockResolvedValueOnce({ ok: true, accessToken: 'access-1' })
      .mockResolvedValueOnce({ ok: false, reason: 'reconnect' });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'reconnect',
    });
  });

  it('outil en erreur (isError) → tool_error', async () => {
    fetchMock.mockResolvedValue(rpcResult('task_not_found : tâche introuvable', true));
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'tool_error',
    });
  });

  it('erreur JSON-RPC (-32601) → tool_error', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ jsonrpc: '2.0', id: 'x', error: { code: -32601, message: 'Tool inconnu : add_task' } }), {
        status: 200,
      })
    );
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'tool_error',
    });
  });

  it.each([
    ['429', () => new Response(JSON.stringify({ error: 'rate_limited' }), { status: 429 })],
    ['500', () => new Response('oops', { status: 500 })],
    ['200 non JSON', () => new Response('<html>', { status: 200 })],
  ])('%s → unavailable', async (_label, make) => {
    fetchMock.mockResolvedValue(make());
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });

  it('réseau en échec → unavailable, sans lever', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(callDodojoTool(db, 'user-1', 'add_task', { title: 'x' })).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });

  it('ne logge jamais le token', async () => {
    fetchMock.mockResolvedValue(new Response('oops', { status: 500 }));
    await callDodojoTool(db, 'user-1', 'add_task', { title: 'x' });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('access-1');
  });
});
