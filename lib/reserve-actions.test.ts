// lib/reserve-actions.test.ts
// Wrapper void pour appel direct depuis un onClick (Client Component) :
// délègue à pickCard, loggue l'erreur, ne throw pas.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';

vi.mock('@/lib/actions', () => ({ pickCard: vi.fn() }));

import { exposeCardAction } from '@/lib/reserve-actions';
import { pickCard } from '@/lib/actions';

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
