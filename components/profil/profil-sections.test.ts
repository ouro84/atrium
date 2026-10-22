import { describe, it, expect } from 'vitest';
import { PROFIL_SECTIONS, feuilletAnchor, getProfilSection, sheetVariant } from './profil-sections';

describe('PROFIL_SECTIONS', () => {
  it('six feuillets dans l’ordre fixe', () => {
    expect(PROFIL_SECTIONS.map(s => s.title)).toEqual([
      'Identité',
      'Statistiques',
      'Apparence',
      'Catégories',
      'Dodojo',
      'Session',
    ]);
    expect(PROFIL_SECTIONS.map(s => s.headingId)).toEqual([
      'profil-identite',
      'profil-stats',
      'profil-apparence',
      'profil-categories',
      'profil-dodojo',
      'profil-session',
    ]);
    expect(PROFIL_SECTIONS.map(s => s.numeral)).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI']);
  });

  it('chaque intro est non vide et sans point d’exclamation', () => {
    for (const s of PROFIL_SECTIONS) {
      expect(s.intro.length, s.key).toBeGreaterThan(0);
      expect(s.intro, s.key).not.toContain('!');
    }
  });

  it('getProfilSection retrouve un feuillet par sa clé', () => {
    expect(getProfilSection('session').title).toBe('Session');
    expect(getProfilSection('dodojo').headingId).toBe('profil-dodojo');
  });
});

describe('feuilletAnchor', () => {
  it('remplace le préfixe profil- par feuillet-', () => {
    expect(feuilletAnchor('profil-stats')).toBe('feuillet-stats');
  });

  it('les six ancres sont distinctes', () => {
    const anchors = PROFIL_SECTIONS.map(s => feuilletAnchor(s.headingId));
    expect(new Set(anchors).size).toBe(6);
  });
});

describe('sheetVariant', () => {
  it('stable pour un même identifiant, dans 1..4', () => {
    for (const s of PROFIL_SECTIONS) {
      const v = sheetVariant(s.headingId);
      expect(v).toBe(sheetVariant(s.headingId));
      expect([1, 2, 3, 4]).toContain(v);
    }
  });

  it('atteint les quatre papiers sur 200 identifiants', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) seen.add(sheetVariant(`x-${i}`));
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
  });
});
