// @vitest-environment jsdom
// components/atelier/engraving/engine.test.ts
// Moteur de la plaque gravée (issue #194, PR b). jsdom n'a ni WebGL, ni canvas 2D, ni
// `Element.animate` : les replis du moteur et son contrat de durée et de nettoyage se testent
// ici, en simulant au besoin ce qui manque.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { cleanup, render } from '@testing-library/react';
import { CardBack } from '@/components/card/CardBack';
import type { EngravingRarity } from '@/lib/engraving/timeline';
import { EngravingEngine, type EngravingInfo, type EngravingRefs } from './engine';

function info(rarity: EngravingRarity): EngravingInfo {
  return { rarity, typeLabel: 'Feu', name: 'Braisille' };
}

// DOM minimal de la scène (ce que RevealScene rendra) et le vrai dos dans backDom.
function mountScene(rarity: EngravingRarity): EngravingRefs {
  const root = document.createElement('div');
  document.body.append(root);
  const add = (parent: HTMLElement, tag = 'div'): HTMLElement => {
    const e = document.createElement(tag);
    parent.append(e);
    return e;
  };
  const feston = add(root);
  const festonIn = add(feston, 'i');
  const shadow = add(root);
  const slot = add(root);
  const crop = add(slot);
  const flip = add(slot);
  const back = add(flip);
  const backDom = add(back);
  const front = add(flip);
  const shade = add(front);
  const sweep = rarity === 'LR' ? add(front, 'i') : null;
  const iGuide = add(root, 'i');
  const iRule = add(root, 'i');
  const seal = add(root, 'span');
  const iText = add(root, 'p');
  const date = add(root, 'p');
  render(
    createElement(CardBack, {
      card: { id: 'card-1', rarity, lore_base: 'Une braise qui veille sur la forge.', lore_nv1: null, lore_nv2: null },
      questsCompleted: 0,
      questsTotal: 6,
    }),
    { container: backDom },
  );
  return { root, feston, festonIn, shadow, slot, crop, flip, back, backDom, front, iGuide, iRule, seal, iText, date, sweep, shade };
}

// Element.animate simulé : `finished` résout à delay + duration (horloge simulée), finish()
// résout tout de suite, cancel() rejette et retire son minuteur.
function stubAnimate(): void {
  const fn = function (this: Element, _frames: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions): Animation {
    const o: KeyframeAnimationOptions = typeof options === 'number' ? { duration: options } : (options ?? {});
    const total = Number(o.delay ?? 0) + Number(o.duration ?? 0);
    let resolve: (a: Animation) => void = () => {};
    let reject: (e: Error) => void = () => {};
    const finished = new Promise<Animation>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    finished.catch(() => undefined);
    const anim = {
      playState: 'running' as AnimationPlayState,
      finished,
      finish(): void {
        if (anim.playState !== 'running') return;
        clearTimeout(timer);
        anim.playState = 'finished';
        resolve(anim as unknown as Animation);
      },
      cancel(): void {
        clearTimeout(timer);
        if (anim.playState === 'running') reject(new Error('AbortError'));
        anim.playState = 'idle';
      },
    };
    const timer = setTimeout(() => anim.finish(), total);
    return anim as unknown as Animation;
  };
  Object.defineProperty(Element.prototype, 'animate', { value: fn, configurable: true, writable: true });
}

// Contexte 2D simulé : toutes les méthodes sont des no-op, les lectures de pixels rendent du noir.
function fake2D(): CanvasRenderingContext2D {
  const target: Record<string | symbol, unknown> = {
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    measureText: () => ({ width: 0, fontBoundingBoxAscent: 8, fontBoundingBoxDescent: 2 }),
  };
  return new Proxy(target, {
    get: (t, k) => (k in t ? t[k] : () => undefined),
    set: (t, k, v) => {
      t[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

// Contexte WebGL simulé : shaders compilés, programme lié, aucune uniforme active ;
// WEBGL_lose_context.loseContext est l'espion du test.
const ACTIVE_UNIFORMS = 0x8b86;
function fakeGL(loseContext: () => void): WebGLRenderingContext {
  const target: Record<string | symbol, unknown> = {
    ACTIVE_UNIFORMS,
    getShaderParameter: () => true,
    getProgramParameter: (_p: unknown, pname: number) => (pname === ACTIVE_UNIFORMS ? 0 : true),
    getExtension: (name: string) => (name === 'WEBGL_lose_context' ? { loseContext } : null),
    createShader: () => ({}),
    createProgram: () => ({}),
    createBuffer: () => ({}),
    createTexture: () => ({}),
    getAttribLocation: () => 0,
  };
  return new Proxy(target, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (typeof k === 'string' && /^[A-Z0-9_]+$/.test(k)) return 0;
      return () => null;
    },
  }) as unknown as WebGLRenderingContext;
}

function stubCanvas(gl: WebGLRenderingContext | null, withCanvas2D: boolean): void {
  const impl = function (this: HTMLCanvasElement, id: string): RenderingContext | null {
    if (id === 'webgl') return gl;
    if (id === '2d') return withCanvas2D ? fake2D() : null;
    return null;
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    impl as unknown as typeof HTMLCanvasElement.prototype.getContext,
  );
  // jsdom n'a pas Path2D (clef de voûte, champlevé, poncif).
  vi.stubGlobal('Path2D', class {});
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, 'animate');
  cleanup();
  document.body.replaceChildren();
});

describe('EngravingEngine', () => {
  it('déroule attente, carte connue, dévoilement et final sans WebGL ni canvas', async () => {
    stubCanvas(null, false);
    expect(typeof (Element.prototype as Partial<Element>).animate).toBe('undefined');
    const refs = mountScene('UR');
    const engine = new EngravingEngine(refs, { reduced: false });

    engine.waiting('composing');
    expect(refs.root.dataset.step).toBe('composing');
    engine.cardKnown(info('UR'));
    expect(refs.root.dataset.step).toBe('painting');
    expect(refs.root.dataset.rar).toBe('UR');
    engine.waiting('painting');

    await engine.unveil(info('UR'));
    engine.final();

    expect(refs.root.dataset.step).toBe('final');
    expect(refs.root.dataset.static).toBe('true');
    expect(refs.root.dataset.turning).toBeUndefined();
    expect(refs.back.querySelector('canvas')).toBeNull();
    engine.destroy();
  });

  it('unveil résout après PLAN[r].end avec Element.animate simulé', async () => {
    vi.useFakeTimers();
    stubCanvas(null, false);
    stubAnimate();
    const refs = mountScene('SR');
    const engine = new EngravingEngine(refs, { reduced: false });
    engine.waiting('composing');
    engine.cardKnown(info('SR'));

    let resolved = false;
    void engine.unveil(info('SR')).then(() => {
      resolved = true;
    });
    expect(refs.root.dataset.step).toBe('unveiling');
    expect(refs.root.dataset.turning).toBe('true');

    await vi.advanceTimersByTimeAsync(1639);
    expect(resolved).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(resolved).toBe(true);
    engine.final();
    engine.destroy();
  });

  it('destroy pendant le dévoilement : plus aucun timer, la promesse ne résout pas après', async () => {
    vi.useFakeTimers();
    const loseContext = vi.fn();
    stubCanvas(fakeGL(loseContext), true);
    stubAnimate();
    const refs = mountScene('LR');
    const engine = new EngravingEngine(refs, { reduced: false });
    expect(refs.back.querySelector('canvas')).not.toBeNull();
    engine.waiting('composing');
    await vi.advanceTimersByTimeAsync(400);
    engine.cardKnown(info('LR'));
    await vi.advanceTimersByTimeAsync(400);

    let resolved = false;
    void engine.unveil(info('LR')).then(() => {
      resolved = true;
    });
    await vi.advanceTimersByTimeAsync(500);
    // la boucle rAF, les minuteurs du dévoilement et les animations tournent encore
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    engine.destroy();

    expect(vi.getTimerCount()).toBe(0);
    expect(refs.back.querySelector('canvas')).toBeNull();
    await vi.advanceTimersByTimeAsync(5000);
    expect(resolved).toBe(false);
    engine.destroy();
    expect(loseContext).toHaveBeenCalledTimes(1);
  });

  it('final libère le contexte WebGL', async () => {
    vi.useFakeTimers();
    const loseContext = vi.fn();
    stubCanvas(fakeGL(loseContext), true);
    const refs = mountScene('SSR');
    const engine = new EngravingEngine(refs, { reduced: false });
    engine.waiting('composing');
    await vi.advanceTimersByTimeAsync(300);
    engine.cardKnown(info('SSR'));
    await vi.advanceTimersByTimeAsync(300);
    expect(loseContext).not.toHaveBeenCalled();
    expect(refs.back.querySelector('canvas')).not.toBeNull();
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    engine.final();
    expect(loseContext).toHaveBeenCalledTimes(1);
    expect(refs.back.querySelector('canvas')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    engine.destroy();
    expect(loseContext).toHaveBeenCalledTimes(1);

    // Démonté sans final : destroy libère le contexte, une seule fois.
    const lose2 = vi.fn();
    vi.restoreAllMocks();
    stubCanvas(fakeGL(lose2), true);
    const other = new EngravingEngine(mountScene('SR'), { reduced: false });
    other.waiting('composing');
    other.destroy();
    other.destroy();
    expect(lose2).toHaveBeenCalledTimes(1);
  });
});
