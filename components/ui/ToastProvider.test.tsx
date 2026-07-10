// @vitest-environment jsdom
// components/ui/ToastProvider.test.tsx
// Toast de confirmation (issue #102) : affichage sur showToast(), auto-dismiss.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import { ToastProvider, useToast } from './ToastProvider';

function Trigger({ message }: { message: string }) {
  const { showToast } = useToast();
  return (
    <button type="button" onClick={() => showToast(message)}>
      Déclencher
    </button>
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('ToastProvider', () => {
  it('aucun toast affiché avant showToast', () => {
    render(
      <ToastProvider>
        <Trigger message="Carte exposée" />
      </ToastProvider>
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('affiche le message après showToast', async () => {
    render(
      <ToastProvider>
        <Trigger message="Carte exposée en Exposition" />
      </ToastProvider>
    );
    screen.getByRole('button', { name: 'Déclencher' }).click();

    expect(await screen.findByRole('status')).toHaveTextContent('Carte exposée en Exposition');
  });

  it('auto-dismiss après le délai', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Trigger message="Carte remisée en Réserve" />
      </ToastProvider>
    );

    act(() => {
      screen.getByRole('button', { name: 'Déclencher' }).click();
    });
    expect(screen.getByRole('status')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('un nouveau showToast remplace le message affiché', () => {
    render(
      <ToastProvider>
        <Trigger message="Premier message" />
      </ToastProvider>
    );
    const button = screen.getByRole('button', { name: 'Déclencher' });
    act(() => button.click());
    act(() => button.click());

    expect(screen.getAllByRole('status').length).toBe(1);
  });
});
