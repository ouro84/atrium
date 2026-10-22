// components/salle/pantheon/pantheon-css.test.ts
// Garde textuelle des CSS Modules du Panthéon (#193). jsdom n'applique pas le CSS : on lit les
// fichiers. Complète lib/__tests__/idle-budget.test.ts (budget d'idle de components/salle/**) par les
// règles propres à la salle : jetons seuls, aucune animation dans la planche, cachet lisible.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { stripComments } from '@/lib/__tests__/css-blocks';

const dir = join(process.cwd(), 'components', 'salle', 'pantheon');
const modules = readdirSync(dir)
  .filter(f => f.endsWith('.module.css'))
  .sort();
const css = (file: string): string => stripComments(readFileSync(join(dir, file), 'utf8'));
const norm = (t: string) => t.replace(/\s+/g, ' ').trim();

/** Corps des règles dont le sélecteur est exactement `selector`. */
function bodiesOf(source: string, selector: string): string[] {
  const out: string[] = [];
  for (const m of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].split(',').map(norm).includes(selector)) out.push(m[2]);
  }
  return out;
}

describe('CSS Modules de components/salle/pantheon', () => {
  it('au moins un module est scanné', () => expect(modules.length).toBeGreaterThan(0));

  describe.each(modules)('%s', file => {
    const source = css(file);

    it('jetons seuls : ni oklch(), hex, rgb(), white, black', () => {
      expect(source).not.toMatch(/oklch\(/);
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source).not.toMatch(/(?<![a-z])rgba?\(/i);
      expect(source).not.toMatch(/\b(white|black)\b(?!-)/);
    });

    it('ne lit ni data-theme ni prefers-color-scheme', () => {
      expect(source).not.toMatch(/data-theme/);
      expect(source).not.toMatch(/prefers-color-scheme/);
    });

    it('aucune animation, aucun filter, aucun mix-blend-mode (la planche est statique)', () => {
      expect(source).not.toMatch(/animation/);
      expect(source).not.toMatch(/@keyframes/);
      expect(source).not.toMatch(/(?<![-\w])(backdrop-)?filter\s*:/);
      expect(source).not.toMatch(/mix-blend-mode/);
    });

    it('dégradés radiaux en %, jamais en cqi ; aucune visée par translate/scale: var()', () => {
      for (const m of source.matchAll(/radial-gradient\([^;]*/g)) expect(m[0]).not.toMatch(/cqi/);
      expect(source).not.toMatch(/(?<![-\w])(translate|scale)\s*:\s*[^;]*var\(/);
    });
  });

  describe('Cachet.module.css : l’encre reste lisible (design-contrast compose le tampon à 0,7)', () => {
    const source = css('Cachet.module.css');
    const cachet = norm(bodiesOf(source, '.cachet').join(' '));

    it('aucune opacity sur le tampon : elle se composerait avec le masque sous le seuil', () => {
      expect(source).not.toMatch(/(?<![-\w])opacity\s*:/);
    });

    it('la couche pleine du masque couvre au moins 70 %, jamais moins', () => {
      const solids = [...cachet.matchAll(/color-mix\(in oklch, currentcolor (\d+)%, transparent\)/g)].map(m => Number(m[1]));
      expect(solids.length).toBeGreaterThan(0);
      for (const pct of solids) expect(pct).toBeGreaterThanOrEqual(70);
    });

    it('masque d’encre --mat-ink, en version préfixée et standard', () => {
      expect(cachet).toMatch(/-webkit-mask:/);
      expect(cachet).toMatch(/(?<![-\w])mask:/);
      expect(cachet).toContain('var(--mat-ink)');
    });

    it('encre = jeton stamp (jour) ou stamp-ht (hors-texte)', () => {
      expect(cachet).toContain('var(--color-mat-stamp)');
      expect(norm(bodiesOf(source, '.ht').join(' '))).toContain('var(--color-mat-stamp-ht)');
    });
  });
});
