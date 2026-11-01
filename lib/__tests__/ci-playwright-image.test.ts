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

describe('secrets du workflow CI', () => {
  it('les clés LLM ne sont lues que par l\'étape e2e, jamais au niveau du job', () => {
    const yml = readFileSync(join(root, '.github', 'workflows', 'ci.yml'), 'utf8');
    const e2eStep = yml.indexOf('- name: e2e');
    expect(e2eStep).toBeGreaterThan(0);
    for (const key of ['GEMINI_API_KEY', 'GLM_API_KEY', 'SUPABASE_SECRET_KEY']) {
      const at = yml.indexOf(`${key}: `);
      expect(at, `${key} doit figurer dans ci.yml`).toBeGreaterThan(-1);
      expect(at, `${key} avant l'étape e2e`).toBeGreaterThan(e2eStep);
    }
  });

  it('chaque workflow borne la durée de son job (timeout-minutes)', () => {
    for (const file of ['ci.yml', 'smoke.yml']) {
      expect(readFileSync(join(root, '.github', 'workflows', file), 'utf8'), file).toMatch(/timeout-minutes:\s*\d+/);
    }
  });
});
