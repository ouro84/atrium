// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, beforeEach } from 'vitest';
import { oklchToSrgb, parseOklch, extractColorTokens } from './contrast';
import {
  THEMES,
  THEME_COLOR_DARK,
  THEME_COLOR_LIGHT,
  applyTheme,
  colorSchemeFor,
  isTheme,
  parseTheme,
  themeAttribute,
  themeColorFor,
} from './theme';

const css = readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8');

function hexOf(oklch: string): string {
  const [r, g, b] = oklchToSrgb(parseOklch(oklch));
  return '#' + [r, g, b].map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
}

describe('parseTheme / isTheme', () => {
  it('accepte les trois valeurs', () => {
    for (const t of THEMES) {
      expect(isTheme(t)).toBe(true);
      expect(parseTheme(t)).toBe(t);
    }
  });

  it('retombe sur auto (absent, vide, inconnu, casse)', () => {
    for (const v of [undefined, null, '', 'sepia', 'DARK', 'dark ', '1']) {
      expect(parseTheme(v)).toBe('auto');
    }
    expect(isTheme(undefined)).toBe(false);
    expect(isTheme(42)).toBe(false);
  });
});

describe('dérivations', () => {
  it('data-theme : absent en auto, explicite sinon', () => {
    expect(themeAttribute('auto')).toBeUndefined();
    expect(themeAttribute('light')).toBe('light');
    expect(themeAttribute('dark')).toBe('dark');
  });

  it('color-scheme', () => {
    expect(colorSchemeFor('auto')).toBe('light dark');
    expect(colorSchemeFor('light')).toBe('light');
    expect(colorSchemeFor('dark')).toBe('dark');
  });

  it('theme-color : un hex en explicite, deux entrées à media query en auto', () => {
    expect(themeColorFor('light')).toBe(THEME_COLOR_LIGHT);
    expect(themeColorFor('dark')).toBe(THEME_COLOR_DARK);
    expect(themeColorFor('auto')).toEqual([
      { media: '(prefers-color-scheme: light)', color: THEME_COLOR_LIGHT },
      { media: '(prefers-color-scheme: dark)', color: THEME_COLOR_DARK },
    ]);
  });
});

describe('theme-color = --color-void de chaque thème', () => {
  const day = extractColorTokens(css, '@theme static');
  const night = extractColorTokens(css, ':root[data-theme="dark"] {');

  it('jour', () => {
    expect(THEME_COLOR_LIGHT).toBe(hexOf(day.void));
  });

  it('nuit', () => {
    expect(THEME_COLOR_DARK).toBe(hexOf(night.void));
  });
});

describe('applyTheme', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme;
    document.head.innerHTML =
      '<meta name="theme-color" content="#000000"><meta name="color-scheme" content="light dark">';
  });

  it('pose data-theme, theme-color et color-scheme pour un choix explicite', () => {
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content).toBe(THEME_COLOR_DARK);
    expect(document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content).toBe('dark');

    applyTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content).toBe(THEME_COLOR_LIGHT);
  });

  it('retire data-theme en auto', () => {
    applyTheme('dark');
    applyTheme('auto');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content).toBe('light dark');
  });

  it('en auto, respecte les theme-color à media query', () => {
    document.head.innerHTML =
      '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#111111">' +
      '<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#222222">';
    applyTheme('auto');
    const [light, dark] = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'));
    expect(light.content).toBe(THEME_COLOR_LIGHT);
    expect(dark.content).toBe(THEME_COLOR_DARK);
  });
});
