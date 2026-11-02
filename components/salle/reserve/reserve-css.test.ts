// components/salle/reserve/reserve-css.test.ts
// Garde textuelle des CSS Modules de la Réserve (#191). jsdom n'applique pas le CSS : on lit les fichiers.
// Complète lib/__tests__/idle-budget.test.ts (budget d'idle de components/salle/**) par les règles propres
// à la salle : jetons seuls, aucun thème lu, aucun !important, radial-gradient en %, assets existants.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { stripComments } from '@/lib/__tests__/css-blocks';

const root = process.cwd();
const dir = join(root, 'components', 'salle', 'reserve');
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

describe('CSS Modules de components/salle/reserve', () => {
  it('au moins un module est scanné', () => expect(modules.length).toBeGreaterThan(0));

  describe.each(modules)('%s', file => {
    const source = css(file);

    it('jetons seuls : ni oklch(), hex, rgb(), white, black', () => {
      expect(source).not.toMatch(/oklch\(/);
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source).not.toMatch(/(?<![a-z])rgba?\(/i);
      expect(source).not.toMatch(/\b(white|black)\b(?!-)/);
    });

    it('ne lit ni data-theme ni prefers-color-scheme, et n’utilise aucun !important', () => {
      expect(source).not.toMatch(/data-theme/);
      expect(source).not.toMatch(/prefers-color-scheme/);
      expect(source).not.toMatch(/!important/);
    });

    it('aucun radial-gradient( ne contient cqi (pourcentages de l’élément)', () => {
      for (const m of source.matchAll(/radial-gradient\(/g)) {
        const rest = source.slice(m.index);
        const end = rest.indexOf(');');
        expect(rest.slice(0, end === -1 ? undefined : end)).not.toMatch(/cqi/);
      }
    });

    it('chaque @keyframes n’anime que opacity, translate, rotate, scale', () => {
      for (const { name, body } of keyframes(source)) {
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

    it('un module qui anime ou fait une transition contient un bloc prefers-reduced-motion', () => {
      const animates = keyframes(source).length > 0 || /(^|[;\s])transition\s*:/.test(source);
      if (animates) expect(source).toMatch(/prefers-reduced-motion/);
    });

    it('chaque url(\'/salles/…\') pointe un fichier existant de public/', () => {
      for (const m of source.matchAll(/url\(\s*['"]?(\/salles\/[^'")\s]+)['"]?\s*\)/g)) {
        expect(existsSync(join(root, 'public', m[1])), m[1]).toBe(true);
      }
    });
  });
});

describe('Sleeve.module.css : le bouton d’ouverture est au-dessus de la pochette', () => {
  const sleeve = css('Sleeve.module.css');

  it('.open porte un z-index positif (sinon .pocket, positionné et plus tard dans le DOM, le recouvre et intercepte le clic)', () => {
    const rule = sleeve.match(/\.open\s*\{([^}]*)\}/);
    expect(rule, 'règle .open').not.toBeNull();
    expect(rule![1]).toMatch(/z-index:\s*[1-9]/);
  });

  it('le survol de la pochette passe par le frère .open (sélecteur ~)', () => {
    expect(sleeve).toMatch(/\.open:hover\s*~\s*\.pocket/);
  });
});

// #242 : la carte est `container-type: inline-size`, donc de largeur intrinsèque nulle. Sans `width`, la largeur
// intrinsèque d'une pochette est celle de son texte, et certains moteurs (Chrome 131, pas 149) dimensionnent la chemise
// (`flex: 0 0 auto`) sur cette largeur au lieu du `flex-basis` : chemise plus étroite que sa carte.
describe('Sleeve.module.css : la pochette a une largeur propre (#242)', () => {
  const sleeve = css('Sleeve.module.css');

  it('.sleeve fixe width à 14.375rem, pas seulement flex-basis', () => {
    const rule = sleeve.match(/\.sleeve\s*\{([^}]*)\}/);
    expect(rule, 'règle .sleeve').not.toBeNull();
    expect(rule![1]).toMatch(/(?<![-\w])width:\s*14\.375rem/);
    expect(rule![1]).toMatch(/flex:\s*0 0 auto/);
  });
});

describe('ReserveFilters.module.css : le fondu ne masque pas le dernier onglet en fin de défilement', () => {
  it('sous 48rem, .cats réserve 44 px de fin (la largeur du fondu)', () => {
    const filters = css('ReserveFilters.module.css');
    const phone = filters.match(/@media \(width < 48rem\)\s*\{[\s\S]*?\n\}/);
    expect(phone, 'bloc téléphone').not.toBeNull();
    expect(phone![0]).toMatch(/padding-inline-end:\s*44px/);
  });
});
