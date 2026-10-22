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

  // Chaque règle « sélecteur { déclarations } » (les blocs @media sont parcourus à plat).
  const rules = [...css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].trim(), body: m[2] }));

  it('l’indice de défilement (data-more) ne change aucune géométrie : pas de boucle de mesure', () => {
    const geometric = /(^|;|\s)(padding[\w-]*|margin[\w-]*|height|min-height|max-height|flex[\w-]*|display|gap|border-width|border-top|border-top-width|line-height|font|font-size|white-space)\s*:/;
    const offending = rules.filter(r => r.sel.includes('data-more') && geometric.test(r.body));
    expect(offending.map(r => r.sel)).toEqual([]);
  });

  it('le titre n’est jamais rogné : le textarea défile au-delà de sa hauteur', () => {
    const input = rules.find(r => r.sel === '.input');
    expect(input?.body).toBeDefined();
    expect(input?.body).not.toMatch(/overflow\s*:\s*hidden/);
    expect(input?.body).toMatch(/overflow-y\s*:\s*auto/);
    expect(rules.some(r => r.sel === '.input[data-long]')).toBe(true);
  });

  it('plaque de bureau : un plancher de largeur sur les écrans bas et larges', () => {
    expect(css).toMatch(/--etabli-plate-w-desktop,\s*max\(176px,/);
  });

  it('« Graver la carte » est fixe jour et nuit : jetons reveal-press, jamais primary (surchargé en nuit)', () => {
    const engrave = rules.filter(r => r.sel === '.engrave').map(r => r.body).join('\n');
    expect(engrave).toMatch(/var\(--color-reveal-press\)/);
    expect(engrave).toMatch(/color:\s*var\(--color-reveal-on-press\)/);
    expect(css).not.toMatch(/var\(--color-(on-)?primary\)/);
    const focus = rules.find(r => r.sel === '.engrave:focus-visible');
    expect(focus?.body).toMatch(/outline:\s*2px solid var\(--color-card-gold-hi\)/);
  });

  it('la copie de la passation (still) ne regrave pas ses marques : aucune frappe rejouée', () => {
    const still = rules.find(r => r.sel === '.stage[data-still] :is(.pill, .pvValue, .gly svg, .rar)');
    expect(still?.body).toMatch(/animation:\s*none/);
    // Toute frappe (@keyframes stamp) de la plaque doit être couverte par cette règle ; `.chip` est
    // dans le bon, jamais dans la copie. Une nouvelle frappe sur la plaque fait échouer ce test.
    const stamped = rules.filter(r => /animation:\s*stamp\b/.test(r.body)).map(r => r.sel).sort();
    expect(stamped).toEqual(['.chip', '.gly svg', '.pill', '.pvValue', '.rar']);
  });

  it('bureau en min-width: 768px, mobile d’abord', () => {
    expect(css).toMatch(/@media \(min-width: 768px\)/);
    expect(css).not.toMatch(/max-width:\s*767px/);
  });
});
