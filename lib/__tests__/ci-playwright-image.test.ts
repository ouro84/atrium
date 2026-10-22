import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

// Les jobs e2e et smoke tournent dans l'image officielle Playwright (plus d'apt-get en CI, voir ci.yml). Le
// navigateur de l'image n'est utilisable que si le tag égale la version de @playwright/test du package-lock :
// une montée de version sans montée du tag fait échouer ce test, pas un run e2e de vingt minutes.

const root = process.cwd();
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as {
  packages: Record<string, { version?: string }>;
};
const installed = lock.packages['node_modules/@playwright/test']?.version;

describe('image Playwright des workflows CI', () => {
  it('@playwright/test est dans le package-lock', () => {
    expect(installed).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it.each(['ci.yml', 'smoke.yml'])('%s : tag de l\'image = version de @playwright/test', file => {
    const yml = readFileSync(join(root, '.github', 'workflows', file), 'utf8');
    const tags = [...yml.matchAll(/image:\s*mcr\.microsoft\.com\/playwright:v(\d+\.\d+\.\d+)-/g)].map(m => m[1]);
    expect(tags).toEqual([installed]);
  });

  it.each(['ci.yml', 'smoke.yml'])('%s : plus de `playwright install --with-deps`', file => {
    const yml = readFileSync(join(root, '.github', 'workflows', file), 'utf8');
    expect(yml).not.toMatch(/playwright install --with-deps/);
  });
});
