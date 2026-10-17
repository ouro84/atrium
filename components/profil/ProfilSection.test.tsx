// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ProfilSection } from './ProfilSection';

afterEach(() => cleanup());

describe('ProfilSection (#196)', () => {
  it('expose une région nommée par son titre et contient les enfants', () => {
    render(
      <ProfilSection id="profil-stats" title="Statistiques">
        <p>contenu</p>
      </ProfilSection>,
    );
    const region = screen.getByRole('region', { name: 'Statistiques' });
    expect(within(region).getByText('contenu')).toBeInTheDocument();
  });

  it('le titre est un h2 portant l’id référencé par aria-labelledby', () => {
    render(
      <ProfilSection id="profil-apparence" title="Apparence">
        <p>x</p>
      </ProfilSection>,
    );
    const heading = screen.getByRole('heading', { level: 2, name: 'Apparence' });
    expect(heading).toHaveAttribute('id', 'profil-apparence');
    expect(screen.getByRole('region', { name: 'Apparence' })).toHaveAttribute('aria-labelledby', 'profil-apparence');
  });

  it('filet gravé au-dessus de la section, jetons uniquement', () => {
    render(
      <ProfilSection id="profil-dodojo" title="Dodojo">
        <p>x</p>
      </ProfilSection>,
    );
    expect(screen.getByRole('region', { name: 'Dodojo' }).className).toContain('border-engrave/25');
  });
});
