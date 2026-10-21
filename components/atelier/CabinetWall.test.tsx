// @vitest-environment jsdom
// components/atelier/CabinetWall.test.tsx
// Le mur du cabinet des feuilles, partagé par la scène du reveal et l'établi (issue #194, PR c).

import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { CabinetWall } from './CabinetWall';

describe('CabinetWall', () => {
  afterEach(cleanup);

  it('rend un élément aria-hidden à quatre calques : enduit bas, enduit haut, atelier, vignette', () => {
    const { container } = render(<CabinetWall />);
    const wall = container.firstElementChild as HTMLElement;
    expect(wall).not.toBeNull();
    expect(wall.getAttribute('aria-hidden')).toBe('true');
    expect(wall.children).toHaveLength(4);
  });

  it('ne contient rien d’interactif ni de lisible', () => {
    const { container } = render(<CabinetWall />);
    expect(container.textContent).toBe('');
    expect(container.querySelector('a, button, input, img')).toBeNull();
  });

  it('ajoute la classe reçue sans perdre la sienne', () => {
    const { container } = render(<CabinetWall className="extra" />);
    const wall = container.firstElementChild as HTMLElement;
    expect(wall.classList.contains('extra')).toBe(true);
    expect(wall.classList.length).toBeGreaterThan(1);
  });
});
