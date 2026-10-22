import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { stripComments } from '@/lib/__tests__/css-blocks';

// jsdom n'applique pas le CSS Modules : invariants vérifiés sur le texte (patron Grain.module.css.test.ts).
const css = stripComments(readFileSync(path.resolve(__dirname, './HungSheet.module.css'), 'utf-8'));
const norm = (t: string) => t.replace(/\s+/g, ' ').trim();

function bodiesOf(selector: string): string[] {
  const out: string[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].split(',').map(norm).includes(selector)) out.push(m[2]);
  }
  return out;
}

describe('HungSheet.module.css', () => {
  it('l’image de la couronne vient de --mat-crown-img (aucune lumière en dur, aucun sélecteur de thème)', () => {
    expect(norm(bodiesOf('.crown').join(';'))).toMatch(/background-image:\s*var\(--mat-crown-img\)/);
    expect(css).not.toMatch(/url\(/);
    expect(css).not.toMatch(/data-theme/);
    expect(css).not.toMatch(/prefers-color-scheme/);
  });

  it('keyframes de la couronne littéraux : aucun var(), opacity seule', () => {
    const m = /@keyframes\s+crown-breathe\s*\{([\s\S]*?\})\s*\}/.exec(css);
    expect(m).not.toBeNull();
    expect(m![1]).not.toContain('var(');
    const props = [...m![1].matchAll(/([a-z-]+)\s*:/g)].map(x => x[1]);
    expect(new Set(props)).toEqual(new Set(['opacity']));
  });

  it('une seule animation dans le module (une seule couche animée)', () => {
    expect([...css.matchAll(/(^|[\s;{])animation\s*:\s*(?=[a-z])(?!none)/g)]).toHaveLength(1);
  });

  it('mouvement réduit : couronne figée allumée entre 0,7 et 0,85', () => {
    const m = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?\})\s*\}/.exec(css);
    expect(m).not.toBeNull();
    expect(m![1]).toMatch(/animation:\s*none/);
    const opacity = parseFloat(/opacity:\s*([\d.]+)/.exec(m![1])![1]);
    expect(opacity).toBeGreaterThanOrEqual(0.7);
    expect(opacity).toBeLessThanOrEqual(0.85);
  });

  it('aucun filter / backdrop-filter / mix-blend-mode sur une règle qui porte une animation', () => {
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (/animation\s*:\s*(?=[a-z])(?!none)/.test(m[2])) {
        expect(m[2], m[1]).not.toMatch(/(^|[\s;])(filter|backdrop-filter|mix-blend-mode)\s*:/);
      }
    }
    expect(css).not.toMatch(/mix-blend-mode|backdrop-filter/);
  });

  it.each([
    ['oklch()', /oklch\(/],
    ['hex', /#[0-9a-f]{3,8}\b/i],
    ['rgb()', /rgb\(/],
    ['white / black', /\b(white|black)\b(?!-)/],
    ['cqi dans un radial-gradient', /radial-gradient\([^;]*cqi/],
  ])('aucun %s', (_label, re) => expect(css).not.toMatch(re));
});
