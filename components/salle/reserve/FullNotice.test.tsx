// @vitest-environment jsdom
// components/salle/reserve/FullNotice.test.tsx
// Message unique d'Exposition pleine (#191, US-03).

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { FullNotice } from './FullNotice';

afterEach(cleanup);

describe('FullNotice', () => {
  it('texte exact, role="status", lien vers /exposition', () => {
    render(<FullNotice />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Exposition pleine — libère une place. Voir l’Exposition');
    expect(screen.getByRole('link', { name: 'Voir l’Exposition' })).toHaveAttribute('href', '/exposition');
  });

  it('un seul élément porte le texte', () => {
    render(<FullNotice />);
    expect(screen.getAllByText('Exposition pleine — libère une place.', { exact: false })).toHaveLength(1);
  });
});
