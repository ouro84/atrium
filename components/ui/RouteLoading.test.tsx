// @vitest-environment jsdom
// components/ui/RouteLoading.test.tsx
// État de chargement partagé des salles (loading.tsx, #187).

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import { RouteLoading } from './RouteLoading';

afterEach(() => cleanup());

describe('RouteLoading', () => {
  it('annonce « Chargement… » dans une live region', () => {
    render(<RouteLoading />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Chargement…');
    expect(status).toHaveAttribute('aria-live', 'polite');
  });

  it('le logo est décoratif (le texte porte le sens)', () => {
    render(<RouteLoading />);
    expect(screen.getByTestId('logo')).toHaveAttribute('aria-hidden', 'true');
  });
});
