import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STATIC_CACHE_CONTROL, STATIC_CACHE_SOURCES, staticCacheHeaders } from './static-cache';

const root = process.cwd();

/** Motif de source Next (`:path*`) converti en expression régulière ancrée. */
function sourceToRegExp(source: string): RegExp {
  const escaped = source.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/:path\*/g, '.*');
  return new RegExp(`^${escaped}$`);
}

function isCovered(path: string): boolean {
  return STATIC_CACHE_SOURCES.some(source => sourceToRegExp(source).test(path));
}

/** Tous les fichiers .css sous un dossier, récursivement. */
function cssFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : cssFiles(full);
    return entry.name.endsWith('.css') ? [full] : [];
  });
}

describe('en-têtes de cache des assets statiques', () => {
  it('une entrée par source, avec le seul en-tête Cache-Control attendu', () => {
    const entries = staticCacheHeaders('production');
    expect(entries.map(e => e.source)).toEqual([...STATIC_CACHE_SOURCES]);
    for (const entry of entries) {
      expect(entry.headers).toEqual([{ key: 'Cache-Control', value: STATIC_CACHE_CONTROL }]);
    }
  });

  it('n’émet aucun en-tête hors production (next dev applique headers() aussi)', () => {
    expect(staticCacheHeaders('development')).toEqual([]);
    expect(staticCacheHeaders('test')).toEqual([]);
  });

  it('la valeur est un cache d’un jour avec revalidation en arrière-plan, sans immutable', () => {
    expect(STATIC_CACHE_CONTROL).toBe('public, max-age=86400, stale-while-revalidate=604800');
    expect(STATIC_CACHE_CONTROL).not.toContain('immutable');
  });

  it('ne couvre ni le service worker, ni le manifeste, ni /_next, ni /dev, ni /brand', () => {
    const uncovered = [
      '/sw.js',
      '/manifest.webmanifest',
      '/_next/static/x.js',
      '/dev/card-lab/x.webp',
      '/brand/x.svg',
    ];
    for (const path of uncovered) expect(isCovered(path), path).toBe(false);
  });

  it('couvre les fichiers des dossiers servis', () => {
    for (const path of ['/salles/lumiere/lamp.webp', '/decors/fire-1.webp', '/textures/stone.webp', '/reveal/atelier.webp']) {
      expect(isCovered(path), path).toBe(true);
    }
  });

  it('couvre chaque dossier de public/ référencé par une URL absolue dans les CSS', () => {
    // Dossiers de public/ volontairement SANS cache d'un jour, même s'ils apparaissent dans un CSS.
    // Aucun aujourd'hui : un dossier ajouté ici doit être justifié (ex. `dev` : outils de dev, jamais en prod).
    const deliberatelyUncached = new Set<string>([]);
    const used = new Set<string>();
    for (const file of [...cssFiles(join(root, 'app')), ...cssFiles(join(root, 'components'))]) {
      const css = readFileSync(file, 'utf8');
      for (const match of css.matchAll(/url\(\s*['"]?\/([A-Za-z0-9_-]+)\//g)) used.add(match[1]);
    }
    expect(used.size).toBeGreaterThan(0);
    for (const folder of used) {
      if (deliberatelyUncached.has(folder)) continue;
      expect(isCovered(`/${folder}/x.webp`), `/${folder}/ référencé par un CSS mais sans source de cache`).toBe(true);
    }
  });

  it('next.config.ts branche staticCacheHeaders dans un headers() asynchrone', () => {
    const config = readFileSync(join(root, 'next.config.ts'), 'utf8');
    expect(config).toContain('staticCacheHeaders');
    expect(config).toMatch(/async\s+headers\s*\(/);
  });
});
