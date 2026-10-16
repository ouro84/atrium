import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { contrastRatio, extractColorTokens } from '../contrast';

// Contraste WCAG des jetons de couleur (issue #185). Lit app/globals.css, la
// source de vérité : changer un jeton sans respecter les seuils fait échouer la
// CI. Seuils : 4,5:1 pour le texte (AA), 3:1 pour les éléments non textuels
// (bordure de champ, WCAG 1.4.11).
//
// Réutilisable pour le thème nuit : appeler `describePairs('nuit', tokens, …)`
// avec les jetons nuit (jetons jour + surcharges du thème nuit, extraits par
// `extractColorTokens`) ; les mêmes tableaux de paires s'appliquent.

const TEXT_MIN = 4.5;
const NON_TEXT_MIN = 3;

type Pair = readonly [foreground: string, background: string];

/** Paires texte/fond de l'interface, à vérifier dans chaque thème. */
const THEME_TEXT_PAIRS: readonly Pair[] = [
  ['ink', 'void'],
  ['ink', 'surface'],
  ['ink', 'surface-raised'],
  ['muted', 'void'],
  ['muted', 'surface'],
  ['muted', 'surface-raised'],
  ['primary', 'void'],
  ['primary', 'surface'],
  ['on-primary', 'primary'],
  ['danger', 'void'],
  ['danger', 'surface'],
  ['on-danger', 'danger'],
  ['on-scrim', 'scrim'],
];

/** Éléments non textuels (bordures de champ) : 3:1 sur chaque fond de champ. */
const THEME_NON_TEXT_PAIRS: readonly Pair[] = [
  ['border-input', 'void'],
  ['border-input', 'surface'],
];

/** Jetons identiques dans les deux thèmes : le recto de carte et les types. */
const FIXED_TEXT_PAIRS: readonly Pair[] = [
  ['card-ink', 'card-paper'],
  ['card-muted', 'card-paper'],
  ...['metal', 'earth', 'plant', 'fire', 'water', 'lightning'].map(
    (t): Pair => [`type-${t}-ink`, `type-${t}`],
  ),
];

function tokenValue(tokens: Record<string, string>, name: string): string {
  const value = tokens[name];
  if (!value) throw new Error(`Jeton --color-${name} absent`);
  return value;
}

function describePairs(
  label: string,
  tokens: Record<string, string>,
  textPairs: readonly Pair[],
  nonTextPairs: readonly Pair[] = [],
): void {
  describe(label, () => {
    it.each(textPairs)('texte %s sur %s >= 4,5:1', (fg, bg) => {
      expect(contrastRatio(tokenValue(tokens, fg), tokenValue(tokens, bg))).toBeGreaterThanOrEqual(TEXT_MIN);
    });
    it.each(nonTextPairs)('non-texte %s sur %s >= 3:1', (fg, bg) => {
      expect(contrastRatio(tokenValue(tokens, fg), tokenValue(tokens, bg))).toBeGreaterThanOrEqual(NON_TEXT_MIN);
    });
  });
}

const css = readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8');
const dayTokens = extractColorTokens(css, '@theme static');

describe('design-contrast : garde-fous du calcul', () => {
  it('ink/void donne ~12,9:1 (valeur de référence)', () => {
    const ratio = contrastRatio(tokenValue(dayTokens, 'ink'), tokenValue(dayTokens, 'void'));
    expect(ratio).toBeGreaterThan(12.5);
    expect(ratio).toBeLessThan(13.3);
  });

  it('noir sur blanc donne 21:1', () => {
    expect(contrastRatio('oklch(0 0 0)', 'oklch(1 0 0)')).toBeCloseTo(21, 0);
  });

  it('le jeton --color-gold a quitté la palette', () => {
    expect(dayTokens.gold).toBeUndefined();
  });

  it('chaque type a son jumeau -ink', () => {
    for (const t of ['metal', 'earth', 'plant', 'fire', 'water', 'lightning']) {
      expect(dayTokens[`type-${t}`]).toBeDefined();
      expect(dayTokens[`type-${t}-ink`]).toBeDefined();
    }
  });
});

describePairs('thème jour', dayTokens, THEME_TEXT_PAIRS, THEME_NON_TEXT_PAIRS);
describePairs('jetons fixes (carte, types)', dayTokens, FIXED_TEXT_PAIRS);
