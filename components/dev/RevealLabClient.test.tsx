// @vitest-environment jsdom
// components/dev/RevealLabClient.test.tsx
// Banc du reveal (#194, PR a) : rejoue RevealScene avec une carte en mémoire et
// des délais simulés, sans Supabase ni quota. Le moteur du graveur (PR b) tourne
// réellement : sous jsdom (ni canvas ni Element.animate), son dévoilement résout
// à la microtâche suivante.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { RevealLabClient } from './RevealLabClient';
import { REVEAL_ART_TIMEOUT_MS } from '@/lib/reveal';

const DATA_DELAY_MS = 3000; // délai des données par défaut

const scene = (c: HTMLElement) => c.querySelector('[data-phase]') as HTMLElement;
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
// Laisse le dévoilement du moteur résoudre, puis l'état final s'installer.
const settleUnveil = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
  // jsdom n'implémente pas getContext (et le signale en console) : pas de plaque dessinée.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  cleanup();
});

describe('RevealLabClient', () => {
  it('cadre de 390 px par défaut, pleine largeur sur « Bureau »', () => {
    render(<RevealLabClient />);
    const frame = screen.getByTestId('reveal-lab-frame');
    expect(frame).toHaveStyle({ width: '390px' });
    expect(frame).toHaveClass('h-[min(80vh,760px)]');
    fireEvent.change(screen.getByLabelText('Largeur'), { target: { value: 'desktop' } });
    const desktop = screen.getByTestId('reveal-lab-frame');
    expect(desktop).toHaveStyle({ width: '100%' });
    // Bureau : toute la hauteur de l'écran, sinon l'échelle 1,24 / 1,36 (media query sur le
    // viewport) coupe le haut de la carte dans un cadre plus bas que l'écran.
    expect(desktop).toHaveClass('h-dvh');
    expect(desktop).not.toHaveClass('h-[min(80vh,760px)]');
    // Même couche que l'overlay de l'app (`--z-modal`). Depuis salles 0b la barre du haut n'est
    // plus collante : la couche reste par cohérence avec l'overlay, pas pour la passer.
    expect(desktop).toHaveClass('z-[var(--z-modal)]');
  });

  it('contrôles « Indice » et « Entrée » : l’indice paraît dans le cartel pendant l’attente', () => {
    const { container } = render(<RevealLabClient />);
    expect(container.querySelector('[data-hint]')).toBeNull();
    fireEvent.change(screen.getByLabelText('Indice'), { target: { value: 'type-rarity' } });
    // UR / Feu par défaut
    expect(container.querySelector('[data-hint]')).toHaveTextContent('UR — Expert · Feu');
    fireEvent.change(screen.getByLabelText('Indice'), { target: { value: 'type' } });
    expect(container.querySelector('[data-hint]')).toHaveTextContent(/^Feu$/);
    fireEvent.change(screen.getByLabelText('Entrée'), { target: { value: 'continuous' } });
    expect(screen.getByLabelText('Entrée')).toHaveValue('continuous');
  });

  it('scénario par défaut : attente, dévoilement, état final', async () => {
    const { container } = render(<RevealLabClient />);
    expect(scene(container)).toHaveAttribute('data-phase', 'waiting');
    expect(screen.getByRole('status')).toHaveTextContent('L’Atelier compose ta carte…');
    advance(DATA_DELAY_MS);
    expect(scene(container)).toHaveAttribute('data-phase', 'unveiling');
    await settleUnveil();
    expect(scene(container)).toHaveAttribute('data-phase', 'revealed');
    expect(scene(container)).toHaveAttribute('data-step', 'final');
  });

  it('carte connue, illustration en retard : statut nommé', () => {
    render(<RevealLabClient />);
    fireEvent.change(screen.getByLabelText('Illustration prête'), { target: { value: '5000' } });
    advance(DATA_DELAY_MS);
    expect(screen.getByRole('status')).toHaveTextContent(/^L’illustration de .+ est peinte…$/);
  });

  it('« Rejouer » repart de l’attente', async () => {
    const { container } = render(<RevealLabClient />);
    advance(DATA_DELAY_MS);
    await settleUnveil();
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

  it('mouvement réduit forcé → fondus, puis état final', async () => {
    const { container } = render(<RevealLabClient />);
    fireEvent.change(screen.getByLabelText('Mouvement'), { target: { value: 'reduced' } });
    expect(scene(container)).toHaveAttribute('data-reduced', 'true');
    advance(DATA_DELAY_MS);
    await settleUnveil();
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
