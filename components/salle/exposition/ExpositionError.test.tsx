// @vitest-environment jsdom
// components/salle/exposition/ExpositionError.test.tsx
// Erreur de l'Exposition (#190) : alerte, Réessayer, erreur loggée, un seul h1.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ExpositionError } from './ExpositionError';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ExpositionError', () => {
  it('alerte avec le titre, le texte et Réessayer qui appelle reset', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reset = vi.fn();
    render(<ExpositionError error={new Error('boom')} reset={reset} />);
    const alert = screen.getByRole('alert');
    expect(within(alert).getByRole('heading', { name: 'La salle n’a pas pu ouvrir' })).toBeInTheDocument();
    expect(alert).toHaveTextContent('Les cartes exposées ne se sont pas chargées. Vérifie ta connexion et réessaie.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Réessayer' }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('logge l’erreur une fois', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('boom');
    render(<ExpositionError error={error} reset={vi.fn()} />);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith('[Exposition]', error);
  });

  it('exactement un h1 (celui de la salle) et aucun titre contenant « exposition » en h2', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<ExpositionError error={new Error('boom')} reset={vi.fn()} />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole('heading', { name: /exposition/i })).toHaveLength(1);
  });
});
