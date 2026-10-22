// @vitest-environment jsdom
// components/atelier/CabinetWall.test.tsx
// Le mur du cabinet des feuilles, partagé par la scène du reveal et l'établi (issue #194, PR c).

import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, cleanup } from '@testing-library/react';
import { CabinetWall } from './CabinetWall';

const css = readFileSync(join(__dirname, 'CabinetWall.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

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

  it('respire par défaut (la scène) ; `still` pose data-still (établi, passation)', () => {
    const { container, rerender } = render(<CabinetWall />);
    const wall = container.firstElementChild as HTMLElement;
    expect(wall.hasAttribute('data-still')).toBe(false);
    rerender(<CabinetWall still />);
    expect((container.firstElementChild as HTMLElement).hasAttribute('data-still')).toBe(true);
  });

  it('mur immobile : aucune respiration, donc l’état de repos = la première image de roomBreathe', () => {
    expect(css).toMatch(/\.wall\[data-still\] \.room\s*\{\s*animation:\s*none;\s*\}/);
    // La scène part de cette image : elle doit être l'identité (aucun écart avec le mur immobile).
    const from = css.match(/@keyframes roomBreathe\s*\{\s*from\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(from).toMatch(/transform:\s*scale\(1\) translate\(0, 0\)/);
    const room = css.match(/\n\.room\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(room).not.toMatch(/(^|\s)transform\s*:/);
  });
});
