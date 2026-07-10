// lib/reserve-actions.test.ts
// Wrappers void pour appel direct depuis un onClick (Client Component) :
// délèguent à pickCard/deleteCard, loggent l'erreur, ne throw pas.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';

vi.mock('@/lib/actions', () => ({ pickCard: vi.fn(), deleteCard: vi.fn() }));

import { exposeCardAction, deleteCardAction } from '@/lib/reserve-actions';
import { pickCard, deleteCard } from '@/lib/actions';

beforeEach(() => vi.clearAllMocks());

describe('exposeCardAction', () => {
  it('succès → appelle pickCard, aucun log', async () => {
    (pickCard as unknown as Mock).mockResolvedValue({});
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(exposeCardAction('card-1')).resolves.toBeUndefined();

    expect(pickCard).toHaveBeenCalledWith('card-1');
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('erreur pickCard → loggée, pas de throw', async () => {
    (pickCard as unknown as Mock).mockResolvedValue({ error: 'Exposition pleine' });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(exposeCardAction('card-1')).resolves.toBeUndefined();

    expect(spy).toHaveBeenCalledWith('[exposeCardAction]', 'Exposition pleine');
    spy.mockRestore();
  });
});

describe('deleteCardAction', () => {
  it('succès → appelle deleteCard, aucun log', async () => {
    (deleteCard as unknown as Mock).mockResolvedValue({});
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(deleteCardAction('card-1')).resolves.toBeUndefined();

    expect(deleteCard).toHaveBeenCalledWith('card-1');
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('erreur deleteCard → loggée, pas de throw', async () => {
    (deleteCard as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(deleteCardAction('card-1')).resolves.toBeUndefined();

    expect(spy).toHaveBeenCalledWith('[deleteCardAction]', 'Erreur base de données');
    spy.mockRestore();
  });
});
