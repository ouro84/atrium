// @vitest-environment jsdom
// components/salle/RoomHead.test.tsx
// En-tête de salle (Cabinet des feuilles, PR 0b ; spec §6) : RoomTitle (un seul h1 au texte exact,
// e2e/isolation.spec.ts) et, sur bureau, un bloc latéral à filet (intro, statut…).

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import { RoomHead } from './RoomHead';

afterEach(() => cleanup());

describe('RoomHead', () => {
  it('un seul heading de niveau 1, au nom exact du titre', () => {
    render(<RoomHead title="Réserve" meta="3 cartes" />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Réserve' })).toBeInTheDocument();
  });

  it('rend meta', () => {
    render(<RoomHead title="Exposition" meta="2/5 cartes actives" />);
    expect(screen.getByText('2/5 cartes actives')).toBeInTheDocument();
  });

  it('rend children dans le header', () => {
    const { container } = render(
      <RoomHead title="Réserve">
        <p role="status">Exposition pleine</p>
      </RoomHead>,
    );
    const header = container.querySelector('header')!;
    expect(header).toContainElement(screen.getByRole('status'));
    expect(header.children).toHaveLength(2);
  });

  it('sans children, le header n’a qu’un enfant', () => {
    const { container } = render(<RoomHead title="Panthéon" />);
    expect(container.querySelector('header')!.children).toHaveLength(1);
  });

  it('children faux (rendu conditionnel {cond && …}) : aucun bloc latéral vide', () => {
    const { container } = render(<RoomHead title="x">{false}</RoomHead>);
    expect(container.querySelector('header')!.children).toHaveLength(1);
  });

  it('transmet className au header', () => {
    const { container } = render(<RoomHead title="Panthéon" className="mb-8" />);
    expect(container.querySelector('header')).toHaveClass('mb-8');
  });

  // Un <header> descendant de <main> n'a pas le rôle `banner` (HTML-AAM : banner seulement s'il est
  // « scoped to the body element ») ; Playwright et les navigateurs appliquent cette règle, mais
  // @testing-library/dom 10.4 ignore la contrainte et compterait tout <header> comme banner. On
  // vérifie donc la condition elle-même : aucun rôle explicite, et le header est dans le <main>.
  it('dans un main, le header n’est pas un landmark banner (aucun rôle explicite, sous main)', () => {
    const { container } = render(
      <main>
        <RoomHead title="Réserve" />
      </main>,
    );
    const header = container.querySelector('header')!;
    expect(header).not.toHaveAttribute('role');
    expect(header.closest('main')).not.toBeNull();
  });
});
