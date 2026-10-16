// Contrat --app-bottom-inset (issue #189, consommé par les toasts de #187) : garde contre une
// suppression silencieuse dans globals.css. Ce n'est pas un test de rendu.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8');

describe('--app-bottom-inset', () => {
  it('est définie sur body[data-nav="tabbar"] : barre + safe area', () => {
    expect(css).toContain('body[data-nav="tabbar"]');
    expect(css).toContain('--app-bottom-inset: calc(4rem + env(safe-area-inset-bottom, 0px))');
  });

  it('retombe à 0 dès md (barre du bas masquée)', () => {
    expect(css).toContain('--app-bottom-inset: 0px');
  });

  it('est réservée en padding-bottom de main', () => {
    expect(css).toContain('padding-bottom: var(--app-bottom-inset, 0px)');
  });
});
