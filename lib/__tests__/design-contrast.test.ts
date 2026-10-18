import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { contrastRatio, extractColorTokens } from '../contrast';

// Contraste WCAG des jetons de couleur (issue #185). Lit app/globals.css, la
// source de vérité : changer un jeton sans respecter les seuils fait échouer la
// CI. Seuils : 4,5:1 pour le texte (AA), 3:1 pour les éléments non textuels
// (bordure de champ, WCAG 1.4.11).
//
// Les mêmes tableaux de paires servent aux deux thèmes : le thème nuit réutilise
// `describePairs` avec les jetons jour fusionnés aux surcharges nuit (en bas).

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
  // Frise des salles (issue #186) : texte gravé sur la plaque de pierre.
  ['engrave', 'stone-hi'],
  ['engrave', 'stone-mid'],
  // Texte posé directement sur le fond d'atrium. Le parseur ignore l'alpha : la
  // paire mesure la couleur OPAQUE du voile, un PLANCHER seulement. La lisibilité
  // réelle (image + voile à environ 60 %, notamment « Ton exposition est vide. »
  // en `muted`) se contrôle sur capture, en preview.
  ['ink', 'veil'],
  ['muted', 'veil'],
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
  // Matières des cartes (issue #153) : texte posé sur le pire fond de chaque matière.
  ['card-ink', 'card-stone-lo'],
  ['card-muted', 'card-stone-lo'],
  // Dos de carte (#153, PR c) : filet pourpre, logo, texte et libellés sur la pierre claire.
  ['card-back-accent', 'card-stone-hi'],
  ['card-ink', 'card-stone-hi'],
  ['card-muted', 'card-stone-hi'],
  // Dos par rareté (#153, PR c) : UR (cartouche clair `steel-hi`, mot ATRIUM en
  // `lacquer-lo` sur le pire fond d'argent), LR (textes clairs sur le côté clair de la laque).
  // Le mot ATRIUM du SSR est en `steel-ink` : paire déjà couverte sur `steel-lo` ; le pourpre
  // n'y sert qu'au filet et au logo (éléments graphiques, pas du texte).
  ['card-steel-ink', 'card-steel-hi'],
  ['card-steel-muted', 'card-steel-hi'],
  ['card-lacquer-lo', 'card-silver-lo'],
  ['card-full-ink', 'card-lacquer-hi'],
  ['card-full-muted', 'card-lacquer-hi'],
  ['card-gold-hi', 'card-lacquer-hi'],
  ['card-steel-ink', 'card-steel-lo'],
  ['card-steel-muted', 'card-steel-lo'],
  ['card-full-ink', 'card-plaque'],
  ['card-full-muted', 'card-plaque'],
  // Famille de niches (#215) : pied full art posé dans la niche quand la plaque s'efface ; titre et
  // origine UR gravés en encre d'acier sur le haut du mur d'argent (pas sur `silver-lo` : 4,47:1,
  // le texte n'y est jamais posé).
  ['card-full-ink', 'card-niche'],
  ['card-full-muted', 'card-niche'],
  ['card-steel-ink', 'card-silver-hi'],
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

  it('famille de niches (#215) : jetons oculus et niche présents', () => {
    expect(dayTokens['card-oculus']).toBe('oklch(0.92 0.1 83)');
    expect(dayTokens['card-niche']).toBe('oklch(0.12 0.012 55)');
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

// ── Thème nuit (issue #185, PR D) ───────────────────────────────────────────
// Deux blocs identiques dans globals.css : `:root[data-theme="dark"]` (choix
// explicite) et la media query `prefers-color-scheme: dark` (Auto). Ouvreurs avec
// l'accolade pour ne pas tomber sur la mention en commentaire.
const NIGHT_EXPLICIT_OPENER = ':root[data-theme="dark"] {';
const NIGHT_AUTO_OPENER = '@media (prefers-color-scheme: dark) {';

const nightOverrides = extractColorTokens(css, NIGHT_EXPLICIT_OPENER);
const nightAutoOverrides = extractColorTokens(css, NIGHT_AUTO_OPENER);
// Jetons nuit = jetons jour + surcharges (le reste, dont types/scrim/card, est hérité).
const nightTokens = { ...dayTokens, ...nightOverrides };

describe('thème nuit : structure', () => {
  it('le bloc Auto (media query) est identique au bloc explicite', () => {
    expect(nightAutoOverrides).toEqual(nightOverrides);
  });

  it('les deux blocs déclarent aussi color-scheme: dark', () => {
    const explicit = css.slice(css.indexOf(NIGHT_EXPLICIT_OPENER));
    const auto = css.slice(css.indexOf(NIGHT_AUTO_OPENER));
    expect(explicit.slice(0, explicit.indexOf('}'))).toContain('color-scheme: dark;');
    expect(auto.slice(0, auto.indexOf('}'))).toContain('color-scheme: dark;');
  });

  it('la media query Auto exclut le jour explicite', () => {
    expect(css).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{/);
  });

  it('ne surcharge jamais scrim, type-*, card-* ni gold (fixes dans les deux thèmes)', () => {
    for (const name of Object.keys(nightOverrides)) {
      expect(name).not.toMatch(/^(scrim|on-scrim|type-|card-|gold)/);
    }
  });

  it('chaque surcharge nuit remplace un jeton jour existant', () => {
    for (const name of Object.keys(nightOverrides)) {
      expect(dayTokens[name], `--color-${name}`).toBeDefined();
    }
  });
});

describePairs('thème nuit', nightTokens, THEME_TEXT_PAIRS, THEME_NON_TEXT_PAIRS);
