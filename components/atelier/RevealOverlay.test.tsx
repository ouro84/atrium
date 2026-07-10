// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { RevealOverlay, STEP_MS } from './RevealOverlay';

vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ card: null, ready: false, skip: vi.fn() }),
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
