// @vitest-environment jsdom
// components/atelier/etabli/EtabliHandoff.test.tsx
// La passation de l'établi au graveur (issue #194, PR c) : calque décoratif (aria-hidden) posé au
// moment de la soumission, plaque témoin animée en FLIP (transform seul) jusqu'à la place de la
// plaque du graveur, puis `onArrived` (le conteneur monte RevealOverlay) et `onDone` (le calque
// s'efface au-dessus de la scène). jsdom n'a pas `Element.animate` : la passation se résout
// aussitôt. Avec un `animate` simulé, on vérifie quelles animations partent et quand.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, act, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { EtabliHandoff } from './EtabliHandoff';

interface FakeAnimation {
  target: Element;
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  onfinish: ((this: Animation, ev: AnimationPlaybackEvent) => unknown) | null;
  cancel: () => void;
}

let anims: FakeAnimation[] = [];

function stubAnimate() {
  anims = [];
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    writable: true,
    value: vi.fn(function (this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      const anim: FakeAnimation = { target: this, keyframes, options, onfinish: null, cancel: vi.fn() };
      anims.push(anim);
      return anim;
    }),
  });
}

function finish(anim: FakeAnimation) {
  act(() => {
    anim.onfinish?.call(anim as unknown as Animation, {} as AnimationPlaybackEvent);
  });
}

/** Le calque attend deux images (la scène peinte dessous) avant de s'effacer. */
async function twoFrames() {
  await act(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

const animatesTransform = (a: FakeAnimation) => a.keyframes.some(k => 'transform' in k);

const FROM = { left: 20, top: 120, width: 132, height: 184.8, right: 152, bottom: 304.8, x: 20, y: 120 } as DOMRect;

function renderHandoff(overrides: Partial<Parameters<typeof EtabliHandoff>[0]> = {}) {
  const onArrived = vi.fn();
  const onDone = vi.fn();
  render(
    <EtabliHandoff
      from={FROM}
      plate={<div data-testid="plate-copy">plaque</div>}
      hint={{ typeLabel: 'Feu', rarity: 'LR' }}
      reducedMotion={false}
      onArrived={onArrived}
      onDone={onDone}
      {...overrides}
    />
  );
  return { onArrived, onDone };
}

afterEach(() => {
  cleanup();
  // jsdom n'a pas d'animate : on retire le double.
  delete (Element.prototype as { animate?: unknown }).animate;
  vi.restoreAllMocks();
});

describe('EtabliHandoff', () => {
  it('calque décoratif : aria-hidden, rendu hors du conteneur (au-dessus des barres)', () => {
    renderHandoff();
    const layer = document.body.querySelector('[data-etabli-handoff]');
    expect(layer).not.toBeNull();
    expect(layer).toHaveAttribute('aria-hidden', 'true');
    // Porté par un portal sur body : au-dessus de la barre du haut et de la barre d'onglets.
    expect(layer!.parentElement).toBe(document.body);
    expect(layer!.querySelector('[data-testid="plate-copy"]')).not.toBeNull();
  });

  it('cartel de l’indice et statut, à la place de ceux de la scène', () => {
    renderHandoff();
    const layer = document.body.querySelector('[data-etabli-handoff]')!;
    expect(layer).toHaveTextContent('LR — Maîtrise rare · Feu');
    expect(layer).toHaveTextContent('L’Atelier compose ta carte…');
  });

  it('indice sans rareté : le type seul', () => {
    renderHandoff({ hint: { typeLabel: 'Feu' } });
    const hint = document.body.querySelector('[data-etabli-handoff] [data-hint]');
    expect(hint).toHaveTextContent(/^Feu$/);
  });

  it('jsdom sans Element.animate : onArrived puis onDone, sans attendre', async () => {
    const { onArrived, onDone } = renderHandoff();
    await act(async () => {
      await Promise.resolve();
    });
    expect(onArrived).toHaveBeenCalledOnce();
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('animate simulé : une seule animation transform sur la plaque, onArrived à sa fin', async () => {
    stubAnimate();
    const { onArrived, onDone } = renderHandoff();
    const plate = document.body.querySelector('[data-handoff-part="plate"]')!;
    const onPlate = anims.filter(a => a.target === plate);
    expect(onPlate).toHaveLength(1);
    expect(animatesTransform(onPlate[0])).toBe(true);
    // Le trajet part de la plaque de l'établi (translate + scale) et finit à sa place (aucune transformation).
    expect(String(onPlate[0].keyframes[0].transform)).toMatch(/translate\(.+\) scale\(.+\)/);
    expect(onPlate[0].keyframes.at(-1)!.transform).toBe('none');
    expect(onPlate[0].options.easing).toBe('cubic-bezier(.4, 0, .2, 1)');
    expect(onPlate[0].options.duration).toBe(950);
    // Partout ailleurs, seules l'opacité et la transformation s'animent.
    for (const a of anims) {
      for (const k of a.keyframes) {
        for (const prop of Object.keys(k)) expect(['opacity', 'transform', 'offset', 'easing']).toContain(prop);
      }
    }
    expect(onArrived).not.toHaveBeenCalled();

    finish(onPlate[0]);
    expect(onArrived).toHaveBeenCalledOnce();
    expect(onDone).not.toHaveBeenCalled();

    // Arrivée : une fois la scène peinte dessous, le mur et le fantôme (identiques à elle) se
    // retirent, la plaque témoin s'efface sur la plaque du moteur, puis onDone.
    const layer = document.body.querySelector('[data-etabli-handoff]')!;
    expect(anims.filter(a => a.target === plate)).toHaveLength(1);
    await twoFrames();
    expect(layer.querySelector<HTMLElement>('[data-handoff-part="wall"]')!.style.visibility).toBe('hidden');
    expect(layer.querySelector<HTMLElement>('[data-handoff-part="ghost"]')!.style.visibility).toBe('hidden');
    const fadeOut = anims.filter(a => a.target === plate).slice(1);
    expect(fadeOut).toHaveLength(1);
    expect(fadeOut[0].keyframes.map(k => k.opacity)).toEqual([1, 0]);
    finish(fadeOut[0]);
    expect(onDone).toHaveBeenCalledOnce();
    expect(onArrived).toHaveBeenCalledOnce();
  });

  it('téléphone (< 768 px) : trajet de 920 ms', () => {
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: !query.includes('min-width: 768px'), media: query })));
    stubAnimate();
    renderHandoff();
    const plate = document.body.querySelector('[data-handoff-part="plate"]')!;
    expect(anims.find(a => a.target === plate)!.options.duration).toBe(920);
    vi.unstubAllGlobals();
  });

  it('mouvement réduit : aucune animation transform, onArrived aussitôt, fondu de 200 ms', async () => {
    stubAnimate();
    const { onArrived, onDone } = renderHandoff({ reducedMotion: true });
    expect(anims.some(animatesTransform)).toBe(false);
    expect(onArrived).toHaveBeenCalledOnce();
    const layer = document.body.querySelector('[data-etabli-handoff]')!;
    const fadeIn = anims.filter(a => a.target === layer);
    expect(fadeIn).toHaveLength(1);
    expect(fadeIn[0].options.duration).toBe(200);
    expect(fadeIn[0].keyframes.map(k => k.opacity)).toEqual([0, 1]);
    finish(fadeIn[0]);
    await twoFrames();
    const plate = document.body.querySelector('[data-handoff-part="plate"]')!;
    const fadeOut = anims.filter(a => a.target === plate)[0];
    expect(fadeOut.keyframes.map(k => k.opacity)).toEqual([1, 0]);
    finish(fadeOut);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('pendant le trajet, rien d’autre n’est atteignable : le reste de body est inerte, le calque prend les clics', async () => {
    stubAnimate();
    const nav = document.createElement('header');
    nav.innerHTML = '<a href="/exposition">Exposition</a>';
    document.body.appendChild(nav);
    try {
      const { onArrived } = renderHandoff();
      const layer = document.body.querySelector<HTMLElement>('[data-etabli-handoff]')!;
      // Clavier : la barre (et le conteneur du rendu) sont inertes, pas le calque.
      // La pose d'inert est différée d'une image (#154) : on attend, jamais on ne l'affaiblit.
      await waitFor(() => expect(nav).toHaveAttribute('inert'));
      expect(layer).not.toHaveAttribute('inert');
      // Pointeur : pointer-events: auto vient du CSS (EtabliHandoff.module.css), aucun style ne l'éteint.
      expect(layer.style.pointerEvents).toBe('');

      // Arrivée : l'overlay monte dessous, le calque ne doit plus lui prendre « Passer ».
      finish(anims.find(a => a.target === document.body.querySelector('[data-handoff-part="plate"]'))!);
      expect(onArrived).toHaveBeenCalledOnce();
      expect(layer.style.pointerEvents).toBe('none');

      // Démontage : la page redevient atteignable.
      cleanup();
      expect(nav).not.toHaveAttribute('inert');
    } finally {
      nav.remove();
    }
  });

  it('mouvement réduit : arrivée immédiate, le calque laisse aussitôt passer les clics', () => {
    renderHandoff({ reducedMotion: true });
    const layer = document.body.querySelector<HTMLElement>('[data-etabli-handoff]')!;
    expect(layer.style.pointerEvents).toBe('none');
  });

  it('démontage pendant le trajet : les animations sont annulées, aucun rappel', () => {
    stubAnimate();
    const { onArrived } = renderHandoff();
    const started = [...anims];
    cleanup();
    for (const a of started) expect(a.cancel).toHaveBeenCalled();
    expect(onArrived).not.toHaveBeenCalled();
  });
});
