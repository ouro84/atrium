// Contraste WCAG des jetons de couleur (issue #185). Module PUR : conversion
// OKLCH -> sRGB et ratio de contraste, utilisés par le test de contraste du
// design system (lib/__tests__/design-contrast.test.ts) pour garantir en CI
// que les paires texte/fond restent lisibles quand une valeur de jeton change.

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

export type Rgb = readonly [number, number, number];

/** Analyse `oklch(L C H)` (L en 0..1 ou en %, H en degrés). Lève sinon. */
export function parseOklch(value: string): Oklch {
  const m = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*[\d.]+%?\s*)?\)$/.exec(value.trim());
  if (!m) throw new Error(`Valeur oklch() non analysable : ${value}`);
  const l = Number(m[1]) / (m[2] === '%' ? 100 : 1);
  return { l, c: Number(m[3]), h: Number(m[4]) };
}

function toSrgbChannel(linear: number): number {
  const v = Math.min(1, Math.max(0, linear));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

/** OKLCH -> sRGB (0..1 par canal), hors-gamut ramené par écrêtage. */
export function oklchToSrgb({ l, c, h }: Oklch): Rgb {
  const hr = (h * Math.PI) / 180;
  const a = c * Math.cos(hr);
  const b = c * Math.sin(hr);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;

  const L = l_ ** 3;
  const M = m_ ** 3;
  const S = s_ ** 3;

  const r = 4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S;
  const g = -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S;
  const bl = -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S;

  return [toSrgbChannel(r), toSrgbChannel(g), toSrgbChannel(bl)];
}

function relativeChannel(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Luminance relative WCAG d'une couleur sRGB (0..1 par canal). */
export function relativeLuminance([r, g, b]: Rgb): number {
  return 0.2126 * relativeChannel(r) + 0.7152 * relativeChannel(g) + 0.0722 * relativeChannel(b);
}

/** Jeton `oklch(...)` -> sRGB (0..1 par canal). */
export function srgb(value: string): Rgb {
  return oklchToSrgb(parseOklch(value));
}

/**
 * Équivalent de `color-mix(in oklch, a {weightA×100}%, b)` pour deux couleurs opaques :
 * L et C interpolés linéairement, teinte par l'arc le plus court.
 */
export function mixOklch(a: string, b: string, weightA: number): Rgb {
  const ca = parseOklch(a);
  const cb = parseOklch(b);
  const delta = ((((cb.h - ca.h) % 360) + 540) % 360) - 180; // arc le plus court, -180..180
  const wb = 1 - weightA;
  return oklchToSrgb({
    l: ca.l * weightA + cb.l * wb,
    c: ca.c * weightA + cb.c * wb,
    h: ca.h + delta * wb,
  });
}

/**
 * `top·alpha + bottom·(1−alpha)` par canal, en sRGB encodé (composition par défaut du
 * navigateur) : modélise `color-mix(in oklch, X p%, transparent)` posé sur un fond.
 */
export function compositeOver(top: Rgb, alpha: number, bottom: Rgb): Rgb {
  return [
    top[0] * alpha + bottom[0] * (1 - alpha),
    top[1] * alpha + bottom[1] * (1 - alpha),
    top[2] * alpha + bottom[2] * (1 - alpha),
  ];
}

/** Ratio de contraste WCAG 2.x entre deux couleurs sRGB (1..21). */
export function contrastRatioRgb(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Ratio de contraste WCAG 2.x entre deux couleurs `oklch(...)` (1..21). */
export function contrastRatio(foreground: string, background: string): number {
  return contrastRatioRgb(srgb(foreground), srgb(background));
}

/**
 * Extrait les jetons `--color-*` d'un bloc CSS dont l'ouverture est `opener`
 * (ex. `@theme static`, ou plus tard un sélecteur de thème nuit). Retourne
 * `{ ink: 'oklch(…)' }` : le nom est sans le préfixe `--color-`. Lève si le
 * bloc est introuvable, pour qu'un renommage casse le test au lieu de le
 * vider silencieusement.
 */
export function extractColorTokens(css: string, opener: string): Record<string, string> {
  const start = css.indexOf(opener);
  if (start === -1) throw new Error(`Bloc CSS introuvable : ${opener}`);
  const open = css.indexOf('{', start);
  let depth = 0;
  let end = -1;
  for (let i = open; i >= 0 && i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) {
      end = i;
      break;
    }
  }
  if (open === -1 || end === -1) throw new Error(`Bloc CSS non fermé : ${opener}`);
  const body = css.slice(open + 1, end).replace(/\/\*[\s\S]*?\*\//g, '');
  const tokens: Record<string, string> = {};
  for (const m of body.matchAll(/--color-([a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    tokens[m[1]] = m[2].trim();
  }
  return tokens;
}
