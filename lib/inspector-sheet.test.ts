// lib/inspector-sheet.test.ts
// Textes et règles de la fiche de conservation (#195) : note de stade, case verrouillée,
// partition des quêtes figée à l'ouverture, ligne d'achèvement.
import { describe, it, expect } from 'vitest';
import {
  stageNote, stageState, unreachableNote, invariantNote, lockedQuestHint, partitionQuests,
  doneSummary, progressLabel, progressUnit, achievementLine, FROZEN_MESSAGES, NEXT_QUEST_LABEL, READ_ONLY_NOTE,
  SHEET_STAGE_LABELS, type StageNoteContext,
} from './inspector-sheet';
import { formatAchievedDate } from './pantheon-plaque';
import { STAGE_LABELS } from '@/components/card/CardBase';
import type { Quest } from '@/types';

const card = { name_base: 'Coupefer', name_nv1: 'Tranchefer', name_nv2: null, status: 'HAND', hp: 160 } as const;
const ctx = (done: number, total: number, over: Partial<StageNoteContext> = {}): StageNoteContext =>
  ({ card, questsCompleted: done, questsTotal: total, canEdit: true, ...over });

describe('stageNote', () => {
  it('stageNote base', () => expect(stageNote('base', ctx(0, 11))).toEqual({
    when: 'Forme de départ, de 0 à 3 quêtes.', change: 'Coupefer, sa première illustration et sa première légende.' }));
  it('stageNote nv1 atteint, nom connu', () => expect(stageNote('nv1', ctx(7, 11))).toEqual({
    when: 'Atteint à 4 quêtes.', change: 'Nouveau nom (Tranchefer), nouvelle illustration, nouvelle légende.' }));
  it('stageNote nv2 à venir ne dévoile pas le nom', () => expect(stageNote('nv2', ctx(7, 11))).toEqual({
    when: 'À 10 quêtes : encore 3.', change: 'Nouveau nom, nouvelle illustration, nouvelle légende.' }));
  it('stageNote nv2 à venir ne dévoile pas un nom connu', () =>
    expect(stageNote('nv2', ctx(7, 11, { card: { ...card, name_nv2: 'Secret' } })).change).not.toContain('Secret'));
  it('stageNote en Réserve', () => expect(stageNote('nv1', ctx(2, 12, { card: { ...card, status: 'DECK' }, canEdit: false })).when)
    .toBe('À 4 quêtes : encore 2, une fois exposée.'));
  it('stade atteint jamais généré (RG-20)', () => expect(stageNote('nv1', ctx(4, 9, { card: { ...card, name_nv1: null } })).change)
    .toBe('Pas encore généré : « Générer le stade (Nv. 1) » le crée.'));
  it('stade atteint jamais généré hors Exposition : aucun bouton promis', () => {
    const change = stageNote('nv1', ctx(9, 9, { card: { ...card, name_nv1: null, status: 'ARCHIVED' }, canEdit: false })).change;
    expect(change).toBe('Pas encore généré.');
    expect(change).not.toContain('null');
  });
});

describe('stageState', () => {
  it('actuel, atteint, à venir', () => {
    expect(stageState('nv1', 7, 11)).toBe('current');
    expect(stageState('base', 7, 11)).toBe('reached');
    expect(stageState('nv2', 7, 11)).toBe('upcoming');
    expect(stageState('base', 0, 3)).toBe('current');
  });
});

describe('unreachableNote', () => {
  it('premier stade inatteignable, indice si modifiable', () => {
    expect(unreachableNote(ctx(5, 9))).toEqual({ text: 'Pas de Nv. 2 : il faut 10 quêtes, ce projet en a 9.',
      hint: 'Ajouter 1 quête (Modifier) le rendrait atteignable.' });
    expect(unreachableNote(ctx(0, 3))).toEqual({ text: 'Pas de Nv. 1 : il faut 4 quêtes, ce projet en a 3.',
      hint: 'Ajouter 1 quête (Modifier) le rendrait atteignable.' });
    expect(unreachableNote(ctx(0, 3, { canEdit: false }))?.hint).toBeNull();
    expect(unreachableNote(ctx(3, 12))).toBeNull();
  });
  it('pluriel', () => expect(unreachableNote(ctx(0, 7))?.hint).toBe('Ajouter 3 quêtes (Modifier) le rendrait atteignable.'));
});

describe('textes', () => {
  it('invariant', () => expect(invariantNote(160)).toBe('Les PV (160) et les attaques ne changent à aucun stade.'));
  it('case verrouillée', () => {
    expect(lockedQuestHint([{ is_completed: true }, { is_completed: false }, { is_completed: false }]))
      .toBe('Case verrouillée : elle se coche toute seule quand ses 3 sous-étapes sont faites (1 sur 3).');
    expect(lockedQuestHint([{ is_completed: false }]))
      .toBe('Case verrouillée : elle se coche toute seule quand sa sous-étape est faite (0 sur 1).');
  });
  it('libellés', () => {
    expect(doneSummary(1)).toBe('1 quête terminée'); expect(doneSummary(4)).toBe('4 quêtes terminées');
    expect(progressLabel(5, 5)).toBe('5 / 5 quêtes cochées');
    expect(progressUnit(5)).toBe('quêtes cochées');
    expect(progressUnit(1)).toBe('quête cochée');
    expect(progressLabel(0, 1)).toBe(`0 / 1 ${progressUnit(1)}`);
  });
  it('messages', () => {
    expect(FROZEN_MESSAGES).toEqual({ deck: 'Gelées tant que la carte est en Réserve.',
      archived: 'Projet achevé : toutes les quêtes sont cochées, en lecture seule.' });
    expect(NEXT_QUEST_LABEL).toBe('Cocher la prochaine quête');
    expect(READ_ONLY_NOTE).toBe('Lecture seule : la fiche se consulte, rien ne se coche plus.');
  });
  it('libellés de stade identiques à ceux de CardBase', () => expect(SHEET_STAGE_LABELS).toEqual(STAGE_LABELS));
});

describe('partitionQuests', () => {
  it('partition figée à l’ouverture', () => {
    const q = (id: string, o: number, done: boolean) => ({ id, sequence_order: o, is_completed: done }) as Quest;
    const r = partitionQuests([q('b', 2, true), q('a', 1, true), q('c', 3, false)], new Set(['a']));
    expect(r.open.map(x => x.id)).toEqual(['b', 'c']);   // b cochée pendant la visite : reste ouverte
    expect(r.done.map(x => x.id)).toEqual(['a']);
  });
});

describe('achievementLine', () => {
  it('achèvement (date et durée de la PR 3, jamais recalculées ici)', () => {
    const a = '2026-09-14T09:00:00Z';
    expect(achievementLine({ created_at: '2026-08-03T09:00:00Z', archived_at: a })).toBe(`Le ${formatAchievedDate(a)}, en 42 jours.`);
    expect(achievementLine({ created_at: '2026-09-14T08:00:00Z', archived_at: a })).toBe(`Le ${formatAchievedDate(a)}, en moins d’un jour.`);
    expect(achievementLine({ created_at: undefined, archived_at: a })).toBe(`Le ${formatAchievedDate(a)}.`);
    expect(achievementLine({ created_at: '2026-08-03T09:00:00Z', archived_at: null })).toBeNull();
    expect(achievementLine({ created_at: 'n’importe quoi', archived_at: 'illisible' })).toBeNull();
  });
});
