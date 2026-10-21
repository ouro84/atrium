// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ProfilSection } from './ProfilSection';
import { sheetVariant } from './profil-sections';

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

  it('feuillet de papier : grain papier et variante de papier tirée par hash de l’id', () => {
    render(
      <ProfilSection id="profil-dodojo" title="Dodojo">
        <p>x</p>
      </ProfilSection>,
    );
    const region = screen.getByRole('region', { name: 'Dodojo' });
    expect(region.querySelector('[data-grain="paper"]')).not.toBeNull();
    expect(region.style.getPropertyValue('--sheet')).toBe(`var(--color-mat-sheet-${sheetVariant('profil-dodojo')})`);
    expect(region).toHaveAttribute('id', 'feuillet-dodojo');
  });

  it('numéro romain aria-hidden hors du h2, intro dans un p de la région', () => {
    render(
      <ProfilSection id="profil-categories" title="Catégories" numeral="IV" intro="Une phrase.">
        <p>x</p>
      </ProfilSection>,
    );
    const region = screen.getByRole('region', { name: 'Catégories' });
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading.textContent).toBe('Catégories');
    const numeral = within(region).getByText('IV');
    expect(numeral).toHaveAttribute('aria-hidden', 'true');
    expect(heading.contains(numeral)).toBe(false);
    const intro = within(region).getByText('Une phrase.');
    expect(intro.tagName).toBe('P');
  });
});
