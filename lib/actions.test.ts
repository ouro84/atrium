// lib/actions.test.ts
// Intégration (mock Supabase) des Server Actions de cycle de vie carte.
// Couvre RG-01 (Main pleine), RG-06 (suppression DECK only), auto-archive,
// et la garde de session — cas passants ET non-passants.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase } from './__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import { pickCard, pauseCard, toggleQuest, deleteCard } from '@/lib/actions';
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
  it('I-01 : Main < 5, carte DECK → passe HAND et revalide /deck + /hand', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ count: 2 }, { error: null }], // count HAND, puis update
    });
    useSupabase(client);

    const res = await pickCard('card-1');

    expect(res).toEqual({});
    // update({ status: 'HAND' }) guardée par .eq('status','DECK')
    expect(client._builder.update).toHaveBeenCalledWith({ status: 'HAND' });
    expect(client._builder.eq).toHaveBeenCalledWith('status', 'DECK');
    expect(revalidatePath).toHaveBeenCalledWith('/deck');
    expect(revalidatePath).toHaveBeenCalledWith('/hand');
  });

  it('I-02 : Main = 5 (borne exacte) → refus « Main pleine », aucun update', async () => {
    const client = makeSupabase({ user: USER, responses: [{ count: 5 }] });
    useSupabase(client);

    const res = await pickCard('card-1');

    expect(res.error).toBe('Main pleine — libère un emplacement avant de piocher.');
    expect(client._builder.update).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('I-03 : count null → traité comme 0, l’update est tenté', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ count: null }, { error: null }],
    });
    useSupabase(client);

    const res = await pickCard('card-1');

    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ status: 'HAND' });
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
    const client = makeSupabase({ user: USER, responses: [{ error: null }] });
    useSupabase(client);

    const res = await pauseCard('card-1');

    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ status: 'DECK' });
    expect(client._builder.eq).toHaveBeenCalledWith('status', 'HAND');
    expect(revalidatePath).toHaveBeenCalledWith('/hand');
    expect(revalidatePath).toHaveBeenCalledWith('/deck');
  });

  it('I-06 : erreur DB → « Erreur base de données »', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: { message: 'x' } }] });
    useSupabase(client);

    const res = await pauseCard('card-1');

    expect(res.error).toBe('Erreur base de données');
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
    expect(revalidatePath).toHaveBeenCalledWith('/hand');
    expect(revalidatePath).not.toHaveBeenCalledWith('/pantheon');
  });

  it('I-08 : dernière quête cochée (done>=total>0) → carte ARCHIVED + revalide /pantheon', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { error: null }, // update quest
        { count: 3 }, // total
        { count: 3 }, // done
        { error: null }, // update card -> ARCHIVED
      ],
    });
    useSupabase(client);

    const res = await toggleQuest('quest-3', 'card-1', true);

    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ status: 'ARCHIVED' });
    expect(revalidatePath).toHaveBeenCalledWith('/pantheon');
    expect(revalidatePath).toHaveBeenCalledWith('/deck');
    expect(revalidatePath).toHaveBeenCalledWith('/hand');
  });

  it('I-09 : décocher la dernière quête (done<total) → PAS de dé-archivage', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { error: null }, // update quest -> false
        { count: 3 }, // total
        { count: 2 }, // done
      ],
    });
    useSupabase(client);

    await toggleQuest('quest-3', 'card-1', false);

    expect(client._builder.update).toHaveBeenCalledWith({ is_completed: false });
    expect(client._builder.update).not.toHaveBeenCalledWith({ status: 'ARCHIVED' });
    expect(revalidatePath).not.toHaveBeenCalledWith('/pantheon');
  });

  it('I-10a : total === 0 → pas d’archivage (garde total>0)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ error: null }, { count: 0 }, { count: 0 }],
    });
    useSupabase(client);

    const res = await toggleQuest('quest-1', 'card-1', true);

    expect(res).toEqual({});
    expect(client._builder.update).not.toHaveBeenCalledWith({ status: 'ARCHIVED' });
  });

  it('I-10b : erreur update quête → « Erreur base de données »', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: { message: 'x' } }] });
    useSupabase(client);

    expect(await toggleQuest('q', 'c', true)).toEqual({ error: 'Erreur base de données' });
  });

  it('I-10c : erreur archivage → « Erreur archivage automatique »', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { error: null },
        { count: 2 },
        { count: 2 },
        { error: { message: 'archive fail' } },
      ],
    });
    useSupabase(client);

    expect(await toggleQuest('q', 'c', true)).toEqual({ error: 'Erreur archivage automatique' });
  });

  it('I-13c : sans session → « Non authentifié »', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);
    expect(await toggleQuest('q', 'c', true)).toEqual({ error: 'Non authentifié' });
    expect(client.from).not.toHaveBeenCalled();
  });
});

describe('deleteCard — RG-06 (suppression DECK uniquement)', () => {
  it('I-11 : carte DECK supprimée (count>0) → succès, revalide /deck', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ error: null, count: 1 }],
    });
    useSupabase(client);

    const res = await deleteCard('card-1');

    expect(res).toEqual({});
    expect(client._builder.delete).toHaveBeenCalledWith({ count: 'exact' });
    expect(client._builder.eq).toHaveBeenCalledWith('status', 'DECK');
    expect(revalidatePath).toHaveBeenCalledWith('/deck');
  });

  it('I-12a : carte non DECK / inexistante (count=0) → message non supprimable', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null, count: 0 }] });
    useSupabase(client);

    const res = await deleteCard('card-1');

    expect(res.error).toBe('Carte introuvable ou non supprimable depuis le Deck.');
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('I-12b : count null → message non supprimable', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null, count: null }] });
    useSupabase(client);
    expect((await deleteCard('card-1')).error).toBe(
      'Carte introuvable ou non supprimable depuis le Deck.'
    );
  });

  it('I-12c : erreur DB → « Erreur base de données »', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: { message: 'x' }, count: null }] });
    useSupabase(client);
    expect((await deleteCard('card-1')).error).toBe('Erreur base de données');
  });

  it('I-13d : sans session → « Non authentifié »', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);
    expect(await deleteCard('card-1')).toEqual({ error: 'Non authentifié' });
    expect(client.from).not.toHaveBeenCalled();
  });
});
