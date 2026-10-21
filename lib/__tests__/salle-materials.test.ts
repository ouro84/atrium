import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { blockBody, stripComments } from './css-blocks';

// Variables NON couleur des matières des salles (Cabinet des feuilles, PR 0a) : opacités, verrière
// `--mat-sky`, masque d'encre `--mat-ink`. `extractColorTokens` ne voit que `--color-*` : la parité
// jour/nuit de ces variables se vérifie ici, textuellement (l'identité des deux blocs nuit est gardée
// par components/salle/Wall.test.tsx).

const css = readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8');
const day = blockBody(css, ':root {');
const nightExplicit = blockBody(css, ':root[data-theme="dark"] {');
const nightAuto = blockBody(
  blockBody(css, '@media (prefers-color-scheme: dark) {'),
  ':root:not([data-theme="light"]) {',
);

const VARYING = ['plaster-opacity', 'badigeon-opacity', 'grain-opacity', 'cloth-opacity', 'scallop-opacity',
  'crown-hi', 'wash-opacity', 'plate-glow', 'daylight', 'sky', 'crown-img'].map(n => `--mat-${n}`);

const decl = (body: string, name: string): string | undefined =>
  new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(stripComments(body))?.[1].replace(/\s+/g, ' ').trim();

describe('matières des salles : variables --mat-* de globals.css', () => {
  it.each(VARYING)('%s : déclarée le jour, surchargée la nuit avec une autre valeur', name => {
    expect(decl(day, name)).toBeDefined();
    expect(decl(nightExplicit, name)).toBeDefined();
    expect(decl(nightExplicit, name)).not.toBe(decl(day, name));
  });

  it.each(VARYING)('%s : même valeur nuit dans le bloc Auto', name => {
    expect(decl(nightAuto, name)).toBe(decl(nightExplicit, name));
  });

  it('la verrière s’éteint la nuit', () => expect(decl(nightExplicit, '--mat-sky')).toBe('none'));

  // Couronne de la feuille accrochée de l'Entrée (salles 0b, consommée par la PR 4) : carreau de
  // soleil le jour, couronne de projecteur la nuit.
  it('--mat-crown-img : carreau de soleil le jour, couronne la nuit', () => {
    expect(decl(day, '--mat-crown-img')).toBe("url('/salles/lumiere/verriere-tilleul.webp')");
    expect(decl(nightExplicit, '--mat-crown-img')).toBe("url('/salles/lumiere/crown.webp')");
  });

  it('la verrière du jour empile trois fois verriere.webp', () =>
    expect(decl(day, '--mat-sky')?.match(/url\('\/salles\/lumiere\/verriere\.webp'\)/g)).toHaveLength(3));

  it('le masque d’encre est fixe : jour seulement', () => {
    expect(decl(day, '--mat-ink')).toBe("url('/salles/tex/ink.webp')");
    expect(decl(nightExplicit, '--mat-ink')).toBeUndefined();
    expect(decl(nightAuto, '--mat-ink')).toBeUndefined();
  });

  it('aucune autre variable --mat-* que celles du contrat', () => {
    const names = [...stripComments(css).matchAll(/(--mat-[a-z0-9-]+)\s*:/g)].map(m => m[1]);
    expect(new Set(names)).toEqual(new Set([...VARYING, '--mat-ink']));
  });

  it('chaque url() de globals.css est absolue et existe dans public/', () => {
    const urls = [...stripComments(css).matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map(m => m[1]);
    expect(urls.length).toBeGreaterThan(0);
    for (const u of urls) {
      expect(u, u).toMatch(/^\//);
      expect(existsSync(join(process.cwd(), 'public', u)), u).toBe(true);
    }
  });
});
