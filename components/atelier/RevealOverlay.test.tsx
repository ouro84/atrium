// @vitest-environment jsdom
// components/atelier/RevealOverlay.test.tsx
// Conteneur du reveal (issue #194, PR a) : promesse de /api/generate, attente de
// l'illustration (useRevealArt, moqué), phases, gestes, focus. Plus d'attente
// imposée, de boutades ni de bandeau de rareté.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { RevealOverlay, type GenerateResponse } from './RevealOverlay';
import { UNVEIL_MS } from './RevealScene';

const artState: { card: unknown; artReady: boolean } = { card: null, artReady: false };
vi.mock('./useRevealArt', () => ({
  useRevealArt: () => ({ ...artState }),
}));

const CARD = {
  id: 'card-1', status: 'HAND', type: 'FIRE', rarity: 'LR', hp: 40,
  image_prompt_base: 'x', name_base: 'Braisille', lore_base: 'Lore',
  attack_1_name: 'Coup', attack_1_dmg: 10,
};

// L'overlay est un Dialog rendu dans un portal sur `body` (#187).
const overlayEl = () => screen.getByRole('dialog', { name: 'Révélation de ta carte' });

function pending<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
}

function renderOverlay(request: Promise<GenerateResponse>) {
  const handlers = { onComplete: vi.fn(), onError: vi.fn(), onSkip: vi.fn() };
  const utils = render(<RevealOverlay request={request} {...handlers} />);
  return { ...utils, ...handlers };
}

async function resolveWith(resolve: (v: GenerateResponse) => void, value: GenerateResponse) {
  await act(async () => {
    resolve(value);
    await vi.advanceTimersByTimeAsync(0);
  });
}

const escape = () => fireEvent.keyDown(window, { key: 'Escape' });

beforeEach(() => {
  vi.useFakeTimers();
  artState.card = null;
  artState.artReady = false;
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('RevealOverlay — attente', () => {
  it('expose un dialogue nommé « Révélation de ta carte », aria-modal, avec le statut d’attente', () => {
    renderOverlay(pending<GenerateResponse>().promise);
    expect(overlayEl()).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('façonne ta carte');
  });

  it('« Passer » absent avant le cardId ; présent, focalisé et → onSkip(status) après', async () => {
    const { promise, resolve } = pending<GenerateResponse>();
    const { onSkip } = renderOverlay(promise);
    expect(screen.queryByRole('button', { name: 'Passer' })).toBeNull();

    await resolveWith(resolve, { cardId: 'card-1', status: 'DECK' });
    const skip = screen.getByRole('button', { name: 'Passer' });
    expect(skip).toHaveFocus();
    fireEvent.click(skip);
    expect(onSkip).toHaveBeenCalledWith('DECK');
  });

  it('Échap avant le cardId → rien ; après → onSkip(status)', async () => {
    const { promise, resolve } = pending<GenerateResponse>();
    const { onSkip } = renderOverlay(promise);
    escape();
    expect(onSkip).not.toHaveBeenCalled();

    await resolveWith(resolve, { cardId: 'card-1', status: 'HAND' });
    escape();
    expect(onSkip).toHaveBeenCalledWith('HAND');
  });

  it('erreur → onError(message) immédiatement', async () => {
    const { promise, resolve } = pending<GenerateResponse>();
    const { onError } = renderOverlay(promise);
    await resolveWith(resolve, { error: 'Quota épuisé' });
    expect(onError).toHaveBeenCalledWith('Quota épuisé');
  });

  it('plafond atteint sans carte lisible → mène à la salle (onSkip), jamais d’attente sans fin', async () => {
    artState.card = null;
    artState.artReady = true;
    const { promise, resolve } = pending<GenerateResponse>();
    const { onSkip } = renderOverlay(promise);
    await resolveWith(resolve, { cardId: 'card-1', status: 'DECK' });
    expect(onSkip).toHaveBeenCalledWith('DECK');
  });

  it('carte connue mais illustration pas prête → reste en attente', async () => {
    artState.card = CARD;
    const { promise, resolve } = pending<GenerateResponse>();
    renderOverlay(promise);
    await resolveWith(resolve, { cardId: 'card-1', status: 'HAND' });
    expect(overlayEl().querySelector('article')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Continuer' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Passer' })).toBeInTheDocument();
  });
});

describe('RevealOverlay — dévoilement et état final', () => {
  async function toUnveiling() {
    artState.card = CARD;
    artState.artReady = true;
    const { promise, resolve } = pending<GenerateResponse>();
    const utils = renderOverlay(promise);
    await resolveWith(resolve, { cardId: 'card-1', status: 'HAND' });
    return utils;
  }

  it('pendant le dévoilement, le focus reste dans le dialogue (pas sur body)', async () => {
    await toUnveiling();
    expect(document.activeElement).not.toBe(document.body);
    expect(overlayEl().contains(document.activeElement)).toBe(true);
  });

  it('carte + illustration prête → dévoilement puis « Continuer » focalisé → onComplete(status)', async () => {
    const { onComplete } = await toUnveiling();
    expect(overlayEl().querySelector('article')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Passer' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Continuer' })).toBeNull();

    act(() => { vi.advanceTimersByTime(UNVEIL_MS); });
    const next = screen.getByRole('button', { name: 'Continuer' });
    expect(next).toHaveFocus();
    fireEvent.click(next);
    expect(onComplete).toHaveBeenCalledWith('HAND');
  });

  it('Échap pendant le dévoilement → état final ; second Échap → onComplete une seule fois', async () => {
    const { onComplete } = await toUnveiling();
    escape();
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();

    escape();
    escape();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('clic dans la scène pendant le dévoilement → état final', async () => {
    await toUnveiling();
    fireEvent.click(overlayEl().querySelector('[data-phase]')!);
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeInTheDocument();
  });

  it('un clic sur le voile ne fait rien', async () => {
    const { onComplete, onSkip } = await toUnveiling();
    fireEvent.click(document.body.querySelector('[data-dialog-backdrop]')!);
    expect(onComplete).not.toHaveBeenCalled();
    expect(onSkip).not.toHaveBeenCalled();
  });

  it('démontage pendant le dévoilement → aucune erreur console', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = await toUnveiling();
    unmount();
    act(() => { vi.advanceTimersByTime(UNVEIL_MS * 2); });
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('aucun bandeau arcade ni boutade', async () => {
    await toUnveiling();
    act(() => { vi.advanceTimersByTime(UNVEIL_MS); });
    expect(overlayEl().textContent).not.toMatch(/RARE !|\.\.\./);
  });
});
