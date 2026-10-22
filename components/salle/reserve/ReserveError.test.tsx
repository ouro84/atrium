// @vitest-environment jsdom
// components/salle/reserve/ReserveError.test.tsx
// Erreur de la Réserve (#191) : alerte, Réessayer, erreur loggée, un seul h1.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ReserveError } from './ReserveError';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ReserveError', () => {
  it('alerte avec le titre et Réessayer qui appelle reset', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reset = vi.fn();
    render(<ReserveError error={new Error('boom')} reset={reset} />);
    const alert = screen.getByRole('alert');
    expect(within(alert).getByRole('heading', { name: 'La Réserve n’a pas pu s’ouvrir' })).toBeInTheDocument();
    expect(alert).toHaveTextContent('Les chemises ne se sont pas chargées. Vérifie ta connexion, puis réessaie.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Réessayer' }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('logge l’erreur', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('boom');
    render(<ReserveError error={error} reset={vi.fn()} />);
    expect(spy).toHaveBeenCalledWith('[Réserve]', error);
  });

  it('exactement un h1', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<ReserveError error={new Error('boom')} reset={vi.fn()} />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});
