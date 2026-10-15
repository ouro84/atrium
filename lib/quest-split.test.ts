// lib/quest-split.test.ts
// RG-24 (issue #162) : éligibilité, contexte et prompt, validation stricte de
// la sortie LLM (2 à 5) et de la liste relue avant enregistrement (1 à 15).
import { describe, it, expect } from 'vitest';
import {
  SPLIT_MESSAGES,
  SPLIT_RESPONSE_SCHEMA,
  buildSplitPrompt,
  isSplitEligible,
  splitContextFrom,
  validateSplitResponse,
  validateSplitSteps,
  type SplitContext,
} from '@/lib/quest-split';
import { EDIT_MESSAGES } from '@/lib/quest-edit';

const CTX: SplitContext = {
  projectTitle: 'Refaire la salle de bain',
  category: 'Bricolage',
  questTitle: 'Poser le carrelage',
  questDetails: 'Carrelage mural 30x60',
  otherQuestTitles: ['Démonter la baignoire', 'Faire les joints'],
};

describe('isSplitEligible', () => {
  it('carte HAND, quête non cochée, sans sous-étape → éligible', () => {
    expect(isSplitEligible({ cardStatus: 'HAND', isCompleted: false, stepCount: 0 })).toBe(true);
  });
  it.each(['DECK', 'ARCHIVED'])('carte %s → non éligible', cardStatus => {
    expect(isSplitEligible({ cardStatus, isCompleted: false, stepCount: 0 })).toBe(false);
  });
  it('quête cochée → non éligible', () => {
    expect(isSplitEligible({ cardStatus: 'HAND', isCompleted: true, stepCount: 0 })).toBe(false);
  });
  it('quête qui a déjà des sous-étapes → non éligible', () => {
    expect(isSplitEligible({ cardStatus: 'HAND', isCompleted: false, stepCount: 1 })).toBe(false);
  });
});

describe('splitContextFrom', () => {
  const quests = [
    { id: 'q1', title: 'Démonter la baignoire' },
    { id: 'q2', title: 'Poser le carrelage' },
    { id: 'q3', title: 'Faire les joints' },
  ];
  it('titre du projet = origin_title, autres quêtes sans la quête découpée', () => {
    const ctx = splitContextFrom(
      { origin_title: ' Refaire la salle de bain ', name_base: 'Titan', category: 'Bricolage' },
      { id: 'q2', title: 'Poser le carrelage', instruction_details: ' Carrelage mural 30x60 ' },
      quests
    );
    expect(ctx).toEqual(CTX);
  });
  it('anciennes cartes : origin_title absent ou vide → name_base ; catégorie absente → null ; détail null → vide', () => {
    for (const origin_title of [null, undefined, '  ']) {
      const ctx = splitContextFrom(
        { origin_title, name_base: 'Titan', category: null },
        { id: 'q2', title: 'Poser le carrelage', instruction_details: null },
        quests
      );
      expect(ctx.projectTitle).toBe('Titan');
      expect(ctx.category).toBeNull();
      expect(ctx.questDetails).toBe('');
    }
  });
});

describe('buildSplitPrompt', () => {
  it('contient projet, catégorie, quête, détail, autres quêtes et les bornes 2–5', () => {
    const prompt = buildSplitPrompt(CTX);
    expect(prompt).toContain('"Refaire la salle de bain"');
    expect(prompt).toContain('"Bricolage"');
    expect(prompt).toContain('"Poser le carrelage"');
    expect(prompt).toContain('Carrelage mural 30x60');
    expect(prompt).toContain('- Démonter la baignoire');
    expect(prompt).toContain('- Faire les joints');
    expect(prompt).toContain('entre 2 et 5 sous-étapes');
    expect(prompt).toContain('infinitif');
    expect(prompt).toContain('120 caractères');
  });
  it('ni rareté ni lore dans le prompt', () => {
    const prompt = buildSplitPrompt(CTX).toLowerCase();
    expect(prompt).not.toContain('rareté');
    expect(prompt).not.toContain('lore');
  });
  it('sans catégorie, sans détail, sans autre quête → aucune ligne vide de contexte, jamais "null"', () => {
    const prompt = buildSplitPrompt({ ...CTX, category: null, questDetails: '', otherQuestTitles: [] });
    expect(prompt).not.toContain('null');
    expect(prompt).not.toContain('catégorie');
    expect(prompt).not.toContain('Détail');
    expect(prompt).not.toContain('Autres étapes');
  });
});

describe('SPLIT_RESPONSE_SCHEMA', () => {
  it('objet { steps: string[] } requis', () => {
    expect(SPLIT_RESPONSE_SCHEMA).toEqual({
      type: 'object',
      properties: { steps: { type: 'array', items: { type: 'string' } } },
      required: ['steps'],
    });
  });
});

describe('validateSplitResponse — bornes et format stricts', () => {
  const steps = (n: number) => Array.from({ length: n }, (_, i) => `Étape ${i + 1}`);
  it.each([2, 3, 5])('%i libellés → acceptés', n => {
    expect(validateSplitResponse({ steps: steps(n) })).toEqual(steps(n));
  });
  it.each([0, 1, 6])('%i libellés → rejet', n => {
    expect(validateSplitResponse({ steps: steps(n) })).toBeNull();
  });
  it('hors format → rejet', () => {
    for (const data of [null, 'texte', 42, {}, { steps: 'a' }, { steps: ['Poncer', 3] }, { etapes: steps(3) }]) {
      expect(validateSplitResponse(data)).toBeNull();
    }
  });
  it('libellé vide, blanc ou > 120 caractères → rejet ; 120 → accepté', () => {
    expect(validateSplitResponse({ steps: ['Poncer', '   '] })).toBeNull();
    expect(validateSplitResponse({ steps: ['Poncer', 'a'.repeat(121)] })).toBeNull();
    expect(validateSplitResponse({ steps: ['Poncer', 'a'.repeat(120)] })).toEqual(['Poncer', 'a'.repeat(120)]);
  });
  it('espaces, numérotation et puces en tête retirés', () => {
    expect(validateSplitResponse({ steps: ['  1. Poncer le mur ', '2) Appliquer le primaire', '- Poser la colle', '• Poser les carreaux'] }))
      .toEqual(['Poncer le mur', 'Appliquer le primaire', 'Poser la colle', 'Poser les carreaux']);
  });
  it('libellé réduit à une numérotation → rejet', () => {
    expect(validateSplitResponse({ steps: ['Poncer', '3.'] })).toBeNull();
  });
  it('un nombre décimal ou signé en tête n’est pas une numérotation : libellés intacts', () => {
    expect(validateSplitResponse({ steps: ['2.5 mm de jeu à laisser', '-5 °C minimum pour coller'] }))
      .toEqual(['2.5 mm de jeu à laisser', '-5 °C minimum pour coller']);
  });
  it('doublons (casse et espaces ignorés) → rejet', () => {
    expect(validateSplitResponse({ steps: ['Poncer le mur', 'poncer  le MUR'] })).toBeNull();
  });
});

describe('validateSplitSteps — liste relue avant enregistrement', () => {
  it('1 à 15 libellés, nettoyés', () => {
    expect(validateSplitSteps(['  Poncer '])).toEqual({ steps: ['Poncer'] });
    const fifteen = Array.from({ length: 15 }, (_, i) => `É${i}`);
    expect(validateSplitSteps(fifteen)).toEqual({ steps: fifteen });
  });
  it('liste vide ou pas un tableau → « Garde au moins une sous-étape. »', () => {
    expect(validateSplitSteps([])).toEqual({ error: SPLIT_MESSAGES.minSteps });
    expect(validateSplitSteps('Poncer')).toEqual({ error: SPLIT_MESSAGES.minSteps });
    expect(SPLIT_MESSAGES.minSteps).toBe('Garde au moins une sous-étape.');
  });
  it('16 libellés → « 15 sous-étapes maximum »', () => {
    expect(validateSplitSteps(Array.from({ length: 16 }, (_, i) => `É${i}`))).toEqual({ error: SPLIT_MESSAGES.maxSteps });
    expect(SPLIT_MESSAGES.maxSteps).toBe('15 sous-étapes maximum');
  });
  it('libellé vide ou trop long → message de validation RG-19', () => {
    expect(validateSplitSteps(['Poncer', ' '])).toEqual({ error: EDIT_MESSAGES.labelRequired });
    expect(validateSplitSteps(['a'.repeat(121)])).toEqual({ error: EDIT_MESSAGES.labelTooLong });
  });
  it('doublons permis (choix de l’utilisateur)', () => {
    expect(validateSplitSteps(['Poncer', 'Poncer'])).toEqual({ steps: ['Poncer', 'Poncer'] });
  });
});

describe('SPLIT_MESSAGES — textes de la fiche et de l’interface', () => {
  it('textes exacts', () => {
    expect(SPLIT_MESSAGES.failed).toBe('Découpage impossible pour le moment — réessaie.');
    expect(SPLIT_MESSAGES.ineligible).toBe('Cette quête ne peut plus être découpée.');
    expect(SPLIT_MESSAGES.menuEntry).toBe("Découper avec l'IA");
    expect(SPLIT_MESSAGES.loading).toBe('Découpage en cours…');
    expect(SPLIT_MESSAGES.dodojoBusy).toBe('Un envoi vers Dodojo est en cours pour cette quête — réessaie dans un instant.');
    expect(SPLIT_MESSAGES.dodojoWarning).toBe(
      'Cette quête est dans Dodojo : une fois découpée, la synchro ne la cochera plus. Envoie ses sous-étapes vers Dodojo séparément.'
    );
    expect(SPLIT_MESSAGES.saved).toBe('Quête découpée');
  });
});
