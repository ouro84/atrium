// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import OfflinePage, { metadata } from './page';

afterEach(() => cleanup());

describe('OfflinePage', () => {
  it('un seul titre « Le musée est fermé »', () => {
    render(<OfflinePage />);
    expect(screen.getAllByRole('heading')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Le musée est fermé' })).toBeInTheDocument();
  });

  it('tampon FERMÉ dans un élément aria-hidden', () => {
    render(<OfflinePage />);
    expect(screen.getByText('FERMÉ').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('devise « fermé » dans le vestibule, feuille éteinte : aucune couronne', () => {
    const { container } = render(<OfflinePage />);
    const mottos = screen.queryAllByText('Le cabinet est fermé pour l’instant.').filter(el => !el.closest('[aria-hidden="true"]'));
    expect(mottos).toHaveLength(1);
    expect(container.querySelector('[class*="_crown_"]')).toBeNull();
  });

  it('bouton « Réessayer » et aucune navigation (la barre d’onglets n’est pas dans la page)', () => {
    render(<OfflinePage />);
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('titre de l’onglet : « Hors ligne »', () => {
    expect(metadata.title).toBe('Hors ligne');
  });
});
