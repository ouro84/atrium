// lib/card-actions.test.ts
// Wrapper appelé directement depuis un onClick (Client Component, pas un
// <form action>) : délègue à deleteCard, loggue l'erreur ET la retourne
// (contrairement aux wrappers void purs de reserve-actions.ts) pour que
// l'appelant (ReserveClient, CardInspector) puisse l'afficher.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';

vi.mock('@/lib/actions', () => ({ deleteCard: vi.fn() }));

import { deleteCardAction } from '@/lib/card-actions';
import { deleteCard } from '@/lib/actions';

beforeEach(() => vi.clearAllMocks());

describe('deleteCardAction', () => {
  it('succès → appelle deleteCard, retourne {}, aucun log', async () => {
    (deleteCard as unknown as Mock).mockResolvedValue({});
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(deleteCardAction('card-1')).resolves.toEqual({});

    expect(deleteCard).toHaveBeenCalledWith('card-1');
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('erreur deleteCard → loggée ET retournée', async () => {
    (deleteCard as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(deleteCardAction('card-1')).resolves.toEqual({ error: 'Erreur base de données' });

    expect(spy).toHaveBeenCalledWith('[deleteCardAction]', 'Erreur base de données');
    spy.mockRestore();
  });
});
