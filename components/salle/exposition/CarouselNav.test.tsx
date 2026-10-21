// @vitest-environment jsdom
// components/salle/exposition/CarouselNav.test.tsx
// Navigation du carrousel (#190) : repère, flèches inertes aux bouts (aria-disabled), pastilles, une seule
// carte, aucun role="status" (la zone de toasts reste le seul de la salle).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { CarouselNav } from './CarouselNav';
import type { Card } from '@/types';

afterEach(cleanup);

const NAMES = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'];
const TYPES: Card['type'][] = ['FIRE', 'WATER', 'PLANT', 'EARTH', 'METAL'];

function renderNav(current: number, n = 5) {
  const onGo = vi.fn();
  const view = render(
    <CarouselNav
      names={NAMES.slice(0, n)}
      types={TYPES.slice(0, n)}
      progress={[0, 0.25, 0.5, 0.75, 1].slice(0, n)}
      current={current}
      onGo={onGo}
    />,
  );
  return { onGo, ...view };
}

describe('CarouselNav', () => {
  it('affiche « 1 / 5 » sans écrire le nom des cartes (aucun texte dupliqué dans la salle)', () => {
    const { container } = renderNav(0);
    expect(screen.getByText('1 / 5')).toBeInTheDocument();
    for (const name of NAMES) expect(container.textContent).not.toContain(name);
  });

  it('flèche précédente inerte au départ, suivante inerte à la fin', () => {
    const { onGo } = renderNav(0);
    const prev = screen.getByRole('button', { name: 'Carte précédente' });
    expect(prev).toHaveAttribute('aria-disabled', 'true');
    expect(prev).toBeEnabled();
    fireEvent.click(prev);
    expect(onGo).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Carte suivante' })).not.toHaveAttribute('aria-disabled', 'true');
    cleanup();

    const end = renderNav(4);
    const next = screen.getByRole('button', { name: 'Carte suivante' });
    expect(next).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(next);
    expect(end.onGo).not.toHaveBeenCalled();
  });

  it('les flèches appellent onGo avec la carte voisine', () => {
    const { onGo } = renderNav(2);
    fireEvent.click(screen.getByRole('button', { name: 'Carte suivante' }));
    expect(onGo).toHaveBeenLastCalledWith(3);
    fireEvent.click(screen.getByRole('button', { name: 'Carte précédente' }));
    expect(onGo).toHaveBeenLastCalledWith(1);
  });

  it('la pastille 3 appelle onGo(2) ; seule la courante porte aria-current', () => {
    const { onGo } = renderNav(1);
    fireEvent.click(screen.getByRole('button', { name: 'Carte 3 sur 5 : Gamma' }));
    expect(onGo).toHaveBeenCalledWith(2);
    const current = screen.getAllByRole('button').filter(b => b.getAttribute('aria-current') === 'true');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveAccessibleName('Carte 2 sur 5 : Beta');
  });

  it('une seule carte : deux flèches inertes, une pastille, « 1 / 1 »', () => {
    const { onGo } = renderNav(0, 1);
    expect(screen.getByText('1 / 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Carte précédente' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Carte suivante' })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Carte suivante' }));
    expect(onGo).not.toHaveBeenCalled();
    expect(screen.getAllByRole('button', { name: /^Carte \d sur/ })).toHaveLength(1);
  });

  it('aucun role="status" dans le composant', () => {
    renderNav(0);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('ne rend rien sans carte', () => {
    const { container } = render(<CarouselNav names={[]} types={[]} progress={[]} current={0} onGo={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
