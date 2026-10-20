// components/atelier/RevealScene.module.css.test.ts
// Garde-fous du CSS de la scène du reveal (issue #194) : jetons de couleur
// uniquement, animations de transform/opacity seules, aucune boucle infinie,
// respirations d'ambiance finies et coupées en mouvement réduit et à l'état final.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const raw = readFileSync(join(__dirname, 'RevealScene.module.css'), 'utf8');
// Retirer les commentaires : un « #194 » passerait pour une couleur hexadécimale.
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');

function keyframeBlocks(source: string): string[] {
  const blocks: string[] = [];
  const re = /@keyframes\s+[\w-]+\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    let depth = 1;
    let i = m.index + m[0].length;
    while (depth > 0 && i < source.length) {
      if (source[i] === '{') depth++;
      else if (source[i] === '}') depth--;
      i++;
    }
    blocks.push(source.slice(m.index + m[0].length, i - 1));
  }
  return blocks;
}

describe('RevealScene.module.css', () => {
  it('aucune couleur littérale (jetons uniquement)', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/oklch\(/);
    expect(css).not.toMatch(/rgba?\(/);
    expect(css).not.toMatch(/\b(white|black)\b(?!-)/);
  });

  it('les @keyframes n’animent que opacity et transform', () => {
    const blocks = keyframeBlocks(css);
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) {
      const props = [...block.matchAll(/([a-z-]+)\s*:/g)].map(m => m[1]);
      for (const prop of props) expect(['opacity', 'transform']).toContain(prop);
    }
  });

  it('aucune animation infinie', () => {
    expect(css).not.toMatch(/infinite/);
  });

  it('mouvement réduit : le bloc prefers-reduced-motion coupe les animations d’ambiance', () => {
    const block = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/);
    expect(block?.[1]).toMatch(/\.room\b/);
    expect(block?.[1]).toMatch(/\.festonIn::after/);
    expect(block?.[1]).toMatch(/animation:\s*none/);
  });

  it('respirations d’ambiance : un nombre d’itérations fini couvrant au moins 45 s', () => {
    const decls = [...css.matchAll(/animation:\s*(\w+)\s+([\d.]+)(ms|s)\s+[\w-]+\s+(\d+)\s+alternate/g)];
    const names = decls.map(m => m[1]);
    expect(names).toEqual(expect.arrayContaining(['roomBreathe', 'festonBreath']));
    for (const [, , dur, unit, count] of decls) {
      const seconds = Number(dur) * (unit === 'ms' ? 0.001 : 1);
      expect(seconds * Number(count)).toBeGreaterThanOrEqual(45);
    }
  });

  it('état final et mouvement forcé : les respirations s’arrêtent', () => {
    expect(css).toMatch(/\[data-step='final'\][^{]*\.festonIn::after\s*\{[^}]*animation:\s*none/);
    expect(css).toMatch(/\[data-step='final'\][^{]*\.room\s*\{[^}]*animation-play-state:\s*paused/);
    expect(css).toMatch(/\[data-reduced\][^{]*\.room[^{]*\{[^}]*animation:\s*none/);
  });

  it('images servies depuis public/reveal (aucune data URI)', () => {
    expect(css).not.toMatch(/data:image/);
    for (const name of ['atelier', 'plaster-hi', 'plaster-lo', 'feston']) {
      expect(css).toContain(`url('/reveal/${name}.webp')`);
    }
  });

  it('géométrie de la colonne identique à celle de RevealOverlay.module.css (placement du bouton)', () => {
    const overlay = readFileSync(join(__dirname, 'RevealOverlay.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const geometry = (source: string) => [...source.matchAll(/(--reveal-(?:cw|scale|gap|insc-h|col-h|top)):\s*([^;]+);/g)]
      .map(m => `${m[1]}: ${m[2].trim()}`);
    expect(geometry(css).length).toBeGreaterThanOrEqual(8);
    expect(geometry(overlay)).toEqual(geometry(css));
  });
});
