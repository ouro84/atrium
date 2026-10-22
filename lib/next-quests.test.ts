// lib/next-quests.test.ts
// RG-21 (issue #159) : prochaine action, libellé projet, coche optimiste, issue d'une coche.
import { describe, it, expect } from 'vitest';
import { applyQuestToggle, checkAriaLabel, checkOutcome, checkedToastMessage, getNextAction, projectLabel, toggleFor } from './next-quests';
import type { Quest, QuestStep } from '@/types';

function q(n: number, done = false, steps: QuestStep[] = []): Quest {
  return { id: `q${n}`, card_id: 'c', title: `Quête ${n}`, instruction_details: '', sequence_order: n, is_completed: done, steps };
}

function s(questN: number, n: number, done = false): QuestStep {
  return { id: `q${questN}-s${n}`, quest_id: `q${questN}`, label: `Sous-étape ${n}`, sequence_order: n, is_completed: done };
}

describe('getNextAction (RG-21)', () => {
  it('quête sans sous-étape → la quête elle-même', () => {
    expect(getNextAction([q(1), q(2)])).toEqual({ kind: 'quest', questId: 'q1', label: 'Quête 1' });
  });

  it('sous-étapes partiellement cochées → première sous-étape non cochée', () => {
    expect(getNextAction([q(1, false, [s(1, 1, true), s(1, 2), s(1, 3)])])).toEqual({
      kind: 'step', questId: 'q1', stepId: 'q1-s2', label: 'Sous-étape 2', questTitle: 'Quête 1',
    });
  });

  it('première quête cochée → la suivante', () => {
    expect(getNextAction([q(1, true), q(2)])).toMatchObject({ kind: 'quest', questId: 'q2' });
  });

  it('suit sequence_order, pas l’ordre du tableau', () => {
    expect(getNextAction([q(3), q(1, true), q(2)])).toMatchObject({ questId: 'q2' });
    expect(getNextAction([q(1, false, [s(1, 3), s(1, 2)])])).toMatchObject({ stepId: 'q1-s2' });
  });

  it('quête dont toutes les sous-étapes sont cochées → passée (RG-07, état dérivé)', () => {
    expect(getNextAction([q(1, false, [s(1, 1, true)]), q(2)])).toMatchObject({ questId: 'q2' });
  });

  it('tout coché ou aucune quête → null', () => {
    expect(getNextAction([q(1, true)])).toBeNull();
    expect(getNextAction([])).toBeNull();
  });
});

describe('projectLabel', () => {
  it('origin_title en priorité', () => {
    expect(projectLabel({ origin_title: 'Refaire le garage', name_base: 'Gargouille' })).toBe('Refaire le garage');
  });

  it('repli sur name_base si origin_title est absent ou vide', () => {
    expect(projectLabel({ origin_title: null, name_base: 'Gargouille' })).toBe('Gargouille');
    expect(projectLabel({ origin_title: '   ', name_base: 'Gargouille' })).toBe('Gargouille');
  });

  it('40 caractères : gardé tel quel ; au-delà : 39 caractères + « … »', () => {
    expect(projectLabel({ origin_title: 'a'.repeat(40), name_base: 'x' })).toBe('a'.repeat(40));
    expect(projectLabel({ origin_title: 'a'.repeat(41), name_base: 'x' })).toBe(`${'a'.repeat(39)}…`);
  });

  it('ne coupe pas un emoji en deux', () => {
    const label = projectLabel({ origin_title: '🔨'.repeat(45), name_base: 'x' });
    expect(Array.from(label)).toHaveLength(40);
    expect(label).toBe(`${'🔨'.repeat(39)}…`);
  });

  it('ne coupe pas un emoji composé (drapeau, séquence ZWJ) à la troncature', () => {
    expect(projectLabel({ origin_title: `${'a'.repeat(38)}🇫🇷bcd`, name_base: 'x' })).toBe(`${'a'.repeat(38)}🇫🇷…`);
    const family = '👨‍👩‍👧';
    expect(projectLabel({ origin_title: `${'a'.repeat(38)}${family}bcd`, name_base: 'x' })).toBe(`${'a'.repeat(38)}${family}…`);
    expect(projectLabel({ origin_title: `${'a'.repeat(39)}${family}`, name_base: 'x' })).toBe(`${'a'.repeat(39)}${family}`);
  });
});

describe('toggleFor', () => {
  it('quête → toggleQuest ; sous-étape → toggleStep', () => {
    expect(toggleFor({ kind: 'quest', questId: 'q1', label: 'Q' }, true))
      .toEqual({ type: 'toggleQuest', questId: 'q1', completed: true });
    expect(toggleFor({ kind: 'step', questId: 'q1', stepId: 'q1-s1', label: 'S', questTitle: 'Q' }, false))
      .toEqual({ type: 'toggleStep', stepId: 'q1-s1', questId: 'q1', completed: false });
  });
});

describe('applyQuestToggle', () => {
  it('coche une quête sans sous-étape', () => {
    const after = applyQuestToggle([q(1), q(2)], { type: 'toggleQuest', questId: 'q1', completed: true });
    expect(after.map(x => x.is_completed)).toEqual([true, false]);
  });

  it('dernière sous-étape cochée → quête complétée ; décochée → quête rouverte (RG-07)', () => {
    const before = [q(1, false, [s(1, 1, true), s(1, 2)])];
    const done = applyQuestToggle(before, { type: 'toggleStep', stepId: 'q1-s2', questId: 'q1', completed: true });
    expect(done[0].is_completed).toBe(true);
    const undone = applyQuestToggle(done, { type: 'toggleStep', stepId: 'q1-s2', questId: 'q1', completed: false });
    expect(undone[0].is_completed).toBe(false);
  });
});

describe('checkOutcome', () => {
  it('coche sans changement de stade → plain', () => {
    const before = [q(1), q(2), q(3)];
    const after = applyQuestToggle(before, { type: 'toggleQuest', questId: 'q1', completed: true });
    expect(checkOutcome(before, after)).toEqual({ kind: 'plain' });
  });

  it('4e quête cochée (seuil absolu RG-04) → montée en Nv1', () => {
    const before = [q(1, true), q(2, true), q(3, true), q(4), q(5), q(6)];
    const after = applyQuestToggle(before, { type: 'toggleQuest', questId: 'q4', completed: true });
    expect(checkOutcome(before, after)).toEqual({ kind: 'stage', stage: 'nv1' });
  });

  it('dernière quête cochée → archive', () => {
    const before = [q(1, true), q(2)];
    const after = applyQuestToggle(before, { type: 'toggleQuest', questId: 'q2', completed: true });
    expect(checkOutcome(before, after)).toEqual({ kind: 'archive' });
  });

  it('décoche qui rétrograde → plain (jamais de célébration à la baisse)', () => {
    const before = [q(1, true), q(2, true), q(3, true), q(4, true), q(5), q(6)];
    const after = applyQuestToggle(before, { type: 'toggleQuest', questId: 'q4', completed: false });
    expect(checkOutcome(before, after)).toEqual({ kind: 'plain' });
  });
});

// Texte du toast de coche et nom accessible de la case (#190).
describe('checkedToastMessage / checkAriaLabel (#190)', () => {
  it('toast nommé', () => {
    expect(checkedToastMessage('Poncer les murs')).toBe('Cochée : Poncer les murs');
  });

  it('carte assoupie : la lumière se rallume', () => {
    expect(checkedToastMessage('Poncer les murs', 'Alpha')).toBe('Cochée : Poncer les murs — la lumière se rallume sur Alpha');
  });

  it('nom accessible de la case, identique à l’ancien bandeau', () => {
    expect(checkAriaLabel('Étape 1', 'Projet bandeau')).toBe('Cocher « Étape 1 » — Projet bandeau');
  });
});
