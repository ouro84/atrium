import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { makeSupabase, type QueryResult } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/dodojo/mcp', () => ({ callDodojoTool: vi.fn() }));
vi.mock('@/lib/quest-guards', () => ({
  syncQuestCompletion: vi.fn(async () => ({})),
  maybeArchiveCard: vi.fn(async () => ({})),
  touchCardActivity: vi.fn(async () => {}),
}));

import { callDodojoTool } from '@/lib/dodojo/mcp';
import { maybeArchiveCard, syncQuestCompletion, touchCardActivity } from '@/lib/quest-guards';
import { syncUserFromDodojo } from './sync';

const USER = 'user-1';
const NOW = new Date('2026-10-15T21:00:00.000Z');
const T_QUEST = '3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b';
const T_STEP = '7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f';
const T_OPEN = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const listMock = vi.mocked(callDodojoTool);

function listing(lines: string[]): { ok: true; text: string } {
  return { ok: true, text: ['Tâches du 2026-10-15 — 1 active(s) sur 3 :', ...lines].join('\n') };
}

function run(responses: QueryResult[]) {
  const client = makeSupabase({ responses });
  return { client, promise: syncUserFromDodojo(client as unknown as SupabaseClient, USER, NOW) };
}

const OK_WRITE: QueryResult = { count: 1, error: null };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('syncUserFromDodojo', () => {
  it('appelle list_tasks(today, include_completed) pour cet utilisateur', async () => {
    listMock.mockResolvedValue(listing([]));
    const { client, promise } = run([OK_WRITE]);
    await expect(promise).resolves.toEqual({ ok: true, checked: 0, archivedCardIds: [] });
    expect(listMock).toHaveBeenCalledWith(client, USER, 'list_tasks', { day: 'today', include_completed: true });
  });

  it('connexion à reconnecter → raison propagée, aucune écriture', async () => {
    listMock.mockResolvedValue({ ok: false, reason: 'reconnect' });
    const { client, promise } = run([]);
    await expect(promise).resolves.toEqual({ ok: false, reason: 'reconnect' });
    expect(client.from).not.toHaveBeenCalled();
  });

  it('coche une quête feuille et une sous-étape, ignore [ ] et les non-feuilles', async () => {
    listMock.mockResolvedValue(
      listing([`[x] ${T_QUEST} — Peindre · Salon`, `  [x] ${T_STEP} — Acheter la colle`, `  [ ] ${T_OPEN} — Coller`])
    );
    const { client, promise } = run([
      // 1. quêtes candidates : une feuille, une quête découpée depuis (non feuille)
      {
        data: [
          { id: 'q-leaf', card_id: 'card-1', quest_steps: [] },
          { id: 'q-split', card_id: 'card-2', quest_steps: [{ id: 's-x' }] },
        ],
        error: null,
      },
      OK_WRITE, // 2. update q-leaf
      // 3. sous-étapes candidates
      { data: [{ id: 's-1', quest_id: 'q-parent', quests: { card_id: 'card-3' } }], error: null },
      OK_WRITE, // 4. update s-1
      OK_WRITE, // 7. last_synced_at
    ]);

    await expect(promise).resolves.toEqual({ ok: true, checked: 2, archivedCardIds: [] });

    // Seuls les ids [x] sont cherchés, avec le filtre utilisateur et HAND.
    const inCalls = client._builder.in.mock.calls;
    expect(inCalls[0]).toEqual(['dodojo_task_id', [T_QUEST, T_STEP]]);
    expect(client._builder.eq).toHaveBeenCalledWith('cards.user_id', USER);
    expect(client._builder.eq).toHaveBeenCalledWith('cards.status', 'HAND');
    expect(client._builder.eq).toHaveBeenCalledWith('quests.cards.user_id', USER);
    expect(client._builder.eq).toHaveBeenCalledWith('quests.cards.status', 'HAND');
    expect(client._builder.eq).toHaveBeenCalledWith('is_completed', false);

    // Coche seulement, horodatée.
    const updates = client._builder.update.mock.calls.map(c => c[0]);
    expect(updates[0]).toEqual({ is_completed: true, synced_from_dodojo_at: NOW.toISOString() });
    expect(updates[1]).toEqual({ is_completed: true, synced_from_dodojo_at: NOW.toISOString() });
    expect(updates[2]).toEqual({ last_synced_at: NOW.toISOString() });
    expect(client._builder.update).toHaveBeenCalledTimes(3);

    // RG-07, archivage, RG-22.
    expect(syncQuestCompletion).toHaveBeenCalledWith(client, 'q-parent');
    expect(vi.mocked(maybeArchiveCard).mock.calls.map(c => c[1]).sort()).toEqual(['card-1', 'card-3']);
    expect(vi.mocked(touchCardActivity).mock.calls.map(c => c[1]).sort()).toEqual(['card-1', 'card-3']);
  });

  it('élément déjà coché entre-temps (count 0) → non compté, carte non touchée', async () => {
    listMock.mockResolvedValue(listing([`[x] ${T_QUEST} — Peindre`]));
    const { promise } = run([
      { data: [{ id: 'q-leaf', card_id: 'card-1', quest_steps: [] }], error: null },
      { count: 0, error: null },
      { data: [], error: null },
      OK_WRITE,
    ]);
    await expect(promise).resolves.toEqual({ ok: true, checked: 0, archivedCardIds: [] });
    expect(maybeArchiveCard).not.toHaveBeenCalled();
  });

  it('carte archivée par la synchro → remontée', async () => {
    listMock.mockResolvedValue(listing([`[x] ${T_QUEST} — Peindre`]));
    vi.mocked(maybeArchiveCard).mockResolvedValueOnce({ archived: true });
    const { promise } = run([
      { data: [{ id: 'q-leaf', card_id: 'card-1', quest_steps: [] }], error: null },
      OK_WRITE,
      { data: [], error: null },
      OK_WRITE,
    ]);
    await expect(promise).resolves.toEqual({ ok: true, checked: 1, archivedCardIds: ['card-1'] });
  });

  it('lignes invalides loggées (tronquées), le reste est traité', async () => {
    listMock.mockResolvedValue(listing(['ligne inattendue '.repeat(20)]));
    const { promise } = run([OK_WRITE]);
    await expect(promise).resolves.toEqual({ ok: true, checked: 0, archivedCardIds: [] });
    const warned = vi.mocked(console.warn).mock.calls.flat().join(' ');
    expect(warned).toContain('list_tasks');
    expect(warned.length).toBeLessThan(250);
  });

  it('lecture des quêtes en erreur → unavailable, sans écriture', async () => {
    listMock.mockResolvedValue(listing([`[x] ${T_QUEST} — Peindre`]));
    const { client, promise } = run([{ data: null, error: { message: 'down' } }]);
    await expect(promise).resolves.toEqual({ ok: false, reason: 'unavailable' });
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it('lecture des sous-étapes en erreur après coche de quêtes → termine archivage/activité/horodatage, puis unavailable', async () => {
    listMock.mockResolvedValue(listing([`[x] ${T_QUEST} — Peindre`, `  [x] ${T_STEP} — Colle`]));
    const { client, promise } = run([
      { data: [{ id: 'q-leaf', card_id: 'card-1', quest_steps: [] }], error: null },
      OK_WRITE,
      { data: null, error: { message: 'down' } },
      OK_WRITE, // last_synced_at
    ]);
    await expect(promise).resolves.toEqual({ ok: false, reason: 'unavailable' });
    expect(maybeArchiveCard).toHaveBeenCalledWith(client, 'card-1');
    expect(touchCardActivity).toHaveBeenCalledWith(client, 'card-1');
    const updates = client._builder.update.mock.calls.map(c => c[0]);
    expect(updates).toContainEqual({ last_synced_at: NOW.toISOString() });
  });
});
