import { describe, it, expect } from 'vitest';
import { billetStub, type BilletKind } from './billet-stub';

describe('billetStub', () => {
  const table: Array<[BilletKind, ReturnType<typeof billetStub>]> = [
    ['login', { label: 'Billet d’entrée', number: 'N° 000417', note: 'Valable de jour comme de nuit', stamp: null, torn: false }],
    ['login-loading', { label: 'Billet d’entrée', number: 'N° 000417', note: 'Talon détaché, à conserver', stamp: 'COMPOSTÉ', torn: true }],
    ['forgot', { label: 'Demande de duplicata', number: 'N° 000417-D', note: 'Pour un billet égaré', stamp: null, torn: false }],
    ['sent', { label: 'Demande de duplicata', number: 'N° 000417-D', note: 'Envoyé par email', stamp: 'ENVOYÉ', torn: false }],
    ['reset', { label: 'Duplicata', number: 'N° 000417-D', note: 'Remplace le billet égaré', stamp: 'DUPLICATA', torn: false }],
    ['offline', { label: 'Billet d’entrée', number: 'N° 000417', note: 'Valable à la réouverture', stamp: 'FERMÉ', torn: false }],
  ];
  it.each(table)('%s', (kind, expected) => expect(billetStub(kind)).toEqual(expected));

  it('aucune date dans les textes (la page offline est précachée)', () => {
    for (const [kind] of table) {
      const s = billetStub(kind);
      expect(`${s.label} ${s.number} ${s.note}`).not.toMatch(/(^|\s)(20\d\d|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)(\s|$)/i);
    }
  });
});
