// lib/hand-actions.test.ts
// Wrapper void pour <form action> : délègue à pauseCard, log l'erreur, ne throw pas.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';

vi.mock('@/lib/actions', () => ({ pauseCard: vi.fn() }));

import { pauseCardAction } from '@/lib/hand-actions';
import { pauseCard } from '@/lib/actions';

beforeEach(() => vi.clearAllMocks());

describe('pauseCardAction', () => {
  it('I-30a : succès → appelle pauseCard, aucun log', async () => {
    (pauseCard as unknown as Mock).mockResolvedValue({});
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(pauseCardAction('card-1')).resolves.toBeUndefined();

    expect(pauseCard).toHaveBeenCalledWith('card-1');
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('I-30b : erreur pauseCard → loggée, pas de throw', async () => {
    (pauseCard as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(pauseCardAction('card-1')).resolves.toBeUndefined();

    expect(spy).toHaveBeenCalledWith('[pauseCardAction]', 'Erreur base de données');
    spy.mockRestore();
  });
});
