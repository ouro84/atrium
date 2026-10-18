// @vitest-environment jsdom
// components/atelier/RevealScene.test.tsx
// Scène présentationnelle du reveal (issue #194, PR a) : pilotée par ses props,
// sans réseau. Mise en scène provisoire (fondu) que la PR b remplacera.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { RevealScene, UNVEIL_MS, UNVEIL_REDUCED_MS } from './RevealScene';
import type { Card } from '@/types';
import type { RevealPhase } from '@/lib/reveal';

const CARD = {
  id: 'card-1', status: 'HAND', type: 'FIRE', rarity: 'UR', hp: 40,
  image_prompt_base: 'x', name_base: 'Braisille', lore_base: 'Lore',
  attack_1_name: 'Coup', attack_1_dmg: 10,
} as Card;

function renderScene(phase: RevealPhase, extra: Partial<Parameters<typeof RevealScene>[0]> = {}) {
  const onUnveilEnd = vi.fn();
  const onSkipToEnd = vi.fn();
  const utils = render(
    <RevealScene card={CARD} phase={phase} onUnveilEnd={onUnveilEnd} onSkipToEnd={onSkipToEnd} {...extra} />
  );
  return { ...utils, onUnveilEnd, onSkipToEnd };
}

const root = (container: HTMLElement) => container.querySelector('[data-phase]') as HTMLElement;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  cleanup();
});

describe('RevealScene', () => {
  it('attente : statut « L’Atelier façonne ta carte… », aucune carte', () => {
    const { container } = renderScene('waiting', { card: null });
    expect(screen.getByRole('status')).toHaveTextContent('L’Atelier façonne ta carte…');
    expect(container.querySelector('article')).toBeNull();
    expect(root(container)).toHaveAttribute('data-phase', 'waiting');
  });

  it('attente avec la carte déjà connue : toujours cachée (illustration pas prête)', () => {
    const { container } = renderScene('waiting');
    expect(container.querySelector('article')).toBeNull();
  });

  it('dévoilement : la carte est rendue, nommée, holo en pause', () => {
    const { container } = renderScene('unveiling');
    const article = container.querySelector('article')!;
    expect(article).toHaveAttribute('aria-label', expect.stringContaining('Braisille'));
    expect(article).toHaveAttribute('data-holo-paused');
  });

  it('annonce la carte dévoilée dans la même région live que l’attente (spec §4.4)', () => {
    const { rerender, onUnveilEnd, onSkipToEnd } = renderScene('waiting');
    const status = screen.getByRole('status');
    rerender(<RevealScene card={CARD} phase="unveiling" onUnveilEnd={onUnveilEnd} onSkipToEnd={onSkipToEnd} />);
    expect(screen.getByRole('status')).toBe(status);
    expect(status).toHaveTextContent('Carte dévoilée : Braisille');
  });

  it('appelle onUnveilEnd après UNVEIL_MS', () => {
    const { onUnveilEnd } = renderScene('unveiling');
    act(() => { vi.advanceTimersByTime(UNVEIL_MS - 1); });
    expect(onUnveilEnd).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onUnveilEnd).toHaveBeenCalledTimes(1);
  });

  it('reducedMotion → onUnveilEnd après UNVEIL_REDUCED_MS', () => {
    const { onUnveilEnd } = renderScene('unveiling', { reducedMotion: true });
    act(() => { vi.advanceTimersByTime(UNVEIL_REDUCED_MS); });
    expect(onUnveilEnd).toHaveBeenCalledTimes(1);
  });

  it('prefers-reduced-motion du système → durée réduite', () => {
    vi.stubGlobal('matchMedia', vi.fn((q: string) => ({ matches: q.includes('reduce') })));
    const { onUnveilEnd } = renderScene('unveiling');
    act(() => { vi.advanceTimersByTime(UNVEIL_REDUCED_MS); });
    expect(onUnveilEnd).toHaveBeenCalledTimes(1);
  });

  it('un clic pendant le dévoilement appelle onSkipToEnd', () => {
    const { container, onSkipToEnd } = renderScene('unveiling');
    fireEvent.click(root(container));
    expect(onSkipToEnd).toHaveBeenCalledTimes(1);
  });

  it('un clic en attente ou à l’état final ne fait rien', () => {
    const waiting = renderScene('waiting');
    fireEvent.click(root(waiting.container));
    expect(waiting.onSkipToEnd).not.toHaveBeenCalled();
    cleanup();
    const revealed = renderScene('revealed');
    fireEvent.click(root(revealed.container));
    expect(revealed.onSkipToEnd).not.toHaveBeenCalled();
  });

  it('état final : carte visible, holo démarré, aucun texte « RARE »', () => {
    const { container } = renderScene('revealed');
    const article = container.querySelector('article')!;
    expect(article).not.toHaveAttribute('data-holo-paused');
    expect(container.textContent).not.toMatch(/RARE/);
  });

  it('un callback recréé à chaque rendu ne relance pas le minuteur', () => {
    const onUnveilEnd = vi.fn();
    const { rerender } = render(
      <RevealScene card={CARD} phase="unveiling" onUnveilEnd={() => onUnveilEnd()} onSkipToEnd={vi.fn()} />
    );
    act(() => { vi.advanceTimersByTime(UNVEIL_MS - 100); });
    rerender(<RevealScene card={CARD} phase="unveiling" onUnveilEnd={() => onUnveilEnd()} onSkipToEnd={vi.fn()} />);
    act(() => { vi.advanceTimersByTime(100); });
    expect(onUnveilEnd).toHaveBeenCalledTimes(1);
  });

  it('changer de phase avant la fin annule le minuteur', () => {
    const { rerender, onUnveilEnd, onSkipToEnd } = renderScene('unveiling');
    rerender(<RevealScene card={CARD} phase="revealed" onUnveilEnd={onUnveilEnd} onSkipToEnd={onSkipToEnd} />);
    act(() => { vi.advanceTimersByTime(UNVEIL_MS * 2); });
    expect(onUnveilEnd).not.toHaveBeenCalled();
  });
});
