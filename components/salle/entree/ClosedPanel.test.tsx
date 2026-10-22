// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { ClosedPanel } from './ClosedPanel';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ClosedPanel', () => {
  it('titre « Le musée est fermé » et lede sans date', () => {
    render(<ClosedPanel />);
    expect(screen.getByRole('heading', { level: 1, name: 'Le musée est fermé' })).toBeInTheDocument();
    expect(screen.getByText(/Pas de connexion pour l’instant\./)).toBeInTheDocument();
  });

  it('un seul bouton, « Réessayer », qui recharge la page', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    render(<ClosedPanel />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
