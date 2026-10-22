import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { stripComments } from '@/lib/__tests__/css-blocks';

// jsdom n'applique pas le CSS Modules : invariants vérifiés sur le texte (patron Grain.module.css.test.ts).
const css = stripComments(readFileSync(path.resolve(__dirname, './EntreeShell.module.css'), 'utf-8'));
const norm = (t: string) => t.replace(/\s+/g, ' ').trim();

function bodiesOf(selector: string): string[] {
  const out: string[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].split(',').map(norm).includes(selector)) out.push(m[2]);
  }
  return out;
}

describe('EntreeShell.module.css', () => {
  it('.door : min-height (clavier virtuel, zoom), jamais une hauteur en vh / dvh', () => {
    const body = norm(bodiesOf('.door').join(';'));
    expect(body).toMatch(/min-height:\s*calc\(100dvh/);
    expect(css).not.toMatch(/(?<![-\w])height:\s*[^;]*\d(dvh|vh|svh|lvh)/);
  });

  it('aucun overflow: hidden sur un ancêtre du formulaire (seul clip est admis)', () => {
    expect(css).not.toMatch(/overflow(-[xy])?:\s*hidden/);
  });

  it('le dégradé de la porte est sous l’air (z-index -2) et la porte n’est pas isolée', () => {
    expect(norm(bodiesOf('.door::before').join(';'))).toMatch(/z-index:\s*-2/);
    expect(norm(bodiesOf('.door').join(';'))).not.toMatch(/isolation/);
    expect(css).toContain('var(--color-mat-cimaise)');
  });

  it.each([
    ['oklch()', /oklch\(/],
    ['hex', /#[0-9a-f]{3,8}\b/i],
    ['rgb()', /rgb\(/],
    ['white / black', /\b(white|black)\b(?!-)/],
    ['data-theme', /data-theme/],
    ['prefers-color-scheme', /prefers-color-scheme/],
    ['animation', /animation/],
  ])('aucun %s', (_label, re) => expect(css).not.toMatch(re));
});
