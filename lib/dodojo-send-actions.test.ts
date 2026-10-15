import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase, type QueryResult } from '@/lib/__tests__/supabase-mock';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/dodojo/mcp', () => ({ addTask: vi.fn() }));

import { sendToDodojo } from './dodojo-send-actions';
import { createClient } from '@/lib/supabase/server';
import { addTask } from '@/lib/dodojo/mcp';
import { revalidatePath } from 'next/cache';

const CARD = '11111111-1111-4111-8111-111111111111';
const QUEST = '22222222-2222-4222-8222-222222222222';
const STEP_A = '33333333-3333-4333-8333-333333333333';
const STEP_B = '44444444-4444-4444-8444-444444444444';
const STEP_DONE = '55555555-5555-4555-8555-555555555555';
const T_QUEST = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const T_A = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const T_B = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const addTaskMock = vi.mocked(addTask);

function stepRow(id: string, order: number, label: string, o: Record<string, unknown> = {}) {
  return { id, quest_id: QUEST, label, sequence_order: order, is_completed: false, dodojo_task_id: null, dodojo_sent_at: null, ...o };
}

function questRow(o: Record<string, unknown> = {}): QueryResult {
  return {
    data: {
      id: QUEST, card_id: CARD, title: 'Poser le carrelage', instruction_details: '', sequence_order: 1,
      is_completed: false, dodojo_task_id: null, dodojo_sent_at: null,
      cards: { status: 'HAND', origin_title: 'Salle de bain', name_base: 'Aquaflamme' },
      quest_steps: [],
      ...o,
    },
    error: null,
  };
}

function useSupabase(responses: QueryResult[]): MockSupabase {
  const client = makeSupabase({ user: { id: 'user-1' }, responses });
  (createClient as unknown as Mock).mockResolvedValue(client);
  return client;
}

const WRITE_OK: QueryResult = { count: 1, error: null };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('sendToDodojo — gardes', () => {
  it('ids non UUID → refus sans requête', async () => {
    const client = useSupabase([]);
    await expect(sendToDodojo('card-1', { kind: 'quest', questId: QUEST }, 'send')).resolves.toMatchObject({ ok: false });
    expect(client.from).not.toHaveBeenCalled();
    expect(addTaskMock).not.toHaveBeenCalled();
  });

  it('carte hors HAND → refus, aucune tâche créée', async () => {
    useSupabase([questRow({ cards: { status: 'DECK', origin_title: null, name_base: 'X' } })]);
    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({
      ok: false, sent: 0, total: 0, error: "Cette carte n'est plus dans l'Exposition.",
    });
    expect(addTaskMock).not.toHaveBeenCalled();
  });

  it('quête d’une autre carte → introuvable', async () => {
    useSupabase([questRow({ card_id: '99999999-9999-4999-8999-999999999999' })]);
    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toMatchObject({
      ok: false, error: 'Quête introuvable',
    });
  });

  it('élément coché entre-temps → refus', async () => {
    useSupabase([questRow({ is_completed: true })]);
    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toMatchObject({
      ok: false, error: 'Cet élément est déjà coché.',
    });
    expect(addTaskMock).not.toHaveBeenCalled();
  });

  it('déjà envoyé en mode send → refus', async () => {
    useSupabase([questRow({ dodojo_task_id: T_QUEST })]);
    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toMatchObject({
      ok: false, error: 'Déjà envoyé dans Dodojo.',
    });
  });
});

describe('sendToDodojo — envoi', () => {
  it('quête sans sous-étape : une tâche, id et date enregistrés, revalidation', async () => {
    const client = useSupabase([questRow(), WRITE_OK]);
    addTaskMock.mockResolvedValue({ ok: true, taskId: T_QUEST });

    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({ ok: true, sent: 1 });

    expect(addTaskMock).toHaveBeenCalledWith(client, 'user-1', { title: 'Poser le carrelage · Salle de bain', parentId: undefined });
    const [payload, options] = client._builder.update.mock.calls[0];
    expect(payload).toMatchObject({ dodojo_task_id: T_QUEST });
    expect(typeof payload.dodojo_sent_at).toBe('string');
    expect(options).toEqual({ count: 'exact' });
    expect(client.from).toHaveBeenCalledWith('quests');
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it('quête à sous-étapes : tâche puis sous-tâches rattachées, sous-étape cochée exclue', async () => {
    const steps = [stepRow(STEP_A, 1, 'Acheter la colle'), stepRow(STEP_DONE, 2, 'Mesurer', { is_completed: true }), stepRow(STEP_B, 3, 'Coller')];
    const client = useSupabase([questRow({ quest_steps: steps }), WRITE_OK, WRITE_OK, WRITE_OK]);
    addTaskMock
      .mockResolvedValueOnce({ ok: true, taskId: T_QUEST })
      .mockResolvedValueOnce({ ok: true, taskId: T_A })
      .mockResolvedValueOnce({ ok: true, taskId: T_B });

    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({ ok: true, sent: 3 });

    expect(addTaskMock.mock.calls.map(c => c[2])).toEqual([
      { title: 'Poser le carrelage · Salle de bain', parentId: undefined },
      { title: 'Acheter la colle', parentId: T_QUEST },
      { title: 'Coller', parentId: T_QUEST },
    ]);
    expect(client.from).toHaveBeenCalledWith('quest_steps');
  });

  it('échec au 2e appel : arrêt, ids déjà créés conservés, message partiel', async () => {
    const steps = [stepRow(STEP_A, 1, 'Acheter la colle'), stepRow(STEP_B, 2, 'Coller')];
    const client = useSupabase([questRow({ quest_steps: steps }), WRITE_OK]);
    addTaskMock.mockResolvedValueOnce({ ok: true, taskId: T_QUEST }).mockResolvedValueOnce({ ok: false, reason: 'unavailable' });

    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({
      ok: false, sent: 1, total: 3, error: 'Envoi partiel (1/3) — réessayer',
    });
    expect(addTaskMock).toHaveBeenCalledTimes(2);
    expect(client._builder.update).toHaveBeenCalledTimes(1);
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it('reprise : seules les sous-étapes manquantes, rattachées à la tâche existante', async () => {
    const steps = [stepRow(STEP_A, 1, 'Acheter la colle', { dodojo_task_id: T_A }), stepRow(STEP_B, 2, 'Coller')];
    useSupabase([questRow({ dodojo_task_id: T_QUEST, quest_steps: steps }), WRITE_OK]);
    addTaskMock.mockResolvedValueOnce({ ok: true, taskId: T_B });

    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({ ok: true, sent: 1 });
    expect(addTaskMock).toHaveBeenCalledWith(expect.anything(), 'user-1', { title: 'Coller', parentId: T_QUEST });
  });

  it('renvoi : nouvelle tâche parente, sous-tâches rattachées à la nouvelle', async () => {
    const NEW_PARENT = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const steps = [stepRow(STEP_A, 1, 'Acheter la colle', { dodojo_task_id: T_A })];
    useSupabase([questRow({ dodojo_task_id: T_QUEST, quest_steps: steps }), WRITE_OK, WRITE_OK]);
    addTaskMock.mockResolvedValueOnce({ ok: true, taskId: NEW_PARENT }).mockResolvedValueOnce({ ok: true, taskId: T_B });

    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'resend')).resolves.toEqual({ ok: true, sent: 2 });
    expect(addTaskMock.mock.calls[1][2]).toEqual({ title: 'Acheter la colle', parentId: NEW_PARENT });
  });

  it('renvoi partiel après recréation de la quête : sous-étapes restantes remises à null', async () => {
    const NEW_PARENT = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const steps = [
      stepRow(STEP_A, 1, 'Acheter la colle', { dodojo_task_id: T_A }),
      stepRow(STEP_B, 2, 'Coller', { dodojo_task_id: T_B }),
    ];
    const client = useSupabase([questRow({ dodojo_task_id: T_QUEST, quest_steps: steps }), WRITE_OK, { error: null }]);
    addTaskMock.mockResolvedValueOnce({ ok: true, taskId: NEW_PARENT }).mockResolvedValueOnce({ ok: false, reason: 'unavailable' });

    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'resend')).resolves.toEqual({
      ok: false, sent: 1, total: 3, error: 'Envoi partiel (1/3) — réessayer',
    });
    expect(client._builder.update).toHaveBeenCalledTimes(2);
    expect(client._builder.update.mock.calls[1][0]).toEqual({ dodojo_task_id: null, dodojo_sent_at: null });
    expect(client._builder.in).toHaveBeenCalledWith('id', [STEP_A, STEP_B]);
    expect(client.from).toHaveBeenLastCalledWith('quest_steps');
  });

  it('renvoi en échec dès la première tâche : aucune réinitialisation', async () => {
    const steps = [stepRow(STEP_A, 1, 'Acheter la colle', { dodojo_task_id: T_A })];
    const client = useSupabase([questRow({ dodojo_task_id: T_QUEST, quest_steps: steps })]);
    addTaskMock.mockResolvedValueOnce({ ok: false, reason: 'unavailable' });

    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'resend')).resolves.toMatchObject({ ok: false, sent: 0 });
    expect(client._builder.update).not.toHaveBeenCalled();
    expect(client._builder.in).not.toHaveBeenCalled();
  });

  it('sous-étape seule : tâche de premier niveau avec le projet', async () => {
    const steps = [stepRow(STEP_A, 1, 'Acheter la colle')];
    useSupabase([questRow({ quest_steps: steps }), WRITE_OK]);
    addTaskMock.mockResolvedValueOnce({ ok: true, taskId: T_A });

    await expect(sendToDodojo(CARD, { kind: 'step', questId: QUEST, stepId: STEP_A }, 'send')).resolves.toEqual({ ok: true, sent: 1 });
    expect(addTaskMock).toHaveBeenCalledWith(expect.anything(), 'user-1', { title: 'Acheter la colle · Salle de bain', parentId: undefined });
  });

  it.each([
    ['reconnect', 'Connexion Dodojo expirée — reconnecte-la dans ton profil.'],
    ['absent', "Dodojo n'est pas connecté."],
    ['tool_error', 'Envoi vers Dodojo impossible — réessaie plus tard.'],
  ] as const)('premier appel en échec (%s) → message dédié, pas de revalidation', async (reason, message) => {
    useSupabase([questRow()]);
    addTaskMock.mockResolvedValueOnce({ ok: false, reason });
    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({
      ok: false, sent: 0, total: 1, error: message,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('écriture en base en échec après création → arrêt', async () => {
    const steps = [stepRow(STEP_A, 1, 'Acheter la colle')];
    useSupabase([questRow({ quest_steps: steps }), { count: 0, error: null }]);
    addTaskMock.mockResolvedValueOnce({ ok: true, taskId: T_QUEST });
    await expect(sendToDodojo(CARD, { kind: 'quest', questId: QUEST }, 'send')).resolves.toEqual({
      ok: false, sent: 0, total: 2, error: 'Envoi vers Dodojo impossible — réessaie plus tard.',
    });
    expect(addTaskMock).toHaveBeenCalledTimes(1);
  });
});
