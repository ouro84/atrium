import { describe, expect, it } from 'vitest';
import {
  ETABLI_FAMILIES,
  ETABLI_REGISTERS,
  buildGeneratePayload,
  etabliHint,
  missingFields,
  needText,
  parseHours,
  pvForHours,
  type EtabliFields,
} from './etabli';

describe('options', () => {
  it('garde les valeurs de l’API', () => {
    expect(ETABLI_FAMILIES.map(f => f.value)).toEqual([
      'animal-reel',
      'animal-fantastique',
      'objet-mecanique',
      'mineral-elemental',
    ]);
    expect(ETABLI_FAMILIES.map(f => f.short)).toEqual(['Bête', 'Chimère', 'Automate', 'Élément']);
    expect(ETABLI_FAMILIES[1].full).toBe('Animal fantastique');
    expect(ETABLI_REGISTERS.map(r => [r.value, r.label])).toEqual([
      ['mignon', 'Attachant'],
      ['brut', 'Grossier'],
      ['noble', 'Impassible'],
    ]);
  });
});

describe('parseHours', () => {
  it('lit un nombre, virgule acceptée', () => {
    expect(parseHours('6')).toBe(6);
    expect(parseHours('6,5')).toBe(6.5);
    expect(parseHours(' 6.5 ')).toBe(6.5);
  });
  it('renvoie null hors (0 ; 200] ou illisible', () => {
    expect(parseHours('')).toBeNull();
    expect(parseHours('0')).toBeNull();
    expect(parseHours('-2')).toBeNull();
    expect(parseHours('250')).toBeNull();
    expect(parseHours('abc')).toBeNull();
    expect(parseHours('Infinity')).toBeNull();
    expect(parseHours('200')).toBe(200);
  });
});

describe('pvForHours', () => {
  it('arrondit h × 10', () => {
    expect(pvForHours(6.5)).toBe(65);
    expect(pvForHours(6)).toBe(60);
    expect(pvForHours(null)).toBeNull();
  });
});

describe('missingFields / needText', () => {
  it('liste les champs requis absents', () => {
    expect(missingFields('', null)).toEqual(['title', 'category']);
    expect(missingFields('   ', 'Tech')).toEqual(['title']);
    expect(missingFields(' x ', null)).toEqual(['category']);
    expect(missingFields(' x ', 'Tech')).toEqual([]);
  });
  it('compose la ligne de besoin', () => {
    expect(needText(['title', 'category'], false)).toBe('Requis : le titre, la catégorie');
    expect(needText(['category'], true)).toBe('Il manque : la catégorie');
    expect(needText(['title'], false)).toBe('Requis : le titre');
    expect(needText([], true)).toBe('');
    expect(needText([], false)).toBe('');
  });
});

describe('buildGeneratePayload', () => {
  const base: EtabliFields = {
    title: '  Monter une cuisine  ',
    category: 'Bricolage',
    rarity: '',
    hoursRaw: '',
    comment: '   ',
    family: '',
    register: '',
  };

  it('minimal : seulement titre et catégorie', () => {
    const payload = buildGeneratePayload(base);
    expect(payload).toEqual({ title: 'Monter une cuisine', category: 'Bricolage' });
    expect(Object.keys(payload)).toEqual(['title', 'category']);
  });

  it('complet : toutes les clés', () => {
    expect(
      buildGeneratePayload({
        ...base,
        rarity: 'LR',
        hoursRaw: '6,5',
        comment: '  contexte  ',
        family: 'animal-fantastique',
        register: 'noble',
      })
    ).toEqual({
      title: 'Monter une cuisine',
      category: 'Bricolage',
      rarity: 'LR',
      durationHours: 6.5,
      comment: 'contexte',
      creatureFamily: 'animal-fantastique',
      creatureRegister: 'noble',
    });
  });

  it('omet une durée nulle ou illisible', () => {
    expect('durationHours' in buildGeneratePayload({ ...base, hoursRaw: '0' })).toBe(false);
    expect('durationHours' in buildGeneratePayload({ ...base, hoursRaw: 'abc' })).toBe(false);
  });
});

describe('etabliHint', () => {
  it('donne le type et la rareté choisie', () => {
    expect(etabliHint({ element: 'FIRE' }, 'LR')).toEqual({ typeLabel: 'Feu', rarity: 'LR' });
  });
  it('sans rareté, pas de clé rarity', () => {
    const hint = etabliHint({ element: 'WATER' }, '');
    expect(hint).toEqual({ typeLabel: 'Eau' });
    expect(hint && 'rarity' in hint).toBe(false);
  });
  it('sans catégorie, null', () => {
    expect(etabliHint(null, 'LR')).toBeNull();
  });
});
