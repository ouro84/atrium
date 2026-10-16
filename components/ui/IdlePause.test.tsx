// @vitest-environment jsdom
// components/ui/IdlePause.test.tsx
// Pause des animations du décor (issue #186) hors onglet : `data-idle="paused"` sur <html>
// pendant `document.hidden`, retiré au retour et au démontage (pas de saut ni d'accumulation).

import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import { IdlePause } from './IdlePause';

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
}

afterEach(() => {
  cleanup();
  setHidden(false);
  delete document.documentElement.dataset.idle;
});

describe('IdlePause', () => {
  it('pose data-idle="paused" quand l’onglet passe en arrière-plan', () => {
    render(<IdlePause />);
    expect(document.documentElement.dataset.idle).toBeUndefined();
    setHidden(true);
    expect(document.documentElement.dataset.idle).toBe('paused');
  });

  it('retire l’attribut au retour dans l’onglet', () => {
    render(<IdlePause />);
    setHidden(true);
    setHidden(false);
    expect(document.documentElement.dataset.idle).toBeUndefined();
  });

  it('pose l’attribut dès le montage si l’onglet est déjà masqué', () => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    render(<IdlePause />);
    expect(document.documentElement.dataset.idle).toBe('paused');
  });

  it('retire l’attribut et l’écouteur au démontage', () => {
    const { unmount } = render(<IdlePause />);
    setHidden(true);
    unmount();
    expect(document.documentElement.dataset.idle).toBeUndefined();
    setHidden(true);
    expect(document.documentElement.dataset.idle).toBeUndefined();
  });

  it('ne rend rien', () => {
    const { container } = render(<IdlePause />);
    expect(container).toBeEmptyDOMElement();
  });
});
