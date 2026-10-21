// @vitest-environment jsdom
// components/salle/Wall.test.tsx
// Le mur des salles (Cabinet des feuilles, PR 0b) : calque fixe et décoratif qui remplace le
// décor photo de l'atrium. Reprend aussi les gardes de globals.css de l'ancien
// lib/__tests__/atrium-decor.test.ts (identité des deux blocs nuit, fond void du body).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import { Wall } from './Wall';
import { blockBody, nightBlocks, normalize, stripComments } from '@/lib/__tests__/css-blocks';

afterEach(() => cleanup());

describe('Wall', () => {
  it('est masqué aux technologies d’assistance', () => {
    render(<Wall />);
    expect(screen.getByTestId('salle-wall')).toHaveAttribute('aria-hidden', 'true');
  });

  it('pose le badigeon puis l’enduit', () => {
    render(<Wall />);
    const kinds = [...screen.getByTestId('salle-wall').querySelectorAll('[data-grain]')].map(e =>
      e.getAttribute('data-grain'),
    );
    expect(kinds).toEqual(['badigeon', 'plaster']);
  });

  it('ne contient ni texte ni élément focusable', () => {
    render(<Wall />);
    const wall = screen.getByTestId('salle-wall');
    expect(wall.textContent).toBe('');
    expect(
      wall.querySelectorAll('a, button, input, select, textarea, [tabindex], [contenteditable]'),
    ).toHaveLength(0);
  });

  it('est stable d’un rendu à l’autre', () => {
    const first = render(<Wall />).container.innerHTML;
    cleanup();
    const second = render(<Wall />).container.innerHTML;
    expect(second).toBe(first);
  });
});

describe('mur : globals.css', () => {
  const css = readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8');
  const { nightExplicit, nightAuto } = nightBlocks(css);

  it('les deux blocs nuit sont textuellement identiques', () => {
    expect(normalize(nightAuto)).toBe(normalize(nightExplicit));
  });

  it('body garde le fond void (e2e/theme.spec.ts le vérifie)', () => {
    expect(normalize(blockBody(css, '  body {'))).toContain('background-color: var(--color-void);');
  });

  it('aucune variable --atrium-* ni jeton veil', () => {
    expect(css).not.toMatch(/--atrium-/);
    expect(css).not.toMatch(/--color-veil\b/);
  });

  it('les variables lues par le mur ont une valeur de nuit', () => {
    for (const name of ['--mat-sky', '--mat-plaster-opacity', '--mat-badigeon-opacity']) {
      expect(nightExplicit, name).toContain(`${name}:`);
      expect(nightAuto, name).toContain(`${name}:`);
    }
  });

  it('Wall.module.css statique et en jetons', () => {
    const wallCss = stripComments(readFileSync(join(process.cwd(), 'components', 'salle', 'Wall.module.css'), 'utf8'));
    expect(wallCss).not.toMatch(
      /data-theme|prefers-color-scheme|animation|@keyframes|#[0-9a-f]{3,8}\b|oklch\(|rgb\(|\bwhite\b|\bblack\b/i,
    );
  });
});
