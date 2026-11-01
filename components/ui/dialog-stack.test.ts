// @vitest-environment jsdom
// components/ui/dialog-stack.test.ts
// Pile de dialogues : `inert` sur tout ce qui n'est pas le dialogue du dessus,
// verrou du scroll à compteur. jsdom 29 n'implémente pas la propriété `inert` :
// on vérifie l'attribut. La pose d'`inert` est différée d'une image (rAF puis
// setTimeout 0, #154) : l'horloge est simulée et `flush()` l'avance d'une image.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  pushDialog,
  removeDialog,
  isTopDialog,
  openDialogCount,
  lockScroll,
  unlockScroll,
  exemptFocusables,
} from './dialog-stack';

function el(tag: string, attrs: Record<string, string> = {}): HTMLElement {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  document.body.appendChild(node);
  return node;
}

let app: HTMLElement;
let pushed: HTMLElement[] = [];

/** Avance l'horloge simulée d'une image : le rAF (16 ms) puis son setTimeout(0). */
function flush() {
  vi.advanceTimersByTime(40);
}

function push(node: HTMLElement) {
  pushed.push(node);
  pushDialog(node);
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'],
  });
  document.body.innerHTML = '';
  document.body.style.overflow = '';
  pushed = [];
  app = el('div', { id: 'app' });
});

afterEach(() => {
  // Vide la pile du module même si un test a échoué avant son nettoyage.
  pushed.forEach((node) => removeDialog(node));
  document.body.innerHTML = '';
  document.body.style.overflow = '';
  vi.useRealTimers();
});

const inert = (node: Element) => node.hasAttribute('inert');

describe('dialog-stack', () => {
  it('rend inerte tout sauf le dialogue du dessus, et suit la pile', () => {
    const a = el('div');
    const b = el('div');
    push(a);
    flush();
    expect(inert(app)).toBe(true);
    expect(inert(a)).toBe(false);
    push(b);
    flush();
    expect(inert(a)).toBe(true);
    expect(inert(b)).toBe(false);
    expect(isTopDialog(b)).toBe(true);
    expect(isTopDialog(a)).toBe(false);
    removeDialog(b);
    expect(inert(a)).toBe(false);
    expect(inert(app)).toBe(true);
    removeDialog(a);
    expect(inert(app)).toBe(false);
    expect(openDialogCount()).toBe(0);
  });

  it('restaure body.style.overflow à la fermeture du dernier dialogue', () => {
    document.body.style.overflow = 'scroll';
    const a = el('div');
    push(a);
    expect(document.body.style.overflow).toBe('hidden');
    removeDialog(a);
    expect(document.body.style.overflow).toBe('scroll');
  });

  it('ne rend jamais inertes les éléments data-dialog-exempt ni <nextjs-portal>', () => {
    const exempt = el('div', { 'data-dialog-exempt': '' });
    const nextPortal = el('nextjs-portal');
    const a = el('div');
    push(a);
    flush();
    expect(inert(exempt)).toBe(false);
    expect(inert(nextPortal)).toBe(false);
    removeDialog(a);
  });

  it('conserve un inert posé avant la pile sur un autre élément', () => {
    const preset = el('div', { inert: '' });
    const a = el('div');
    push(a);
    flush();
    removeDialog(a);
    expect(inert(preset)).toBe(true);
    expect(inert(app)).toBe(false);
  });

  it('pushDialog est idempotent', () => {
    const a = el('div');
    push(a);
    push(a);
    expect(openDialogCount()).toBe(1);
    removeDialog(a);
    expect(openDialogCount()).toBe(0);
    expect(document.body.style.overflow).toBe('');
  });

  it('lockScroll est à compteur', () => {
    document.body.style.overflow = 'auto';
    lockScroll();
    lockScroll();
    unlockScroll();
    expect(document.body.style.overflow).toBe('hidden');
    unlockScroll();
    expect(document.body.style.overflow).toBe('auto');
  });

  it('removeDialog puis unlockScroll (ordre inverse) restaure la valeur d’origine', () => {
    document.body.style.overflow = 'auto';
    const a = el('div');
    push(a);
    lockScroll(); // ex. PhotoViewer ouverte dans le dialogue
    removeDialog(a); // l'inspecteur est démonté avant la visionneuse
    expect(document.body.style.overflow).toBe('hidden');
    unlockScroll();
    expect(document.body.style.overflow).toBe('auto');
  });

  it('unlockScroll sans lockScroll ne casse rien', () => {
    document.body.style.overflow = 'auto';
    unlockScroll();
    expect(document.body.style.overflow).toBe('auto');
  });

  it('exemptFocusables liste les focusables des zones exemptées', () => {
    const zone = el('div', { 'data-dialog-exempt': '' });
    const btn = document.createElement('button');
    zone.appendChild(btn);
    expect(exemptFocusables()).toEqual([btn]);
  });
});

describe('dialog-stack — pose d’inert différée d’une image (#154)', () => {
  it('(a) inert n’est pas posé à l’empilement, il l’est une image plus tard (sauf dialogue, exemptés, nextjs-portal)', () => {
    const other = el('div');
    const exempt = el('div', { 'data-dialog-exempt': '' });
    const nextPortal = el('nextjs-portal');
    const a = el('div');
    push(a);
    expect(inert(app)).toBe(false);
    expect(inert(other)).toBe(false);
    flush();
    expect(inert(app)).toBe(true);
    expect(inert(other)).toBe(true);
    expect(inert(a)).toBe(false);
    expect(inert(exempt)).toBe(false);
    expect(inert(nextPortal)).toBe(false);
  });

  it('(a bis) la pose attend la peinture : rien avant le rAF (16 ms), posée dès qu’il a tourné', () => {
    const a = el('div');
    push(a);
    vi.advanceTimersByTime(15);
    expect(inert(app)).toBe(false);
    vi.advanceTimersByTime(2);
    expect(inert(app)).toBe(true);
  });

  it('(b) data-modal-open est posé tout de suite, et retiré tout de suite', () => {
    const a = el('div');
    push(a);
    expect(document.documentElement.hasAttribute('data-modal-open')).toBe(true);
    removeDialog(a);
    expect(document.documentElement.hasAttribute('data-modal-open')).toBe(false);
  });

  it('(c) dépiler avant l’exécution : aucune pose ensuite, aucun inert résiduel', () => {
    const a = el('div');
    push(a);
    removeDialog(a);
    expect(vi.getTimerCount()).toBe(0);
    flush();
    expect(inert(app)).toBe(false);
    expect(inert(a)).toBe(false);
  });

  it('(c bis) dépiler entre le rAF et son setTimeout : la pose est aussi annulée', () => {
    const a = el('div');
    push(a);
    vi.advanceTimersToNextTimer(); // le rAF a tourné, son setTimeout(0) est en attente
    expect(vi.getTimerCount()).toBe(1);
    expect(inert(app)).toBe(false);
    removeDialog(a);
    expect(vi.getTimerCount()).toBe(0);
    flush();
    expect(inert(app)).toBe(false);
  });

  it('(d) dépiler après la pose : inert retiré immédiatement, sans avancer l’horloge', () => {
    const a = el('div');
    push(a);
    flush();
    expect(inert(app)).toBe(true);
    removeDialog(a);
    expect(inert(app)).toBe(false);
  });

  it('(d bis) dépiler le dialogue du dessus rend tout de suite interactif celui du dessous', () => {
    const a = el('div');
    const b = el('div');
    push(a);
    push(b);
    flush();
    expect(inert(a)).toBe(true);
    removeDialog(b);
    expect(inert(a)).toBe(false);
    expect(inert(app)).toBe(true);
  });

  it('(e) deux empilements dans la même image : une seule pose, seul le dessus reste interactif', () => {
    const a = el('div');
    const b = el('div');
    const setAttribute = vi.spyOn(Element.prototype, 'setAttribute');
    try {
      push(a);
      push(b);
      expect(vi.getTimerCount()).toBe(1);
      flush();
      const inertWrites = setAttribute.mock.calls.filter(([name]) => name === 'inert');
      // app et a : une écriture chacun (b, le dessus, n'est jamais touché).
      expect(inertWrites).toHaveLength(2);
    } finally {
      setAttribute.mockRestore();
    }
    expect(inert(app)).toBe(true);
    expect(inert(a)).toBe(true);
    expect(inert(b)).toBe(false);
  });

  it('(f) un enfant de body ajouté pendant l’attente devient inerte à l’exécution', () => {
    const a = el('div');
    push(a);
    const late = el('div');
    const lateExempt = el('div', { 'data-dialog-exempt': '' });
    expect(inert(late)).toBe(false);
    flush();
    expect(inert(late)).toBe(true);
    expect(inert(lateExempt)).toBe(false);
  });

  it('(g) empiler, dépiler, empiler (StrictMode) : une seule pose, rien d’inerte après la dernière fermeture', () => {
    const a = el('div');
    push(a);
    removeDialog(a);
    push(a);
    expect(vi.getTimerCount()).toBe(1);
    flush();
    expect(inert(app)).toBe(true);
    expect(inert(a)).toBe(false);
    removeDialog(a);
    expect(inert(app)).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('le dessus est recalculé à l’exécution : un dialogue retiré entre-temps n’est pas inerté', () => {
    const a = el('div');
    const b = el('div');
    push(a);
    push(b);
    removeDialog(b);
    b.remove(); // le démontage du dialogue retire son nœud de body
    flush();
    expect(inert(a)).toBe(false);
    expect(inert(app)).toBe(true);
  });
});

describe('dialog-stack — data-modal-open (#195)', () => {
  it('data-modal-open suit la pile', () => {
    const a = el('div');
    push(a);
    expect(document.documentElement.hasAttribute('data-modal-open')).toBe(true);
    const b = el('div');
    push(b);
    removeDialog(b);
    pushed = pushed.filter(n => n !== b);
    expect(document.documentElement.hasAttribute('data-modal-open')).toBe(true);
    removeDialog(a);
    pushed = pushed.filter(n => n !== a);
    expect(document.documentElement.hasAttribute('data-modal-open')).toBe(false);
  });
});
