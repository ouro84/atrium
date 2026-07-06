// lib/exposition-actions.test.ts
// Wrapper void pour <form action> : délègue à pauseCard, log l'erreur, ne throw pas.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';

vi.mock('@/lib/actions', () => ({ pauseCard: vi.fn() }));

import { remiserCardAction } from '@/lib/exposition-actions';
import { pauseCard } from '@/lib/actions';

beforeEach(() => vi.clearAllMocks());

describe('remiserCardAction', () => {
  it('I-30a : succès → appelle pauseCard, aucun log', async () => {
    (pauseCard as unknown as Mock).mockResolvedValue({});
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(remiserCardAction('card-1')).resolves.toBeUndefined();

    expect(pauseCard).toHaveBeenCalledWith('card-1');
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('I-30b : erreur pauseCard → loggée, pas de throw', async () => {
    (pauseCard as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(remiserCardAction('card-1')).resolves.toBeUndefined();

    expect(spy).toHaveBeenCalledWith('[remiserCardAction]', 'Erreur base de données');
    spy.mockRestore();
  });
});
