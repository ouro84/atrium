import { describe, it, expect } from 'vitest';
import { getInitials, AVATAR_CLASSES } from './profile';

describe('getInitials', () => {
  it('P-01 : prénom + nom → initiales majuscules', () => {
    expect(getInitials('Jean', 'Dupont', 'jean@test.local')).toBe('JD');
  });

  it('P-02 : prénom seul → 1re lettre du prénom + fallback vide ignoré', () => {
    expect(getInitials('Jean', undefined, 'jean@test.local')).toBe('J');
  });

  it('P-03 : ni prénom ni nom → 2 premières lettres de l’email en majuscules', () => {
    expect(getInitials(undefined, undefined, 'arnaud@test.local')).toBe('AR');
  });

  it('P-04 : rien du tout → chaîne vide', () => {
    expect(getInitials(undefined, undefined, undefined)).toBe('');
  });

  it('P-05 : espaces vides traités comme absents', () => {
    expect(getInitials('  ', '  ', 'jean@test.local')).toBe('JE');
  });
});

describe('AVATAR_CLASSES', () => {
  it('avatar pourpre unique, jamais une couleur de type (#196)', () => {
    expect(AVATAR_CLASSES).toBe('bg-primary text-on-primary');
    expect(AVATAR_CLASSES).not.toMatch(/type-/);
  });
});
