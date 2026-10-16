// @vitest-environment jsdom
// components/ui/RoomTitle.test.tsx
// Frise gravée des salles (issue #186) : le h1 garde exactement le texte du titre
// (e2e/auth.setup.ts et e2e/isolation.spec.ts le cherchent par rôle + nom).

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import { RoomTitle } from './RoomTitle';

afterEach(() => cleanup());

describe('RoomTitle', () => {
  it('rend le titre en h1 avec le texte exact', () => {
    render(<RoomTitle title="Réserve" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Réserve' })).toBeInTheDocument();
  });

  it('rend le sous-titre quand il est fourni', () => {
    render(<RoomTitle title="Exposition" subtitle="2/5 cartes actives" />);
    expect(screen.getByText('2/5 cartes actives')).toBeInTheDocument();
  });

  it('n’ajoute aucun sous-titre sinon', () => {
    const { container } = render(<RoomTitle title="Profil" />);
    expect(container.querySelector('p')).toBeNull();
  });

  it('place la texture différemment d’un titre à l’autre', () => {
    const { container: a } = render(<RoomTitle title="Exposition" />);
    const { container: b } = render(<RoomTitle title="Réserve" />);
    const styleOf = (c: HTMLElement) => (c.firstElementChild as HTMLElement).style.getPropertyValue('--tex-x');
    expect(styleOf(a)).not.toBe('');
    expect(styleOf(a)).not.toBe(styleOf(b));
  });

  it('transmet className au conteneur', () => {
    const { container } = render(<RoomTitle title="Panthéon" className="mb-8" />);
    expect(container.firstElementChild).toHaveClass('mb-8');
  });
});
