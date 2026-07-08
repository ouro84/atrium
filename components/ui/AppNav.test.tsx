// @vitest-environment jsdom
// components/ui/AppNav.test.tsx
// Nav responsive (issue #22) : hamburger sous md, drawer togglable via aria-expanded —
// pas un test de visibilité CSS (jsdom n'évalue pas les media queries, même piège que
// le flip recto/verso de CardInspector documenté dans CLAUDE.md).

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
    render(<AppNav />);
    expect(screen.getByRole('button', { name: 'Ouvrir le menu' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('cliquer le hamburger l’ouvre et affiche le drawer', async () => {
    render(<AppNav />);
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le menu' }));

    expect(screen.getByRole('button', { name: 'Fermer le menu' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('link', { name: 'Réserve' }).length).toBeGreaterThan(1);
  });

  it('cliquer un lien du drawer le referme', async () => {
    render(<AppNav />);
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le menu' }));

    const drawerLinks = screen.getAllByRole('link', { name: 'Réserve' });
    await userEvent.click(drawerLinks[drawerLinks.length - 1]);

    expect(screen.getByRole('button', { name: 'Ouvrir le menu' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('les liens de nav principaux sont toujours présents dans le DOM', () => {
    render(<AppNav />);
    expect(screen.getAllByRole('link', { name: 'Exposition' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Panthéon' }).length).toBeGreaterThan(0);
  });

  it('le lien Référentiels est présent (desktop + drawer)', () => {
    render(<AppNav />);
    expect(screen.getAllByRole('link', { name: 'Référentiels' }).length).toBeGreaterThan(0);
  });

  it('affiche le logo à côté du texte "Atrium"', () => {
    render(<AppNav />);
    expect(screen.getByTestId('logo')).toBeInTheDocument();
  });
});
