import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { stripComments } from '@/lib/__tests__/css-blocks';

// jsdom n'applique pas le CSS Modules : invariants vérifiés sur le texte (patron Grain.module.css.test.ts).
const read = (name: string) => stripComments(readFileSync(path.resolve(__dirname, name), 'utf-8'));
const billet = read('./Billet.module.css');
const stamp = read('./Stamp.module.css');
const norm = (t: string) => t.replace(/\s+/g, ' ').trim();

/** Corps des règles dont la liste de sélecteurs contient `selector`. */
function bodiesOf(css: string, selector: string): string[] {
  const out: string[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].split(',').map(norm).includes(selector)) out.push(m[2]);
  }
  return out;
}

function keyframeBodies(css: string): string[] {
  const out: string[] = [];
  for (const m of css.matchAll(/@keyframes\s+[\w-]+\s*\{/g)) {
    let depth = 0;
    const start = m.index! + m[0].length - 1;
    for (let i = start; i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}' && --depth === 0) {
        out.push(css.slice(start + 1, i));
        break;
      }
    }
  }
  return out;
}

describe.each([
  ['Billet.module.css', billet],
  ['Stamp.module.css', stamp],
])('%s', (_name, css) => {
  it.each([
    ['oklch()', /oklch\(/],
    ['hex', /#[0-9a-f]{3,8}\b/i],
    ['rgb()', /rgb\(/],
    ['white / black', /\b(white|black)\b(?!-)/],
    ['cqi dans un radial-gradient', /radial-gradient\([^)]*cqi/],
    ['data-theme', /data-theme/],
    ['prefers-color-scheme', /prefers-color-scheme/],
  ])('aucun %s', (_label, re) => expect(css).not.toMatch(re));

  it('les @keyframes n’animent que opacity, translate, rotate, scale, sans var()', () => {
    for (const body of keyframeBodies(css)) {
      expect(body).not.toContain('var(');
      const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map(m => m[1]);
      for (const p of props) expect(['opacity', 'translate', 'rotate', 'scale']).toContain(p);
    }
  });

  it('un bloc prefers-reduced-motion existe si le module anime', () => {
    if (/animation\s*:/.test(css)) expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  });
});

describe('Billet.module.css', () => {
  it('.stub et .tBody posent un fond par jeton surface (lisible sans aucune image)', () => {
    for (const sel of ['.stub', '.tBody']) {
      const body = norm(bodiesOf(billet, sel).join(';'));
      expect(body, sel).toMatch(/background-color:\s*var\(--color-surface\)/);
    }
  });

  it('la pose du talon déchiré vit dans une règle (translate + rotate), pas seulement dans le keyframe', () => {
    const body = norm(bodiesOf(billet, '.torn .stub').join(';'));
    expect(body).toMatch(/translate:/);
    expect(body).toMatch(/rotate:/);
  });

  it('le talon déchiré garde ses demi-trous (masque radial) et le corps aussi', () => {
    expect(norm(bodiesOf(billet, '.torn .stub').join(';'))).toMatch(/mask:\s*radial-gradient/);
    expect(norm(bodiesOf(billet, '.torn .tBody').join(';'))).toMatch(/mask:\s*radial-gradient/);
  });

  it('mouvement réduit : l’animation du talon est coupée, la pose reste', () => {
    const reduce = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?\})\s*\}/.exec(billet);
    expect(reduce).not.toBeNull();
    expect(reduce![1]).toMatch(/animation:\s*none/);
    expect(reduce![1]).not.toMatch(/translate:/);
  });
});

describe('Stamp.module.css', () => {
  it('l’encre vient du jeton --color-mat-stamp et du masque --mat-ink', () => {
    const body = norm(bodiesOf(stamp, '.stamp').join(';'));
    expect(body).toMatch(/color:\s*var\(--color-mat-stamp\)/);
    expect(body).toContain('var(--mat-ink)');
    expect(body).toMatch(/--ink-x/);
  });

  it('mouvement réduit : le tampon reste posé, visible', () => {
    const reduce = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?\})\s*\}/.exec(stamp);
    expect(reduce).not.toBeNull();
    expect(reduce![1]).toMatch(/animation:\s*none/);
  });
});
