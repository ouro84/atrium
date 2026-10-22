import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BILLET_GRAIN_IDS,
  OFFLINE_PRECACHE_BUDGET_BYTES,
  offlinePublicFiles,
  offlineRevision,
  resolveBuildId,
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

const BUILD = 'build-1';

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
    expect(offlineRevision(dir, ['a.txt'], BUILD)).toMatch(/^offline-v2-[0-9a-f]{12}$/);
  });

  it('change quand le contenu d’un fichier change', () => {
    const dir = fixture({ 'a.txt': 'a', 'b.txt': 'b' });
    const before = offlineRevision(dir, ['a.txt', 'b.txt'], BUILD);
    writeFileSync(join(dir, 'public', 'b.txt'), 'bb');
    expect(offlineRevision(dir, ['a.txt', 'b.txt'], BUILD)).not.toBe(before);
  });

  it('change quand on ajoute un fichier à la liste', () => {
    const dir = fixture({ 'a.txt': 'a', 'b.txt': 'b' });
    expect(offlineRevision(dir, ['a.txt', 'b.txt'], BUILD)).not.toBe(offlineRevision(dir, ['a.txt'], BUILD));
  });

  it('change avec l’identité du build (le HTML précaché référence des chunks hachés)', () => {
    const dir = fixture({ 'a.txt': 'a' });
    expect(offlineRevision(dir, ['a.txt'], 'build-1')).not.toBe(offlineRevision(dir, ['a.txt'], 'build-2'));
  });

  it('reste stable à identité et fichiers égaux', () => {
    const dir = fixture({ 'a.txt': 'a' });
    expect(offlineRevision(dir, ['a.txt'], 'build-1')).toBe(offlineRevision(dir, ['a.txt'], 'build-1'));
  });

  it('ne change pas quand on permute la liste', () => {
    const dir = fixture({ 'a.txt': 'a', 'b.txt': 'b' });
    expect(offlineRevision(dir, ['a.txt', 'b.txt'], BUILD)).toBe(offlineRevision(dir, ['b.txt', 'a.txt'], BUILD));
  });
});

describe('resolveBuildId', () => {
  const none = () => null;
  const uuid = () => 'uuid-1';
  it('préfère VERCEL_GIT_COMMIT_SHA', () => {
    expect(resolveBuildId({ VERCEL_GIT_COMMIT_SHA: 'abc123' }, () => 'headsha', uuid)).toBe('abc123');
  });
  it('sinon le HEAD git', () => {
    expect(resolveBuildId({}, () => 'headsha', uuid)).toBe('headsha');
    expect(resolveBuildId({ VERCEL_GIT_COMMIT_SHA: '' }, () => 'headsha', uuid)).toBe('headsha');
  });
  it('sinon un identifiant aléatoire', () => {
    expect(resolveBuildId({}, none, uuid)).toBe('uuid-1');
  });
});

describe('next.config.ts', () => {
  const config = readFileSync(join(root, 'next.config.ts'), 'utf8');
  const code = config.replace(/\/\/.*$/gm, '');
  it('consomme lib/offline-precache', () => expect(config).toContain('offline-precache'));
  it('passe l’identité du build à la révision de /offline', () => expect(code).toMatch(/offlineRevision\([^\n]*resolveBuildId\(\)/));
  it('n’écrit plus la révision offline-v1', () => expect(config).not.toContain('offline-v1'));
  it('ne définit pas globPublicPatterns (ignoré dès qu’additionalPrecacheEntries existe)', () =>
    expect(code).not.toContain('globPublicPatterns:'));
  it('ne précache plus les fonds d’atrium', () => expect(config).not.toContain('atrium/day.webp'));
});
