import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// jsdom n'applique jamais le vrai CSS Modules : invariants vérifiés sur le texte du fichier
// (patron Grain.module.css.test.ts). Le thème est dans les valeurs des jetons : ni couleur
// littérale, ni data-theme, ni prefers-color-scheme.
const raw = readFileSync(path.resolve(__dirname, './Carnet.module.css'), 'utf-8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');

/** Blocs `selecteur { corps }` (y compris dans les @media, un niveau). */
function rules(): { selector: string; body: string }[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ selector: m[1].trim(), body: m[2] }));
}

describe('Carnet.module.css', () => {
  it.each([
    ['hex', /#[0-9a-f]{3,8}\b/i],
    ['oklch()', /oklch\(/],
    ['rgb()', /rgba?\(/],
    ['hsl()', /hsla?\(/],
    ['data-theme', /data-theme/],
    ['prefers-color-scheme', /prefers-color-scheme/],
    ['white / black', /\b(white|black)\b(?!-)/],
  ])('aucune occurrence de %s', (_label, re) => {
    expect(css).not.toMatch(re);
  });

  it('aucune règle qui porte une animation ne porte filter, backdrop-filter ni mix-blend-mode', () => {
    for (const { selector, body } of rules()) {
      if (!/animation\s*:/.test(body)) continue;
      expect(body, selector).not.toMatch(/(^|[\s;{])(filter|backdrop-filter|mix-blend-mode)\s*:/);
    }
  });

  it('chaque @keyframes n’anime que opacity, translate, rotate, scale', () => {
    const frames = [...css.matchAll(/@keyframes\s+[\w-]+\s*\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g)];
    for (const [, inner] of frames) {
      for (const decl of inner.matchAll(/\{([^{}]*)\}/g)) {
        for (const prop of decl[1].matchAll(/([\w-]+)\s*:/g)) {
          expect(['opacity', 'translate', 'rotate', 'scale']).toContain(prop[1]);
        }
      }
    }
  });

  it('un module qui anime porte un bloc prefers-reduced-motion', () => {
    if (/@keyframes/.test(css)) expect(css).toMatch(/prefers-reduced-motion/);
  });

  it('le z-index vient de l’échelle --z-*, jamais d’un littéral', () => {
    for (const m of css.matchAll(/z-index\s*:\s*([^;]+);/g)) {
      expect(m[1].trim()).toMatch(/^var\(--z-/);
    }
  });

  it('le lien du sommaire a un anneau de focus visible, en jeton, lisible sur la couverture', () => {
    const body = rules()
      .filter(r => r.selector === '.tocLink:focus-visible')
      .map(r => r.body)
      .join(';');
    expect(body).toMatch(/outline\s*:\s*2px solid var\(--color-mat-cover-ink\)/);
  });
});

