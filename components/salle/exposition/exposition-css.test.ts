// components/salle/exposition/exposition-css.test.ts
// Garde textuelle des CSS Modules de l'Exposition (#190). jsdom n'applique pas le CSS : on lit les
// fichiers. Complète lib/__tests__/idle-budget.test.ts (budget d'idle de components/salle/**) par les
// règles propres à la salle : jetons seuls, aucun thème lu, keyframes littéraux, assets existants.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { stripComments } from '@/lib/__tests__/css-blocks';

const root = process.cwd();
const dir = join(root, 'components', 'salle', 'exposition');
const modules = readdirSync(dir)
  .filter(f => f.endsWith('.module.css'))
  .sort();

const css = (file: string): string => stripComments(readFileSync(join(dir, file), 'utf8'));

/** Blocs `@keyframes nom { … }` d'un CSS (accolades équilibrées). */
function keyframes(source: string): Array<{ name: string; body: string }> {
  const out: Array<{ name: string; body: string }> = [];
  const re = /@keyframes\s+(\S+)\s*\{/g;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    let depth = 1;
    let i = re.lastIndex;
    for (; i < source.length && depth > 0; i++) {
      if (source[i] === '{') depth++;
      else if (source[i] === '}') depth--;
    }
    out.push({ name: m[1], body: source.slice(re.lastIndex, i - 1) });
  }
  return out;
}

describe('CSS Modules de components/salle/exposition', () => {
  it('au moins un module est scanné', () => expect(modules.length).toBeGreaterThan(0));

  describe.each(modules)('%s', file => {
    const source = css(file);

    it('jetons seuls : ni oklch(), hex, rgb(), white, black, saturate()', () => {
      expect(source).not.toMatch(/oklch\(/);
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source).not.toMatch(/(?<![a-z])rgba?\(/i);
      expect(source).not.toMatch(/\b(white|black)\b(?!-)/);
      expect(source).not.toMatch(/saturate\(/);
    });

    it('ne lit ni data-theme ni prefers-color-scheme', () => {
      expect(source).not.toMatch(/data-theme/);
      expect(source).not.toMatch(/prefers-color-scheme/);
    });

    it('chaque @keyframes n’anime que opacity, translate, rotate, scale, sans var()', () => {
      for (const { name, body } of keyframes(source)) {
        expect(body, `@keyframes ${name}`).not.toMatch(/var\(/);
        const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map(m => m[1]);
        for (const prop of props) {
          expect(['opacity', 'translate', 'rotate', 'scale', 'animation-timing-function'], `@keyframes ${name} anime ${prop}`).toContain(prop);
        }
      }
    });

    it('une règle qui porte une animation ne porte ni filter, ni backdrop-filter, ni mix-blend-mode', () => {
      for (const m of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const body = m[2];
        if (!/(^|[;\s])animation(-name)?\s*:\s*(?!none)/.test(body)) continue;
        expect(body, m[1].trim()).not.toMatch(/(^|[;\s])(filter|backdrop-filter|-webkit-backdrop-filter|mix-blend-mode)\s*:/);
      }
    });

    it('un module qui anime contient un bloc prefers-reduced-motion', () => {
      if (keyframes(source).length > 0) expect(source).toMatch(/prefers-reduced-motion/);
    });

    it('chaque url(\'/salles/…\') pointe un fichier existant de public/', () => {
      for (const m of source.matchAll(/url\(\s*['"]?(\/salles\/[^'")\s]+)['"]?\s*\)/g)) {
        expect(existsSync(join(root, 'public', m[1])), m[1]).toBe(true);
      }
    });
  });
});

describe('Hang.module.css : colonnes pilotées par le conteneur (règle des 220 px)', () => {
  const hang = css('Hang.module.css');

  it('le conteneur est inline-size', () => expect(hang).toMatch(/container-type:\s*inline-size/));

  it.each(['600px', '904px', '1448px'])('seuil de conteneur %s', threshold =>
    expect(hang).toMatch(new RegExp(`@container\\s*\\(min-width:\\s*${threshold}\\)`)));

  it('aucun column-count ni grid-template-columns (un grid fixe à 5 colonnes casserait la règle)', () => {
    expect(hang).not.toMatch(/column-count/);
    expect(hang).not.toMatch(/grid-template-columns/);
  });

  it('le carrousel est un scroll-snap sous 768 px', () => {
    expect(hang).toMatch(/scroll-snap-type:\s*x mandatory/);
    expect(hang).toMatch(/scroll-snap-align:\s*center/);
  });
});

// Recette #155 : un CSS Module (hors @layer) bat une utilité Tailwind (`md:hidden`, dans @layer utilities) : le repère
// du carrousel mobile restait affiché sur bureau. Le masquage vit donc dans le module, sous la media query de md.
describe('CarouselNav : masqué dès 768 px', () => {
  const nav = css('CarouselNav.module.css');

  it('la media query de md masque .nav', () => {
    expect(nav).toMatch(/@media\s*\(min-width:\s*48rem\)\s*\{\s*\.nav\s*\{\s*display:\s*none;?\s*\}\s*\}/);
  });

  it('le composant ne s’appuie plus sur md:hidden', () => {
    const tsx = readFileSync(join(dir, 'CarouselNav.tsx'), 'utf8');
    expect(tsx).not.toMatch(/md:hidden/);
  });
});
