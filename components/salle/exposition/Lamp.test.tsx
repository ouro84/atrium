// @vitest-environment jsdom
// components/salle/exposition/Lamp.test.tsx
// Projecteur de l'Exposition (#190) : décoratif, couronnes selon le rang, lampe fixe, pause.
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Lamp } from './Lamp';

afterEach(cleanup);

const lamp = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-lamp]')!;

describe('Lamp', () => {
  it('est décoratif (aria-hidden) et porte la visée du projecteur', () => {
    const { container } = render(<Lamp id="a" index={0} />);
    expect(lamp(container)).toHaveAttribute('aria-hidden', 'true');
    expect(lamp(container).style.getPropertyValue('--lx')).toMatch(/^-?\d+px$/);
    expect(lamp(container).style.getPropertyValue('--d')).toBe('7.3s');
  });

  it('rang impair : un carreau de jour, aucune couronne de nuit', () => {
    const { container } = render(<Lamp id="a" index={1} />);
    expect(container.querySelector('[data-crown="night"]')).toBeNull();
    expect(container.querySelectorAll('[data-crown="sun"]')).toHaveLength(1);
  });

  it('rang pair : les deux couronnes', () => {
    const { container } = render(<Lamp id="a" index={0} />);
    expect(container.querySelectorAll('[data-crown="night"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-crown="sun"]')).toHaveLength(1);
  });

  it('lampe fixe (still) : aucune couronne, mais les deux boîtes de lumière', () => {
    const { container } = render(<Lamp id="a" index={0} still />);
    expect(container.querySelector('[data-crown]')).toBeNull();
    expect(container.querySelector('[data-part="spot"]')).not.toBeNull();
    expect(container.querySelector('[data-part="sun"]')).not.toBeNull();
  });

  it('paused pose data-paused="true"', () => {
    const { container } = render(<Lamp id="a" index={0} paused />);
    expect(lamp(container)).toHaveAttribute('data-paused', 'true');
  });

  it('alterne la variante de l’image de jour', () => {
    const { container: a } = render(<Lamp id="a" index={0} />);
    expect(a.querySelector('[data-crown="sun"]')).toHaveAttribute('data-variant', '1');
    const { container: b } = render(<Lamp id="b" index={1} />);
    expect(b.querySelector('[data-crown="sun"]')).toHaveAttribute('data-variant', '2');
  });
});
