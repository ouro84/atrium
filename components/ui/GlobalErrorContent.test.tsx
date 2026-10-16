// @vitest-environment jsdom
// components/ui/GlobalErrorContent.test.tsx
// Contenu de app/global-error.tsx (#187), testé sans rendre <html> dans un div.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { GlobalErrorContent } from './GlobalErrorContent';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('GlobalErrorContent', () => {
  it('affiche le titre et « Réessayer » appelle reset', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reset = vi.fn();
    render(<GlobalErrorContent error={new Error('boom')} reset={reset} />);

    expect(screen.getByRole('heading', { name: 'Atrium est indisponible' })).toBeInTheDocument();
    expect(
      screen.getByText("Une erreur empêche l'application de s'ouvrir. Réessaie dans un instant.")
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('journalise l’erreur', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('boom');
    render(<GlobalErrorContent error={error} reset={vi.fn()} />);
    expect(consoleError).toHaveBeenCalledWith('[GlobalError]', error);
  });
});
