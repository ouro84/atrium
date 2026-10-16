// @vitest-environment jsdom
// components/ui/AppNav.test.tsx
// Nav responsive (issue #22) : hamburger sous md, drawer togglable via aria-expanded —
// pas un test de visibilité CSS (jsdom n'évalue pas les media queries, même piège que
// le flip recto/verso de CardInspector documenté dans CLAUDE.md).
// Avatar (issue #100) : seul point d'entrée vers /profil, aria-label "Profil" en desktop
// ET dans le drawer mobile.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/exposition' }));
vi.mock('@/lib/auth-actions', () => ({ signOut: vi.fn() }));

import { AppNav } from './AppNav';

afterEach(() => cleanup());

describe('AppNav — responsive', () => {
  it('le hamburger est fermé par défaut (aria-expanded=false)', () => {
    render(<AppNav email="test@atrium.dev" />);
    expect(screen.getByRole('button', { name: 'Ouvrir le menu' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('cliquer le hamburger l’ouvre et affiche le drawer', async () => {
    render(<AppNav email="test@atrium.dev" />);
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le menu' }));

    expect(screen.getByRole('button', { name: 'Fermer le menu' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('link', { name: 'Réserve' }).length).toBeGreaterThan(1);
  });

  it('cliquer un lien du drawer le referme', async () => {
    render(<AppNav email="test@atrium.dev" />);
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le menu' }));

    const drawerLinks = screen.getAllByRole('link', { name: 'Réserve' });
    await userEvent.click(drawerLinks[drawerLinks.length - 1]);

    expect(screen.getByRole('button', { name: 'Ouvrir le menu' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('les liens de nav principaux sont toujours présents dans le DOM', () => {
    render(<AppNav email="test@atrium.dev" />);
    expect(screen.getAllByRole('link', { name: 'Exposition' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Panthéon' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Atelier' }).length).toBeGreaterThan(0);
  });

  it('affiche le logo à côté du texte "Atrium"', () => {
    render(<AppNav email="test@atrium.dev" />);
    expect(screen.getByTestId('logo')).toBeInTheDocument();
  });
});

describe('AppNav — avatar (issue #100)', () => {
  it('l’avatar (lien Profil) est présent en desktop, et un second apparaît dans le drawer une fois ouvert', async () => {
    render(<AppNav email="ada@atrium.dev" firstName="Ada" lastName="Lovelace" />);

    expect(screen.getAllByRole('link', { name: 'Profil' }).length).toBe(1);

    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le menu' }));

    expect(screen.getAllByRole('link', { name: 'Profil' }).length).toBe(2);
  });

  it('l’avatar affiche les initiales prénom/nom', () => {
    render(<AppNav email="ada@atrium.dev" firstName="Ada" lastName="Lovelace" />);
    expect(screen.getByRole('link', { name: 'Profil' })).toHaveTextContent('AL');
  });

  it('sans prénom/nom, l’avatar retombe sur les 2 premières lettres de l’email', () => {
    render(<AppNav email="zed@atrium.dev" />);
    expect(screen.getByRole('link', { name: 'Profil' })).toHaveTextContent('ZE');
  });
});
