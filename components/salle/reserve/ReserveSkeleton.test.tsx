// @vitest-environment jsdom
// components/salle/reserve/ReserveSkeleton.test.tsx
// Chargement de la Réserve (#191) : en-tête, statut lisible, aria-busy, deux chemises squelettes.

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ReserveSkeleton } from './ReserveSkeleton';

afterEach(cleanup);

describe('ReserveSkeleton', () => {
  it('un h1 Réserve et un statut réservé aux lecteurs d’écran', () => {
    render(<ReserveSkeleton />);
    expect(screen.getByRole('heading', { level: 1, name: 'Réserve' })).toBeInTheDocument();
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Chargement de la Réserve…');
    expect(status).toHaveClass('sr-only');
  });

  it('aria-busy sur la zone des chemises, deux chemises squelettes', () => {
    const { container } = render(<ReserveSkeleton />);
    const busy = container.querySelector('[aria-busy="true"]');
    expect(busy).not.toBeNull();
    expect(busy?.querySelectorAll('[data-skeleton-folder]')).toHaveLength(2);
  });

  it('aucun role="list" (le sélecteur e2e `main [role="list"] > li` ne compte que les vraies pochettes)', () => {
    const { container } = render(<ReserveSkeleton />);
    expect(container.querySelector('[role="list"]')).toBeNull();
  });
});
