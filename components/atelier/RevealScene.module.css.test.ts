// components/atelier/RevealScene.module.css.test.ts
// Garde-fous du CSS de la scène du reveal (issue #194) : jetons de couleur
// uniquement, animations de transform/opacity seules, aucune boucle infinie,
// mouvement réduit sans transform.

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

  it('mouvement réduit : bloc prefers-reduced-motion qui retire le transform du dévoilement', () => {
    const block = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/);
    expect(block?.[1]).toMatch(/animation-name:\s*unveilFade/);
  });
});
