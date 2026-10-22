// @vitest-environment jsdom
// components/salle/reserve/StageStrip.test.tsx
// Bande de stades de la Réserve (#191) : trois stades, un seul courant, jamais de role="list".

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { StageStrip } from './StageStrip';

afterEach(cleanup);

describe('StageStrip', () => {
  it('(3, 12) : trois stades, le premier est actuel, les autres à 4 et à 10', () => {
    render(<StageStrip done={3} total={12} />);
    const items = within(screen.getByLabelText('Stades')).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveAttribute('aria-current', 'step');
    expect(items[0]).toHaveTextContent('Base');
    expect(items[0]).toHaveTextContent('actuel');
    expect(items[1]).toHaveTextContent('à 4');
    expect(items[2]).toHaveTextContent('à 10');
    expect(items[1]).not.toHaveAttribute('aria-current');
  });

  it('(0, 0) : Base seul', () => {
    render(<StageStrip done={0} total={0} />);
    expect(within(screen.getByLabelText('Stades')).getAllByRole('listitem')).toHaveLength(1);
  });

  it('(5, 12) : Base atteint, Nv. 1 actuel', () => {
    render(<StageStrip done={5} total={12} />);
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('atteint');
    expect(items[1]).toHaveAttribute('aria-current', 'step');
  });

  it('un stade verrouillé porte un cadenas décoratif', () => {
    const { container } = render(<StageStrip done={0} total={12} />);
    expect(container.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(2);
  });

  it('aucun descendant n’a l’attribut role="list" (sélecteur e2e `main [role="list"] > li`)', () => {
    const { container } = render(<StageStrip done={3} total={12} />);
    expect(container.querySelector('[role="list"]')).toBeNull();
  });
});
