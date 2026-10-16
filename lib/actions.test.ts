// lib/actions.test.ts
// Intégration (mock Supabase) des Server Actions de cycle de vie carte.
// Couvre RG-01 (Exposition pleine), RG-06 (suppression DECK only), auto-archive,
// et la garde de session — cas passants ET non-passants.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase } from './__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const { generateCardImage } = vi.hoisted(() => ({ generateCardImage: vi.fn() }));
vi.mock('@/lib/image-gen', () => ({ generateCardImage }));

const { uploadCardImage, cutoutAndStore } = vi.hoisted(() => ({ uploadCardImage: vi.fn(), cutoutAndStore: vi.fn() }));
vi.mock('@/lib/image-storage', () => ({ uploadCardImage, cutoutAndStore }));

const { replaceCardContent } = vi.hoisted(() => ({ replaceCardContent: vi.fn() }));
vi.mock('@/lib/card-creation', () => ({ replaceCardContent }));

import {
  pickCard,
  pauseCard,
  toggleQuest,
  toggleQuestStep,
  deleteCard,
  regenerateCardImage,
  regenerateCard,
} from '@/lib/actions';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

const USER = { id: 'user-1' };

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('pickCard — RG-01 (max 5 HAND)', () => {
  it('I-01 : Main < 5, carte DECK → passe HAND et revalide /reserve + /exposition', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ count: 2 }, { error: null, count: 1 }], // count HAND, puis update
    });
    useSupabase(client);

    const res = await pickCard('card-1');

    expect(res).toEqual({});
    // update({ status: 'HAND' }) guardée par .eq('status','DECK')
    // RG-22 : le passage DECK → HAND remet l'activité à maintenant, dans le même update.
    expect(client._builder.update).toHaveBeenCalledWith(
      { status: 'HAND', last_activity_at: expect.any(String) },
      { count: 'exact' }
    );
    expect(client._builder.eq).toHaveBeenCalledWith('status', 'DECK');
    expect(revalidatePath).toHaveBeenCalledWith('/reserve');
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it('I-02 : Main = 5 (borne exacte) → refus « Exposition pleine », aucun update', async () => {
    const client = makeSupabase({ user: USER, responses: [{ count: 5 }] });
    useSupabase(client);

    const res = await pickCard('card-1');

    expect(res.error).toBe("Exposition pleine — libère un emplacement avant d'exposer.");
    expect(client._builder.update).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('I-03 : count null → traité comme 0, l’update est tenté', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ count: null }, { error: null, count: 1 }],
    });
    useSupabase(client);

    const res = await pickCard('card-1');

    expect(res).toEqual({});
    // RG-22 : le passage DECK → HAND remet l'activité à maintenant, dans le même update.
    expect(client._builder.update).toHaveBeenCalledWith(
      { status: 'HAND', last_activity_at: expect.any(String) },
      { count: 'exact' }
    );
  });

  it('I-04 : erreur DB sur l’update → « Erreur base de données »', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ count: 0 }, { error: { message: 'boom' } }],
    });
    useSupabase(client);

    const res = await pickCard('card-1');

    expect(res.error).toBe('Erreur base de données');
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('D3 : update sans ligne modifiée (carte déjà HAND, autre utilisateur…) → erreur, pas de succès silencieux', async () => {
    const client = makeSupabase({ user: USER, responses: [{ count: 1 }, { error: null, count: 0 }] });
    useSupabase(client);

    const res = await pickCard('card-1');

    expect(res).toEqual({ error: 'Carte introuvable ou déjà exposée.' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('I-13 : sans session → « Non authentifié », aucune requête', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);

    const res = await pickCard('card-1');

    expect(res.error).toBe('Non authentifié');
    expect(client.from).not.toHaveBeenCalled();
  });
});

describe('pauseCard (HAND → DECK)', () => {
  it('I-05 : carte HAND → repasse DECK, guard .eq(status,HAND), revalide', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null, count: 1 }] });
    useSupabase(client);

    const res = await pauseCard('card-1');

    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ status: 'DECK' }, { count: 'exact' });
    expect(client._builder.eq).toHaveBeenCalledWith('status', 'HAND');
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
    expect(revalidatePath).toHaveBeenCalledWith('/reserve');
  });

  it('I-06 : erreur DB → « Erreur base de données »', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: { message: 'x' } }] });
    useSupabase(client);

    const res = await pauseCard('card-1');

    expect(res.error).toBe('Erreur base de données');
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('D2 : update sans ligne modifiée (carte déjà remisée…) → erreur, pas de succès silencieux', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null, count: 0 }] });
    useSupabase(client);

    expect(await pauseCard('card-1')).toEqual({ error: 'Carte introuvable ou déjà remisée.' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('I-13b : sans session → « Non authentifié »', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);
    expect(await pauseCard('card-1')).toEqual({ error: 'Non authentifié' });
    expect(client.from).not.toHaveBeenCalled();
  });
});

describe('toggleQuest (progression + auto-archive)', () => {
  it('I-07 : coche une quête sans compléter la carte → pas d’archivage', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { card_id: 'card-1', cards: { status: 'HAND' }, quest_steps: [] }, error: null }, // garde (D1)
        { error: null }, // update quest
        { count: 5 }, // total
        { count: 2 }, // done
      ],
    });
    useSupabase(client);

    const res = await toggleQuest('quest-1', 'card-1', true);

    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ is_completed: true });
    // pas d'archivage
    expect(client._builder.update).not.toHaveBeenCalledWith({ status: 'ARCHIVED' });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
    expect(revalidatePath).not.toHaveBeenCalledWith('/pantheon');
  });

  it('I-08 : dernière quête cochée (done>=total>0) → carte ARCHIVED + revalide /pantheon', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { card_id: 'card-1', cards: { status: 'HAND' }, quest_steps: [] }, error: null }, // garde (D1)
        { error: null }, // update quest
        { count: 3 }, // total
        { count: 3 }, // done
        { error: null }, // update card -> ARCHIVED
      ],
    });
    useSupabase(client);

    const res = await toggleQuest('quest-3', 'card-1', true);

    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({
      status: 'ARCHIVED',
      archived_at: expect.any(String),
    });
    expect(revalidatePath).toHaveBeenCalledWith('/pantheon');
    expect(revalidatePath).toHaveBeenCalledWith('/reserve');
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it('I-09 : décocher la dernière quête (done<total) → PAS de dé-archivage', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { card_id: 'card-1', cards: { status: 'HAND' }, quest_steps: [] }, error: null }, // garde (D1)
        { error: null }, // update quest -> false
        { count: 3 }, // total
        { count: 2 }, // done
      ],
    });
    useSupabase(client);

    await toggleQuest('quest-3', 'card-1', false);

    expect(client._builder.update).toHaveBeenCalledWith({ is_completed: false, synced_from_dodojo_at: null });
    expect(client._builder.update).not.toHaveBeenCalledWith({ status: 'ARCHIVED' });
    expect(revalidatePath).not.toHaveBeenCalledWith('/pantheon');
  });

  it('I-10a : total === 0 → pas d’archivage (garde total>0)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { card_id: 'card-1', cards: { status: 'HAND' }, quest_steps: [] }, error: null }, { error: null }, { count: 0 }, { count: 0 }],
    });
    useSupabase(client);

    const res = await toggleQuest('quest-1', 'card-1', true);

    expect(res).toEqual({});
    expect(client._builder.update).not.toHaveBeenCalledWith({ status: 'ARCHIVED' });
  });

  it('I-10b : erreur update quête → « Erreur base de données »', async () => {
    const client = makeSupabase({ user: USER, responses: [{ data: { card_id: 'card-1', cards: { status: 'HAND' }, quest_steps: [] }, error: null }, { error: { message: 'x' } }] });
    useSupabase(client);

    expect(await toggleQuest('q', 'card-1', true)).toEqual({ error: 'Erreur base de données' });
  });

  it('I-10c : erreur archivage → « Erreur archivage automatique »', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { card_id: 'card-1', cards: { status: 'HAND' }, quest_steps: [] }, error: null }, // garde (D1)
        { error: null },
        { count: 2 },
        { count: 2 },
        { error: { message: 'archive fail' } },
      ],
    });
    useSupabase(client);

    expect(await toggleQuest('q', 'card-1', true)).toEqual({ error: 'Erreur archivage automatique' });
  });

  it('I-13c : sans session → « Non authentifié »', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);
    expect(await toggleQuest('q', 'c', true)).toEqual({ error: 'Non authentifié' });
    expect(client.from).not.toHaveBeenCalled();
  });
});

describe('toggleQuestStep (sous-étapes — RG-07, issue #23)', () => {
  it('I-14a : coche une sous-étape, pas toutes complètes → quête reste incomplète, pas d’archivage', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { quest_id: 'quest-1', quests: { card_id: 'card-1', cards: { status: 'HAND' } } }, error: null }, // garde (D1)
        { error: null }, // update quest_steps
        { data: [{ is_completed: true }, { is_completed: false }], error: null }, // select steps
      ],
    });
    useSupabase(client);

    const res = await toggleQuestStep('step-1', 'quest-1', 'card-1', true);

    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ is_completed: true }); // update sur quest_steps uniquement
    expect(client._builder.update).not.toHaveBeenCalledWith({ status: 'ARCHIVED' });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it('I-14b : coche la dernière sous-étape → quête passe is_completed=true + auto-archive si carte finie', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { quest_id: 'quest-1', quests: { card_id: 'card-1', cards: { status: 'HAND' } } }, error: null }, // garde (D1)
        { error: null }, // update quest_steps
        { data: [{ is_completed: true }, { is_completed: true }], error: null }, // select steps (toutes cochées)
        { error: null }, // update quests -> is_completed true
        { count: 1 }, // total quests (maybeArchiveCard)
        { count: 1 }, // done quests
        { error: null }, // update cards -> ARCHIVED
      ],
    });
    useSupabase(client);

    const res = await toggleQuestStep('step-2', 'quest-1', 'card-1', true);

    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ is_completed: true });
    expect(client._builder.update).toHaveBeenCalledWith({
      status: 'ARCHIVED',
      archived_at: expect.any(String),
    });
    expect(revalidatePath).toHaveBeenCalledWith('/pantheon');
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });

  it('I-14c : décoche une sous-étape déjà toutes cochées → quête repasse is_completed=false (réversible)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { quest_id: 'quest-1', quests: { card_id: 'card-1', cards: { status: 'HAND' } } }, error: null }, // garde (D1)
        { error: null }, // update quest_steps -> false
        { data: [{ is_completed: false }, { is_completed: true }], error: null }, // select steps
        { error: null }, // update quests -> is_completed false
        { count: 1 }, // total (maybeArchiveCard, done<total donc pas d'archivage)
        { count: 0 }, // done
      ],
    });
    useSupabase(client);

    const res = await toggleQuestStep('step-1', 'quest-1', 'card-1', false);

    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ is_completed: false, synced_from_dodojo_at: null });
    expect(client._builder.update).not.toHaveBeenCalledWith({ status: 'ARCHIVED' });
  });

  it('RG-26 : décocher une sous-étape efface synced_from_dodojo_at, la cocher ne le touche pas', async () => {
    const guard = { data: { quest_id: 'quest-1', quests: { card_id: 'card-1', cards: { status: 'HAND' } } }, error: null };
    const uncheck = makeSupabase({
      user: USER,
      responses: [guard, { error: null }, { data: [{ is_completed: false }], error: null }, { error: null }, { count: 1 }, { count: 0 }],
    });
    useSupabase(uncheck);
    await toggleQuestStep('step-1', 'quest-1', 'card-1', false);
    expect(uncheck._builder.update.mock.calls[0][0]).toEqual({ is_completed: false, synced_from_dodojo_at: null });

    const check = makeSupabase({
      user: USER,
      responses: [guard, { error: null }, { data: [{ is_completed: true }], error: null }, { error: null }, { count: 2 }, { count: 1 }],
    });
    useSupabase(check);
    await toggleQuestStep('step-1', 'quest-1', 'card-1', true);
    expect(check._builder.update.mock.calls[0][0]).toEqual({ is_completed: true });
  });

  it('I-14d : erreur update quest_steps → « Erreur base de données », rien d’autre appelé', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { quest_id: 'quest-1', quests: { card_id: 'card-1', cards: { status: 'HAND' } } }, error: null }, { error: { message: 'boom' } }],
    });
    useSupabase(client);

    const res = await toggleQuestStep('step-1', 'quest-1', 'card-1', true);

    expect(res).toEqual({ error: 'Erreur base de données' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('I-14e : erreur update quests (parente) → « Erreur base de données »', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { quest_id: 'quest-1', quests: { card_id: 'card-1', cards: { status: 'HAND' } } }, error: null }, // garde (D1)
        { error: null }, // update quest_steps
        { data: [{ is_completed: true }], error: null }, // select steps
        { error: { message: 'boom' } }, // update quests
      ],
    });
    useSupabase(client);

    expect(await toggleQuestStep('step-1', 'quest-1', 'card-1', true)).toEqual({
      error: 'Erreur base de données',
    });
  });

  it('I-14f : sans session → « Non authentifié », aucune requête', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);

    const res = await toggleQuestStep('step-1', 'quest-1', 'card-1', true);

    expect(res).toEqual({ error: 'Non authentifié' });
    expect(client.from).not.toHaveBeenCalled();
  });
});


describe('D1 — garde serveur RG-03 / RG-06 / RG-07 (issue #156)', () => {
  const quest = (status: string, steps: unknown[] = [], cardId = 'card-1') => ({
    data: { card_id: cardId, cards: { status }, quest_steps: steps },
    error: null,
  });
  const step = (status: string, cardId = 'card-1', questId = 'quest-1') => ({
    data: { quest_id: questId, quests: { card_id: cardId, cards: { status } } },
    error: null,
  });

  it.each(['DECK', 'ARCHIVED'])('D1-a : toggleQuest refuse une carte %s, aucune écriture', async status => {
    const client = makeSupabase({ user: USER, responses: [quest(status)] });
    useSupabase(client);

    const res = await toggleQuest('quest-1', 'card-1', true);

    expect(res).toEqual({ error: "Cette carte n'est plus dans l'Exposition." });
    expect(client._builder.update).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('D1-b : toggleQuest refuse une quête qui a des sous-étapes (is_completed dérivé, RG-07)', async () => {
    const client = makeSupabase({ user: USER, responses: [quest('HAND', [{ id: 's1' }])] });
    useSupabase(client);

    const res = await toggleQuest('quest-1', 'card-1', true);

    expect(res).toEqual({ error: 'Cette quête se coche via ses sous-étapes.' });
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it('D1-c : toggleQuest refuse une quête introuvable (RLS ou id inconnu)', async () => {
    const client = makeSupabase({ user: USER, responses: [{ data: null, error: { message: 'no rows' } }] });
    useSupabase(client);

    expect(await toggleQuest('quest-x', 'card-1', true)).toEqual({ error: 'Quête introuvable' });
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it("D1-d : toggleQuest refuse une quête qui n'appartient pas à la carte annoncée", async () => {
    const client = makeSupabase({ user: USER, responses: [quest('HAND', [], 'card-2')] });
    useSupabase(client);

    expect(await toggleQuest('quest-1', 'card-1', true)).toEqual({ error: 'Quête introuvable' });
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it.each(['DECK', 'ARCHIVED'])('D1-e : toggleQuestStep refuse une carte %s, aucune écriture', async status => {
    const client = makeSupabase({ user: USER, responses: [step(status)] });
    useSupabase(client);

    const res = await toggleQuestStep('step-1', 'quest-1', 'card-1', true);

    expect(res).toEqual({ error: "Cette carte n'est plus dans l'Exposition." });
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it("D1-f : toggleQuestStep refuse une sous-étape qui n'appartient pas à la quête/carte annoncées", async () => {
    const client = makeSupabase({ user: USER, responses: [step('HAND', 'card-1', 'quest-9')] });
    useSupabase(client);

    expect(await toggleQuestStep('step-1', 'quest-1', 'card-1', true)).toEqual({
      error: 'Sous-étape introuvable',
    });
    expect(client._builder.update).not.toHaveBeenCalled();
  });
});

describe('deleteCard — RG-06 (suppression depuis Réserve ou Panthéon) + purge du journal (RG-23)', () => {
  it('I-11 : carte DECK → purge du dossier journal, puis suppression, revalide /reserve et /pantheon', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'DECK' }, error: null }, { error: null, count: 1 }],
      storage: { list: [{ data: [{ name: 'p1.webp' }, { name: 'p2.jpg' }], error: null }] },
    });
    useSupabase(client);

    const res = await deleteCard('card-1');

    expect(res).toEqual({});
    expect(client._bucket.list).toHaveBeenCalledWith('user-1/card-1', { limit: 1000 });
    expect(client._bucket.remove).toHaveBeenCalledWith(['user-1/card-1/p1.webp', 'user-1/card-1/p2.jpg']);
    expect(client._builder.delete).toHaveBeenCalledWith({ count: 'exact' });
    expect(client._builder.in).toHaveBeenCalledWith('status', ['DECK', 'ARCHIVED']);
    expect(revalidatePath).toHaveBeenCalledWith('/reserve');
    expect(revalidatePath).toHaveBeenCalledWith('/pantheon');
  });

  it('I-11b : carte ARCHIVED sans photo → aucun remove, suppression', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'ARCHIVED' }, error: null }, { error: null, count: 1 }],
    });
    useSupabase(client);

    expect(await deleteCard('card-2')).toEqual({});
    expect(client._bucket.remove).not.toHaveBeenCalled();
    expect(client._builder.delete).toHaveBeenCalledWith({ count: 'exact' });
  });

  it('I-12a : carte HAND → refus AVANT toute purge (le journal reste intact)', async () => {
    const client = makeSupabase({ user: USER, responses: [{ data: { status: 'HAND' }, error: null }] });
    useSupabase(client);

    expect((await deleteCard('card-1')).error).toBe('Carte introuvable ou non supprimable.');
    expect(client._bucket.list).not.toHaveBeenCalled();
    expect(client._builder.delete).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('I-12a bis : carte inexistante → message non supprimable', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: null }] }));
    expect((await deleteCard('card-1')).error).toBe('Carte introuvable ou non supprimable.');
  });

  it('I-12b : delete count 0 (statut changé entre-temps) → message non supprimable', async () => {
    useSupabase(makeSupabase({
      user: USER,
      responses: [{ data: { status: 'DECK' }, error: null }, { error: null, count: 0 }],
    }));
    expect((await deleteCard('card-1')).error).toBe('Carte introuvable ou non supprimable.');
  });

  it('I-12c : erreur DB à la lecture → « Erreur base de données »', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: { message: 'x' } }] }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await deleteCard('card-1')).error).toBe('Erreur base de données');
  });

  it('I-12d : échec de purge → suppression annulée avec erreur (ADR-10, aucun orphelin)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { status: 'ARCHIVED' }, error: null }],
      storage: {
        list: [{ data: [{ name: 'p1.webp' }], error: null }],
        remove: [{ data: null, error: { message: 'storage down' } }],
      },
    });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await deleteCard('card-1')).toEqual({ error: 'Impossible de supprimer les photos du journal — réessaie.' });
    expect(client._builder.delete).not.toHaveBeenCalled();
  });

  it('I-13d : sans session → « Non authentifié »', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);
    expect(await deleteCard('card-1')).toEqual({ error: 'Non authentifié' });
    expect(client.from).not.toHaveBeenCalled();
  });
});

describe('regenerateCardImage — retry manuel par stade (issue #25)', () => {
  beforeEach(() => {
    generateCardImage.mockReset();
    uploadCardImage.mockReset();
    cutoutAndStore.mockReset();
    cutoutAndStore.mockResolvedValue('https://cdn.test/card-1/base-cutout.webp');
  });

  it('succès : prompt trouvé, génération + upload OK → update image_url_base et cutout_url_base, revalide', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { image_prompt_base: 'a red birdhouse', type: 'EARTH', origin_title: 'Etagère' }, error: null }, // fetch prompt
        { error: null }, // update image_url_base
      ],
    });
    useSupabase(client);
    generateCardImage.mockResolvedValue({ ok: true, buffer: Buffer.from('x'), contentType: 'image/png' });
    uploadCardImage.mockResolvedValue('https://cdn.test/card-1/base.png');

    const res = await regenerateCardImage('card-1', 'base');

    expect(res).toEqual({});
    expect(generateCardImage).toHaveBeenCalledWith(
      'a red birdhouse',
      // Le type lu en base est transmis (couleur de la clé chroma).
      expect.objectContaining({ stage: 'base', type: 'EARTH' }),
      { startedAt: expect.any(Number) }
    );
    expect(client._builder.update).toHaveBeenCalledWith({
      image_url_base: 'https://cdn.test/card-1/base.png',
      cutout_url_base: 'https://cdn.test/card-1/base-cutout.webp',
    });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
    expect(revalidatePath).toHaveBeenCalledWith('/reserve');
  });

  it('prompt absent (colonne null) → erreur, génération jamais appelée', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { image_prompt_nv1: null }, error: null }],
    });
    useSupabase(client);

    const res = await regenerateCardImage('card-1', 'nv1');

    expect(res.error).toBe('Aucun prompt disponible pour ce stade');
    expect(generateCardImage).not.toHaveBeenCalled();
  });

  it('génération échouée → erreur, upload jamais appelé', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { image_prompt_base: 'a red birdhouse', type: 'EARTH', origin_title: 'Etagère' }, error: null }],
    });
    useSupabase(client);
    generateCardImage.mockResolvedValue({ ok: false, error: 'tous providers down' });

    const res = await regenerateCardImage('card-1', 'base');

    expect(res.error).toBe('Génération image échouée — réessaie plus tard');
    expect(uploadCardImage).not.toHaveBeenCalled();
  });

  it('upload échoué → erreur, pas d’update sur cards', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { image_prompt_base: 'a red birdhouse', type: 'EARTH', origin_title: 'Etagère' }, error: null }],
    });
    useSupabase(client);
    generateCardImage.mockResolvedValue({ ok: true, buffer: Buffer.from('x'), contentType: 'image/png' });
    uploadCardImage.mockResolvedValue(null);

    const res = await regenerateCardImage('card-1', 'base');

    expect(res.error).toBe("Échec de sauvegarde de l'image");
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it('sans session → « Non authentifié », rien appelé', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);

    const res = await regenerateCardImage('card-1', 'base');

    expect(res).toEqual({ error: 'Non authentifié' });
    expect(generateCardImage).not.toHaveBeenCalled();
  });
});

describe('regenerateCard (issue #107 — régénération complète, 0 quête cochée)', () => {
  const cardRow = {
    category: 'Bricolage',
    origin_title: 'Etagère',
    origin_rarity_override: null,
    origin_duration_hours: null,
    origin_comment: null,
    user_id: 'user-1',
  };

  beforeEach(() => {
    replaceCardContent.mockReset();
  });

  it('succès (D5) : contenu remplacé sur la MÊME carte, jamais de delete de la carte → revalide', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: cardRow, error: null }, // fetch card
        { count: 0 }, // completed quests
        { data: { element: 'EARTH' }, error: null }, // category lookup
      ],
    });
    useSupabase(client);
    replaceCardContent.mockResolvedValue({ cardId: 'card-1' });

    const res = await regenerateCard('card-1');

    expect(res).toEqual({});
    expect(client._builder.delete).not.toHaveBeenCalled();
    expect(replaceCardContent).toHaveBeenCalledWith(client, 'card-1', 'Etagère', 'Bricolage', 'EARTH', {
      rarity: null,
      durationHours: null,
      comment: null,
    }, { startedAt: expect.any(Number) });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
    expect(revalidatePath).toHaveBeenCalledWith('/reserve');
  });

  it('refuse si au moins une quête est cochée', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: cardRow, error: null }, { count: 1 }],
    });
    useSupabase(client);

    const res = await regenerateCard('card-1');

    expect(res.error).toBe('Impossible de régénérer : au moins une quête est déjà cochée.');
    expect(replaceCardContent).not.toHaveBeenCalled();
  });

  it('refuse si origin_title absent (carte pré-migration)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { ...cardRow, origin_title: null }, error: null }],
    });
    useSupabase(client);

    const res = await regenerateCard('card-1');

    expect(res.error).toBe('Cette carte a été créée avant la fonctionnalité de régénération.');
    expect(replaceCardContent).not.toHaveBeenCalled();
  });

  it('refuse si catégorie introuvable/désactivée', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: cardRow, error: null },
        { count: 0 },
        { data: null, error: null }, // category lookup vide
      ],
    });
    useSupabase(client);

    const res = await regenerateCard('card-1');

    expect(res.error).toBe("Catégorie d'origine introuvable ou désactivée.");
    expect(replaceCardContent).not.toHaveBeenCalled();
  });

  it('replaceCardContent échoue → erreur transmise', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: cardRow, error: null },
        { count: 0 },
        { data: { element: 'EARTH' }, error: null },
      ],
    });
    useSupabase(client);
    replaceCardContent.mockResolvedValue({
      error: 'Génération indisponible pour le moment (tous les modèles sont saturés). Réessaie dans quelques minutes.',
      step: 'llm',
    });

    const res = await regenerateCard('card-1');

    expect(res.error).toBe('Génération indisponible pour le moment (tous les modèles sont saturés). Réessaie dans quelques minutes.');
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('sans session → Non authentifié, aucune requête', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);

    const res = await regenerateCard('card-1');

    expect(res).toEqual({ error: 'Non authentifié' });
    expect(client.from).not.toHaveBeenCalled();
  });

  it('U-142-13 : regenerateCard rejoue la famille et le registre forcés', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        {
          data: {
            category: 'Bricolage',
            origin_title: 'Refaire le garage',
            origin_rarity_override: null,
            origin_duration_hours: null,
            origin_comment: null,
            origin_creature_family: 'objet-mecanique',
            origin_creature_register: 'noble',
            user_id: 'user-1',
          },
          error: null,
        },
        { count: 0 },
        { data: { element: 'EARTH' }, error: null },
      ],
    });
    useSupabase(client);
    replaceCardContent.mockResolvedValue({ cardId: 'card-1' });

    await regenerateCard('card-1');

    expect(replaceCardContent).toHaveBeenCalledWith(
      expect.anything(),
      'card-1',
      'Refaire le garage',
      'Bricolage',
      'EARTH',
      expect.objectContaining({
        creatureFamily: 'objet-mecanique',
        creatureRegister: 'noble',
      }),
      { startedAt: expect.any(Number) }
    );
  });
});

describe('surface Server Actions (refactor #156)', () => {
  it("getUserOrError n'est plus exporté par le module 'use server' (il serait appelable comme Server Action)", async () => {
    const actions = await import('@/lib/actions');

    expect(Object.keys(actions)).not.toContain('getUserOrError');
  });
  it("lib/quest-edit-actions n'exporte que les 8 Server Actions d'édition (aucun helper)", async () => {
    const mod = await import('@/lib/quest-edit-actions');
    expect(Object.keys(mod).sort()).toEqual([
      'addQuest',
      'addQuestStep',
      'deleteQuest',
      'deleteQuestStep',
      'generateMissingStage',
      'splitQuest',
      'updateQuest',
      'updateQuestStep',
    ]);
  });
});

describe('RG-22 — last_activity_at (issue #160)', () => {
  const touched = (client: MockSupabase) =>
    expect(client._builder.update).toHaveBeenCalledWith({ last_activity_at: expect.any(String) });

  it('toggleQuest : coche enregistrée → activité mise à jour', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { card_id: 'card-1', cards: { status: 'HAND' }, quest_steps: [] }, error: null }, // garde
        { error: null }, // update quest
        { count: 5 }, // total
        { count: 2 }, // done
        { error: null }, // touch
      ],
    });
    useSupabase(client);

    expect(await toggleQuest('quest-1', 'card-1', true)).toEqual({});
    touched(client);
  });

  it('toggleQuest : décoche aussi une activité', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { card_id: 'card-1', cards: { status: 'HAND' }, quest_steps: [] }, error: null },
        { error: null },
        { count: 5 },
        { count: 1 },
        { error: null },
      ],
    });
    useSupabase(client);

    expect(await toggleQuest('quest-1', 'card-1', false)).toEqual({});
    touched(client);
  });

  it('toggleQuest : échec de l’update → pas de touch', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { card_id: 'card-1', cards: { status: 'HAND' }, quest_steps: [] }, error: null },
        { error: { message: 'boom' } },
      ],
    });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect((await toggleQuest('quest-1', 'card-1', true)).error).toBe('Erreur base de données');
    expect(client._builder.update).not.toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
  });

  it('toggleQuestStep : coche enregistrée → activité mise à jour', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { quest_id: 'quest-1', quests: { card_id: 'card-1', cards: { status: 'HAND' } } }, error: null }, // garde
        { error: null }, // update step
        { data: [{ is_completed: true }, { is_completed: false }], error: null }, // steps
        { error: null }, // update quest (sync)
        { count: 3 }, // total
        { count: 1 }, // done
        { error: null }, // touch
      ],
    });
    useSupabase(client);

    expect(await toggleQuestStep('step-1', 'quest-1', 'card-1', true)).toEqual({});
    touched(client);
  });

  it('regenerateCard : régénération réussie → activité mise à jour', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { category: 'Bricolage', origin_title: 'Etagère', origin_rarity_override: null, origin_duration_hours: null, origin_comment: null }, error: null },
        { count: 0 },
        { data: { element: 'EARTH' }, error: null },
        { error: null }, // touch
      ],
    });
    useSupabase(client);
    replaceCardContent.mockResolvedValue({ cardId: 'card-1' });

    expect(await regenerateCard('card-1')).toEqual({});
    touched(client);
  });

  it('regenerateCard : échec → pas de touch', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { category: 'Bricolage', origin_title: 'Etagère', origin_rarity_override: null, origin_duration_hours: null, origin_comment: null }, error: null },
        { count: 0 },
        { data: { element: 'EARTH' }, error: null },
      ],
    });
    useSupabase(client);
    replaceCardContent.mockResolvedValue({ error: 'LLM indisponible', step: 'llm' });

    expect((await regenerateCard('card-1')).error).toBe('LLM indisponible');
    expect(client._builder.update).not.toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
  });
});
