// @vitest-environment jsdom
// components/salle/reserve/ReserveEmpty.test.tsx
// État vide de la Réserve (#191).

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ReserveEmpty } from './ReserveEmpty';

afterEach(cleanup);

describe('ReserveEmpty', () => {
  it('titre, texte et lien vers /atelier', () => {
    render(<ReserveEmpty />);
    expect(screen.getByRole('heading', { level: 2, name: 'Ta réserve est vide.' })).toBeInTheDocument();
    expect(
      screen.getByText('Les cartes que tu remises depuis l’Exposition viendront s’y ranger, par catégorie.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Invoque une carte' })).toHaveAttribute('href', '/atelier');
  });
});
