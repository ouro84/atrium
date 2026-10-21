import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BILLET_GRAIN_IDS,
  OFFLINE_PRECACHE_BUDGET_BYTES,
  offlinePublicFiles,
  offlineRevision,
  publicPrecacheEntries,
} from './offline-precache';
import { grainPlacement } from './salle-grain';

const root = process.cwd();
const files = offlinePublicFiles();

describe('liste blanche du précache offline', () => {
  it('chaque fichier existe sous public/', () => {
    for (const f of files) expect(existsSync(join(root, 'public', f)), f).toBe(true);
  });

  it('la somme des tailles tient le budget', () => {
    const total = files.reduce((sum, f) => sum + statSync(join(root, 'public', f)).size, 0);
    expect(total).toBeLessThanOrEqual(OFFLINE_PRECACHE_BUDGET_BYTES);
  });

  it('aucun doublon, aucun `/` initial, rien hors de salles/', () => {
    expect(new Set(files).size).toBe(files.length);
    for (const f of files) {
      expect(f.startsWith('/'), f).toBe(false);
      expect(f.startsWith('salles/'), f).toBe(true);
    }
  });

  it('talon et corps du billet partagent un seul papier précaché', () => {
    const stub = grainPlacement(BILLET_GRAIN_IDS.stub, 'paper').src;
    const body = grainPlacement(BILLET_GRAIN_IDS.body, 'paper').src;
    expect(body).toBe(stub);
    expect(files).toContain(stub.replace(/^\//, ''));
  });

  it('publicPrecacheEntries : url absolue et révision = empreinte', () => {
    const entries = publicPrecacheEntries(root, files);
    expect(entries.map(e => e.url)).toEqual(files.map(f => `/${f}`));
    for (const e of entries) expect(e.revision).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe('offlineRevision', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  function fixture(content: Record<string, string>): string {
    const dir = mkdtempSync(join(tmpdir(), 'offline-rev-'));
    dirs.push(dir);
    for (const [file, text] of Object.entries(content)) {
      mkdirSync(join(dir, 'public', file, '..'), { recursive: true });
      writeFileSync(join(dir, 'public', file), text);
    }
    return dir;
  }

  it('commence par offline-v2-', () => {
    const dir = fixture({ 'a.txt': 'a' });
    expect(offlineRevision(dir, ['a.txt'])).toMatch(/^offline-v2-[0-9a-f]{12}$/);
  });

  it('change quand le contenu d’un fichier change', () => {
    const dir = fixture({ 'a.txt': 'a', 'b.txt': 'b' });
    const before = offlineRevision(dir, ['a.txt', 'b.txt']);
    writeFileSync(join(dir, 'public', 'b.txt'), 'bb');
    expect(offlineRevision(dir, ['a.txt', 'b.txt'])).not.toBe(before);
  });

  it('change quand on ajoute un fichier à la liste', () => {
    const dir = fixture({ 'a.txt': 'a', 'b.txt': 'b' });
    expect(offlineRevision(dir, ['a.txt', 'b.txt'])).not.toBe(offlineRevision(dir, ['a.txt']));
  });

  it('ne change pas quand on permute la liste', () => {
    const dir = fixture({ 'a.txt': 'a', 'b.txt': 'b' });
    expect(offlineRevision(dir, ['a.txt', 'b.txt'])).toBe(offlineRevision(dir, ['b.txt', 'a.txt']));
  });
});

describe('next.config.ts', () => {
  const config = readFileSync(join(root, 'next.config.ts'), 'utf8');
  const code = config.replace(/\/\/.*$/gm, '');
  it('consomme lib/offline-precache', () => expect(config).toContain('offline-precache'));
  it('n’écrit plus la révision offline-v1', () => expect(config).not.toContain('offline-v1'));
  it('ne définit pas globPublicPatterns (ignoré dès qu’additionalPrecacheEntries existe)', () =>
    expect(code).not.toContain('globPublicPatterns:'));
  it('ne précache plus les fonds d’atrium', () => expect(config).not.toContain('atrium/day.webp'));
});
