// lib/quest-edit-actions.test.ts
// RG-19 : Server Actions d'édition — garde HAND côté serveur (test qui échoue
// sans la garde), bornes 1–15, longueurs, recalcul, archivage, activité.
// RG-20 : déclenchement de la génération des stades devenus atteignables.

import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase } from './__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const { scheduleMissingStages, generateAndStoreStage } = vi.hoisted(() => ({
  scheduleMissingStages: vi.fn(),
  generateAndStoreStage: vi.fn(),
}));
vi.mock('@/lib/stage-backfill', () => ({ scheduleMissingStages, generateAndStoreStage }));

import {
  addQuest,
  updateQuest,
  deleteQuest,
  addQuestStep,
  updateQuestStep,
  deleteQuestStep,
  generateMissingStage,
  splitQuest,
} from '@/lib/quest-edit-actions';
import { EDIT_MESSAGES } from '@/lib/quest-edit';
import { SPLIT_MESSAGES } from '@/lib/quest-split';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

const USER = { id: 'user-1' };
const HAND_CARD = { data: { status: 'HAND', name_nv1: 'N1', name_nv2: 'N2' } };
const QUEST_OK = (steps = 0) => ({
  data: { card_id: 'c1', cards: { status: 'HAND' }, quest_steps: Array.from({ length: steps }, (_, i) => ({ id: `s${i}` })) },
});
const STEP_OK = { data: { quest_id: 'q1', quests: { card_id: 'c1', cards: { status: 'HAND' } } } };
const orders = (n: number) => ({ data: Array.from({ length: n }, (_, i) => ({ sequence_order: i + 1 })) });

function use(responses: NonNullable<Parameters<typeof makeSupabase>[0]>['responses']): MockSupabase {
  const client = makeSupabase({ user: USER, responses });
  (createClient as unknown as Mock).mockResolvedValue(client);
  return client;
}

beforeEach(() => {
  vi.clearAllMocks();
  (generateAndStoreStage as Mock).mockResolvedValue({});
});

describe('garde HAND côté serveur (RG-19) — chaque action refuse DECK et ARCHIVED', () => {
  it.each(['DECK', 'ARCHIVED'])('addQuest sur carte %s → refus, aucun insert', async status => {
    const client = use([{ data: { status, name_nv1: null, name_nv2: null } }]);
    expect(await addQuest('c1', 'Titre')).toEqual({ error: EDIT_MESSAGES.notInHand });
    expect(client._builder.insert).not.toHaveBeenCalled();
  });
  it.each(['DECK', 'ARCHIVED'])('updateQuest / deleteQuest / addQuestStep sur carte %s → refus', async status => {
    const refused = { data: { card_id: 'c1', cards: { status }, quest_steps: [] } };
    let client = use([refused]);
    expect(await updateQuest('q1', 'c1', 'T', '')).toEqual({ error: EDIT_MESSAGES.notInHand });
    expect(client._builder.update).not.toHaveBeenCalled();
    client = use([refused]);
    expect(await deleteQuest('q1', 'c1')).toEqual({ error: EDIT_MESSAGES.notInHand });
    expect(client._builder.delete).not.toHaveBeenCalled();
    client = use([refused]);
    expect(await addQuestStep('q1', 'c1', 'L')).toEqual({ error: EDIT_MESSAGES.notInHand });
    expect(client._builder.insert).not.toHaveBeenCalled();
  });
  it.each(['DECK', 'ARCHIVED'])('updateQuestStep / deleteQuestStep sur carte %s → refus', async status => {
    const refused = { data: { quest_id: 'q1', quests: { card_id: 'c1', cards: { status } } } };
    let client = use([refused]);
    expect(await updateQuestStep('s1', 'q1', 'c1', 'L')).toEqual({ error: EDIT_MESSAGES.notInHand });
    expect(client._builder.update).not.toHaveBeenCalled();
    client = use([refused]);
    expect(await deleteQuestStep('s1', 'q1', 'c1')).toEqual({ error: EDIT_MESSAGES.notInHand });
    expect(client._builder.delete).not.toHaveBeenCalled();
  });
  it('sans session → « Non authentifié », aucune requête', async () => {
    const client = makeSupabase({ user: null });
    (createClient as unknown as Mock).mockResolvedValue(client);
    const res = await addQuest('c1', 'Titre');
    expect(res.error).toBeTruthy();
    expect(client.from).not.toHaveBeenCalled();
  });
});

describe('addQuest', () => {
  it('insère en fin de liste (max + 1), touche last_activity_at, revalide', async () => {
    const client = use([HAND_CARD, { data: [{ sequence_order: 1 }, { sequence_order: 5 }] }, { error: null }, { error: null }]);
    expect(await addQuest('c1', '  Poncer  ')).toEqual({});
    expect(client._builder.insert).toHaveBeenCalledWith({ card_id: 'c1', title: 'Poncer', instruction_details: '', sequence_order: 6 });
    expect(client._builder.update).toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });
  it('15 quêtes → refus « 15 quêtes maximum »', async () => {
    const client = use([HAND_CARD, orders(15)]);
    expect(await addQuest('c1', 'Titre')).toEqual({ error: EDIT_MESSAGES.maxQuests });
    expect(client._builder.insert).not.toHaveBeenCalled();
  });
  it('titre vide ou > 120 → refus avant toute requête', async () => {
    const client = use([]);
    expect(await addQuest('c1', '   ')).toEqual({ error: EDIT_MESSAGES.titleRequired });
    expect(await addQuest('c1', 'a'.repeat(121))).toEqual({ error: EDIT_MESSAGES.titleTooLong });
    expect(client.from).not.toHaveBeenCalled();
  });
  it('RG-20 : passage à 4 quêtes sur une ancienne carte sans Nv1 → génération planifiée', async () => {
    use([{ data: { status: 'HAND', name_nv1: null, name_nv2: null } }, orders(3), { error: null }, { error: null }]);
    await addQuest('c1', 'Titre');
    expect(scheduleMissingStages).toHaveBeenCalledWith(expect.anything(), 'c1', ['nv1']);
  });
  it('RG-20 : carte récente (nv1/nv2 présents) → rien de planifié', async () => {
    use([HAND_CARD, orders(9), { error: null }, { error: null }]);
    await addQuest('c1', 'Titre');
    expect(scheduleMissingStages).not.toHaveBeenCalled();
  });
  it('erreur insert → « Erreur base de données », pas de touch', async () => {
    const client = use([HAND_CARD, orders(2), { error: { message: 'boom' } }]);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await addQuest('c1', 'Titre')).toEqual({ error: 'Erreur base de données' });
    errorSpy.mockRestore();
    expect(client._builder.update).not.toHaveBeenCalled();
  });
});

describe('updateQuest', () => {
  it('titre + détail validés et écrits', async () => {
    const client = use([QUEST_OK(), { error: null, count: 1 }, { error: null }]);
    expect(await updateQuest('q1', 'c1', ' Nouveau ', ' Détail ')).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ title: 'Nouveau', instruction_details: 'Détail' }, { count: 'exact' });
  });
  it('détail > 2000 → refus', async () => {
    use([]);
    expect(await updateQuest('q1', 'c1', 'T', 'x'.repeat(2001))).toEqual({ error: EDIT_MESSAGES.detailsTooLong });
  });
  it('0 ligne modifiée → introuvable', async () => {
    use([QUEST_OK(), { error: null, count: 0 }]);
    expect(await updateQuest('q1', 'c1', 'T', '')).toEqual({ error: 'Quête introuvable' });
  });
});

describe('deleteQuest', () => {
  it('quête supprimée, pas d’archivage', async () => {
    const client = use([QUEST_OK(), { count: 3 }, { error: null, count: 1 }, { count: 2 }, { count: 1 }, { error: null }]);
    expect(await deleteQuest('q1', 'c1')).toEqual({});
    expect(client._builder.delete).toHaveBeenCalledWith({ count: 'exact' });
  });
  it('dernière quête → refus « Une carte garde au moins une quête »', async () => {
    const client = use([QUEST_OK(), { count: 1 }]);
    expect(await deleteQuest('q1', 'c1')).toEqual({ error: EDIT_MESSAGES.minQuests });
    expect(client._builder.delete).not.toHaveBeenCalled();
  });
  it('supprimer la seule quête non cochée → archivage, archived: true', async () => {
    const client = use([QUEST_OK(), { count: 3 }, { error: null, count: 1 }, { count: 2 }, { count: 2 }, { error: null }, { error: null }]);
    expect(await deleteQuest('q1', 'c1')).toEqual({ archived: true });
    expect(client._builder.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'ARCHIVED' }));
    expect(client._builder.update).toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
  });
});

describe('addQuestStep', () => {
  it('insère en fin de liste puis recalcule la quête (décoche une quête cochée)', async () => {
    const client = use([
      QUEST_OK(1), { data: [{ sequence_order: 1 }] }, { error: null },
      { data: [{ is_completed: true }, { is_completed: false }] }, { error: null }, { error: null },
    ]);
    expect(await addQuestStep('q1', 'c1', 'Vérifier')).toEqual({});
    expect(client._builder.insert).toHaveBeenCalledWith({ quest_id: 'q1', label: 'Vérifier', sequence_order: 2, is_completed: false });
    expect(client._builder.update).toHaveBeenCalledWith({ is_completed: false });
  });
  it('libellé vide → refus', async () => {
    use([]);
    expect(await addQuestStep('q1', 'c1', ' ')).toEqual({ error: EDIT_MESSAGES.labelRequired });
  });
});

describe('updateQuestStep', () => {
  it('libellé écrit', async () => {
    const client = use([STEP_OK, { error: null, count: 1 }, { error: null }]);
    expect(await updateQuestStep('s1', 'q1', 'c1', ' Poncer ')).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ label: 'Poncer' }, { count: 'exact' });
  });
});

describe('deleteQuestStep', () => {
  it('dernière sous-étape supprimée → mode manuel (aucun update de quête), pas d’archivage', async () => {
    const client = use([STEP_OK, { error: null, count: 1 }, { data: [] }, { count: 2 }, { count: 1 }, { error: null }]);
    expect(await deleteQuestStep('s1', 'q1', 'c1')).toEqual({});
    expect(client._builder.update).not.toHaveBeenCalledWith({ is_completed: expect.any(Boolean) });
  });
  it('supprimer la seule sous-étape non cochée complète la quête puis archive', async () => {
    use([
      STEP_OK, { error: null, count: 1 }, { data: [{ is_completed: true }] }, { error: null },
      { count: 1 }, { count: 1 }, { error: null }, { error: null },
    ]);
    expect(await deleteQuestStep('s1', 'q1', 'c1')).toEqual({ archived: true });
  });
});

describe('écriture réussie puis recalcul en échec → erreur ET revalidation (pas de retour arrière trompeur)', () => {
  const DB_FAIL = { error: { message: 'boom' } };
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => errorSpy.mockRestore());

  it('deleteQuest : archivage en échec', async () => {
    use([QUEST_OK(), { count: 3 }, { error: null, count: 1 }, { count: 2 }, { count: 2 }, DB_FAIL]);
    expect(await deleteQuest('q1', 'c1')).toEqual({ error: 'Erreur archivage automatique' });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });
  it('addQuestStep : recalcul RG-07 en échec', async () => {
    use([QUEST_OK(1), { data: [{ sequence_order: 1 }] }, { error: null }, DB_FAIL]);
    expect(await addQuestStep('q1', 'c1', 'Vérifier')).toEqual({ error: 'Erreur base de données' });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });
  it('deleteQuestStep : recalcul RG-07 en échec', async () => {
    use([STEP_OK, { error: null, count: 1 }, DB_FAIL]);
    expect(await deleteQuestStep('s1', 'q1', 'c1')).toEqual({ error: 'Erreur base de données' });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });
  it('deleteQuestStep : archivage en échec', async () => {
    use([STEP_OK, { error: null, count: 1 }, { data: [] }, { count: 1 }, { count: 1 }, DB_FAIL]);
    expect(await deleteQuestStep('s1', 'q1', 'c1')).toEqual({ error: 'Erreur archivage automatique' });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });
});

describe('generateMissingStage (RG-20, bouton « Générer le stade »)', () => {
  it('stade atteignable → délègue à generateAndStoreStage', async () => {
    use([{ data: { status: 'HAND', name_nv1: 'A', name_nv2: null } }, { count: 10 }]);
    expect(await generateMissingStage('c1', 'nv2')).toEqual({});
    expect(generateAndStoreStage).toHaveBeenCalledWith(expect.anything(), 'c1', 'nv2', expect.objectContaining({ startedAt: expect.any(Number) }));
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });
  it('stade inatteignable → refus, pas de génération', async () => {
    use([{ data: { status: 'HAND', name_nv1: 'A', name_nv2: null } }, { count: 8 }]);
    expect(await generateMissingStage('c1', 'nv2')).toEqual({ error: "Ce stade n'est pas encore atteignable." });
    expect(generateAndStoreStage).not.toHaveBeenCalled();
  });
  it('stade invalide (requête forgée) → refus avant toute requête', async () => {
    const client = use([]);
    expect(await generateMissingStage('c1', 'base' as never)).toEqual({ error: 'Stade invalide' });
    expect(client.from).not.toHaveBeenCalled();
  });
  it('erreur du comptage des quêtes → « Erreur base de données », loggée', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    use([{ data: { status: 'HAND', name_nv1: null, name_nv2: null } }, { count: null, error: { message: 'boom' } }]);
    expect(await generateMissingStage('c1', 'nv1')).toEqual({ error: 'Erreur base de données' });
    expect(errorSpy).toHaveBeenCalledWith('[generateMissingStage] count error:', { message: 'boom' });
    expect(generateAndStoreStage).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });
  it('erreur de génération transmise', async () => {
    (generateAndStoreStage as Mock).mockResolvedValue({ error: 'Génération du stade indisponible — réessaie plus tard.' });
    use([{ data: { status: 'HAND', name_nv1: null, name_nv2: null } }, { count: 4 }]);
    expect(await generateMissingStage('c1', 'nv1')).toEqual({ error: 'Génération du stade indisponible — réessaie plus tard.' });
  });
});

describe('splitQuest (RG-24)', () => {
  const SPLIT_OK = {
    data: {
      card_id: 'c1', title: 'Poser le carrelage', instruction_details: '', is_completed: false,
      cards: { status: 'HAND', origin_title: 'Salle de bain', name_base: 'Titan', category: 'Bricolage' },
      quest_steps: [],
    },
  };
  const ineligible = (over: Record<string, unknown>) => ({ data: { ...SPLIT_OK.data, ...over } });

  it('insère toutes les sous-étapes en une requête (ordre 1..n), recalcule, touche l’activité, revalide', async () => {
    const client = use([SPLIT_OK, { error: null }, { data: [{ is_completed: false }, { is_completed: false }] }, { error: null }, { error: null }]);
    expect(await splitQuest('q1', 'c1', [' Poncer le mur ', 'Poser la colle'])).toEqual({});
    expect(client._builder.insert).toHaveBeenCalledTimes(1);
    expect(client._builder.insert).toHaveBeenCalledWith([
      { quest_id: 'q1', label: 'Poncer le mur', sequence_order: 1, is_completed: false },
      { quest_id: 'q1', label: 'Poser la colle', sequence_order: 2, is_completed: false },
    ]);
    expect(client._builder.update).toHaveBeenCalledWith({ is_completed: false });
    expect(client._builder.update).toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it.each([
    ['carte remisée (DECK)', { cards: { ...SPLIT_OK.data.cards, status: 'DECK' } }],
    ['carte archivée', { cards: { ...SPLIT_OK.data.cards, status: 'ARCHIVED' } }],
    ['quête cochée entre-temps', { is_completed: true }],
    ['quête déjà découpée entre-temps', { quest_steps: [{ id: 's1' }] }],
  ])('%s → « Cette quête ne peut plus être découpée. », aucun insert', async (_label, over) => {
    const client = use([ineligible(over)]);
    expect(await splitQuest('q1', 'c1', ['Poncer'])).toEqual({ error: SPLIT_MESSAGES.ineligible });
    expect(client._builder.insert).not.toHaveBeenCalled();
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it('quête d’une autre carte → « Quête introuvable », aucun insert', async () => {
    const client = use([ineligible({ card_id: 'autre' })]);
    expect(await splitQuest('q1', 'c1', ['Poncer'])).toEqual({ error: 'Quête introuvable' });
    expect(client._builder.insert).not.toHaveBeenCalled();
  });

  it('liste invalide → refus avant toute requête', async () => {
    const client = use([]);
    expect(await splitQuest('q1', 'c1', [])).toEqual({ error: SPLIT_MESSAGES.minSteps });
    expect(await splitQuest('q1', 'c1', Array.from({ length: 16 }, (_, i) => `É${i}`))).toEqual({ error: SPLIT_MESSAGES.maxSteps });
    expect(await splitQuest('q1', 'c1', ['Poncer', 'a'.repeat(121)])).toEqual({ error: EDIT_MESSAGES.labelTooLong });
    expect(client.from).not.toHaveBeenCalled();
  });

  it('échec de l’insert → « Erreur base de données », pas d’activité', async () => {
    const client = use([SPLIT_OK, { error: { message: 'boom' } }]);
    expect(await splitQuest('q1', 'c1', ['Poncer'])).toEqual({ error: 'Erreur base de données' });
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it('insert réussi puis recalcul en échec → erreur ET revalidation (failAfterWrite)', async () => {
    use([SPLIT_OK, { error: null }, { data: null, error: { message: 'boom' } }]);
    expect(await splitQuest('q1', 'c1', ['Poncer'])).toEqual({ error: 'Erreur base de données' });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it('sans session → erreur, aucune requête', async () => {
    const client = makeSupabase({ user: null });
    (createClient as unknown as Mock).mockResolvedValue(client);
    expect((await splitQuest('q1', 'c1', ['Poncer'])).error).toBeTruthy();
    expect(client.from).not.toHaveBeenCalled();
  });
});
