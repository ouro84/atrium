// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { RevealOverlay, STEP_MS, SUSPENSE_MS } from './RevealOverlay';

const pollState: { ready: boolean; card: unknown; skip: ReturnType<typeof vi.fn> } = {
  ready: false,
  card: null,
  skip: vi.fn(),
};

vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ...pollState }),
}));

afterEach(() => cleanup());

function pending<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('RevealOverlay — phase steps', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('affiche une première étape au montage', () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent(/\.\.\.$/);
  });

  it("avance d'étape toutes les STEP_MS", () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} />);
    const first = screen.getByRole('status').textContent;

    act(() => {
      vi.advanceTimersByTime(STEP_MS);
    });

    expect(screen.getByRole('status').textContent).not.toBe(first);
  });

  it("termine l'étape en cours puis remonte l'erreur (ne coupe pas en plein milieu)", async () => {
    const { promise, resolve } = pending<{ error: string }>();
    const onError = vi.fn();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={onError} />);

    act(() => {
      vi.advanceTimersByTime(500); // en plein milieu de la 1ère étape
    });
    resolve({ error: 'Quota dépassé' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(onError).not.toHaveBeenCalled(); // pas encore, l'étape n'est pas finie

    await act(async () => {
      await vi.advanceTimersByTimeAsync(STEP_MS);
    });

    expect(onError).toHaveBeenCalledWith('Quota dépassé');
  });
});

function makeCard(rarity: 'SR' | 'UR' | 'LR') {
  return {
    id: 'card-1', status: 'HAND', type: 'FIRE', rarity, hp: 40,
    image_prompt_base: 'x', name_base: 'Test', lore_base: 'Lore',
    attack_1_name: 'Coup', attack_1_dmg: 10,
  };
}

describe('RevealOverlay — polling, suspense, reveal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pollState.ready = false;
    pollState.card = null;
  });
  afterEach(() => vi.useRealTimers());

  it('passe en polling puis suspense puis reveal une fois poll.ready', async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    const { rerender } = render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} />);

    resolve({ cardId: 'card-1', status: 'HAND' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STEP_MS * 5);
    });
    expect(screen.getByRole('status')).toHaveTextContent("Révélation de l'illustration...");

    pollState.ready = true;
    pollState.card = makeCard('LR');
    rerender(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SUSPENSE_MS);
    });

    expect(screen.getByRole('button', { name: 'Continuer' })).toBeInTheDocument();
  });

  it('le clic sur Continuer appelle onComplete avec le bon status', async () => {
    const onComplete = vi.fn();
    const { promise, resolve } = pending<{ cardId: string; status: 'DECK' }>();
    const { rerender } = render(<RevealOverlay request={promise} onComplete={onComplete} onError={vi.fn()} />);

    resolve({ cardId: 'card-1', status: 'DECK' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STEP_MS * 5);
    });

    pollState.ready = true;
    pollState.card = makeCard('SR');
    rerender(<RevealOverlay request={promise} onComplete={onComplete} onError={vi.fn()} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SUSPENSE_MS);
    });

    screen.getByRole('button', { name: 'Continuer' }).click();
    expect(onComplete).toHaveBeenCalledWith('DECK');
  });
});
