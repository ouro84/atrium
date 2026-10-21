// @vitest-environment jsdom
// components/salle/exposition/Mount.test.tsx
// Montage de l'Exposition (#190) : pas un article, matière par rareté, assoupie sans lampe ni
// désaturation, pulsation rejouée, enfants dans le biseau après la lampe.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Mount } from './Mount';

afterEach(cleanup);

const root = (container: HTMLElement) => container.firstElementChild as HTMLElement;

describe('Mount', () => {
  it('n’est pas un article et ne pose aucun attribut réservé à CardBase', () => {
    const { container } = render(<Mount id="a" index={0} rarity="UR" type="FIRE"><div>carte</div></Mount>);
    expect(container.querySelector('article')).toBeNull();
    expect(root(container).tagName).not.toBe('ARTICLE');
    for (const attr of ['data-rarity', 'data-stage', 'data-shine', 'data-status']) {
      expect(container.querySelector(`[${attr}]`), attr).toBeNull();
    }
  });

  it('pose data-mat en minuscules et data-current', () => {
    const { container } = render(<Mount id="a" index={0} rarity="UR"><span /></Mount>);
    expect(root(container)).toHaveAttribute('data-mat', 'ur');
    expect(root(container)).toHaveAttribute('data-current', 'true');
  });

  it('la couleur du type passe en --t et --ti', () => {
    const { container } = render(<Mount id="a" index={0} type="FIRE"><span /></Mount>);
    expect(root(container).style.getPropertyValue('--t')).toBe('var(--color-type-fire)');
    expect(root(container).style.getPropertyValue('--ti')).toBe('var(--color-type-fire-ink)');
  });

  it('assoupie : fiche une fois, data-dormant, aucune lampe, aucune désaturation', () => {
    const { container } = render(<Mount id="a" index={0} rarity="SR" dormantDays={21}><span>carte</span></Mount>);
    expect(screen.getAllByText('Assoupie · 21 j')).toHaveLength(1);
    expect(root(container)).toHaveAttribute('data-dormant', 'true');
    expect(container.querySelector('[data-lamp]')).toBeNull();
    expect(container.innerHTML).not.toMatch(/saturate/);
  });

  it('non assoupie : pas de data-dormant, une lampe, pas de fiche', () => {
    const { container } = render(<Mount id="a" index={0}><span /></Mount>);
    expect(root(container)).not.toHaveAttribute('data-dormant');
    expect(container.querySelectorAll('[data-lamp]')).toHaveLength(1);
    expect(screen.queryByText(/Assoupie/)).toBeNull();
  });

  it('carte hors champ : lampe en pause', () => {
    const { container } = render(<Mount id="a" index={0} current={false}><span /></Mount>);
    expect(root(container)).toHaveAttribute('data-current', 'false');
    expect(container.querySelector('[data-lamp]')).toHaveAttribute('data-paused', 'true');
  });

  it('un nouveau pulseKey remonte .glow (la pulsation rejoue)', () => {
    const glow = (c: HTMLElement) => c.querySelector('[class*="_glow_"]') as HTMLElement;
    const { container, rerender } = render(<Mount id="a" index={0} pulseKey={0}><span /></Mount>);
    const before = glow(container);
    expect(before).not.toHaveAttribute('data-pulse');
    rerender(<Mount id="a" index={0} pulseKey={1}><span /></Mount>);
    const after = glow(container);
    expect(after).not.toBe(before);
    expect(after).toHaveAttribute('data-pulse', 'true');
    rerender(<Mount id="a" index={0} pulseKey={2}><span /></Mount>);
    expect(glow(container)).not.toBe(after);
  });

  it('les enfants sont dans le biseau, après la lampe dans l’ordre du DOM', () => {
    const { container } = render(<Mount id="a" index={0}><span data-testid="child">carte</span></Mount>);
    const child = screen.getByTestId('child');
    const bevel = child.parentElement as HTMLElement;
    expect(bevel.className).toMatch(/_bevel_/);
    const lamp = container.querySelector('[data-lamp]') as HTMLElement;
    expect(lamp.compareDocumentPosition(child) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
