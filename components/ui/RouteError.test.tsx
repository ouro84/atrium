// @vitest-environment jsdom
// components/ui/RouteError.test.tsx
// État d'erreur partagé des salles (error.tsx, #187).

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { RouteError } from './RouteError';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('RouteError', () => {
  it('affiche le titre, le texte et un bouton Réessayer qui appelle reset', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reset = vi.fn();
    render(<RouteError error={new Error('boom')} reset={reset} />);

    expect(screen.getByRole('heading', { name: "Cette salle n'a pas pu s'ouvrir" })).toBeInTheDocument();
    expect(screen.getByText('Une erreur est survenue. Réessaie dans un instant.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('journalise l’erreur', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('boom');
    render(<RouteError error={error} reset={vi.fn()} />);
    expect(consoleError).toHaveBeenCalledWith('[RouteError]', error);
  });
});
