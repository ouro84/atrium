import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { VALID_RARITIES, isValidRarity, RARITY_LABELS } from './rarity';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

describe('lib/rarity', () => {
  it('ordonne les raretés de la plus facile à la plus rare', () => {
    expect(VALID_RARITIES).toEqual(['SR', 'SSR', 'UR', 'LR']);
  });

  it('isValidRarity accepte le domaine et rejette le reste', () => {
    expect(isValidRarity('UR')).toBe(true);
    expect(isValidRarity('XR')).toBe(false);
    expect(isValidRarity(null)).toBe(false);
  });

  it('a un libellé pour chaque rareté', () => {
    expect(Object.keys(RARITY_LABELS).sort()).toEqual([...VALID_RARITIES].sort());
  });

  it('aucun composant ne redéclare la liste ni n’importe le module LLM (#163)', () => {
    const offenders = sourceFiles(path.resolve(__dirname, '../components')).filter(f => {
      const src = readFileSync(f, 'utf8');
      return /\[\s*'SR',\s*'SSR',\s*'UR',\s*'LR'\s*\]/.test(src) || /from '@\/lib\/(gemini|llm)/.test(src);
    });
    expect(offenders).toEqual([]);
  });
});
