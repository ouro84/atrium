// lib/quest-edit.test.ts
// RG-19 : validation, recalcul honnête (rétrogradation, décoche par ajout,
// passage en mode manuel, complétion par suppression, archivage) et textes
// de confirmation (tableau « Textes » de docs/features/edition-quetes.md).

import { describe, it, expect } from 'vitest';
import {
  validateQuestTitle,
  validateQuestDetails,
  validateStepLabel,
  nextSequenceOrder,
  applyQuestEdit,
  editImpact,
  isStageRise,
  editConfirmation,
  missingReachableStages,
  isTempId,
  EDIT_MESSAGES,
} from '@/lib/quest-edit';
import type { Quest, QuestStep } from '@/types';

function q(id: string, order: number, done = false, steps?: QuestStep[]): Quest {
  return { id, card_id: 'c1', title: `Quête ${id}`, instruction_details: '', sequence_order: order, is_completed: done, steps };
}
function s(id: string, questId: string, order: number, done = false): QuestStep {
  return { id, quest_id: questId, sequence_order: order, label: `Étape ${id}`, is_completed: done };
}
// n quêtes, les `done` premières cochées.
function quests(n: number, done: number): Quest[] {
  return Array.from({ length: n }, (_, i) => q(`q${i + 1}`, i + 1, i < done));
}

describe('validateurs (RG-19 — champs)', () => {
  it('titre : espaces de bord retirés', () => {
    expect(validateQuestTitle('  Poncer  ')).toEqual({ value: 'Poncer' });
  });
  it('titre vide ou blanc → obligatoire', () => {
    expect(validateQuestTitle('   ')).toEqual({ error: EDIT_MESSAGES.titleRequired });
    expect(validateQuestTitle(undefined)).toEqual({ error: EDIT_MESSAGES.titleRequired });
  });
  it('titre : 120 caractères acceptés, 121 refusés', () => {
    expect(validateQuestTitle('a'.repeat(120))).toEqual({ value: 'a'.repeat(120) });
    expect(validateQuestTitle('a'.repeat(121))).toEqual({ error: EDIT_MESSAGES.titleTooLong });
  });
  it('détail : optionnel, 2000 max', () => {
    expect(validateQuestDetails('')).toEqual({ value: '' });
    expect(validateQuestDetails(null)).toEqual({ value: '' });
    expect(validateQuestDetails('b'.repeat(2000))).toEqual({ value: 'b'.repeat(2000) });
    expect(validateQuestDetails('b'.repeat(2001))).toEqual({ error: EDIT_MESSAGES.detailsTooLong });
  });
  it('libellé de sous-étape : 1–120', () => {
    expect(validateStepLabel(' x ')).toEqual({ value: 'x' });
    expect(validateStepLabel('')).toEqual({ error: EDIT_MESSAGES.labelRequired });
    expect(validateStepLabel('c'.repeat(121))).toEqual({ error: EDIT_MESSAGES.labelTooLong });
  });
});

describe('nextSequenceOrder', () => {
  it('max + 1, trous conservés', () => {
    expect(nextSequenceOrder([{ sequence_order: 1 }, { sequence_order: 7 }])).toBe(8);
  });
  it('liste vide → 1', () => {
    expect(nextSequenceOrder([])).toBe(1);
  });
});

describe('applyQuestEdit — recalcul RG-19 / RG-07', () => {
  it('ajout de quête : en fin de liste, non cochée, sans sous-étape', () => {
    const after = applyQuestEdit(quests(2, 0), { type: 'addQuest', tempId: 'tmp-1', title: 'Nouvelle' });
    expect(after.at(-1)).toMatchObject({ id: 'tmp-1', title: 'Nouvelle', sequence_order: 3, is_completed: false, steps: [] });
  });
  it('supprimer une quête cochée retire sa progression (rétrogradation Nv1 → Base)', () => {
    const before = quests(6, 4);
    const after = applyQuestEdit(before, { type: 'deleteQuest', questId: 'q1' });
    expect(editImpact(before, after)).toEqual({ stageBefore: 'nv1', stageAfter: 'base', completes: false });
  });
  it('ajouter une sous-étape non cochée à une quête cochée la décoche', () => {
    const before = [q('q1', 1, true), q('q2', 2)];
    const after = applyQuestEdit(before, { type: 'addStep', questId: 'q1', tempId: 'tmp-s', label: 'Vérifier' });
    expect(after[0].is_completed).toBe(false);
    expect(after[0].steps).toEqual([{ id: 'tmp-s', quest_id: 'q1', sequence_order: 1, label: 'Vérifier', is_completed: false }]);
  });
  it('supprimer la dernière sous-étape repasse la quête en mode manuel, is_completed conservé', () => {
    const before = [q('q1', 1, true, [s('s1', 'q1', 1, true)]), q('q2', 2)];
    const after = applyQuestEdit(before, { type: 'deleteStep', questId: 'q1', stepId: 's1' });
    expect(after[0].steps).toEqual([]);
    expect(after[0].is_completed).toBe(true);
  });
  it('supprimer la seule sous-étape non cochée complète la quête', () => {
    const before = [q('q1', 1, false, [s('s1', 'q1', 1, true), s('s2', 'q1', 2, false)]), q('q2', 2)];
    const after = applyQuestEdit(before, { type: 'deleteStep', questId: 'q1', stepId: 's2' });
    expect(after[0].is_completed).toBe(true);
  });
  it('supprimer la seule quête non cochée complète la carte (archivage)', () => {
    const before = quests(3, 2);
    const after = applyQuestEdit(before, { type: 'deleteQuest', questId: 'q3' });
    expect(editImpact(before, after).completes).toBe(true);
  });
  it('renommages : titre, détail et libellé remplacés, état inchangé', () => {
    const before = [q('q1', 1, true, [s('s1', 'q1', 1, true)])];
    const a = applyQuestEdit(before, { type: 'updateQuest', questId: 'q1', title: 'T', details: 'D' });
    expect(a[0]).toMatchObject({ title: 'T', instruction_details: 'D', is_completed: true });
    const b = applyQuestEdit(a, { type: 'updateStep', questId: 'q1', stepId: 's1', label: 'L' });
    expect(b[0].steps?.[0]).toMatchObject({ label: 'L', is_completed: true });
  });
  it('ne mute jamais le tableau reçu', () => {
    const before = quests(2, 0);
    const snapshot = JSON.stringify(before);
    applyQuestEdit(before, { type: 'deleteQuest', questId: 'q1' });
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});

describe('isStageRise', () => {
  it('hausse uniquement', () => {
    expect(isStageRise('base', 'nv1')).toBe(true);
    expect(isStageRise('nv1', 'nv2')).toBe(true);
    expect(isStageRise('nv1', 'base')).toBe(false);
    expect(isStageRise('nv1', 'nv1')).toBe(false);
  });
});

describe('editConfirmation — textes de la fiche', () => {
  it('quête non cochée avec 2 sous-étapes', () => {
    const before = [q('q1', 1, false, [s('s1', 'q1', 1), s('s2', 'q1', 2)]), q('q2', 2)];
    expect(editConfirmation(before, { type: 'deleteQuest', questId: 'q1' })).toEqual({
      title: 'Supprimer la quête ?',
      description: '« Quête q1 » et ses 2 sous-étapes seront supprimées.',
      confirmLabel: 'Supprimer',
    });
  });
  it('quête non cochée avec une seule sous-étape', () => {
    const before = [q('q1', 1, false, [s('s1', 'q1', 1)]), q('q2', 2)];
    expect(editConfirmation(before, { type: 'deleteQuest', questId: 'q1' })?.description)
      .toBe('« Quête q1 » et sa sous-étape seront supprimées.');
  });
  it('quête non cochée sans sous-étape', () => {
    expect(editConfirmation(quests(2, 0), { type: 'deleteQuest', questId: 'q1' })?.description)
      .toBe('« Quête q1 » sera supprimée.');
  });
  it('quête cochée sans rétrogradation', () => {
    expect(editConfirmation(quests(3, 1), { type: 'deleteQuest', questId: 'q1' })).toEqual({
      title: 'Supprimer une quête terminée ?',
      description: '« Quête q1 » est cochée : sa progression sera perdue.',
      confirmLabel: 'Supprimer',
    });
  });
  it('quête cochée avec rétrogradation : la phrase de stade est ajoutée', () => {
    expect(editConfirmation(quests(12, 10), { type: 'deleteQuest', questId: 'q1' })?.description)
      .toBe('« Quête q1 » est cochée : sa progression sera perdue. La carte redescendra au stade Niveau 1.');
  });
  it('suppression qui termine le projet', () => {
    expect(editConfirmation(quests(3, 2), { type: 'deleteQuest', questId: 'q3' })).toEqual({
      title: 'Terminer le projet ?',
      description: 'Toutes les quêtes restantes sont cochées : cette suppression termine le projet et la carte rejoindra le Panthéon.',
      confirmLabel: 'Supprimer et terminer',
    });
  });
  it('sous-étape : suppression sans effet de stade → aucune confirmation', () => {
    const before = [q('q1', 1, false, [s('s1', 'q1', 1), s('s2', 'q1', 2)]), q('q2', 2)];
    expect(editConfirmation(before, { type: 'deleteStep', questId: 'q1', stepId: 's1' })).toBeNull();
  });
  it('sous-étape : suppression qui fait monter le stade', () => {
    // 3 quêtes cochées + q4 dont la seule sous-étape non cochée est s2 → 4 cochées → Nv1.
    const before = [...quests(3, 3), q('q4', 4, false, [s('s1', 'q4', 1, true), s('s2', 'q4', 2)]), q('q5', 5)];
    expect(editConfirmation(before, { type: 'deleteStep', questId: 'q4', stepId: 's2' })).toEqual({
      title: 'Changer de stade ?',
      description: 'La carte montera au stade Niveau 1.',
      confirmLabel: 'Continuer',
    });
  });
  it('sous-étape : ajout qui fait redescendre le stade', () => {
    const before = [...quests(4, 4), q('q5', 5)];
    expect(editConfirmation(before, { type: 'addStep', questId: 'q1', tempId: 'tmp-1', label: 'x' })).toEqual({
      title: 'Changer de stade ?',
      description: 'La carte redescendra au stade Base.',
      confirmLabel: 'Continuer',
    });
  });
  it('sous-étape : suppression qui termine le projet', () => {
    const before = [q('q1', 1, true), q('q2', 2, false, [s('s1', 'q2', 1, true), s('s2', 'q2', 2)])];
    expect(editConfirmation(before, { type: 'deleteStep', questId: 'q2', stepId: 's2' })?.confirmLabel)
      .toBe('Supprimer et terminer');
  });
  it('ajout de quête et renommages : jamais de confirmation', () => {
    expect(editConfirmation(quests(2, 1), { type: 'addQuest', tempId: 'tmp-1', title: 'x' })).toBeNull();
    expect(editConfirmation(quests(2, 1), { type: 'updateQuest', questId: 'q1', title: 'x', details: '' })).toBeNull();
  });
});

describe('missingReachableStages (RG-20)', () => {
  it('stade atteignable sans contenu → à générer', () => {
    expect(missingReachableStages({ name_nv1: null, name_nv2: null }, 4)).toEqual(['nv1']);
    expect(missingReachableStages({ name_nv1: 'A', name_nv2: null }, 10)).toEqual(['nv2']);
    expect(missingReachableStages({ name_nv1: null, name_nv2: null }, 10)).toEqual(['nv1', 'nv2']);
  });
  it('stade inatteignable ou déjà généré → rien', () => {
    expect(missingReachableStages({ name_nv1: null, name_nv2: null }, 3)).toEqual([]);
    expect(missingReachableStages({ name_nv1: 'A', name_nv2: 'B' }, 12)).toEqual([]);
  });
});

describe('isTempId', () => {
  it('reconnaît les ids optimistes', () => {
    expect(isTempId('tmp-3')).toBe(true);
    expect(isTempId('5b0c…')).toBe(false);
  });
});
