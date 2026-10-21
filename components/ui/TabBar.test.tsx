// @vitest-environment jsdom
// components/ui/TabBar.test.tsx — barre d'onglets mobile (issue #189).

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/exposition' }));

import { TabBar } from './TabBar';

afterEach(() => cleanup());

describe('TabBar', () => {
  it('ne marque que l’onglet actif avec aria-current', () => {
    render(<TabBar />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(5);
    const current = links.filter(l => l.getAttribute('aria-current') === 'page');
    expect(current.map(l => l.textContent)).toEqual(['Exposition']);
  });

  it('pointe chaque onglet vers sa salle', () => {
    render(<TabBar />);
    expect(screen.getAllByRole('link').map(l => l.getAttribute('href'))).toEqual([
      '/exposition',
      '/reserve',
      '/atelier',
      '/pantheon',
      '/profil',
    ]);
  });

  it('barre opaque, filet de matière, sans flou', () => {
    render(<TabBar />);
    const nav = screen.getByRole('navigation', { name: 'Onglets' });
    expect(nav).toHaveClass('bg-surface', 'border-mat-rule-strong');
    expect(nav.className).not.toContain('backdrop-blur-sm');
  });

  it('garde h-16 (contrat --app-bottom-inset)', () => {
    render(<TabBar />);
    expect(screen.getByRole('list')).toHaveClass('h-16');
  });

  it('onglet actif en encre, icône en primary', () => {
    render(<TabBar />);
    const active = screen.getByRole('link', { name: 'Exposition' });
    expect(active).toHaveClass('text-ink');
    expect(active.querySelector('svg')!.getAttribute('class')).toContain('text-primary');
    expect(screen.getByRole('link', { name: 'Réserve' })).toHaveClass('text-muted');
  });
});
