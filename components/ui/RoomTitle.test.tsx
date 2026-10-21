// @vitest-environment jsdom
// components/ui/RoomTitle.test.tsx
// Titre de salle en texte mural (salles 0b, prototype d/boucle-11 §9) : le h1 garde exactement
// le texte du titre (e2e/auth.setup.ts et e2e/isolation.spec.ts le cherchent par rôle + nom).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

  it('le sous-titre précède le titre (ligne de salle du prototype)', () => {
    const { container } = render(<RoomTitle title="Exposition" subtitle="2/5 cartes actives" />);
    expect([...container.firstElementChild!.children].map(e => e.tagName)).toEqual(['P', 'H1']);
  });

  it('aucun style inline ni texture', () => {
    const { container } = render(<RoomTitle title="Réserve" />);
    expect((container.firstElementChild as HTMLElement).getAttribute('style')).toBeNull();
  });

  it('transmet className au conteneur', () => {
    const { container } = render(<RoomTitle title="Panthéon" className="mb-8" />);
    expect(container.firstElementChild).toHaveClass('mb-8');
  });
});

describe('RoomTitle.module.css', () => {
  it('texte mural : ni pierre, ni gravure, ni texture, ni fusion', () => {
    const css = readFileSync(join(process.cwd(), 'components', 'ui', 'RoomTitle.module.css'), 'utf8');
    expect(css).not.toMatch(/stone|engrave|textures\/|mix-blend-mode/);
  });
});
