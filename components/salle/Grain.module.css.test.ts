import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// jsdom n'applique jamais le vrai CSS Modules : invariants vérifiés sur le texte du fichier
// (patron CardBase.module.css.test.ts). Calque statique : ni mouvement, ni filtre, ni couleur.
const raw = readFileSync(path.resolve(__dirname, './Grain.module.css'), 'utf-8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const norm = (text: string) => text.replace(/\s+/g, ' ').trim();
const bodiesOf = (selector: string): string[] => {
  const out: string[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].split(',').map(norm).includes(selector)) out.push(m[2]);
  }
  return out;
};

describe('Grain.module.css', () => {
  it('.grain::before lit les six variables de placement', () => {
    const body = bodiesOf('.grain::before').join(';');
    for (const v of ['--g-img', '--g-size', '--g-x', '--g-y', '--g-rot', '--g-op']) {
      expect(body, v).toContain(`var(${v})`);
    }
  });

  it('.grain ne capte pas le pointeur et passe sous le contenu', () => {
    const body = norm(bodiesOf('.grain').join(';'));
    expect(body).toMatch(/pointer-events:\s*none/);
    expect(body).toMatch(/z-index:\s*-1/);
  });

  it.each([
    ['animation', /animation/],
    ['transition', /transition/],
    ['filter', /filter/],
    ['mix-blend-mode', /mix-blend-mode/],
    ['oklch()', /oklch\(/],
    ['hex', /#[0-9a-f]{3,8}\b/i],
    ['rgb()', /rgb\(/],
    ['white / black', /\b(white|black)\b(?!-)/],
  ])('aucun %s', (_label, re) => {
    expect(css).not.toMatch(re);
  });
});
