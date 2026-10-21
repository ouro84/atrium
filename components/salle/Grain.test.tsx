// @vitest-environment jsdom
// components/salle/Grain.test.tsx
// Couche de grain des salles (Cabinet des feuilles, PR 0a) : un span décoratif qui porte les
// variables de placement de lib/salle-grain.ts.

import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Grain } from './Grain';
import { grainStyle } from '@/lib/salle-grain';

afterEach(() => cleanup());

const grainOf = (container: HTMLElement) => container.firstElementChild as HTMLElement;

describe('Grain', () => {
  it('rend un unique span décoratif, sans texte', () => {
    const { container } = render(<Grain id="card-1" kind="paper" />);
    const el = grainOf(container);
    expect(container.childElementCount).toBe(1);
    expect(el.tagName).toBe('SPAN');
    expect(el).toHaveAttribute('aria-hidden', 'true');
    expect(el).toHaveAttribute('data-grain', 'paper');
    expect(el.textContent).toBe('');
    expect(el.childElementCount).toBe(0);
  });

  it('pose les six variables de grainStyle', () => {
    const { container } = render(<Grain id="card-1" kind="paper" />);
    const el = grainOf(container);
    const expected = grainStyle('card-1', 'paper');
    for (const [k, v] of Object.entries(expected)) {
      expect(el.style.getPropertyValue(k), k).toBe(v);
    }
  });

  it('ajoute la classe du parent à celle du module', () => {
    const { container } = render(<Grain id="card-1" kind="paper" className="extra" />);
    const cls = grainOf(container).className;
    expect(cls).toContain('extra');
    expect(cls).toMatch(/_grain_/);
  });

  it('deux identifiants différents ne posent pas le même grain', () => {
    const { container } = render(<><Grain id="card-1" kind="paper" /><Grain id="card-10" kind="paper" /></>);
    const [a, b] = [...container.children] as HTMLElement[];
    const sig = (el: HTMLElement) => ['--g-x', '--g-img', '--g-rot'].map(k => el.style.getPropertyValue(k)).join('|');
    expect(sig(a)).not.toBe(sig(b));
  });

  it('badigeon : l’opacité lit --mat-badigeon-opacity', () => {
    const { container } = render(<Grain id="wall" kind="badigeon" />);
    expect(grainOf(container).style.getPropertyValue('--g-op')).toContain('--mat-badigeon-opacity');
  });
});
