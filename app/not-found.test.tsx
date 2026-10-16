// @vitest-environment jsdom
// app/not-found.test.tsx
// Page 404 (#187).

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import NotFound from './not-found';

afterEach(() => cleanup());

describe('not-found', () => {
  it('titre « Salle introuvable » et lien vers l’Exposition', () => {
    render(<NotFound />);
    expect(screen.getByRole('heading', { name: 'Salle introuvable' })).toBeInTheDocument();
    expect(screen.getByText("Cette page n'existe pas ou a été déplacée.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Retour à l'Exposition" })).toHaveAttribute('href', '/exposition');
  });
});
