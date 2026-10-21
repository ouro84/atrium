// components/atelier/etabli/Etabli.module.css.test.ts
// Garde-fous du CSS de l'établi (issue #194, PR c) : jetons de couleur uniquement, animations
// de transform/opacity seules, aucune boucle infinie, un bloc prefers-reduced-motion qui coupe
// les frappes, et aucun dégradé radial en cqi (piège #215).

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Retirer les commentaires : un « #194 » passerait pour une couleur hexadécimale.
const css = readFileSync(join(__dirname, 'Etabli.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function blocks(source: string, opener: RegExp): string[] {
  const found: string[] = [];
  const re = new RegExp(opener.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    let depth = 1;
    let i = m.index + m[0].length;
    while (depth > 0 && i < source.length) {
      if (source[i] === '{') depth++;
      else if (source[i] === '}') depth--;
      i++;
    }
    found.push(source.slice(m.index + m[0].length, i - 1));
  }
  return found;
}

describe('Etabli.module.css', () => {
  it('aucune couleur littérale (jetons uniquement)', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/oklch\(/);
    expect(css).not.toMatch(/rgba?\(/);
    expect(css).not.toMatch(/hsla?\(/);
    expect(css).not.toMatch(/\b(white|black)\b(?!-)/);
  });

  it('les couleurs passent par les jetons --color-*', () => {
    expect(css).toMatch(/var\(--color-reveal-desk\)/);
    expect(css).toMatch(/var\(--color-reveal-desk-mid\)/);
    expect(css).toMatch(/var\(--color-reveal-mark-hi\)/);
  });

  it('les @keyframes n’animent que opacity et transform', () => {
    const frames = blocks(css, /@keyframes\s+[\w-]+\s*\{/);
    expect(frames.length).toBeGreaterThan(0);
    for (const frame of frames) {
      const props = [...frame.matchAll(/([a-z-]+)\s*:/g)].map(m => m[1]);
      for (const prop of props) expect(['opacity', 'transform']).toContain(prop);
    }
  });

  it('les transitions ne portent que transform et opacity', () => {
    const decls = [...css.matchAll(/transition(?:-property)?\s*:\s*([^;}]+)/g)].map(m => m[1].trim());
    expect(decls.length).toBeGreaterThan(0);
    for (const decl of decls) {
      if (decl === 'none') continue;
      for (const part of decl.split(',')) {
        expect(['transform', 'opacity']).toContain(part.trim().split(/\s+/)[0]);
      }
    }
  });

  it('aucune animation infinie', () => {
    expect(css).not.toMatch(/infinite/);
  });

  it('un bloc prefers-reduced-motion coupe animations et transitions', () => {
    const reduce = blocks(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{/);
    expect(reduce).toHaveLength(1);
    expect(reduce[0]).toMatch(/animation:\s*none/);
    expect(reduce[0]).toMatch(/transition:\s*none/);
  });

  it('aucun radial-gradient en cqi (tailles et positions en %)', () => {
    for (const m of css.matchAll(/radial-gradient\(([^;]*)/g)) expect(m[1]).not.toMatch(/cqi/);
  });

  it('bureau en min-width: 768px, mobile d’abord', () => {
    expect(css).toMatch(/@media \(min-width: 768px\)/);
    expect(css).not.toMatch(/max-width:\s*767px/);
  });
});
