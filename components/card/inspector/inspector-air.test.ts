// components/card/inspector/inspector-air.test.ts
// Lumière de la fiche de conservation (#195) : budget d'idle, rien sur téléphone de jour,
// longueurs relatives, et pause de l'air de la salle derrière tout dialogue (data-modal-open).
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { airBudgetWarnings, countVisibleZones } from '@/lib/salle-air';
import { INSPECTOR_AIR, SHEET_LIGHT_BOX } from './inspector-air';
import type { AirZone } from '@/lib/salle-air';

describe('INSPECTOR_AIR', () => {
  it('au plus une couche par thème et par largeur ; aucune sur téléphone de jour', () => {
    expect(countVisibleZones(INSPECTOR_AIR, 'phone', 'day')).toBe(0);
    expect(countVisibleZones(INSPECTOR_AIR, 'phone', 'night')).toBe(1);
    expect(countVisibleZones(INSPECTOR_AIR, 'desktop', 'day')).toBe(1);
    expect(countVisibleZones(INSPECTOR_AIR, 'desktop', 'night')).toBe(1);
    expect(airBudgetWarnings(INSPECTOR_AIR)).toEqual([]);
  });

  it('soleil le jour (bureau), lampe la nuit ; longueurs relatives, jamais en pixels', () => {
    expect(INSPECTOR_AIR.map(z => z.layer).sort()).toEqual(['lamp', 'sun']);
    for (const zone of INSPECTOR_AIR) {
      for (const v of [zone.x, zone.y, zone.w, zone.h]) expect(v).not.toMatch(/px/);
      expect(zone.delay ?? 0).toBeGreaterThanOrEqual(0);
    }
    expect(INSPECTOR_AIR.find(z => z.layer === 'sun')!.mobile).toBeNull();
  });
});

describe('app/globals.css : air de la salle en pause derrière un dialogue', () => {
  it('html[data-modal-open] main [data-air] → animation-play-state: paused', () => {
    const css = readFileSync('app/globals.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = css.match(/html\[data-modal-open\]\s+main\s+\[data-air\]\s*\{([^}]*)\}/);
    expect(rule).not.toBeNull();
    expect(rule![1]).toMatch(/animation-play-state:\s*paused/);
  });
});

// Géométrie en px de la boîte .sheetLight (miroir de CardInspector.module.css, vérifié plus bas) :
// la lumière doit DÉBORDER de la carte de façon visible (marges et gouttière), sans jamais atteindre
// la colonne de texte (progression, note, action, outils).
const pct = (v: string): number => {
  const m = v.match(/^(-?\d+(?:\.\d+)?)%$/);
  if (!m) throw new Error(`longueur non relative : ${v}`);
  return Number(m[1]) / 100;
};

function extent(zone: AirZone, box: { width: number; height: number }) {
  const left = pct(zone.x) * box.width;
  const top = pct(zone.y) * box.height;
  return { left, top, right: left + pct(zone.w) * box.width, bottom: top + pct(zone.h) * box.height };
}

describe('INSPECTOR_AIR : la lumière déborde de la carte, jamais sous la colonne de texte', () => {
  const cases = [
    ...INSPECTOR_AIR.filter(z => z.mobile !== null).map(z => ['téléphone', z.layer, { ...z, ...(z.mobile ?? {}) }, SHEET_LIGHT_BOX.phone] as const),
    ...INSPECTOR_AIR.filter(z => z.desktop !== null).map(z => ['bureau', z.layer, z, SHEET_LIGHT_BOX.desktop] as const),
  ];

  it.each(cases)('%s, %s', (_vp, _layer, zone, box) => {
    const e = extent(zone, box);
    const card = box.card;
    // La boîte ne recouvre jamais la colonne de texte : Air coupe tout ce qui en dépasse.
    expect(box.width).toBeLessThanOrEqual(box.textColumnLeft);
    // Part visible = la couche coupée à la boîte.
    const left = Math.max(0, e.left);
    const right = Math.min(box.width, e.right);
    const top = Math.max(0, e.top);
    // Débord visible : la lumière remplit la marge gauche, la marge haute et la gouttière.
    const minMargin = card.left >= 28 ? 24 : 10;
    expect(card.left - left).toBeGreaterThanOrEqual(Math.min(minMargin, card.left));
    expect(right - card.right).toBeGreaterThanOrEqual(minMargin);
    expect(card.top - top).toBeGreaterThanOrEqual(Math.min(minMargin, card.top));
    // Le cœur de la lumière (centre de l'image) est derrière la carte : son halo l'entoure.
    const center = (e.left + e.right) / 2;
    expect(center).toBeGreaterThan(card.left);
    expect(center).toBeLessThan(card.right);
  });

  it('CSS : la boîte de lumière s’étend dans la marge et la gouttière, comme SHEET_LIGHT_BOX', () => {
    const css = readFileSync('components/card/CardInspector.module.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const phone = css.match(/\.sheetLight\s*\{([^}]*)\}/)![1];
    expect(phone).toMatch(/margin:\s*-14px\s+-10px\s+-8px\s+-14px/);
    // Bords doux sur la gouttière et l'écart bas (masque de la boîte fixe, jamais de la couche animée).
    expect(phone).toMatch(/--light-fade-x:\s*10px/);
    expect(phone).toMatch(/--light-fade-y:\s*8px/);
    expect(phone).toMatch(/mask-composite:\s*intersect/);
    const desktop = css.slice(css.indexOf('@media (width >= 48rem)'));
    const rule = desktop.match(/\.sheetLight\s*\{([^}]*)\}/)![1];
    expect(rule).toMatch(/grid-column:\s*1\s*\/\s*2/);
    expect(rule).toMatch(/--light-fade-x:\s*26px/);
    expect(rule).toMatch(/--light-fade-y:\s*14px/);
    expect(rule).toMatch(/margin:\s*-26px\s+-26px\s+-14px\s+-28px/);
  });

  it('pause : data-paused ou dialogue inerte au-dessus fige la lumière de la fiche', () => {
    const css = readFileSync('components/card/CardInspector.module.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = css.match(/\.sheetLight\[data-paused\][^{]*\{([^}]*)\}/);
    expect(rule).not.toBeNull();
    expect(rule![1]).toMatch(/animation-play-state:\s*paused/);
    expect(css).toMatch(/:global\(\[inert\]\)\s+\.sheetLight\s+\[data-air\]/);
  });
});
