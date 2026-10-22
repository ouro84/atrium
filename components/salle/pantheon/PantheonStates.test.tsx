// @vitest-environment jsdom
// components/salle/pantheon/PantheonStates.test.tsx
// États du Panthéon (#193) : vide, erreur, chargement. Chacun rend son propre RoomShell et un seul h1.

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { PantheonEmpty } from './PantheonEmpty';
import { PantheonError } from './PantheonError';
import { PantheonLoading } from './PantheonLoading';

afterEach(cleanup);

describe('PantheonEmpty', () => {
  it('un seul h1 « Panthéon », le texte d’état vide, l’aide et le lien vers l’Exposition', () => {
    const { container } = render(<PantheonEmpty />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Panthéon' })).toBeInTheDocument();
    expect(screen.getByText('Aucune carte au Panthéon pour l’instant.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Quand un projet atteint sa dernière quête, sa carte entre ici avec sa légende : date d’achèvement et durée du chantier.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir l’Exposition' })).toHaveAttribute('href', '/exposition');
    expect(container.textContent).not.toMatch(/carte terminée/);
  });

  it('cachet muet décoratif (tiret)', () => {
    const { container } = render(<PantheonEmpty />);
    const cachet = container.querySelector('[data-cachet]');
    expect(cachet).toHaveAttribute('aria-hidden', 'true');
    expect(cachet?.textContent).toContain('—');
  });
});

describe('PantheonError', () => {
  it('role="alert" avec le titre et la phrase conservée, lien Réessayer, un seul h1', () => {
    render(<PantheonError />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Erreur de chargement. Réessaie.');
    expect(alert).toHaveTextContent('Le catalogue n’a pas pu s’ouvrir');
    expect(screen.getByRole('link', { name: 'Réessayer' })).toHaveAttribute('href', '/pantheon');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});

describe('PantheonLoading', () => {
  it('statut lisible, aria-busy sur la grille, quatre planches fantômes, un seul h1', () => {
    const { container } = render(<PantheonLoading />);
    expect(screen.getByRole('status')).toHaveTextContent('Chargement du Panthéon…');
    const grid = container.querySelector('[aria-busy="true"]');
    expect(grid).not.toBeNull();
    expect(grid?.querySelectorAll(':scope > li')).toHaveLength(4);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('toute pulsation est sous motion-safe', () => {
    const { container } = render(<PantheonLoading />);
    for (const el of container.querySelectorAll('[class*="animate-"]')) {
      expect(el.className).toMatch(/motion-safe:animate-/);
      expect(el.className).not.toMatch(/(^|\s)animate-/);
    }
  });
});
