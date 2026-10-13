import { describe, it, expect } from 'vitest';
import {
  CREATURE_ARCHETYPES,
  CREATURE_FAMILIES,
  CREATURE_REGISTERS,
  isValidCreatureFamily,
  isValidCreatureRegister,
  resolveCardDesign,
  resolveCreatureDesign,
} from '@/lib/creature-design';
import type { CardType } from '@/types';

const ELEMENTS: CardType[] = ['FIRE', 'WATER', 'LIGHTNING', 'PLANT', 'EARTH', 'METAL'];

describe('CREATURE_ARCHETYPES', () => {
  it('U-142-01 : couvre les 24 cases avec exactement 3 archétypes chacune', () => {
    for (const element of ELEMENTS) {
      for (const family of CREATURE_FAMILIES) {
        expect(CREATURE_ARCHETYPES[element][family]).toHaveLength(3);
      }
    }
  });

  it('U-142-02 : aucun archétype vide ni dupliqué dans une même case', () => {
    for (const element of ELEMENTS) {
      for (const family of CREATURE_FAMILIES) {
        const list = CREATURE_ARCHETYPES[element][family];
        expect(list.every(a => a.trim().length > 0)).toBe(true);
        expect(new Set(list).size).toBe(list.length);
      }
    }
  });
});

describe('gardes de domaine', () => {
  it('U-142-03 : accepte les valeurs du domaine et rejette le reste', () => {
    expect(isValidCreatureFamily('objet-mecanique')).toBe(true);
    expect(isValidCreatureFamily('animal')).toBe(false);
    expect(isValidCreatureFamily(null)).toBe(false);
    expect(isValidCreatureRegister('brut')).toBe(true);
    expect(isValidCreatureRegister('mignonne')).toBe(false);
    expect(isValidCreatureRegister(42)).toBe(false);
  });
});

describe('resolveCreatureDesign', () => {
  it('U-142-04 : déterministe pour un même couple (titre, élément)', () => {
    const a = resolveCreatureDesign({ title: 'Refaire le garage', element: 'EARTH' });
    const b = resolveCreatureDesign({ title: 'Refaire le garage', element: 'EARTH' });
    expect(a).toEqual(b);
  });

  it('U-142-05 : insensible à la casse et aux espaces de bord', () => {
    const a = resolveCreatureDesign({ title: 'Refaire le garage', element: 'EARTH' });
    const b = resolveCreatureDesign({ title: '  REFAIRE LE GARAGE  ', element: 'EARTH' });
    expect(a).toEqual(b);
  });

  it('U-142-06 : le même titre sur deux éléments peut donner un design différent', () => {
    const results = ELEMENTS.map(e => resolveCreatureDesign({ title: 'Refaire le garage', element: e }));
    const distinct = new Set(results.map(r => `${r.family}/${r.register}`));
    expect(distinct.size).toBeGreaterThan(1);
  });

  it('U-142-07 : retourne les 3 archétypes de la case résolue', () => {
    const d = resolveCreatureDesign({ title: 'Monter une étagère', element: 'METAL' });
    expect(d.archetypes).toEqual(CREATURE_ARCHETYPES.METAL[d.family]);
  });

  it('U-142-08 : la surcharge écrase le tirage, indépendamment sur chaque axe', () => {
    const forcedFamily = resolveCreatureDesign({
      title: 'Refaire le garage',
      element: 'EARTH',
      familyOverride: 'objet-mecanique',
    });
    expect(forcedFamily.family).toBe('objet-mecanique');
    expect(forcedFamily.archetypes).toEqual(CREATURE_ARCHETYPES.EARTH['objet-mecanique']);

    const forcedRegister = resolveCreatureDesign({
      title: 'Refaire le garage',
      element: 'EARTH',
      registerOverride: 'noble',
    });
    expect(forcedRegister.register).toBe('noble');
    expect(forcedRegister.family).toBe(
      resolveCreatureDesign({ title: 'Refaire le garage', element: 'EARTH' }).family
    );
  });

  it('U-142-09 : une surcharge nulle ou absente laisse le tirage décider', () => {
    const drawn = resolveCreatureDesign({ title: 'Tailler la haie', element: 'PLANT' });
    const withNulls = resolveCreatureDesign({
      title: 'Tailler la haie',
      element: 'PLANT',
      familyOverride: null,
      registerOverride: null,
    });
    expect(withNulls).toEqual(drawn);
  });

  it('U-142-10 : distribution des familles proche de l’uniforme sur 1000 titres', () => {
    const counts: Record<string, number> = {};
    for (let i = 0; i < 1000; i++) {
      const d = resolveCreatureDesign({
        title: `projet numéro ${i} sur le chantier`,
        element: ELEMENTS[i % ELEMENTS.length],
      });
      counts[d.family] = (counts[d.family] ?? 0) + 1;
    }
    expect(Object.keys(counts)).toHaveLength(4);
    for (const family of CREATURE_FAMILIES) {
      expect(counts[family]).toBeGreaterThanOrEqual(200);
      expect(counts[family]).toBeLessThanOrEqual(300);
    }
  });

  it('U-142-11 : distribution des registres conforme aux poids 4/3/3 sur 1000 titres', () => {
    const counts: Record<string, number> = {};
    for (let i = 0; i < 1000; i++) {
      const d = resolveCreatureDesign({
        title: `projet numéro ${i} sur le chantier`,
        element: ELEMENTS[i % ELEMENTS.length],
      });
      counts[d.register] = (counts[d.register] ?? 0) + 1;
    }
    expect(Object.keys(counts)).toHaveLength(3);
    expect(counts.mignon).toBeGreaterThanOrEqual(340);
    expect(counts.mignon).toBeLessThanOrEqual(460);
    expect(counts.brut).toBeGreaterThanOrEqual(250);
    expect(counts.brut).toBeLessThanOrEqual(350);
    expect(counts.noble).toBeGreaterThanOrEqual(250);
    expect(counts.noble).toBeLessThanOrEqual(350);
  });

  it('U-142-12 : les deux axes ne sont pas corrélés (sels distincts)', () => {
    const pairs = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const d = resolveCreatureDesign({ title: `chantier ${i}`, element: 'WATER' });
      pairs.add(`${d.family}/${d.register}`);
    }
    // 4 familles x 3 registres = 12 couples possibles ; un tirage corrélé
    // n'en produirait que 3 ou 4.
    expect(pairs.size).toBeGreaterThanOrEqual(10);
  });
});

describe('resolveCardDesign', () => {
  it('surcharges origin_creature_* respectées', () => {
    const d = resolveCardDesign({
      origin_title: 'Monter une cuisine',
      type: 'FIRE',
      origin_creature_family: 'objet-mecanique',
      origin_creature_register: 'noble',
    });
    expect(d.family).toBe('objet-mecanique');
    expect(d.register).toBe('noble');
  });

  it('origin_title null (ancienne carte) → repli sur titre vide, identique à resolveCreatureDesign', () => {
    const d = resolveCardDesign({
      origin_title: null,
      type: 'WATER',
      origin_creature_family: null,
      origin_creature_register: null,
    });
    expect(d).toEqual(resolveCreatureDesign({ title: '', element: 'WATER' }));
  });
});
