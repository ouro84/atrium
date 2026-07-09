import { describe, it, expect } from 'vitest';
import { getInitials, getAvatarColor, AVATAR_COLORS } from './profile';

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

describe('getAvatarColor', () => {
  it('P-06 : déterministe — même userId → même couleur', () => {
    expect(getAvatarColor('user-abc')).toBe(getAvatarColor('user-abc'));
  });

  it('P-07 : retourne toujours une couleur de la palette fixe', () => {
    expect(AVATAR_COLORS).toContain(getAvatarColor('user-xyz'));
  });

  it('P-08 : deux userId différents peuvent donner des couleurs différentes', () => {
    const colors = new Set(['user-1', 'user-2', 'user-3', 'user-4', 'user-5', 'user-6', 'user-7'].map(getAvatarColor));
    expect(colors.size).toBeGreaterThan(1);
  });
});
