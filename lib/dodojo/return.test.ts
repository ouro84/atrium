import { describe, it, expect, vi } from 'vitest';
import { parseSeenStages, stageRises, syncReturnMessage, type SyncEvent } from './return';

const ev = (o: Partial<SyncEvent>): SyncEvent => ({
  syncedAt: '2026-10-15T21:00:00.000Z', cardId: 'c1', cardLabel: 'Salle de bain', archived: false, ...o,
});

describe('syncReturnMessage', () => {
  it('première visite → aucun toast', () => {
    expect(syncReturnMessage([ev({})], null)).toBeNull();
  });
  it('compte les éléments synchronisés depuis la dernière visite', () => {
    expect(syncReturnMessage([ev({}), ev({ syncedAt: '2026-10-14T21:00:00.000Z' })], '2026-10-15T08:00:00.000Z')).toBe(
      '1 élément(s) coché(s) via Dodojo depuis ta dernière visite.'
    );
  });
  it('rien de neuf → aucun toast', () => {
    expect(syncReturnMessage([ev({})], '2026-10-16T08:00:00.000Z')).toBeNull();
  });
  it('carte archivée annoncée (une, puis plusieurs)', () => {
    const since = '2026-10-15T08:00:00.000Z';
    expect(syncReturnMessage([ev({ archived: true }), ev({ archived: true })], since)).toBe(
      '2 élément(s) coché(s) via Dodojo depuis ta dernière visite. « Salle de bain » a rejoint le Panthéon.'
    );
    expect(syncReturnMessage([ev({ archived: true }), ev({ cardId: 'c2', cardLabel: 'Jardin', archived: true })], since)).toBe(
      '2 élément(s) coché(s) via Dodojo depuis ta dernière visite. 2 cartes ont rejoint le Panthéon.'
    );
  });
});

describe('parseSeenStages', () => {
  it('valide, filtre les stades inconnus, tolère le JSON cassé', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(parseSeenStages('{"c1":"nv1","c2":"shiny","c3":3}')).toEqual({ c1: 'nv1' });
    expect(parseSeenStages('{oops')).toEqual({});
    expect(parseSeenStages(null)).toEqual({});
  });
});

describe('stageRises', () => {
  it('seulement les hausses de cartes déjà vues', () => {
    expect(stageRises({ c1: 'base', c2: 'nv2', c3: 'nv1' }, { c1: 'nv1', c2: 'nv1', c3: 'nv1', c4: 'nv2' })).toEqual(['c1']);
  });
});
