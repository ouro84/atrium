// Réglage Auto / Jour / Nuit (issue #185, PR D). Module PUR : constantes, analyse
// du cookie et dérivation de `data-theme`, `color-scheme` et `theme-color`. Le
// cookie est lu côté serveur par `app/layout.tsx` (anti-flash sans script inline)
// et écrit par la Server Action de `lib/theme-actions.ts`.

export const THEME_COOKIE = 'atrium-theme';

/** Un an, en secondes. */
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const THEMES = ['auto', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

/**
 * Fond de page de chaque thème = `--color-void` de `app/globals.css`, converti
 * en sRGB (`lib/contrast.ts`). `lib/theme.test.ts` échoue si l'un des deux
 * diverge du jeton : les recalculer ensemble.
 */
export const THEME_COLOR_LIGHT = '#eee5d8';
export const THEME_COLOR_DARK = '#1b1612';

export function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value);
}

/** Valeur de cookie -> thème. Absent ou inconnu = `auto`. */
export function parseTheme(value: string | null | undefined): Theme {
  return isTheme(value) ? value : 'auto';
}

/** Valeur de l'attribut `data-theme` de `<html>` ; `undefined` en Auto (pas d'attribut). */
export function themeAttribute(theme: Theme): 'light' | 'dark' | undefined {
  return theme === 'auto' ? undefined : theme;
}

/** Valeur de `<meta name="color-scheme">`. */
export function colorSchemeFor(theme: Theme): 'light dark' | 'light' | 'dark' {
  return theme === 'auto' ? 'light dark' : theme;
}

export type ThemeColor = string | { media: string; color: string }[];

/** Valeur(s) de `<meta name="theme-color">` : un hex, ou deux entrées à media query en Auto. */
export function themeColorFor(theme: Theme): ThemeColor {
  if (theme === 'light') return THEME_COLOR_LIGHT;
  if (theme === 'dark') return THEME_COLOR_DARK;
  return [
    { media: '(prefers-color-scheme: light)', color: THEME_COLOR_LIGHT },
    { media: '(prefers-color-scheme: dark)', color: THEME_COLOR_DARK },
  ];
}

/**
 * Applique le choix au document sans rechargement : pose ou retire `data-theme`
 * (en Auto, le CSS bascule seul via `prefers-color-scheme`) et resynchronise les
 * `<meta>` déjà présents (Next les réécrit au prochain rendu serveur).
 */
export function applyTheme(theme: Theme, doc: Document = document): void {
  const root = doc.documentElement;
  const attr = themeAttribute(theme);
  if (attr) root.dataset.theme = attr;
  else delete root.dataset.theme;

  const prefersDark =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;
  doc.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    const media = meta.getAttribute('media');
    if (theme === 'auto' && media) {
      meta.content = media.includes('dark') ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
    } else if (theme === 'auto') {
      meta.content = prefersDark ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
    } else {
      meta.content = theme === 'dark' ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
    }
  });
  doc.querySelectorAll<HTMLMetaElement>('meta[name="color-scheme"]').forEach((meta) => {
    meta.content = colorSchemeFor(theme);
  });
}
