// @vitest-environment jsdom
// components/salle/exposition/useCarousel.test.tsx
// Carrousel mobile (#190) : goTo, index depuis le défilement (rAF), index dérivé et borné quand une
// carte quitte la salle, aucune carte. jsdom n'a ni mise en page ni scrollTo : stubs.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { useCarousel } from './useCarousel';

const STEP = 150;
const scrollTo = vi.fn();

function Probe({ count }: { count: number }) {
  const { listRef, current, goTo } = useCarousel(count);
  return (
    <>
      <ul ref={listRef} data-testid="list">
        {Array.from({ length: count }, (_, i) => (
          <li key={i} data-left={i * STEP}>
            {i}
          </li>
        ))}
      </ul>
      <p data-testid="current">{current}</p>
      <button type="button" onClick={() => goTo(2)}>go2</button>
      <button type="button" onClick={() => goTo(4)}>go4</button>
    </>
  );
}

const currentIndex = () => Number(screen.getByTestId('current').textContent);

beforeEach(() => {
  scrollTo.mockClear();
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: scrollTo });
  Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
    configurable: true,
    get(this: HTMLElement) {
      return Number(this.dataset.left ?? 0);
    },
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollTo;
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).offsetLeft;
});

describe('useCarousel', () => {
  it('(a) goTo(2) défile vers 2 × pas, en douceur', () => {
    render(<Probe count={5} />);
    fireEvent.click(screen.getByRole('button', { name: 'go2' }));
    expect(scrollTo).toHaveBeenCalledWith({ left: 2 * STEP, behavior: 'smooth' });
    expect(currentIndex()).toBe(2);
  });

  it('(a) mouvement réduit : sans animation', () => {
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: query.includes('reduce') })));
    render(<Probe count={5} />);
    fireEvent.click(screen.getByRole('button', { name: 'go2' }));
    expect(scrollTo).toHaveBeenCalledWith({ left: 2 * STEP, behavior: 'auto' });
  });

  it('(b) un défilement met la carte courante à jour après un requestAnimationFrame', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    render(<Probe count={5} />);
    const list = screen.getByTestId('list');
    list.scrollLeft = STEP;
    fireEvent.scroll(list);
    expect(currentIndex()).toBe(0);
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(currentIndex()).toBe(1);
  });

  it('(c) count qui passe de 5 à 3 sur la dernière carte : index re-borné au rendu, sans erreur', () => {
    const { rerender } = render(<Probe count={5} />);
    fireEvent.click(screen.getByRole('button', { name: 'go4' }));
    expect(currentIndex()).toBe(4);
    rerender(<Probe count={3} />);
    expect(currentIndex()).toBe(2);
  });

  it('(d) aucune carte : 0', () => {
    render(<Probe count={0} />);
    expect(currentIndex()).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'go2' }));
    expect(currentIndex()).toBe(0);
  });
});
