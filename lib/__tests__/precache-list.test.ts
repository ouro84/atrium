import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

// Liste blanche de précache de public/ (`PRECACHED_PUBLIC_FILES`, next.config.ts). Le décor photo
// de l'atrium a disparu en salles 0b : la liste est vide jusqu'à la PR 4 (offline). Chaque entrée
// est lue par readFileSync au chargement de la config : un fichier absent casserait `next build`.

const config = readFileSync(join(process.cwd(), 'next.config.ts'), 'utf8');
const literal = /PRECACHED_PUBLIC_FILES[^=]*=\s*\[([\s\S]*?)\]/.exec(config);
const entries = literal
  ? [...literal[1].matchAll(/["'`]([^"'`]+)["'`]/g)].map(m => m[1])
  : [];

describe('précache : PRECACHED_PUBLIC_FILES', () => {
  it('le littéral de la liste est lisible', () => {
    expect(literal).not.toBeNull();
  });

  it('aucun fond d’atrium dans la liste blanche', () => {
    expect(entries.some(f => f.startsWith('atrium/'))).toBe(false);
  });

  it('chaque fichier listé existe dans public/ (sinon readFileSync casse next build)', () => {
    for (const f of entries) expect(existsSync(join(process.cwd(), 'public', f)), f).toBe(true);
  });

  it('public/atrium/ n’existe plus', () => {
    expect(existsSync(join(process.cwd(), 'public', 'atrium'))).toBe(false);
  });
});
