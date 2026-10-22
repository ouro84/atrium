// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { ProfilError } from './ProfilError';

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  errorSpy.mockRestore();
});

describe('ProfilError (#196, PR 5)', () => {
  it('avis role=alert qui dit quoi faire', () => {
    render(<ProfilError error={new Error('Non authentifié')} reset={() => {}} />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Le carnet n’a pas pu s’ouvrir');
    expect(alert).toHaveTextContent('Ton profil ne s’est pas chargé. Vérifie ta connexion, puis réessaie.');
  });

  it('un seul bouton « Réessayer » qui appelle reset', async () => {
    const reset = vi.fn();
    render(<ProfilError error={new Error('x')} reset={reset} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons.map(b => b.textContent)).toEqual(['Réessayer']);
    await userEvent.click(buttons[0]);
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('journalise l’erreur, garde le h1 « Profil » et ne pose aucune zone d’air', () => {
    const error = new Error('Erreur Supabase');
    const { container } = render(<ProfilError error={error} reset={() => {}} />);
    expect(errorSpy).toHaveBeenCalledWith('[ProfilError]', error);
    expect(screen.getByRole('heading', { level: 1, name: 'Profil' })).toBeInTheDocument();
    expect(container.querySelector('[data-air]')).toBeNull();
  });
});
