// lib/inspector-rules.test.ts
// Issue #192 : actions de la fiche déduites du seul statut de la carte (RG-03, RG-06).
import { describe, it, expect } from 'vitest';
import { inspectorRules, INSPECTOR_MESSAGES } from './inspector-rules';
import { MAX_HAND } from './hand';

describe('inspectorRules (#192)', () => {
  it('DECK : exposer et supprimer', () => {
    expect(inspectorRules('DECK')).toEqual({ canExpose: true, canDelete: true });
  });

  it('ARCHIVED : supprimer seulement', () => {
    expect(inspectorRules('ARCHIVED')).toEqual({ canExpose: false, canDelete: true });
  });

  it('HAND : ni exposer ni supprimer (RG-06)', () => {
    expect(inspectorRules('HAND')).toEqual({ canExpose: false, canDelete: false });
  });
});

describe('INSPECTOR_MESSAGES (#192)', () => {
  it('raison d’une Exposition pleine construite avec MAX_HAND', () => {
    expect(INSPECTOR_MESSAGES.fullReason).toBe(
      'L’Exposition est pleine (5 sur 5) : remise d’abord une carte pour exposer celle-ci.'
    );
    expect(INSPECTOR_MESSAGES.fullReason).toContain(String(MAX_HAND));
  });

  it('note de gel avec la progression', () => {
    expect(INSPECTOR_MESSAGES.frozenNote(2, 7)).toBe(
      'En Réserve, ses quêtes sont gelées. Expose-la pour reprendre là où tu l’as laissée (2 sur 7).'
    );
  });

  it('noms accessibles du bouton Exposer', () => {
    expect(INSPECTOR_MESSAGES.exposeLabel('Gelée')).toBe('Exposer Gelée');
    expect(INSPECTOR_MESSAGES.exposeFullLabel('Gelée')).toBe('Exposer Gelée · complet');
  });

  it('libellés fixes', () => {
    expect(INSPECTOR_MESSAGES).toMatchObject({
      menuLabel: 'Actions de la carte',
      deleteItem: 'Supprimer…',
      expose: 'Exposer',
      exposeFull: 'Exposer · complet',
      exposePending: 'Exposition en cours…',
      exposed: 'Carte exposée en Exposition',
      deleted: 'Carte supprimée',
      seeExposition: 'Voir l’Exposition',
    });
  });
});
