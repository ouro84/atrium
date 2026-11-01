// @vitest-environment jsdom
// components/atelier/RevealScene.test.tsx
// Scène du reveal « l'Atelier du graveur » (issue #194, PR b) : pilotée par ses props, sans
// réseau. Le moteur réel tourne ici ; jsdom n'a ni canvas 2D, ni WebGL, ni `Element.animate` :
// aucune plaque n'est dessinée et le dévoilement résout aussitôt (microtâche suivante).

import { StrictMode } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { RevealScene } from './RevealScene';
import type { Card } from '@/types';
import type { RevealPhase } from '@/lib/reveal';
import { CARD_IMAGE_SIZES } from '@/lib/card-image-sizes';
import { imgSrc, optimizedSrc } from '@/components/card/test-utils/optimized-src';

// Compte les moteurs créés et détruits (Review Focus 3 : un seul moteur vivant).
const engines = vi.hoisted(() => ({ created: [] as object[], destroyed: new Set<object>(), options: [] as object[] }));
vi.mock('./engraving/engine', async importOriginal => {
  const mod = await importOriginal<typeof import('./engraving/engine')>();
  class SpyEngine extends mod.EngravingEngine {
    constructor(...args: ConstructorParameters<typeof mod.EngravingEngine>) {
      super(...args);
      engines.created.push(this);
      engines.options.push(args[1]);
    }
    destroy(): void {
      engines.destroyed.add(this);
      super.destroy();
    }
  }
  return { ...mod, EngravingEngine: SpyEngine };
});

const CARD = {
  id: 'card-1', status: 'HAND', type: 'FIRE', rarity: 'LR', hp: 40,
  image_prompt_base: 'x', name_base: 'Braisille', lore_base: 'Lore',
  attack_1_name: 'Coup', attack_1_dmg: 10,
} as Card;

type SceneProps = Parameters<typeof RevealScene>[0];

function renderScene(phase: RevealPhase, extra: Partial<SceneProps> = {}) {
  const onUnveilEnd = vi.fn();
  const onSkipToEnd = vi.fn();
  const props = (p: RevealPhase): SceneProps => ({
    card: CARD, phase: p, onUnveilEnd, onSkipToEnd, ...extra,
  });
  const utils = render(<RevealScene {...props(phase)} />);
  const setPhase = (p: RevealPhase) => utils.rerender(<RevealScene {...props(p)} />);
  return { ...utils, onUnveilEnd, onSkipToEnd, setPhase };
}

const root = (container: HTMLElement) => container.querySelector('[data-phase]') as HTMLElement;
// Laisse résoudre la promesse du dévoilement (microtâches, puis un tour de boucle).
const flush = () => act(async () => {
  await new Promise(resolve => setTimeout(resolve, 0));
});

beforeEach(() => {
  engines.created.length = 0;
  engines.options.length = 0;
  engines.destroyed.clear();
  // jsdom n'implémente pas getContext (et le signale en console) : pas de canvas 2D ni de WebGL.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  cleanup();
});

describe('RevealScene — statut et cartel', () => {
  it('rareté inconnue : « L’Atelier compose ta carte… », aucune carte', () => {
    const { container } = renderScene('waiting', { card: null });
    expect(screen.getByRole('status')).toHaveTextContent('L’Atelier compose ta carte…');
    expect(container.querySelector('article')).toBeNull();
    expect(root(container)).toHaveAttribute('data-phase', 'waiting');
    expect(root(container)).toHaveAttribute('data-step', 'composing');
  });

  it('carte connue en attente : statut nommé, cartel inscrit, recto caché', () => {
    const { container } = renderScene('waiting');
    expect(screen.getByRole('status')).toHaveTextContent('L’illustration de Braisille est peinte…');
    expect(screen.getByRole('status')).not.toHaveTextContent('PV');
    expect(screen.getByText('LR — Maîtrise rare · Feu')).toBeInTheDocument();
    expect(root(container)).toHaveAttribute('data-step', 'painting');
    expect(root(container)).toHaveAttribute('data-rar', 'LR');
    // Le vrai dos est rendu sous la plaque ; le recto n'est pas encore exposé.
    expect(container.querySelector('[data-testid="card-back"]')).not.toBeNull();
    expect(screen.queryByRole('article')).toBeNull();
    expect(screen.queryByText(/^Entrée au musée le /)).toBeNull();
  });

  it('indice de cartel : type et rareté, type seul, ou rien sans indice', () => {
    const withBoth = renderScene('waiting', { card: null, hint: { typeLabel: 'Feu', rarity: 'LR' } });
    expect(withBoth.container.querySelector('[data-hint]')).toHaveTextContent('LR — Maîtrise rare · Feu');
    withBoth.unmount();
    const typeOnly = renderScene('waiting', { card: null, hint: { typeLabel: 'Feu' } });
    expect(typeOnly.container.querySelector('[data-hint]')).toHaveTextContent(/^Feu$/);
    typeOnly.unmount();
    const none = renderScene('waiting', { card: null });
    expect(none.container.querySelector('[data-hint]')).toBeNull();
  });

  it('carte connue : le cartel de la carte est présent à côté de l’indice', () => {
    const { container } = renderScene('waiting', { hint: { typeLabel: 'Feu' } });
    expect(screen.getByText('LR — Maîtrise rare · Feu')).toBeInTheDocument();
    expect(container.querySelector('[data-hint]')).toHaveTextContent(/^Feu$/);
  });

  it('entrance transmise au moteur : continue seulement si demandé', () => {
    renderScene('waiting', { card: null, entrance: 'continuous' });
    expect(engines.options.at(-1)).toMatchObject({ continuous: true });
    cleanup();
    renderScene('waiting', { card: null });
    expect(engines.options.at(-1)).toMatchObject({ continuous: false });
  });

  it('dévoilement : une seule région live, qui annonce la carte (texte masqué)', () => {
    const { setPhase } = renderScene('waiting');
    const status = screen.getByRole('status');
    setPhase('unveiling');
    expect(screen.getByRole('status')).toBe(status);
    expect(status).toHaveTextContent('Carte dévoilée : Braisille');
    expect(status).toHaveClass('sr-only');
  });

  it('état final : la date « Entrée au musée le … », le statut reste masqué', () => {
    renderScene('revealed');
    expect(screen.getByText(/^Entrée au musée le \d{1,2} \S+ \d{4}$/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Carte dévoilée : Braisille');
  });
});

describe('RevealScene — dévoilement', () => {
  it('la carte est rendue, nommée, holo en pause', () => {
    const { container } = renderScene('unveiling');
    const article = screen.getByRole('article');
    expect(article).toHaveAttribute('aria-label', expect.stringContaining('Braisille'));
    expect(article).toHaveAttribute('data-holo-paused');
    expect(root(container)).toHaveAttribute('data-step', 'unveiling');
  });

  it('monté directement en dévoilement : onUnveilEnd appelé une fois', async () => {
    const { onUnveilEnd } = renderScene('unveiling');
    await flush();
    expect(onUnveilEnd).toHaveBeenCalledTimes(1);
  });

  it('reducedMotion → fondus, onUnveilEnd appelé une fois', async () => {
    const { container, onUnveilEnd } = renderScene('unveiling', { reducedMotion: true });
    expect(root(container)).toHaveAttribute('data-reduced', 'true');
    expect(root(container)).toHaveAttribute('data-turning', 'reduced');
    await flush();
    expect(onUnveilEnd).toHaveBeenCalledTimes(1);
  });

  it('prefers-reduced-motion du système → mouvement réduit', () => {
    vi.stubGlobal('matchMedia', vi.fn((q: string) => ({ matches: q.includes('reduce') })));
    const { container } = renderScene('waiting');
    expect(root(container)).toHaveAttribute('data-reduced', 'true');
  });

  it('clic pendant le dévoilement → onSkipToEnd ; passé à l’état final, onUnveilEnd n’est plus appelé', async () => {
    const { container, onSkipToEnd, onUnveilEnd, setPhase } = renderScene('unveiling');
    fireEvent.click(root(container));
    expect(onSkipToEnd).toHaveBeenCalledTimes(1);
    setPhase('revealed');
    await flush();
    expect(onUnveilEnd).not.toHaveBeenCalled();
    expect(root(container)).toHaveAttribute('data-step', 'final');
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

  it('démontage pendant le dévoilement → aucun appel d’onUnveilEnd ensuite', async () => {
    const { unmount, onUnveilEnd } = renderScene('unveiling');
    unmount();
    await flush();
    expect(onUnveilEnd).not.toHaveBeenCalled();
    expect(engines.created).toHaveLength(1);
    expect(engines.destroyed.has(engines.created[0])).toBe(true);
  });

  it('un callback recréé à chaque rendu ne relance pas le dévoilement', async () => {
    const onUnveilEnd = vi.fn();
    const { rerender } = render(
      <RevealScene card={CARD} phase="unveiling" onUnveilEnd={() => onUnveilEnd()} onSkipToEnd={vi.fn()} />
    );
    rerender(<RevealScene card={CARD} phase="unveiling" onUnveilEnd={() => onUnveilEnd()} onSkipToEnd={vi.fn()} />);
    await flush();
    expect(onUnveilEnd).toHaveBeenCalledTimes(1);
  });

  it('StrictMode : un seul moteur vivant, onUnveilEnd appelé une fois', async () => {
    const onUnveilEnd = vi.fn();
    const { unmount } = render(
      <StrictMode>
        <RevealScene card={CARD} phase="unveiling" onUnveilEnd={onUnveilEnd} onSkipToEnd={vi.fn()} />
      </StrictMode>
    );
    const alive = () => engines.created.filter(e => !engines.destroyed.has(e));
    expect(engines.created.length).toBeGreaterThanOrEqual(1);
    expect(alive()).toHaveLength(1);
    await flush();
    expect(onUnveilEnd).toHaveBeenCalledTimes(1);
    unmount();
    expect(alive()).toHaveLength(0);
  });
});

describe('RevealScene — état final', () => {
  it('carte visible, holo démarré, data-step final, aucun texte « RARE »', () => {
    const { container } = renderScene('revealed');
    const article = screen.getByRole('article');
    expect(article).not.toHaveAttribute('data-holo-paused');
    expect(root(container)).toHaveAttribute('data-step', 'final');
    expect(container.textContent).not.toMatch(/RARE/);
  });

  it('dévoilement puis état final : final() pose data-step final', async () => {
    const { container, setPhase } = renderScene('unveiling');
    await flush();
    setPhase('revealed');
    expect(root(container)).toHaveAttribute('data-step', 'final');
    expect(screen.getByText('LR — Maîtrise rare · Feu')).toBeInTheDocument();
  });
});

describe('RevealScene — image de la carte (issue #154, PR 2)', () => {
  // Le reveal précharge et décode l'URL BRUTE (useRevealArt, revealArtUrls) : il doit afficher exactement
  // cette ressource, pas une variante de l'optimiseur (autre URL, chargée à froid au dévoilement).
  it('l’illustration du recto est l’URL brute préchargée : ni /_next/image ni srcset', () => {
    const url = 'https://cdn.test/braisille.webp?v=1';
    const { container } = renderScene('revealed', { card: { ...CARD, image_url_base: url } });
    const imgs = container.querySelectorAll('article img');
    expect(imgs).toHaveLength(1);
    expect(imgSrc(imgs[0])).toBe(url);
    expect(imgSrc(imgs[0])).not.toBe(optimizedSrc(url, CARD_IMAGE_SIZES.reveal));
    expect(imgs[0].getAttribute('srcset')).toBeNull();
  });

  it('avec détourage : détourage et illustration de repli sont des URL brutes', () => {
    const cutout = 'https://cdn.test/braisille-cutout.webp?v=1';
    const { container } = renderScene('revealed', {
      card: { ...CARD, rarity: 'SR', image_url_base: 'https://cdn.test/braisille.webp?v=1', cutout_url_base: cutout },
    });
    const art = container.querySelector('article img[class*="_artCutout_"]')!;
    expect(imgSrc(art)).toBe(cutout);
    expect(art.getAttribute('srcset')).toBeNull();
  });
});
