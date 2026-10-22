// components/salle/exposition/exposition-contract.test.ts
// Garde de contrat de la PR 1 « Exposition » (#190) : fichiers, exports, jetons et variables de
// 0a, 0b et 0c dont dépend la salle. Rouge si l'une de ces PR n'est pas fusionnée ou a renommé un
// nom du contrat (spec §6) : s'arrêter et le signaler, ne rien recréer ici.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { stripComments } from '@/lib/__tests__/css-blocks';

const root = process.cwd();
const read = (path: string): string => readFileSync(join(root, path), 'utf8');

describe('contrat des PR 0a, 0b et 0c', () => {
  it.each([
    'components/salle/Wall.tsx',
    'components/salle/Air.tsx',
    'components/salle/RoomShell.tsx',
    'components/salle/RoomHead.tsx',
    'components/salle/Grain.tsx',
    'lib/salle-air.ts',
    'lib/salle-grain.ts',
    'scripts/salles/measure-idle.mjs',
    'lib/__tests__/idle-budget.test.ts',
  ])('%s existe', path => expect(existsSync(join(root, path)), path).toBe(true));

  it('lib/texture-placement.ts exporte fnv1a et mulberry32', async () => {
    const mod = await import('@/lib/texture-placement');
    expect(typeof mod.fnv1a).toBe('function');
    expect(typeof mod.mulberry32).toBe('function');
  });

  it('lib/salle-air.ts exporte airBudgetWarnings et countVisibleZones, et gère desktop: null', async () => {
    const mod = await import('@/lib/salle-air');
    expect(typeof mod.airBudgetWarnings).toBe('function');
    expect(typeof mod.countVisibleZones).toBe('function');
    const zone = { layer: 'leaves', x: '0%', y: '0%', w: '10%', h: '10%', lo: 0, hi: 1, period: 9 } as const;
    expect(mod.countVisibleZones([{ ...zone, desktop: null }], 'desktop', 'day')).toBe(0);
    expect(mod.countVisibleZones([zone], 'desktop', 'day')).toBe(1);
  });

  it('0c : QuestMenuItem porte ariaLabel, QuestActionsMenu aussi (et triggerClassName)', () => {
    const source = read('components/card/QuestActionsMenu.tsx');
    expect(source, '0c non fusionnée : QuestActionsMenu sans ariaLabel').toMatch(/item\.ariaLabel/);
    expect(source).toMatch(/ariaLabel\?: string/);
    expect(source).toMatch(/triggerClassName/);
  });

  it.each([
    'lumiere/scallop.webp',
    'lumiere/crown.webp',
    'lumiere/verriere.webp',
    'lumiere/verriere-tilleul.webp',
    'lumiere/verriere-tilleul-2.webp',
    'tex/cloth-2.webp',
  ])('public/salles/%s existe', file => expect(existsSync(join(root, 'public', 'salles', file)), file).toBe(true));

  describe('app/globals.css', () => {
    const css = stripComments(read('app/globals.css'));

    it.each([
      'board', 'board-core-lit', 'board-core-shade', 'board-backing', 'board-ur', 'board-ur-fillet',
      'board-lr', 'board-lr-core', 'board-off', 'board-ur-off', 'board-lr-off', 'ambient',
      'shadow-spot', 'shadow-sky', 'shadow', 'shadow-deep', 'rule', 'rule-strong',
    ])('--color-mat-%s est déclaré', name => expect(css).toMatch(new RegExp(`--color-mat-${name}\\s*:`)));

    it.each(['--mat-scallop-opacity', '--mat-crown-hi'])('%s est déclaré', name =>
      expect(css).toMatch(new RegExp(`${name}\\s*:`)));

    it.each(['--air-day', '--air-night'])('%s est posé dans :root et dans les deux blocs nuit', name => {
      const count = (css.match(new RegExp(`${name}\\s*:`, 'g')) ?? []).length;
      expect(count, name).toBeGreaterThanOrEqual(3);
    });
  });
});
