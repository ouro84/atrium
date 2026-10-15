// ADR-09 : la clé service n'est utilisée que par la route cron Dodojo.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = join(__dirname, '..', '..');
const SCANNED = ['app', 'lib', 'components'];
const ALLOWED = new Set(['app/api/cron/dodojo-sync/route.ts', 'lib/supabase/service.ts']);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && !path.includes(`${sep}__tests__${sep}`) ? [path] : [];
  });
}

describe('clé service limitée au cron Dodojo (ADR-09)', () => {
  it('seuls la route cron et le module service touchent la clé service', () => {
    const offenders = SCANNED.flatMap(dir => sourceFiles(join(ROOT, dir)))
      .filter(path => {
        const source = readFileSync(path, 'utf8');
        return source.includes('@/lib/supabase/service') || source.includes('SUPABASE_SECRET_KEY');
      })
      .map(path => relative(ROOT, path).split(sep).join('/'))
      .filter(path => !ALLOWED.has(path));
    expect(offenders).toEqual([]);
  });
});
