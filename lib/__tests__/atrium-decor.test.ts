import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

// Décor de l'atrium (issue #186). Lit app/globals.css en texte : les variables
// `--atrium-*` ne sont pas des jetons de couleur (`extractColorTokens` ne les voit
// pas), donc l'identité des deux blocs nuit se vérifie ici, textuellement.

const css = readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8');

/** Corps (accolades exclues) du premier bloc dont l'ouverture est `opener`. */
function blockBody(source: string, opener: string): string {
  const start = source.indexOf(opener);
  if (start === -1) throw new Error(`Bloc CSS introuvable : ${opener}`);
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(open + 1, i);
  }
  throw new Error(`Bloc CSS non fermé : ${opener}`);
}

/** Retire les commentaires et normalise les espaces pour comparer deux blocs. */
const normalize = (text: string): string =>
  text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim();

const nightExplicit = blockBody(css, ':root[data-theme="dark"] {');
const nightAuto = blockBody(
  blockBody(css, '@media (prefers-color-scheme: dark) {'),
  ':root:not([data-theme="light"]) {',
);
const day = blockBody(css, ':root {');

describe('décor de l’atrium : globals.css', () => {
  it('les deux blocs nuit sont textuellement identiques (jetons et variables --atrium-*)', () => {
    expect(normalize(nightAuto)).toBe(normalize(nightExplicit));
  });

  it('le bloc nuit explicite pose le fond de nuit', () => {
    expect(nightExplicit).toContain("--atrium-image: url('/atrium/night.webp')");
  });

  it('le bloc jour pose le fond de jour', () => {
    expect(day).toContain("--atrium-image: url('/atrium/day.webp')");
  });

  it('chaque variable --atrium-* du jour est surchargée en nuit', () => {
    const names = [...day.matchAll(/(--atrium-[a-z]+)\s*:/g)].map(m => m[1]);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(nightExplicit, name).toContain(`${name}:`);
  });

  it('body garde le fond void (e2e/theme.spec.ts le vérifie)', () => {
    expect(normalize(blockBody(css, '  body {'))).toContain('background-color: var(--color-void);');
  });
});
