import { describe, it, expect } from 'vitest';
import {
  buildSendPlan, formatSentDate, isSent, nextActionInDodojo, taskTitle, truncateToLength, DODOJO_TITLE_MAX,
} from './send';
import type { Quest, QuestStep } from '@/types';

const CARD = { origin_title: 'Rénover la salle de bain', name_base: 'Aquaflamme' };

function step(o: Partial<QuestStep> & Pick<QuestStep, 'id' | 'sequence_order' | 'label'>): QuestStep {
  return { quest_id: 'q1', is_completed: false, dodojo_task_id: null, dodojo_sent_at: null, ...o };
}

function quest(o: Partial<Quest> = {}): Quest {
  return {
    id: 'q1', card_id: 'c1', title: 'Poser le carrelage', instruction_details: '', sequence_order: 1,
    is_completed: false, dodojo_task_id: null, dodojo_sent_at: null, steps: [], ...o,
  };
}

describe('taskTitle', () => {
  it('premier niveau : « libellé · projet »', () => {
    expect(taskTitle('Poser le carrelage', 'Rénover la salle de bain')).toBe('Poser le carrelage · Rénover la salle de bain');
  });
  it('sous-tâche : libellé seul', () => {
    expect(taskTitle('  Acheter la colle  ', null)).toBe('Acheter la colle');
  });
  it('trop long : seule la partie libellé est tronquée, total ≤ 140', () => {
    const title = taskTitle('a'.repeat(200), 'Projet');
    expect(title.length).toBeLessThanOrEqual(DODOJO_TITLE_MAX);
    expect(title.endsWith('… · Projet')).toBe(true);
  });
  it('emoji : jamais de graphème coupé, total ≤ 140 en .length', () => {
    const title = taskTitle('👨‍👩‍👧'.repeat(30), 'Projet');
    expect(title.length).toBeLessThanOrEqual(DODOJO_TITLE_MAX);
    expect(title.replace('… · Projet', '').replaceAll('👨‍👩‍👧', '')).toBe('');
  });
  it('projet de 40 graphèmes à 8 unités : total ≤ 140, libellé intact, aucun graphème coupé', () => {
    const family = '👨‍👩‍👧';
    const title = taskTitle('Poser le carrelage', family.repeat(40));
    expect(title.length).toBeLessThanOrEqual(DODOJO_TITLE_MAX);
    expect(title.startsWith('Poser le carrelage · ')).toBe(true);
    const projectPart = title.slice('Poser le carrelage · '.length);
    expect(projectPart.endsWith('…')).toBe(true);
    expect(projectPart.slice(0, -1).replaceAll(family, '')).toBe('');
  });
});

describe('truncateToLength', () => {
  it('texte court inchangé', () => {
    expect(truncateToLength('abc', 10)).toBe('abc');
  });
  it('coupe avec « … » sans dépasser', () => {
    expect(truncateToLength('abcdefghij', 5)).toBe('abcd…');
  });
  it('max < 1 → chaîne vide, jamais « … » seul', () => {
    expect(truncateToLength('abc', 0)).toBe('');
  });
});

describe('isSent', () => {
  it('quête sans sous-étape : id présent', () => {
    expect(isSent(quest(), { kind: 'quest', questId: 'q1' })).toBe(false);
    expect(isSent(quest({ dodojo_task_id: 't1' }), { kind: 'quest', questId: 'q1' })).toBe(true);
  });
  it('quête à sous-étapes : quête ET sous-étapes non cochées envoyées', () => {
    const steps = [
      step({ id: 's1', sequence_order: 1, label: 'A', dodojo_task_id: 't-s1' }),
      step({ id: 's2', sequence_order: 2, label: 'B', is_completed: true }),
      step({ id: 's3', sequence_order: 3, label: 'C' }),
    ];
    expect(isSent(quest({ dodojo_task_id: 't1', steps }), { kind: 'quest', questId: 'q1' })).toBe(false);
    steps[2] = { ...steps[2], dodojo_task_id: 't-s3' };
    expect(isSent(quest({ dodojo_task_id: 't1', steps }), { kind: 'quest', questId: 'q1' })).toBe(true);
  });
  it('sous-étape : son propre id', () => {
    const steps = [step({ id: 's1', sequence_order: 1, label: 'A', dodojo_task_id: 't-s1' })];
    expect(isSent(quest({ steps }), { kind: 'step', questId: 'q1', stepId: 's1' })).toBe(true);
  });
});

describe('buildSendPlan', () => {
  it('quête sans sous-étape → une tâche titrée avec le projet', () => {
    expect(buildSendPlan(CARD, quest(), { kind: 'quest', questId: 'q1' }, 'send')).toEqual({
      ok: true,
      tasks: [{ table: 'quests', id: 'q1', title: 'Poser le carrelage · Rénover la salle de bain', underQuest: false }],
    });
  });

  it('quête à sous-étapes → tâche + sous-tâches non cochées, dans l’ordre, libellé seul', () => {
    const steps = [
      step({ id: 's2', sequence_order: 2, label: 'Coller' }),
      step({ id: 's1', sequence_order: 1, label: 'Acheter la colle' }),
      step({ id: 's3', sequence_order: 3, label: 'Jointer', is_completed: true }),
    ];
    expect(buildSendPlan(CARD, quest({ steps }), { kind: 'quest', questId: 'q1' }, 'send')).toEqual({
      ok: true,
      tasks: [
        { table: 'quests', id: 'q1', title: 'Poser le carrelage · Rénover la salle de bain', underQuest: false },
        { table: 'quest_steps', id: 's1', title: 'Acheter la colle', underQuest: true },
        { table: 'quest_steps', id: 's2', title: 'Coller', underQuest: true },
      ],
    });
  });

  it('reprise d’un envoi partiel : seulement ce qui manque', () => {
    const steps = [
      step({ id: 's1', sequence_order: 1, label: 'Acheter la colle', dodojo_task_id: 't-s1' }),
      step({ id: 's2', sequence_order: 2, label: 'Coller' }),
    ];
    expect(buildSendPlan(CARD, quest({ dodojo_task_id: 't1', steps }), { kind: 'quest', questId: 'q1' }, 'send')).toEqual({
      ok: true,
      tasks: [{ table: 'quest_steps', id: 's2', title: 'Coller', underQuest: true }],
    });
  });

  it('renvoi : tout est recréé', () => {
    const steps = [step({ id: 's1', sequence_order: 1, label: 'Acheter la colle', dodojo_task_id: 't-s1' })];
    const plan = buildSendPlan(CARD, quest({ dodojo_task_id: 't1', steps }), { kind: 'quest', questId: 'q1' }, 'resend');
    expect(plan.ok && plan.tasks.map(t => t.id)).toEqual(['q1', 's1']);
  });

  it('tout déjà envoyé en mode send → alreadySent', () => {
    expect(buildSendPlan(CARD, quest({ dodojo_task_id: 't1' }), { kind: 'quest', questId: 'q1' }, 'send')).toEqual({
      ok: false,
      reason: 'alreadySent',
    });
  });

  it('sous-étape seule → une tâche de premier niveau avec le projet', () => {
    const steps = [step({ id: 's1', sequence_order: 1, label: 'Acheter la colle' })];
    expect(buildSendPlan(CARD, quest({ steps }), { kind: 'step', questId: 'q1', stepId: 's1' }, 'send')).toEqual({
      ok: true,
      tasks: [{ table: 'quest_steps', id: 's1', title: 'Acheter la colle · Rénover la salle de bain', underQuest: false }],
    });
  });

  it('élément coché → completed', () => {
    const steps = [step({ id: 's1', sequence_order: 1, label: 'A', is_completed: true })];
    expect(buildSendPlan(CARD, quest({ is_completed: true }), { kind: 'quest', questId: 'q1' }, 'send')).toEqual({
      ok: false,
      reason: 'completed',
    });
    expect(buildSendPlan(CARD, quest({ steps }), { kind: 'step', questId: 'q1', stepId: 's1' }, 'send')).toEqual({
      ok: false,
      reason: 'completed',
    });
  });

  it('sous-étape inconnue → notFound', () => {
    expect(buildSendPlan(CARD, quest(), { kind: 'step', questId: 'q1', stepId: 'nope' }, 'send')).toEqual({
      ok: false,
      reason: 'notFound',
    });
  });

  it('projet absent : repli sur name_base', () => {
    const plan = buildSendPlan({ origin_title: null, name_base: 'Aquaflamme' }, quest(), { kind: 'quest', questId: 'q1' }, 'send');
    expect(plan.ok && plan.tasks[0].title).toBe('Poser le carrelage · Aquaflamme');
  });
});

describe('nextActionInDodojo', () => {
  const steps = [step({ id: 's1', sequence_order: 1, label: 'A', dodojo_task_id: 't-s1' })];
  const quests = [quest({ steps }), quest({ id: 'q2', title: 'Peindre', dodojo_task_id: 't2' })];
  it('lit l’id de la sous-étape ou de la quête de la prochaine action', () => {
    expect(nextActionInDodojo(quests, { kind: 'step', questId: 'q1', stepId: 's1', label: 'A', questTitle: 'Poser le carrelage' })).toBe(true);
    expect(nextActionInDodojo(quests, { kind: 'quest', questId: 'q2', label: 'Peindre' })).toBe(true);
    expect(nextActionInDodojo([quest()], { kind: 'quest', questId: 'q1', label: 'x' })).toBe(false);
  });
});

describe('formatSentDate', () => {
  it('date longue en français, fuseau Europe/Paris', () => {
    expect(formatSentDate('2026-10-15T22:30:00.000Z')).toBe('16 octobre 2026');
  });
});
