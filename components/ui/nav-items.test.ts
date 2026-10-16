import { describe, it, expect } from 'vitest';
import { TAB_ITEMS, ROOM_ITEMS, isActive } from './nav-items';

describe('nav-items', () => {
  it('ordonne les onglets avec Atelier au centre', () => {
    expect(TAB_ITEMS.map(i => i.label)).toEqual(['Exposition', 'Réserve', 'Atelier', 'Panthéon', 'Profil']);
    expect(TAB_ITEMS[2].href).toBe('/atelier');
  });
  it('garde les trois salles pour la barre du haut', () => {
    expect(ROOM_ITEMS.map(i => i.href)).toEqual(['/exposition', '/reserve', '/pantheon']);
  });
  it.each([
    ['/reserve', '/reserve', true],
    ['/reserve/x', '/reserve', true],
    ['/atelier', '/atelier', true],
    ['/profil', '/pantheon', false],
    ['/reserve-old', '/reserve', false],
    ['/', '/exposition', false],
  ])('isActive(%s, %s) = %s', (pathname, href, expected) => {
    expect(isActive(pathname, href)).toBe(expected);
  });
});
