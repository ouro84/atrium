// @vitest-environment jsdom
// components/ui/AppNav.test.tsx
// Nav (issues #22, #189) : barre du haut desktop + barre d'onglets mobile. jsdom n'évalue pas
// les media queries : on teste la structure, les noms de landmarks et aria-current, jamais la
// visibilité CSS (même piège que le flip recto/verso de CardInspector, voir CLAUDE.md).
// Avatar (issue #100) : lien Profil de la barre du haut, aria-label "Profil". La barre du bas
// a aussi un onglet "Profil" : cibler via within(nav).

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

const pathname = vi.hoisted(() => ({ value: '/exposition' }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));

import { AppNav } from './AppNav';

beforeEach(() => {
  pathname.value = '/exposition';
});
afterEach(() => cleanup());

function topNav() {
  return within(screen.getByRole('navigation', { name: 'Navigation principale' }));
}
function tabBar() {
  return within(screen.getByRole('navigation', { name: 'Onglets' }));
}

describe('AppNav — structure', () => {
  it('rend deux navigations aux noms distincts', () => {
    render(<AppNav email="ada@x.io" firstName="Ada" lastName="Lovelace" />);
    expect(screen.getByRole('navigation', { name: 'Navigation principale' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Onglets' })).toBeInTheDocument();
  });

  it("n'a plus de hamburger ni de déconnexion", () => {
    render(<AppNav email="ada@x.io" />);
    expect(screen.queryByRole('button', { name: /menu/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Se déconnecter' })).toBeNull();
  });

  it('rend les 5 onglets dans l’ordre', () => {
    render(<AppNav email="ada@x.io" />);
    const tabs = tabBar().getAllByRole('link');
    expect(tabs.map(t => t.textContent)).toEqual(['Exposition', 'Réserve', 'Atelier', 'Panthéon', 'Profil']);
  });

  it('affiche le logo à côté du texte "Atrium"', () => {
    render(<AppNav email="ada@x.io" />);
    expect(screen.getByTestId('logo')).toBeInTheDocument();
  });
});

describe('AppNav — aspect (salles 0b)', () => {
  it('la barre du haut n’est ni collante ni floutée', () => {
    const { container } = render(<AppNav email="ada@x.io" />);
    const header = container.querySelector('header')!;
    expect(header.className).not.toMatch(/sticky/);
    expect(header.className).not.toContain('backdrop-blur-sm');
  });

  it('lien de salle actif : souligné en primary, sans fond', () => {
    pathname.value = '/reserve';
    render(<AppNav email="ada@x.io" />);
    const active = topNav().getByRole('link', { name: 'Réserve' });
    expect(active.className).toContain('after:bg-primary');
    expect(active.className).not.toContain('bg-surface');
    const inactive = topNav().getByRole('link', { name: 'Panthéon' });
    expect(inactive.className).not.toContain('after:bg-primary');
  });
});

describe('AppNav — état actif', () => {
  it.each([
    ['/atelier', 'Atelier'],
    ['/profil', 'Profil'],
    ['/reserve', 'Réserve'],
  ])('marque %s actif dans les deux barres', (path, label) => {
    pathname.value = path;
    render(<AppNav email="ada@x.io" />);
    expect(tabBar().getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
    expect(topNav().getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
  });

  it('active une salle sur une sous-route', () => {
    pathname.value = '/reserve/abc';
    render(<AppNav email="ada@x.io" />);
    expect(tabBar().getByRole('link', { name: 'Réserve' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('AppNav — avatar (issue #100)', () => {
  it('l’avatar affiche les initiales prénom/nom', () => {
    render(<AppNav email="ada@atrium.dev" firstName="Ada" lastName="Lovelace" />);
    expect(topNav().getByRole('link', { name: 'Profil' })).toHaveTextContent('AL');
  });

  it('sans prénom/nom, l’avatar retombe sur les 2 premières lettres de l’email', () => {
    render(<AppNav email="zelie@x.io" />);
    expect(topNav().getByRole('link', { name: 'Profil' })).toHaveTextContent('ZE');
  });
});
