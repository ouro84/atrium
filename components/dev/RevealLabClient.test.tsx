// @vitest-environment jsdom
// components/dev/RevealLabClient.test.tsx
// Banc du reveal (#194, PR a) : rejoue RevealScene avec une carte en mémoire et
// des délais simulés, sans Supabase ni quota.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { RevealLabClient } from './RevealLabClient';
import { UNVEIL_MS, UNVEIL_REDUCED_MS } from '@/components/atelier/RevealScene';
import { REVEAL_ART_TIMEOUT_MS } from '@/lib/reveal';

const DATA_DELAY_MS = 3000; // délai des données par défaut

const scene = (c: HTMLElement) => c.querySelector('[data-phase]') as HTMLElement;
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  cleanup();
});

describe('RevealLabClient', () => {
  it('cadre de 390 px par défaut, pleine largeur sur « Bureau »', () => {
    render(<RevealLabClient />);
    const frame = screen.getByTestId('reveal-lab-frame');
    expect(frame).toHaveStyle({ width: '390px' });
    fireEvent.change(screen.getByLabelText('Largeur'), { target: { value: 'desktop' } });
    expect(screen.getByTestId('reveal-lab-frame')).toHaveStyle({ width: '100%' });
  });

  it('scénario par défaut : attente, dévoilement, état final', () => {
    const { container } = render(<RevealLabClient />);
    expect(scene(container)).toHaveAttribute('data-phase', 'waiting');
    advance(DATA_DELAY_MS);
    expect(scene(container)).toHaveAttribute('data-phase', 'unveiling');
    advance(UNVEIL_MS);
    expect(scene(container)).toHaveAttribute('data-phase', 'revealed');
  });

  it('« Rejouer » repart de l’attente', () => {
    const { container } = render(<RevealLabClient />);
    advance(DATA_DELAY_MS);
    advance(UNVEIL_MS);
    expect(scene(container)).toHaveAttribute('data-phase', 'revealed');
    fireEvent.click(screen.getByRole('button', { name: 'Rejouer' }));
    expect(scene(container)).toHaveAttribute('data-phase', 'waiting');
  });

  it('rareté et type choisis → la carte dévoilée les porte', () => {
    const { container } = render(<RevealLabClient />);
    fireEvent.change(screen.getByLabelText('Rareté'), { target: { value: 'LR' } });
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'WATER' } });
    advance(DATA_DELAY_MS);
    const article = container.querySelector('article')!;
    expect(article).toHaveAttribute('data-rarity', 'lr');
    expect(article).toHaveAttribute('aria-label', expect.stringContaining('Eau'));
  });

  it('illustration « aucune » → dévoilement quand même (repli RG-10)', () => {
    const { container } = render(<RevealLabClient />);
    fireEvent.change(screen.getByLabelText('Illustration'), { target: { value: 'none' } });
    advance(DATA_DELAY_MS);
    expect(scene(container)).toHaveAttribute('data-phase', 'unveiling');
    expect(container.querySelector('article')).not.toBeNull();
  });

  it('mouvement réduit forcé → état final en UNVEIL_REDUCED_MS', () => {
    const { container } = render(<RevealLabClient />);
    fireEvent.change(screen.getByLabelText('Mouvement'), { target: { value: 'reduced' } });
    advance(DATA_DELAY_MS);
    advance(UNVEIL_REDUCED_MS);
    expect(scene(container)).toHaveAttribute('data-phase', 'revealed');
  });

  it('illustration au « Plafond » → dévoilement à REVEAL_ART_TIMEOUT_MS, sans illustration', () => {
    const { container } = render(<RevealLabClient />);
    fireEvent.change(screen.getByLabelText('Illustration prête'), { target: { value: 'ceiling' } });
    advance(DATA_DELAY_MS + REVEAL_ART_TIMEOUT_MS - 1);
    expect(scene(container)).toHaveAttribute('data-phase', 'waiting');
    advance(1);
    expect(scene(container)).toHaveAttribute('data-phase', 'unveiling');
  });
});
