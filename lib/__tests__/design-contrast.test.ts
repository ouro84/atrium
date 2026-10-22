import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  compositeOver,
  contrastRatio,
  contrastRatioRgb,
  extractColorTokens,
  mixOklch,
  srgb,
  type Rgb,
} from '../contrast';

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
  // Gravure (issue #186) : jeton conservé, plus utilisé (le carnet du Profil, #196 PR 5, n'a plus de filet gravé).
  ['engrave', 'void'],
];

/** Éléments non textuels (bordures de champ) : 3:1 sur chaque fond de champ. */
const THEME_NON_TEXT_PAIRS: readonly Pair[] = [
  ['border-input', 'void'],
  ['border-input', 'surface'],
  // Profil (#196, PR 5) : champs et interrupteurs posés sur le papier des six feuillets.
  ...['mat-sheet-1', 'mat-sheet-2', 'mat-sheet-3', 'mat-sheet-4'].map((bg): Pair => ['border-input', bg]),
];

/** Jetons identiques dans les deux thèmes : le recto de carte et les types. */
const FIXED_TEXT_PAIRS: readonly Pair[] = [
  ['card-ink', 'card-paper'],
  ['card-muted', 'card-paper'],
  // Matières des cartes (issue #153) : texte posé sur le pire fond de chaque matière.
  ['card-ink', 'card-stone-lo'],
  ['card-muted', 'card-stone-lo'],
  // Dos de carte (#153, PR c, #215) : planchers sur le fond opaque de chaque matière ; le texte
  // réel est posé sur une tablette translucide, vérifié en valeurs composées en fin de fichier.
  ['card-ink', 'card-stone-hi'],
  ['card-muted', 'card-stone-hi'],
  // Dos par rareté : UR (cartouche clair `steel-hi`), LR (textes clairs sur le côté clair de la laque).
  ['card-steel-ink', 'card-steel-hi'],
  ['card-steel-muted', 'card-steel-hi'],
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

/** Jetons de matière des salles (Cabinet des feuilles, #190-#197, PR 0a) : le contrat exact. */
const MAT_TOKENS = ['board', 'board-core-lit', 'board-core-shade', 'board-backing', 'board-ur', 'board-ur-fillet',
  'board-lr', 'board-lr-core', 'board-off', 'board-ur-off', 'board-lr-off', 'cimaise', 'cimaise-line', 'rail',
  'wall-edge', 'wall-floor', 'ambient', 'shadow-spot', 'shadow-sky', 'folder', 'folder-edge', 'tissue',
  'tissue-fold', 'tissue-edge', 'sheet-1', 'sheet-2', 'sheet-3', 'sheet-4', 'plate', 'plate-2', 'plate-ink',
  'plate-muted', 'plate-rule', 'rake', 'cover', 'cover-ink', 'stamp', 'stamp-ht', 'rule', 'rule-strong',
  'shadow', 'shadow-deep'].map(n => `mat-${n}`);
/** Matières sans surcharge nuit : même valeur dans les deux thèmes. */
const MAT_FIXED = ['plate-ink', 'plate-muted', 'plate-rule', 'rake', 'cover-ink', 'stamp-ht'].map(n => `mat-${n}`);

/** Texte posé sur une matière des salles (#190-#197) : planchers opaques, jour et nuit. */
const MATERIAL_TEXT_PAIRS: readonly Pair[] = [
  ...['mat-board', 'mat-board-ur', 'mat-folder', 'mat-sheet-1', 'mat-sheet-2', 'mat-sheet-3', 'mat-sheet-4']
    .flatMap((bg): Pair[] => [['ink', bg], ['muted', bg]]),
  ['primary', 'mat-board'], ['primary', 'mat-folder'],
  // Réserve (#191) : onglets de catégorie non choisis, sur le bord de chemise.
  ['ink', 'mat-folder-edge'],
  // Profil (#196, PR 5) : liens, boutons discrets et messages posés directement sur le papier du feuillet.
  ...['mat-sheet-1', 'mat-sheet-2', 'mat-sheet-3', 'mat-sheet-4']
    .flatMap((bg): Pair[] => [['primary', bg], ['danger', bg]]),
  ['mat-plate-ink', 'mat-plate'], ['mat-plate-ink', 'mat-plate-2'],
  ['mat-plate-muted', 'mat-plate'], ['mat-plate-muted', 'mat-plate-2'],
  ['mat-cover-ink', 'mat-cover'],
];

/**
 * Tampons (#193, #197) : imprimés à leur opacité réelle sous le masque --mat-ink, donc testés
 * COMPOSÉS sur leur fond (décision du propriétaire 2026-10-21), jamais à pleine opacité.
 *
 * STAMP_ALPHA, mesuré sur le prototype (d/boucle-11/salles.css:767-776, pantheon.html:22-23) : les
 * règles `.stamp` et `.seal` ne posent aucune `opacity` (facteur 1) ; leur masque empile `--mat-ink`
 * sur une couche pleine à 0,7 (`linear-gradient(rgb(0 0 0 / 0.7) …)`, composition `add`), donc la
 * couverture vaut 0,7 + 0,3 × alpha(ink.webp). Alpha de `ink.webp` (`sharp().stats()`) : moyenne
 * 233,94 / 255 = 0,917, minimum 86 / 255 = 0,337 → couverture moyenne 0,975, minimale 0,80.
 * La valeur testée est le plancher garanti par la couche pleine, 0,7 : elle reste sous la couverture
 * minimale réelle (le test n'est jamais plus indulgent que l'écran) et ne dépend pas d'`ink.webp`.
 */
const STAMP_ALPHA = 0.7;
const STAMP_COMPOSED_PAIRS: readonly Pair[] = [
  ...['mat-board', 'mat-folder', 'mat-sheet-1', 'mat-sheet-2', 'mat-sheet-3', 'mat-sheet-4']
    .map((bg): Pair => ['mat-stamp', bg]),
  ['mat-stamp-ht', 'mat-plate'], ['mat-stamp-ht', 'mat-plate-2'],
  ['mat-stamp', 'surface'], // tampon du billet de l'Entrée (PR 4), posé sur le papier `surface`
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

function describeComposedPairs(title: string, tokens: Record<string, string>, pairs: readonly Pair[]): void {
  describe(title, () => {
    it.each(pairs)('%s composé à STAMP_ALPHA sur %s >= 4,5:1', (fg, bg) => {
      const back = srgb(tokenValue(tokens, bg));
      const ink = compositeOver(srgb(tokenValue(tokens, fg)), STAMP_ALPHA, back);
      expect(contrastRatioRgb(ink, back)).toBeGreaterThanOrEqual(TEXT_MIN);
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

  it('le jeton --color-card-back-accent a quitté la palette', () => {
    expect(dayTokens['card-back-accent']).toBeUndefined();
  });

  it('compositeOver : alpha 1 = dessus, 0 = dessous, 0,5 de blanc sur noir = gris 0,5', () => {
    const white: Rgb = [1, 1, 1];
    const black: Rgb = [0, 0, 0];
    [0, 1, 2].forEach(i => {
      expect(compositeOver(white, 1, black)[i]).toBeCloseTo(1, 10);
      expect(compositeOver(white, 0, black)[i]).toBeCloseTo(0, 10);
      expect(compositeOver(white, 0.5, black)[i]).toBeCloseTo(0.5, 10);
    });
  });

  it('mixOklch : poids 1 = premier jeton, 0 = second ; teinte par l’arc le plus court', () => {
    const a = 'oklch(0.5 0.1 350)';
    const b = 'oklch(0.5 0.1 10)';
    [0, 1, 2].forEach(i => {
      expect(mixOklch(a, b, 1)[i]).toBeCloseTo(srgb(a)[i], 10);
      expect(mixOklch(a, b, 0)[i]).toBeCloseTo(srgb(b)[i], 10);
      expect(mixOklch(a, b, 0.5)[i]).toBeCloseTo(srgb('oklch(0.5 0.1 0)')[i], 6);
    });
  });

  it('contrastRatioRgb : noir sur blanc = 21', () => {
    expect(contrastRatioRgb([0, 0, 0], [1, 1, 1])).toBeCloseTo(21, 10);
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
describePairs('matières des salles, jour', dayTokens, MATERIAL_TEXT_PAIRS);
describeComposedPairs('tampons composés, jour', dayTokens, STAMP_COMPOSED_PAIRS);

describe('matières des salles : contrat des jetons (PR 0a)', () => {
  it('jetons de matière : exactement ceux du contrat', () => {
    expect(Object.keys(dayTokens).filter(k => k.startsWith('mat-')).sort()).toEqual([...MAT_TOKENS].sort());
  });
});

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

  it('ne surcharge jamais scrim, type-*, card-*, reveal-* ni gold (fixes dans les deux thèmes)', () => {
    for (const name of Object.keys(nightOverrides)) {
      expect(name).not.toMatch(/^(scrim|on-scrim|type-|card-|reveal-|gold)/);
    }
  });

  it('chaque surcharge nuit remplace un jeton jour existant', () => {
    for (const name of Object.keys(nightOverrides)) {
      expect(dayTokens[name], `--color-${name}`).toBeDefined();
    }
  });
});

describePairs('thème nuit', nightTokens, THEME_TEXT_PAIRS, THEME_NON_TEXT_PAIRS);
describePairs('matières des salles, nuit', nightTokens, MATERIAL_TEXT_PAIRS);
describeComposedPairs('tampons composés, nuit', nightTokens, STAMP_COMPOSED_PAIRS);

describe('matières des salles : surcharges nuit (PR 0a)', () => {
  it('matières : surchargées en nuit sauf les six fixes', () => {
    expect(Object.keys(nightOverrides).filter(k => k.startsWith('mat-')).sort())
      .toEqual(MAT_TOKENS.filter(n => !MAT_FIXED.includes(n)).sort());
  });
});

// ── Dos de carte : texte composé comme CardBack.module.css (#215, PR c) ─────────
// Chaque fond = couche translucide de la tablette ou du fond de niche posée sur le pire fond opaque de la
// matière (le plus sombre pour un texte sombre, le plus clair pour la LR) ; textures ignorées. Les ratios
// calculés à la rédaction sont en commentaire (entre parenthèses : pire pixel mesuré sur le prototype).
describe('dos de carte : texte composé comme CardBack.module.css (#215)', () => {
  const t = (name: string): string => tokenValue(dayTokens, name);
  const color = (name: string): Rgb => srgb(t(name));
  /** `color-mix(in oklch, top alpha%, transparent)` posé sur `bottom`. */
  const over = (top: string, alpha: number, bottom: string): Rgb => compositeOver(color(top), alpha, color(bottom));

  const stoneTablet = over('card-stone-hi', 0.72, 'card-stone-lo');
  const stoneWall = over('card-ink', 0.05, 'card-stone-lo');
  const steelTablet = over('card-steel-hi', 0.62, 'card-steel-lo');
  const steelWall = over('card-steel-ink', 0.06, 'card-steel-lo');
  const silverTablet = over('card-steel-hi', 0.92, 'card-silver-lo');
  const silverWall = over('card-silver-hi', 0.3, 'card-silver-lo');
  const lacquerTablet = over('card-lacquer-lo', 0.45, 'card-lacquer-hi');
  const lacquerWall = over('scrim', 0.3, 'card-lacquer-hi');

  const cases: ReadonlyArray<readonly [label: string, fg: Rgb, bg: Rgb, min: number]> = [
    ['SR lore', color('card-ink'), stoneTablet, TEXT_MIN], // 12,19 (11,08)
    ['SR libellé et lore verrouillé', color('card-muted'), stoneTablet, TEXT_MIN], // 5,93 (5,36)
    ['SR mot ATRIUM', mixOklch(t('card-ink'), t('card-stone-lo'), 0.88), stoneWall, TEXT_MIN], // 7,31 (5,50)
    ['SR logo (non-texte)', mixOklch(t('card-ink'), t('card-stone-lo'), 0.74), stoneWall, NON_TEXT_MIN], // 5,21
    ['SSR lore', color('card-steel-ink'), steelTablet, TEXT_MIN], // 10,51 (9,17)
    ['SSR libellé', color('card-steel-muted'), steelTablet, TEXT_MIN], // 7,48 (6,77)
    ['SSR mot', color('card-steel-ink'), steelWall, TEXT_MIN], // 6,92 (5,34)
    ['SSR logo (non-texte)', mixOklch(t('card-steel-ink'), t('card-steel-lo'), 0.86), steelWall, NON_TEXT_MIN], // 5,84
    ['UR lore', color('card-steel-ink'), silverTablet, TEXT_MIN], // 11,65 (11,69)
    ['UR libellé', color('card-steel-muted'), silverTablet, TEXT_MIN], // 8,30 (8,31)
    ['UR mot', color('card-steel-ink'), silverWall, TEXT_MIN], // 6,64 (5,28)
    ['LR lore', color('card-full-ink'), lacquerTablet, TEXT_MIN], // 15,57 (18,08)
    ['LR libellé', color('card-full-muted'), lacquerTablet, TEXT_MIN], // 11,09 (12,87)
    ['LR mot', color('card-gold-hi'), lacquerWall, TEXT_MIN], // 13,70 (16,77)
  ];

  it.each(cases)('%s', (_label, fg, bg, min) => {
    expect(contrastRatioRgb(fg, bg)).toBeGreaterThanOrEqual(min);
  });
});

// ── Cabinet du graveur : reveal de l'Atelier (#194, PR b) ───────────────────────
// Jetons `reveal-*` fixes (la scène est toujours dans l'ombre, comme `scrim`), jamais surchargés en
// nuit. Texte d'état et date = `on-scrim` translucide posé sur l'enduit (`reveal-wall`) ; cartel =
// encre claire de la matière sur ce même mur. Le mur est un PLANCHER opaque (textures ignorées).
describe('cabinet du graveur : jetons reveal-* et texte sur le mur (#194)', () => {
  const REVEAL_TOKENS = [
    'guide', 'status', 'date', 'crop', 'wall', 'plaster-hi', 'plaster-lo', 'vignette',
    'room-core', 'room-veil', 'room-edge', 'feston', 'shadow', 'shade', 'sweep',
    'ground', 'copper', 'scribe', 'lamp', 'ink-stone',
  ] as const;

  const t = (name: string): string => tokenValue(dayTokens, name);
  const color = (name: string): Rgb => srgb(t(name));
  // reveal-wall = color-mix(in oklch, scrim 86%, card-gold-lo)
  const wall = mixOklch(t('scrim'), t('card-gold-lo'), 0.86);
  const overWall = (top: string, alpha: number): Rgb => compositeOver(color(top), alpha, wall);

  it.each(REVEAL_TOKENS)('jeton --color-reveal-%s déclaré', name => {
    expect(dayTokens[`reveal-${name}`], `--color-reveal-${name}`).toBeDefined();
  });

  const cases: ReadonlyArray<readonly [label: string, fg: Rgb, min: number]> = [
    ['texte d’état (on-scrim 88 %)', overWall('on-scrim', 0.88), TEXT_MIN],
    ['date (on-scrim 66 %)', overWall('on-scrim', 0.66), TEXT_MIN],
    ['cartel SR (card-stone-hi)', color('card-stone-hi'), TEXT_MIN],
    ['cartel SSR (card-steel-hi)', color('card-steel-hi'), TEXT_MIN],
    ['cartel UR (card-silver-hi)', color('card-silver-hi'), TEXT_MIN],
    ['cartel LR (card-gold-hi)', color('card-gold-hi'), TEXT_MIN],
  ];

  it.each(cases)('%s sur reveal-wall', (_label, fg, min) => {
    expect(contrastRatioRgb(fg, wall)).toBeGreaterThanOrEqual(min);
  });
});

// Mur des salles (salles 0b, components/salle/Wall.module.css) : le texte des salles (ink, muted)
// est posé sur le mur, que la vignette (`mat-wall-edge`, pleine au bord de l'ellipse) et le sol
// (`mat-wall-floor`, plein en bas d'écran) assombrissent. Pire cas : coin bas, les deux couches à
// leur alpha plein, composées sur `void` (le sol d'abord, la vignette par-dessus : ordre de la pile
// `background` de `.wall::after`). Grain et verrière ignorés (plancher de calcul).
describe('mur des salles : texte sur le mur assombri (salles 0b)', () => {
  /** Alpha d'un jeton `oklch(… / a)` ; 1 sans alpha. */
  const alphaOf = (value: string): number => {
    const m = /\/\s*([\d.]+)\s*\)/.exec(value);
    return m ? Number(m[1]) : 1;
  };
  const darkenedWall = (tokens: Record<string, string>): Rgb => {
    const floor = tokenValue(tokens, 'mat-wall-floor');
    const edge = tokenValue(tokens, 'mat-wall-edge');
    const ground = compositeOver(srgb(floor), alphaOf(floor), srgb(tokenValue(tokens, 'void')));
    return compositeOver(srgb(edge), alphaOf(edge), ground);
  };
  it.each([
    ['jour', 'ink', dayTokens],
    ['jour', 'muted', dayTokens],
    ['nuit', 'ink', nightTokens],
    ['nuit', 'muted', nightTokens],
  ] as const)('%s : %s sur le mur assombri >= 4,5:1', (_theme, fg, tokens) => {
    expect(contrastRatioRgb(srgb(tokenValue(tokens, fg)), darkenedWall(tokens))).toBeGreaterThanOrEqual(TEXT_MIN);
  });
});

// ── Écritoire de l'établi (#194, PR c) ──────────────────────────────────────────
// Le bon de l'Atelier est un écritoire sombre du cabinet : fonds opaques = `scrim` mêlé à l'or
// sombre de la LR (`card-gold-lo`), fixes jour et nuit (jamais surchargés). Le filet
// (`reveal-desk-rule`) est translucide et non porteur de texte : pas de paire, seulement la
// déclaration. Les fonds sont calculés ici comme `color-mix` opaques ; le dégradé de la feuille
// va de `desk` (haut) par `desk-mid` à `desk-dim` (bas), les trois fonds sont donc contrôlés.
describe('écritoire de l’établi : jetons reveal-desk-* / reveal-mark-* (#194)', () => {
  const DESK_TOKENS = [
    'desk', 'desk-2', 'desk-mid', 'desk-dim', 'desk-field', 'desk-rule', 'desk-muted', 'mark', 'mark-hi',
    'press', 'on-press',
  ] as const;

  const t = (name: string): string => tokenValue(dayTokens, name);
  const color = (name: string): Rgb => srgb(t(name));
  const deskMix = (scrimWeight: number): Rgb => mixOklch(t('scrim'), t('card-gold-lo'), scrimWeight);
  const desk = deskMix(0.74);
  const desk2 = deskMix(0.64); // survol : le fond le plus clair, donc le pire cas du texte clair
  const deskMid = deskMix(0.79); // milieu du dégradé de la feuille (`--e-paper-mid` du prototype)
  const deskDim = deskMix(0.85);
  const deskField = deskMix(0.88);
  // reveal-desk-muted = color-mix(in oklch, on-scrim 74%, card-gold-lo)
  const deskMuted = mixOklch(t('on-scrim'), t('card-gold-lo'), 0.74);

  it.each(DESK_TOKENS)('jeton --color-reveal-%s déclaré', name => {
    expect(dayTokens[`reveal-${name}`], `--color-reveal-${name}`).toBeDefined();
  });

  const cases: ReadonlyArray<readonly [label: string, fg: Rgb, bg: Rgb, min: number]> = [
    ['texte (on-scrim) sur desk', color('on-scrim'), desk, TEXT_MIN],
    ['texte (on-scrim) sur desk-2 (survol)', color('on-scrim'), desk2, TEXT_MIN],
    ['texte (on-scrim) sur desk-mid', color('on-scrim'), deskMid, TEXT_MIN],
    ['texte (on-scrim) sur desk-dim', color('on-scrim'), deskDim, TEXT_MIN],
    ['texte (on-scrim) sur desk-field', color('on-scrim'), deskField, TEXT_MIN],
    ['texte secondaire (desk-muted) sur desk', deskMuted, desk, TEXT_MIN],
    ['texte secondaire (desk-muted) sur desk-2 (survol)', deskMuted, desk2, TEXT_MIN],
    ['texte secondaire (desk-muted) sur desk-mid', deskMuted, deskMid, TEXT_MIN],
    ['texte secondaire (desk-muted) sur desk-field', deskMuted, deskField, TEXT_MIN],
    ['marque et erreur (mark-hi) sur desk', color('card-gold-hi'), desk, TEXT_MIN],
    ['marque et erreur (mark-hi) sur desk-2 (survol)', color('card-gold-hi'), desk2, TEXT_MIN],
    ['marque et erreur (mark-hi) sur desk-field', color('card-gold-hi'), deskField, TEXT_MIN],
    ['losange (mark, non-texte) sur desk', color('card-gold'), desk, NON_TEXT_MIN],
    ['losange (mark, non-texte) sur desk-2 (survol)', color('card-gold'), desk2, NON_TEXT_MIN],
    // Bouton « Graver la carte » : aplat fixe (= primary de jour) et le haut éclairci de son dégradé.
    ['texte du bouton (on-press) sur press', color('reveal-on-press'), color('reveal-press'), TEXT_MIN],
    [
      'texte du bouton (on-press) sur le haut du dégradé (press 90 % + oculus)',
      color('reveal-on-press'),
      mixOklch(t('reveal-press'), t('card-oculus'), 0.9),
      TEXT_MIN,
    ],
    ['anneau de focus (mark-hi) sur desk-dim', color('card-gold-hi'), deskDim, NON_TEXT_MIN],
  ];

  it('press et on-press reprennent les valeurs de JOUR de primary et on-primary (fixes jour et nuit)', () => {
    expect(dayTokens['reveal-press']).toBe(dayTokens['primary']);
    expect(dayTokens['reveal-on-press']).toBe(dayTokens['on-primary']);
  });

  it.each(cases)('%s', (_label, fg, bg, min) => {
    expect(contrastRatioRgb(fg, bg)).toBeGreaterThanOrEqual(min);
  });

  it('mark et mark-hi restent des alias de l’or de la LR, pas des copies littérales', () => {
    expect(dayTokens['reveal-mark']).toMatch(/card-gold\)/);
    expect(dayTokens['reveal-mark-hi']).toMatch(/card-gold-hi\)/);
  });
});

// ── Fiche de conservation : visionneuse et plein écran (#195) ──────────────────────
// Voile OPAQUE `scrim` (fixe jour et nuit, comme `on-scrim`). La date sous la photo, le compteur de
// légende et le texte d'une flèche indisponible (« Précédente » sur la première photo) sont en
// `color-mix(in oklch, on-scrim 80%, scrim)` (PhotoViewer.module.css) : la paire est composée ici,
// dans les deux thèmes (les deux jetons ne sont jamais surchargés en nuit).
describe('visionneuse du journal : texte atténué sur le voile opaque (#195)', () => {
  it.each([
    ['jour', dayTokens],
    ['nuit', nightTokens],
  ] as const)('on-scrim mêlé à 80 % au scrim, sur scrim (%s) ≥ 4,5:1', (_label, tokens) => {
    const scrim = srgb(tokenValue(tokens, 'scrim'));
    const muted = mixOklch(tokenValue(tokens, 'on-scrim'), tokenValue(tokens, 'scrim'), 0.8);
    expect(contrastRatioRgb(muted, scrim)).toBeGreaterThanOrEqual(TEXT_MIN);
  });
});
