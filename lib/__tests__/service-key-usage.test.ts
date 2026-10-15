// ADR-09 : la clé service n'est utilisée que par la route cron Dodojo.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = join(__dirname, '..', '..');
const SCANNED = ['app', 'lib', 'components'];
const ALLOWED = new Set(['app/api/cron/dodojo-sync/route.ts', 'lib/supabase/service.ts']);
// Import du module service (alias `@/lib/...` ou chemin relatif), son factory, ou la variable d'environnement.
const SERVICE_USAGE = [/['"][^'"]*supabase\/service['"]/, /createServiceClient/, /SUPABASE_SECRET_KEY/];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && !path.includes(`${sep}__tests__${sep}`) ? [path] : [];
  });
}

// Fichiers `*.ts` à la racine du dépôt (middleware, next.config, proxy…) ; jamais `e2e/`.
function rootFiles(): string[] {
  return readdirSync(ROOT)
    .filter(name => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
    .map(name => join(ROOT, name))
    .filter(path => statSync(path).isFile());
}

describe('clé service limitée au cron Dodojo (ADR-09)', () => {
  it('seuls la route cron et le module service touchent la clé service', () => {
    const files = [...SCANNED.flatMap(dir => sourceFiles(join(ROOT, dir))), ...rootFiles()];
    const offenders = files
      .filter(path => {
        const source = readFileSync(path, 'utf8');
        return SERVICE_USAGE.some(pattern => pattern.test(source));
      })
      .map(path => relative(ROOT, path).split(sep).join('/'))
      .filter(path => !ALLOWED.has(path));
    expect(offenders).toEqual([]);
  });
});
