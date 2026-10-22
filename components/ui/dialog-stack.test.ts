// @vitest-environment jsdom
// components/ui/dialog-stack.test.ts
// Pile de dialogues : `inert` sur tout ce qui n'est pas le dialogue du dessus,
// verrou du scroll à compteur. jsdom 29 n'implémente pas la propriété `inert` :
// on vérifie l'attribut.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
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

function push(node: HTMLElement) {
  pushed.push(node);
  pushDialog(node);
}

beforeEach(() => {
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
});

const inert = (node: Element) => node.hasAttribute('inert');

describe('dialog-stack', () => {
  it('rend inerte tout sauf le dialogue du dessus, et suit la pile', () => {
    const a = el('div');
    const b = el('div');
    push(a);
    expect(inert(app)).toBe(true);
    expect(inert(a)).toBe(false);
    push(b);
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
    expect(inert(exempt)).toBe(false);
    expect(inert(nextPortal)).toBe(false);
    removeDialog(a);
  });

  it('conserve un inert posé avant la pile sur un autre élément', () => {
    const preset = el('div', { inert: '' });
    const a = el('div');
    push(a);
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
