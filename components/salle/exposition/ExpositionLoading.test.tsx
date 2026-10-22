// @vitest-environment jsdom
// components/salle/exposition/ExpositionLoading.test.tsx
// Chargement de l'Exposition (#190) : en-tête, statut lisible, aria-busy, cinq emplacements libres.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ExpositionLoading } from './ExpositionLoading';

afterEach(cleanup);

describe('ExpositionLoading', () => {
  it('un titre Exposition, un statut nommé par son texte, aria-busy, cinq emplacements libres', () => {
    const { container } = render(<ExpositionLoading />);
    expect(screen.getByRole('heading', { name: 'Exposition' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de l’Exposition…');
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.getAllByText('Emplacement libre')).toHaveLength(5);
  });

  it('aucune couronne : les lampes attendent, fixes', () => {
    const { container } = render(<ExpositionLoading />);
    expect(container.querySelector('[data-crown]')).toBeNull();
    expect(container.querySelectorAll('[data-lamp]')).toHaveLength(5);
  });
});
