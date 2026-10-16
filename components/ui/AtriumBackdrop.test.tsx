// @vitest-environment jsdom
// components/ui/AtriumBackdrop.test.tsx
// Décor de l'atrium (issue #186) : calque purement décoratif, invisible pour les
// technologies d'assistance, sans élément focusable ni texte.

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import { AtriumBackdrop } from './AtriumBackdrop';

afterEach(() => cleanup());

describe('AtriumBackdrop', () => {
  it('est masqué aux technologies d’assistance', () => {
    render(<AtriumBackdrop />);
    expect(screen.getByTestId('atrium-backdrop')).toHaveAttribute('aria-hidden', 'true');
  });

  it('ne contient ni texte ni élément focusable', () => {
    render(<AtriumBackdrop />);
    const backdrop = screen.getByTestId('atrium-backdrop');
    expect(backdrop.textContent).toBe('');
    expect(
      backdrop.querySelectorAll('a, button, input, select, textarea, [tabindex], [contenteditable]'),
    ).toHaveLength(0);
  });

  it('rend les cinq calques du décor', () => {
    render(<AtriumBackdrop />);
    expect(screen.getByTestId('atrium-backdrop').children).toHaveLength(5);
  });
});
