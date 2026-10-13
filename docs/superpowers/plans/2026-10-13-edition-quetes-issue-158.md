# Édition des quêtes après création (issue #158, feature A) — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** permettre, sur une carte `HAND`, d'ajouter, renommer et supprimer quêtes et sous-étapes depuis l'inspecteur, avec recalcul honnête du stade et de l'archivage (RG-19), et générer à la demande les stades Nv1/Nv2 manquants des anciennes cartes (RG-20).

**Architecture :** une logique pure (`lib/quest-edit.ts`) décrit chaque opération d'édition, sa validation, son effet sur les quêtes (même règle côté client optimiste et côté serveur) et le texte de confirmation. Les gardes et helpers serveur partagés quittent `lib/actions.ts` pour un module ordinaire (`lib/quest-guards.ts`) ; six Server Actions d'édition et une de génération de stade vivent dans `lib/quest-edit-actions.ts`. RG-20 est porté par `lib/stage-backfill.ts` (génération via `after()` + retry manuel). Côté UI, un composant `QuestEditor` (mode édition) est branché dans `CardInspector`, qui garde l'orchestration (optimiste, confirmations, célébrations).

**Tech Stack :** Next.js 16 (App Router, Server Actions, `after()`), TypeScript strict, Supabase (RLS existante), Vitest 4 + Testing Library (jsdom), Playwright.

**Spec :** `docs/features/edition-quetes.md` (fait foi), RG-19/RG-20 de `SPECS_FONCTIONNELLES.md`, issue [#158](https://github.com/ouro84/atrium/issues/158). Pièges : `lib/CLAUDE.md`, `components/card/CLAUDE.md`.

**Décisions prises avec l'utilisateur (2026-10-13), hors fiche :**
1. **Identité RG-20 = `image_prompt_base` entier.** `creature_identity` n'est stockée nulle part (fusionnée dans les prompts, absente avant #142). Le prompt de base complet est passé au LLM comme identité et préfixé (`fuseCreatureIdentity`) au prompt du nouveau stade.
2. **Menu « ⋯ » reporté** à la première feature qui y met une action (#162 ou #151). Rien n'est livré pour lui dans #158.

**Mesure prod (2026-10-13) :** 33 cartes ; 15 sans Nv2 dont 13 `ARCHIVED` (jamais éditables). RG-20 ne concerne aujourd'hui que 2 cartes (1 `HAND` à 5 quêtes, 1 `DECK` à 8), et seulement pour Nv2.

## Global Constraints

- Édition **uniquement en `HAND`**, vérifiée côté serveur par chaque Server Action (relecture du statut en base, jamais déduit de l'UI).
- Bornes : **1 à 15 quêtes** par carte. Titre de quête 1–120 caractères (espaces de bord retirés), détail ≤ 2000 caractères (optionnel), libellé de sous-étape 1–120 caractères.
- Un élément ajouté prend `max(sequence_order) + 1` de sa liste (1 si vide). Une suppression ne renumérote pas.
- Recalcul RG-07 après chaque opération : une quête qui a des sous-étapes a `is_completed = toutes cochées` ; une quête sans sous-étape garde son `is_completed` du moment.
- Si une opération laisse toutes les quêtes cochées, la carte passe `ARCHIVED` (`maybeArchiveCard`, même chemin qu'une coche).
- Célébration : montée de stade et archivage oui, **rétrogradation jamais** (s'applique aussi aux décoches).
- Chaque opération d'édition met à jour `cards.last_activity_at`. Les coches/décoches restent du ressort de F (#160) : ne pas les toucher ici.
- Textes exacts (fiche, tableau « Textes ») :
  - « Supprimer la quête ? » / « « {titre} » et ses {n} sous-étapes seront supprimées. » (sans sous-étape : « « {titre} » sera supprimée. » ; une seule : « « {titre} » et sa sous-étape seront supprimées. ») / boutons « Supprimer » · « Annuler ».
  - « Supprimer une quête terminée ? » / « « {titre} » est cochée : sa progression sera perdue. » + si rétrogradation « La carte redescendra au stade {Base / Niveau 1}. » / « Supprimer ».
  - « Terminer le projet ? » / « Toutes les quêtes restantes sont cochées : cette suppression termine le projet et la carte rejoindra le Panthéon. » / « Supprimer et terminer ».
  - « Changer de stade ? » / « La carte {montera / redescendra} au stade {X}. » / « Continuer ».
  - « 15 quêtes maximum », « Une carte garde au moins une quête », « Modification non enregistrée — réessaie. », « Cette carte n'est plus dans l'Exposition. »
- Suppression d'une quête : **toujours confirmée**. Suppression d'une sous-étape : immédiate, sauf si elle change le stade ou archive. Ajout d'une sous-étape qui change le stade : confirmé (« Changer de stade ? »).
- RG-20 : best-effort, jamais bloquant ; pas de backfill global ; une suppression qui repasse sous un seuil ne supprime aucun contenu généré.
- Toute fonction exportée d'un module `'use server'` est une Server Action publique : les helpers (gardes, recalcul) vivent dans des modules ordinaires.
- Pas de nouvelle dépendance. Code, noms et commits en anglais ; commentaires en français comme le reste du repo ; commits `type: description` terminés par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Branche : `feat/edition-quetes`. Jamais de commit sur `main`.

## Review Focus

1. **Élément ajouté pas encore confirmé par le serveur** (id `tmp-…`) : le renommer ou le supprimer enverrait un id inexistant. Attendu : ses champs et son 🗑 sont désactivés jusqu'à la revalidation. Test : Task 6, « un élément temporaire n'est ni renommable ni supprimable ».
2. **Champ vidé puis quitté** (titre ou libellé effacé) : attendu, aucune requête, la valeur d'origine revient et un message « Le titre est obligatoire. » / « Le libellé est obligatoire. » s'affiche. Test : Task 6, « vider un titre restaure l'ancien et n'appelle rien ».
3. **Carte remisée dans un autre onglet pendant l'édition** : le serveur refuse ; attendu, retour arrière optimiste et toast « Cette carte n'est plus dans l'Exposition. » (pas le message générique). Test : Task 7, « refus NOT_IN_HAND → toast dédié ».
4. **Archivage par suppression vu depuis l'Exposition** : la carte quitte la liste ; le snapshot de secours d'`ExpositionClient` date d'avant la suppression et ferait réapparaître la quête supprimée. Attendu : l'inspecteur montre les quêtes finales (sans la supprimée), toutes cochées. Test : Task 5, « onCompleted reçoit les quêtes finales ».
5. **Double génération RG-20** (le `after()` tourne encore quand l'utilisateur clique « Générer le stade ») : attendu, le second appel n'écrase pas le premier. Test : Task 3, « update gardé par `name_nvX IS NULL` : 0 ligne → succès sans image ».

---

## File Structure

| Fichier | Rôle |
|---|---|
| `lib/quest-edit.ts` *(nouveau)* | Pur : bornes, messages, validateurs, type `QuestEditOp`, `applyQuestEdit`, `editImpact`, `isStageRise`, `editConfirmation`, `nextSequenceOrder`, `missingReachableStages`, type `EditResult`. |
| `lib/quest-guards.ts` *(nouveau)* | Serveur, module ordinaire : `guardCardInHand`, `loadQuestGuard`, `guardQuest`, `guardQuestStep`, `maybeArchiveCard`, `syncQuestCompletion`, `touchCardActivity`. Déplacés/extraits de `lib/actions.ts`. |
| `lib/stage-backfill.ts` *(nouveau)* | Serveur, module ordinaire : `generateAndStoreStage`, `scheduleMissingStages` (RG-20). |
| `lib/quest-edit-actions.ts` *(nouveau)* | `'use server'` : `addQuest`, `updateQuest`, `deleteQuest`, `addQuestStep`, `updateQuestStep`, `deleteQuestStep`, `generateMissingStage`. |
| `lib/actions.ts` | Importe les gardes depuis `lib/quest-guards.ts` ; `toggleQuestStep` utilise `syncQuestCompletion`. |
| `lib/__tests__/supabase-mock.ts` | Ajoute la méthode de chaîne `is`. |
| `supabase/migrations/20261013120000_cards_last_activity_at.sql` *(nouveau)* | `cards.last_activity_at timestamptz not null default now()`. |
| `types/index.ts` | `Card.last_activity_at?: string`. |
| `components/card/QuestEditor.tsx` *(nouveau)* | Mode édition (champs, 🗑, brouillons d'ajout, « Terminé »). Présentationnel : émet des `QuestEditOp`. |
| `components/card/CardInspector.tsx` | Bouton « Modifier », orchestration des opérations, confirmations, célébration à la hausse seulement, bouton RG-20, `onCompleted(finalQuests)`. |
| `components/card/ExpositionClient.tsx` | `markArchived` utilise les quêtes finales reçues par `onCompleted`. |
| `e2e/helpers/admin.ts`, `e2e/quest-edit.spec.ts` *(nouveau)* | Parcours réel ajouter / renommer / supprimer. |
| Docs | `lib/CLAUDE.md`, `components/card/CLAUDE.md`, `SPECS_FONCTIONNELLES.md`, `ADR.md` (prérequis de déploiement), `CLAUDE.md` racine (RG-19/20 implémentées). |

---

### Task 1 : logique pure de l'édition (`lib/quest-edit.ts`)

**Files:**
- Create: `lib/quest-edit.ts`
- Test: `lib/quest-edit.test.ts`

**Interfaces:**
- Consumes: `getStage`, `isStageReachable` (`lib/card-evolution.ts`) ; types `Card`, `CardStage`, `Quest`, `QuestStep` (`@/types`).
- Produces (utilisé par les Tasks 2 à 7) :
  ```ts
  export const MIN_QUESTS = 1;
  export const MAX_QUESTS = 15;
  export const QUEST_TITLE_MAX = 120;
  export const QUEST_DETAILS_MAX = 2000;
  export const STEP_LABEL_MAX = 120;
  export const EDIT_MESSAGES: {
    notInHand: "Cette carte n'est plus dans l'Exposition.";
    saveFailed: 'Modification non enregistrée — réessaie.';
    maxQuests: '15 quêtes maximum';
    minQuests: 'Une carte garde au moins une quête';
    titleRequired: 'Le titre est obligatoire.';
    titleTooLong: 'Le titre dépasse 120 caractères.';
    detailsTooLong: 'Le détail dépasse 2000 caractères.';
    labelRequired: 'Le libellé est obligatoire.';
    labelTooLong: 'Le libellé dépasse 120 caractères.';
  };
  export type FieldResult = { value: string } | { error: string };
  export function validateQuestTitle(raw: unknown): FieldResult;
  export function validateQuestDetails(raw: unknown): FieldResult;
  export function validateStepLabel(raw: unknown): FieldResult;
  export type QuestEditOp =
    | { type: 'addQuest'; tempId: string; title: string }
    | { type: 'updateQuest'; questId: string; title: string; details: string }
    | { type: 'deleteQuest'; questId: string }
    | { type: 'addStep'; questId: string; tempId: string; label: string }
    | { type: 'updateStep'; questId: string; stepId: string; label: string }
    | { type: 'deleteStep'; questId: string; stepId: string };
  export type EditResult = { error?: string; archived?: boolean };
  export function nextSequenceOrder(items: ReadonlyArray<{ sequence_order: number }>): number;
  export function applyQuestEdit(quests: Quest[], op: QuestEditOp): Quest[];
  export type EditImpact = { stageBefore: CardStage; stageAfter: CardStage; completes: boolean };
  export function editImpact(before: Quest[], after: Quest[]): EditImpact;
  export function isStageRise(from: CardStage, to: CardStage): boolean;
  export type EditConfirmation = { title: string; description: string; confirmLabel: string };
  export function editConfirmation(before: Quest[], op: QuestEditOp): EditConfirmation | null;
  export type MissingStage = 'nv1' | 'nv2';
  export function missingReachableStages(card: Pick<Card, 'name_nv1' | 'name_nv2'>, questsTotal: number): MissingStage[];
  export function isTempId(id: string): boolean; // id.startsWith('tmp-')
  ```

- [ ] **Step 1 : créer la branche**

```bash
git checkout -b feat/edition-quetes
```

- [ ] **Step 2 : écrire les tests qui échouent** — `lib/quest-edit.test.ts`

```ts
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
```

- [ ] **Step 3 : vérifier l'échec**

Run: `npx vitest run lib/quest-edit.test.ts`
Expected: FAIL (`Failed to resolve import "@/lib/quest-edit"`).

- [ ] **Step 4 : implémenter** — `lib/quest-edit.ts`

```ts
// lib/quest-edit.ts
// Édition des quêtes après création (RG-19, issue #158). Module PUR : la même
// fonction décrit l'effet d'une opération côté client (mise à jour optimiste,
// confirmation, célébration) et sert de référence aux tests du serveur, qui
// applique la même règle RG-07 en base (lib/quest-guards.ts).

import type { Card, CardStage, Quest } from '@/types';
import { getStage, isStageReachable } from '@/lib/card-evolution';

export const MIN_QUESTS = 1;
export const MAX_QUESTS = 15;
export const QUEST_TITLE_MAX = 120;
export const QUEST_DETAILS_MAX = 2000;
export const STEP_LABEL_MAX = 120;

export const EDIT_MESSAGES = {
  notInHand: "Cette carte n'est plus dans l'Exposition.",
  saveFailed: 'Modification non enregistrée — réessaie.',
  maxQuests: '15 quêtes maximum',
  minQuests: 'Une carte garde au moins une quête',
  titleRequired: 'Le titre est obligatoire.',
  titleTooLong: 'Le titre dépasse 120 caractères.',
  detailsTooLong: 'Le détail dépasse 2000 caractères.',
  labelRequired: 'Le libellé est obligatoire.',
  labelTooLong: 'Le libellé dépasse 120 caractères.',
} as const;

export type FieldResult = { value: string } | { error: string };

function validateRequired(raw: unknown, max: number, required: string, tooLong: string): FieldResult {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return { error: required };
  if (value.length > max) return { error: tooLong };
  return { value };
}

export function validateQuestTitle(raw: unknown): FieldResult {
  return validateRequired(raw, QUEST_TITLE_MAX, EDIT_MESSAGES.titleRequired, EDIT_MESSAGES.titleTooLong);
}

export function validateStepLabel(raw: unknown): FieldResult {
  return validateRequired(raw, STEP_LABEL_MAX, EDIT_MESSAGES.labelRequired, EDIT_MESSAGES.labelTooLong);
}

export function validateQuestDetails(raw: unknown): FieldResult {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (value.length > QUEST_DETAILS_MAX) return { error: EDIT_MESSAGES.detailsTooLong };
  return { value };
}

export type QuestEditOp =
  | { type: 'addQuest'; tempId: string; title: string }
  | { type: 'updateQuest'; questId: string; title: string; details: string }
  | { type: 'deleteQuest'; questId: string }
  | { type: 'addStep'; questId: string; tempId: string; label: string }
  | { type: 'updateStep'; questId: string; stepId: string; label: string }
  | { type: 'deleteStep'; questId: string; stepId: string };

export type EditResult = { error?: string; archived?: boolean };

export function isTempId(id: string): boolean {
  return id.startsWith('tmp-');
}

export function nextSequenceOrder(items: ReadonlyArray<{ sequence_order: number }>): number {
  return items.reduce((max, i) => Math.max(max, i.sequence_order), 0) + 1;
}

// RG-07 : avec sous-étapes, l'état est dérivé ; sans sous-étape, la quête
// garde son is_completed du moment (passage en mode manuel).
function withDerivedCompletion(quest: Quest): Quest {
  const steps = quest.steps ?? [];
  return steps.length > 0 ? { ...quest, is_completed: steps.every(s => s.is_completed) } : quest;
}

export function applyQuestEdit(quests: Quest[], op: QuestEditOp): Quest[] {
  switch (op.type) {
    case 'addQuest':
      return [
        ...quests,
        {
          id: op.tempId,
          card_id: quests[0]?.card_id ?? '',
          title: op.title,
          instruction_details: '',
          sequence_order: nextSequenceOrder(quests),
          is_completed: false,
          steps: [],
        },
      ];
    case 'updateQuest':
      return quests.map(q => (q.id === op.questId ? { ...q, title: op.title, instruction_details: op.details } : q));
    case 'deleteQuest':
      return quests.filter(q => q.id !== op.questId);
    case 'addStep':
      return quests.map(q => {
        if (q.id !== op.questId) return q;
        const steps = q.steps ?? [];
        return withDerivedCompletion({
          ...q,
          steps: [
            ...steps,
            { id: op.tempId, quest_id: q.id, sequence_order: nextSequenceOrder(steps), label: op.label, is_completed: false },
          ],
        });
      });
    case 'updateStep':
      return quests.map(q =>
        q.id === op.questId
          ? { ...q, steps: (q.steps ?? []).map(s => (s.id === op.stepId ? { ...s, label: op.label } : s)) }
          : q
      );
    case 'deleteStep':
      return quests.map(q =>
        q.id === op.questId
          ? withDerivedCompletion({ ...q, steps: (q.steps ?? []).filter(s => s.id !== op.stepId) })
          : q
      );
  }
}

export type EditImpact = { stageBefore: CardStage; stageAfter: CardStage; completes: boolean };

function stageOf(quests: Quest[]): CardStage {
  return getStage(quests.filter(q => q.is_completed).length, quests.length);
}

export function editImpact(before: Quest[], after: Quest[]): EditImpact {
  return {
    stageBefore: stageOf(before),
    stageAfter: stageOf(after),
    completes: after.length > 0 && after.every(q => q.is_completed),
  };
}

const STAGE_RANK: Record<CardStage, number> = { base: 0, nv1: 1, nv2: 2 };
const STAGE_NAMES: Record<CardStage, string> = { base: 'Base', nv1: 'Niveau 1', nv2: 'Niveau 2' };

export function isStageRise(from: CardStage, to: CardStage): boolean {
  return STAGE_RANK[to] > STAGE_RANK[from];
}

export type EditConfirmation = { title: string; description: string; confirmLabel: string };

const FINISH_CONFIRMATION: EditConfirmation = {
  title: 'Terminer le projet ?',
  description:
    'Toutes les quêtes restantes sont cochées : cette suppression termine le projet et la carte rejoindra le Panthéon.',
  confirmLabel: 'Supprimer et terminer',
};

function deleteQuestDescription(quest: Quest): string {
  const n = quest.steps?.length ?? 0;
  if (n === 0) return `« ${quest.title} » sera supprimée.`;
  if (n === 1) return `« ${quest.title} » et sa sous-étape seront supprimées.`;
  return `« ${quest.title} » et ses ${n} sous-étapes seront supprimées.`;
}

// Tableau « Textes » de docs/features/edition-quetes.md. null = pas de
// confirmation, l'opération part immédiatement.
export function editConfirmation(before: Quest[], op: QuestEditOp): EditConfirmation | null {
  const impact = editImpact(before, applyQuestEdit(before, op));

  if (op.type === 'deleteQuest') {
    const quest = before.find(q => q.id === op.questId);
    if (!quest) return null;
    if (impact.completes) return FINISH_CONFIRMATION;
    if (quest.is_completed) {
      const downgrade = STAGE_RANK[impact.stageAfter] < STAGE_RANK[impact.stageBefore]
        ? ` La carte redescendra au stade ${STAGE_NAMES[impact.stageAfter]}.`
        : '';
      return {
        title: 'Supprimer une quête terminée ?',
        description: `« ${quest.title} » est cochée : sa progression sera perdue.${downgrade}`,
        confirmLabel: 'Supprimer',
      };
    }
    return { title: 'Supprimer la quête ?', description: deleteQuestDescription(quest), confirmLabel: 'Supprimer' };
  }

  if (op.type === 'deleteStep' || op.type === 'addStep') {
    if (op.type === 'deleteStep' && impact.completes) return FINISH_CONFIRMATION;
    if (impact.stageAfter !== impact.stageBefore) {
      const verb = isStageRise(impact.stageBefore, impact.stageAfter) ? 'montera' : 'redescendra';
      return {
        title: 'Changer de stade ?',
        description: `La carte ${verb} au stade ${STAGE_NAMES[impact.stageAfter]}.`,
        confirmLabel: 'Continuer',
      };
    }
  }
  return null;
}

export type MissingStage = 'nv1' | 'nv2';

// RG-20 : stade atteignable (total de quêtes suffisant) mais jamais généré
// (ancienne carte d'avant #150).
export function missingReachableStages(
  card: Pick<Card, 'name_nv1' | 'name_nv2'>,
  questsTotal: number
): MissingStage[] {
  return (['nv1', 'nv2'] as const).filter(s => isStageReachable(s, questsTotal) && !card[`name_${s}`]);
}
```

- [ ] **Step 5 : vérifier le succès**

Run: `npx vitest run lib/quest-edit.test.ts`
Expected: PASS (tous les tests).

- [ ] **Step 6 : commit**

```bash
git add lib/quest-edit.ts lib/quest-edit.test.ts
git commit -m "feat: pure quest edit logic — validation, RG-19 recompute, confirmations (#158)"
```

---

### Task 2 : gardes et helpers serveur partagés (`lib/quest-guards.ts`) + migration `last_activity_at`

Extraction sans changement de comportement pour les coches, plus trois helpers nouveaux. Les tests existants de `lib/actions.test.ts` doivent rester verts **sans modification** (même ordre de requêtes).

**Files:**
- Create: `lib/quest-guards.ts`, `lib/quest-guards.test.ts`, `supabase/migrations/20261013120000_cards_last_activity_at.sql`
- Modify: `lib/actions.ts` (lignes 73–144 retirées, imports ajoutés ; `toggleQuestStep` lignes 200–221), `lib/__tests__/supabase-mock.ts` (`CHAIN_METHODS`), `types/index.ts` (`Card`)

**Interfaces:**
- Consumes: `EDIT_MESSAGES` (Task 1).
- Produces:
  ```ts
  export type ServerSupabase = Awaited<ReturnType<typeof createClient>>;
  export type HandCard = { name_nv1: string | null; name_nv2: string | null };
  export async function guardCardInHand(supabase: ServerSupabase, cardId: string): Promise<{ error: string } | { card: HandCard }>;
  export async function loadQuestGuard(supabase: ServerSupabase, questId: string, cardId: string): Promise<{ error?: string; stepCount: number }>;
  export async function guardQuest(supabase: ServerSupabase, questId: string, cardId: string): Promise<{ error?: string }>;
  export async function guardQuestStep(supabase: ServerSupabase, stepId: string, questId: string, cardId: string): Promise<{ error?: string }>;
  export async function maybeArchiveCard(supabase: ServerSupabase, cardId: string): Promise<{ error?: string; archived?: boolean }>;
  export async function syncQuestCompletion(supabase: ServerSupabase, questId: string): Promise<{ error?: string }>;
  export async function touchCardActivity(supabase: ServerSupabase, cardId: string): Promise<void>;
  ```

- [ ] **Step 1 : migration**

`supabase/migrations/20261013120000_cards_last_activity_at.sql` :

```sql
-- supabase/migrations/20261013120000_cards_last_activity_at.sql
-- RG-22 (issue #158, avant F #160) : date de dernière activité d'une carte.
-- Les cartes existantes reçoivent now() : départ propre, aucune carte
-- assoupie le jour de la mise en prod (docs/features/cartes-assoupies.md).
alter table public.cards
  add column last_activity_at timestamptz not null default now();
```

`types/index.ts`, dans `interface Card`, après `archived_at` :

```ts
  last_activity_at?: string;
```

- [ ] **Step 2 : ajouter `is` au mock Supabase**

`lib/__tests__/supabase-mock.ts`, dans `CHAIN_METHODS`, après `'in',` :

```ts
  'is',
```

- [ ] **Step 3 : écrire les tests qui échouent** — `lib/quest-guards.test.ts`

```ts
// lib/quest-guards.test.ts
// Helpers serveur partagés par les coches (lib/actions.ts) et l'édition
// (lib/quest-edit-actions.ts) — issue #158.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { makeSupabase } from './__tests__/supabase-mock';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import {
  guardCardInHand,
  loadQuestGuard,
  maybeArchiveCard,
  syncQuestCompletion,
  touchCardActivity,
  type ServerSupabase,
} from '@/lib/quest-guards';
import { EDIT_MESSAGES } from '@/lib/quest-edit';

function client(responses: Parameters<typeof makeSupabase>[0]['responses']) {
  const c = makeSupabase({ user: { id: 'u1' }, responses });
  return { c, sb: c as unknown as ServerSupabase };
}

beforeEach(() => vi.clearAllMocks());

describe('guardCardInHand', () => {
  it('carte HAND → renvoie name_nv1/name_nv2', async () => {
    const { sb } = client([{ data: { status: 'HAND', name_nv1: null, name_nv2: 'X' } }]);
    expect(await guardCardInHand(sb, 'c1')).toEqual({ card: { name_nv1: null, name_nv2: 'X' } });
  });
  it.each(['DECK', 'ARCHIVED'])('carte %s → refus NOT_IN_HAND', async status => {
    const { sb } = client([{ data: { status, name_nv1: null, name_nv2: null } }]);
    expect(await guardCardInHand(sb, 'c1')).toEqual({ error: EDIT_MESSAGES.notInHand });
  });
  it('carte introuvable (RLS) → « Carte introuvable »', async () => {
    const { sb } = client([{ data: null, error: { message: 'no rows' } }]);
    expect(await guardCardInHand(sb, 'c1')).toEqual({ error: 'Carte introuvable' });
  });
});

describe('loadQuestGuard', () => {
  it('quête de la carte, carte HAND → stepCount', async () => {
    const { sb } = client([{ data: { card_id: 'c1', cards: { status: 'HAND' }, quest_steps: [{ id: 's1' }] } }]);
    expect(await loadQuestGuard(sb, 'q1', 'c1')).toEqual({ stepCount: 1 });
  });
  it("quête d'une autre carte → introuvable", async () => {
    const { sb } = client([{ data: { card_id: 'other', cards: { status: 'HAND' }, quest_steps: [] } }]);
    expect(await loadQuestGuard(sb, 'q1', 'c1')).toEqual({ error: 'Quête introuvable', stepCount: 0 });
  });
  it('carte DECK → NOT_IN_HAND', async () => {
    const { sb } = client([{ data: { card_id: 'c1', cards: { status: 'DECK' }, quest_steps: [] } }]);
    expect(await loadQuestGuard(sb, 'q1', 'c1')).toEqual({ error: EDIT_MESSAGES.notInHand, stepCount: 0 });
  });
});

describe('maybeArchiveCard', () => {
  it('toutes cochées → archive et renvoie archived', async () => {
    const { c, sb } = client([{ count: 2 }, { count: 2 }, { error: null }]);
    expect(await maybeArchiveCard(sb, 'c1')).toEqual({ archived: true });
    expect(c._builder.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'ARCHIVED' }));
  });
  it('pas toutes cochées → rien', async () => {
    const { c, sb } = client([{ count: 3 }, { count: 2 }]);
    expect(await maybeArchiveCard(sb, 'c1')).toEqual({});
    expect(c._builder.update).not.toHaveBeenCalled();
  });
});

describe('syncQuestCompletion (RG-07)', () => {
  it('sous-étapes toutes cochées → quête cochée', async () => {
    const { c, sb } = client([{ data: [{ is_completed: true }, { is_completed: true }] }, { error: null }]);
    expect(await syncQuestCompletion(sb, 'q1')).toEqual({});
    expect(c._builder.update).toHaveBeenCalledWith({ is_completed: true });
  });
  it('une sous-étape non cochée → quête décochée', async () => {
    const { c, sb } = client([{ data: [{ is_completed: true }, { is_completed: false }] }, { error: null }]);
    await syncQuestCompletion(sb, 'q1');
    expect(c._builder.update).toHaveBeenCalledWith({ is_completed: false });
  });
  it('plus aucune sous-étape → mode manuel, is_completed inchangé (aucun update)', async () => {
    const { c, sb } = client([{ data: [] }]);
    expect(await syncQuestCompletion(sb, 'q1')).toEqual({});
    expect(c._builder.update).not.toHaveBeenCalled();
  });
  it('erreur de lecture → « Erreur base de données »', async () => {
    const { sb } = client([{ data: null, error: { message: 'boom' } }]);
    expect(await syncQuestCompletion(sb, 'q1')).toEqual({ error: 'Erreur base de données' });
  });
});

describe('touchCardActivity (RG-22)', () => {
  it('met à jour last_activity_at', async () => {
    const { c, sb } = client([{ error: null }]);
    await touchCardActivity(sb, 'c1');
    expect(c._builder.update).toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
    expect(c._builder.eq).toHaveBeenCalledWith('id', 'c1');
  });
  it("une erreur est loggée, jamais propagée (l'édition est déjà enregistrée)", async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { sb } = client([{ error: { message: 'boom' } }]);
    await expect(touchCardActivity(sb, 'c1')).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
```

- [ ] **Step 4 : vérifier l'échec**

Run: `npx vitest run lib/quest-guards.test.ts`
Expected: FAIL (`Failed to resolve import "@/lib/quest-guards"`).

- [ ] **Step 5 : créer `lib/quest-guards.ts`** (code déplacé de `lib/actions.ts` + nouveaux helpers)

```ts
// lib/quest-guards.ts
// Gardes et helpers serveur partagés par les coches (lib/actions.ts) et
// l'édition des quêtes (lib/quest-edit-actions.ts, issue #158). Module
// ORDINAIRE, jamais 'use server' : toute fonction exportée d'un module
// 'use server' deviendrait une Server Action appelable depuis le navigateur.

import { revalidatePath } from 'next/cache';
import type { createClient } from '@/lib/supabase/server';
import { EDIT_MESSAGES } from '@/lib/quest-edit';

export type ServerSupabase = Awaited<ReturnType<typeof createClient>>;
export type HandCard = { name_nv1: string | null; name_nv2: string | null };

// RG-19 : l'édition n'existe qu'en HAND, relu en base avant toute écriture.
// Renvoie aussi les noms nv1/nv2, dont addQuest a besoin pour RG-20.
export async function guardCardInHand(
  supabase: ServerSupabase,
  cardId: string
): Promise<{ error: string } | { card: HandCard }> {
  const { data, error } = await supabase
    .from('cards')
    .select('status, name_nv1, name_nv2')
    .eq('id', cardId)
    .single();
  const row = data as ({ status: string } & HandCard) | null;
  if (error || !row) return { error: 'Carte introuvable' };
  if (row.status !== 'HAND') return { error: EDIT_MESSAGES.notInHand };
  return { card: { name_nv1: row.name_nv1, name_nv2: row.name_nv2 } };
}

// D1 (issue #156) : RG-03 (Réserve gelée) et RG-06 (Panthéon en lecture seule)
// ne doivent pas reposer sur l'UI seule. La garde relit la quête avec le statut
// de sa carte AVANT toute écriture, et refuse les ids incohérents (une requête
// forgée pourrait annoncer une carte HAND pour une quête d'une autre carte).
export async function loadQuestGuard(
  supabase: ServerSupabase,
  questId: string,
  cardId: string
): Promise<{ error?: string; stepCount: number }> {
  const { data, error } = await supabase
    .from('quests')
    .select('card_id, cards!inner(status), quest_steps(id)')
    .eq('id', questId)
    .single();
  const row = data as { card_id: string; cards: { status: string }; quest_steps: unknown[] } | null;
  if (error || !row || row.card_id !== cardId) return { error: 'Quête introuvable', stepCount: 0 };
  if (row.cards.status !== 'HAND') return { error: EDIT_MESSAGES.notInHand, stepCount: 0 };
  return { stepCount: row.quest_steps.length };
}

// Garde de la coche manuelle : en plus, refuse une quête à sous-étapes.
export async function guardQuest(
  supabase: ServerSupabase,
  questId: string,
  cardId: string
): Promise<{ error?: string }> {
  const guard = await loadQuestGuard(supabase, questId, cardId);
  if (guard.error) return { error: guard.error };
  // RG-07 : avec sous-étapes, is_completed est dérivé — jamais coché à la main.
  if (guard.stepCount > 0) return { error: 'Cette quête se coche via ses sous-étapes.' };
  return {};
}

export async function guardQuestStep(
  supabase: ServerSupabase,
  stepId: string,
  questId: string,
  cardId: string
): Promise<{ error?: string }> {
  const { data, error } = await supabase
    .from('quest_steps')
    .select('quest_id, quests!inner(card_id, cards!inner(status))')
    .eq('id', stepId)
    .single();
  const row = data as { quest_id: string; quests: { card_id: string; cards: { status: string } } } | null;
  if (error || !row || row.quest_id !== questId || row.quests.card_id !== cardId) {
    return { error: 'Sous-étape introuvable' };
  }
  if (row.quests.cards.status !== 'HAND') return { error: EDIT_MESSAGES.notInHand };
  return {};
}

export async function maybeArchiveCard(
  supabase: ServerSupabase,
  cardId: string
): Promise<{ error?: string; archived?: boolean }> {
  const { count: total } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId);

  const { count: done } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId)
    .eq('is_completed', true);

  if (total !== null && done !== null && done >= total && total > 0) {
    const { error: archiveError } = await supabase
      .from('cards')
      .update({ status: 'ARCHIVED', archived_at: new Date().toISOString() })
      .eq('id', cardId);
    if (archiveError) {
      console.error('[maybeArchiveCard]', archiveError);
      return { error: 'Erreur archivage automatique' };
    }
    revalidatePath('/pantheon');
    revalidatePath('/reserve');
    return { archived: true };
  }
  return {};
}

// RG-07 : une quête qui a des sous-étapes est cochée ssi toutes le sont
// (réversible). Sans sous-étape, elle garde son is_completed du moment —
// c'est le passage en mode manuel après suppression de la dernière (RG-19).
export async function syncQuestCompletion(
  supabase: ServerSupabase,
  questId: string
): Promise<{ error?: string }> {
  const { data: steps, error: stepsError } = await supabase
    .from('quest_steps')
    .select('is_completed')
    .eq('quest_id', questId);

  if (stepsError || !steps) {
    console.error('[syncQuestCompletion] steps fetch error:', stepsError);
    return { error: 'Erreur base de données' };
  }

  if (steps.length > 0) {
    const allCompleted = (steps as Array<{ is_completed: boolean }>).every(s => s.is_completed);
    const { error: questError } = await supabase
      .from('quests')
      .update({ is_completed: allCompleted })
      .eq('id', questId);

    if (questError) {
      console.error('[syncQuestCompletion] quest update error:', questError);
      return { error: 'Erreur base de données' };
    }
  }
  return {};
}

// RG-22 : best-effort — l'opération est déjà enregistrée, un échec ici ne
// doit pas l'annoncer comme ratée.
export async function touchCardActivity(supabase: ServerSupabase, cardId: string): Promise<void> {
  const { error } = await supabase
    .from('cards')
    .update({ last_activity_at: new Date().toISOString() })
    .eq('id', cardId);
  if (error) console.error('[touchCardActivity]', error);
}
```

- [ ] **Step 6 : brancher `lib/actions.ts` sur le nouveau module**

Supprimer de `lib/actions.ts` : `maybeArchiveCard`, la constante `NOT_IN_HAND`, le commentaire D1, `guardQuest`, `guardQuestStep` (lignes 73–144). Ajouter à l'import :

```ts
import { guardQuest, guardQuestStep, maybeArchiveCard, syncQuestCompletion } from '@/lib/quest-guards';
```

Dans `toggleQuestStep`, remplacer le bloc de relecture des sous-étapes et de mise à jour de la quête (de `const { data: steps, error: stepsError }` jusqu'à la fin du `if (steps && steps.length > 0) {…}`) par :

```ts
  const sync = await syncQuestCompletion(supabase, questId);
  if (sync.error) return sync;
```

`toggleQuest` et `toggleQuestStep` continuent d'utiliser `maybeArchiveCard(...)` et de ne regarder que `.error` : aucun autre changement.

**Attention ordre des requêtes :** l'ancien code acceptait `steps === null` sans erreur (pas d'update). `syncQuestCompletion` renvoie une erreur si `steps` est nul sans `error` ; vérifier que le test I-14d/I-14e et les autres tests `toggleQuestStep` de `lib/actions.test.ts` fournissent bien `data` pour la lecture des sous-étapes. Si un test fournit `{}` pour cette lecture, remplacer la condition par `if (stepsError)` puis `const list = (steps ?? []) as …` — le comportement observable des tests existants prime.

- [ ] **Step 7 : vérifier**

Run: `npx vitest run lib/quest-guards.test.ts lib/actions.test.ts`
Expected: PASS, y compris tous les tests existants de `lib/actions.test.ts` sans modification.

Run: `npx tsc --noEmit`
Expected: aucune nouvelle erreur (les 3 erreurs connues de `main` sur `UpdateToast.test.tsx` / `mock-generate.test.ts` peuvent subsister).

- [ ] **Step 8 : appliquer la migration en local si la stack tourne (facultatif)**

Run: `npx supabase migration up` (seulement si `supabase start` est actif ; sinon sauter, le job CI `rls-db` l'appliquera).

- [ ] **Step 9 : commit**

```bash
git add lib/quest-guards.ts lib/quest-guards.test.ts lib/actions.ts lib/__tests__/supabase-mock.ts types/index.ts supabase/migrations/20261013120000_cards_last_activity_at.sql
git commit -m "refactor: extract quest guards and add last_activity_at column (#158)"
```

---

### Task 3 : RG-20 — génération d'un stade manquant (`lib/stage-backfill.ts`)

**Files:**
- Create: `lib/stage-backfill.ts`, `lib/stage-backfill.test.ts`

**Interfaces:**
- Consumes: `generateStage(req: StageRequest, run?: GenerationRun): Promise<GeneratedStage>` (`lib/llm.ts`, `GeneratedStage = { name; lore; image_prompt }`) ; `fuseCreatureIdentity(identity, prompt)` (`lib/card-creation.ts`) ; `resolveCreatureDesign` (`lib/creature-design.ts`) ; `generateCardImage(prompt, { stage, family, register }, { startedAt })` (`lib/image-gen.ts`) ; `uploadCardImage(supabase, cardId, stage, buffer, contentType): Promise<string | null>` (`lib/image-storage.ts`) ; `ServerSupabase` (Task 2) ; `MissingStage` (Task 1).
- Produces:
  ```ts
  export const STAGE_GENERATION_FAILED = 'Génération du stade indisponible — réessaie plus tard.';
  export async function generateAndStoreStage(supabase: ServerSupabase, cardId: string, stage: MissingStage, run?: GenerationRun): Promise<{ error?: string }>;
  export function scheduleMissingStages(supabase: ServerSupabase, cardId: string, stages: MissingStage[]): void;
  ```

- [ ] **Step 1 : écrire les tests qui échouent** — `lib/stage-backfill.test.ts`

```ts
// lib/stage-backfill.test.ts
// RG-20 : stade Nv1/Nv2 généré à la demande pour une ancienne carte.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase } from './__tests__/supabase-mock';

const { generateStage } = vi.hoisted(() => ({ generateStage: vi.fn() }));
vi.mock('@/lib/llm', () => ({ generateStage }));
const { generateCardImage } = vi.hoisted(() => ({ generateCardImage: vi.fn() }));
vi.mock('@/lib/image-gen', () => ({ generateCardImage }));
const { uploadCardImage } = vi.hoisted(() => ({ uploadCardImage: vi.fn() }));
vi.mock('@/lib/image-storage', () => ({ uploadCardImage }));
const { after } = vi.hoisted(() => ({ after: vi.fn() }));
vi.mock('next/server', () => ({ after }));

import { generateAndStoreStage, scheduleMissingStages, STAGE_GENERATION_FAILED } from '@/lib/stage-backfill';
import type { ServerSupabase } from '@/lib/quest-guards';

const CARD_ROW = {
  type: 'FIRE',
  category: 'Cuisine',
  origin_title: 'Monter une cuisine',
  origin_creature_family: null,
  origin_creature_register: null,
  image_prompt_base: 'A chubby ember salamander, sitting',
  name_base: 'Braisille',
  lore_base: 'Lore base',
  name_nv1: 'Braisor',
  lore_nv1: 'Lore nv1',
  name_nv2: null,
};

function client(responses: Parameters<typeof makeSupabase>[0]['responses']) {
  const c = makeSupabase({ user: { id: 'u1' }, responses });
  return { c, sb: c as unknown as ServerSupabase };
}

beforeEach(() => {
  vi.clearAllMocks();
  (generateStage as Mock).mockResolvedValue({ name: 'Brasiarque', lore: 'Lore nv2', image_prompt: 'towering, crowned with flames' });
  (generateCardImage as Mock).mockResolvedValue({ ok: true, buffer: Buffer.from('x'), contentType: 'image/webp' });
  (uploadCardImage as Mock).mockResolvedValue('https://cdn/card/nv2.webp?v=1');
});

describe('generateAndStoreStage', () => {
  it('Nv2 : prompt LLM nourri par image_prompt_base et le stade précédent, texte puis image enregistrés', async () => {
    const { c, sb } = client([{ data: CARD_ROW }, { error: null, count: 1 }, { error: null }]);

    expect(await generateAndStoreStage(sb, 'c1', 'nv2')).toEqual({});

    expect(generateStage).toHaveBeenCalledWith(
      expect.objectContaining({
        stage: 'nv2',
        title: 'Monter une cuisine',
        category: 'Cuisine',
        element: 'FIRE',
        creatureIdentity: 'A chubby ember salamander, sitting',
        previous: { name: 'Braisor', lore: 'Lore nv1' },
      }),
      undefined
    );
    // Texte : identité (image_prompt_base) fusionnée au prompt du stade, update gardé par name_nv2 IS NULL.
    expect(c._builder.update).toHaveBeenNthCalledWith(
      1,
      { name_nv2: 'Brasiarque', lore_nv2: 'Lore nv2', image_prompt_nv2: 'A chubby ember salamander, sitting, towering, crowned with flames' },
      { count: 'exact' }
    );
    expect(c._builder.is).toHaveBeenCalledWith('name_nv2', null);
    expect(generateCardImage).toHaveBeenCalledWith(
      'A chubby ember salamander, sitting, towering, crowned with flames',
      expect.objectContaining({ stage: 'nv2' }),
      expect.any(Object)
    );
    expect(c._builder.update).toHaveBeenNthCalledWith(2, { image_url_nv2: 'https://cdn/card/nv2.webp?v=1' });
  });

  it('Nv1 : le stade précédent est la base', async () => {
    const { sb } = client([{ data: { ...CARD_ROW, name_nv1: null, lore_nv1: null } }, { error: null, count: 1 }, { error: null }]);
    await generateAndStoreStage(sb, 'c1', 'nv1');
    expect(generateStage).toHaveBeenCalledWith(
      expect.objectContaining({ stage: 'nv1', previous: { name: 'Braisille', lore: 'Lore base' } }),
      undefined
    );
  });

  it('stade déjà généré → succès sans appel LLM', async () => {
    const { sb } = client([{ data: { ...CARD_ROW, name_nv2: 'Déjà' } }]);
    expect(await generateAndStoreStage(sb, 'c1', 'nv2')).toEqual({});
    expect(generateStage).not.toHaveBeenCalled();
  });

  it('update gardé par name_nvX IS NULL : 0 ligne (génération concurrente) → succès sans image', async () => {
    const { sb } = client([{ data: CARD_ROW }, { error: null, count: 0 }]);
    expect(await generateAndStoreStage(sb, 'c1', 'nv2')).toEqual({});
    expect(generateCardImage).not.toHaveBeenCalled();
  });

  it('cascade LLM en échec → erreur affichable, aucune écriture', async () => {
    (generateStage as Mock).mockRejectedValue(new Error('all models down'));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { c, sb } = client([{ data: CARD_ROW }]);
    expect(await generateAndStoreStage(sb, 'c1', 'nv2')).toEqual({ error: STAGE_GENERATION_FAILED });
    expect(c._builder.update).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("image en échec → le texte reste enregistré, pas d'erreur (retry « Générer l'illustration »)", async () => {
    (generateCardImage as Mock).mockResolvedValue({ ok: false, error: 'down' });
    const { c, sb } = client([{ data: CARD_ROW }, { error: null, count: 1 }]);
    expect(await generateAndStoreStage(sb, 'c1', 'nv2')).toEqual({});
    expect(c._builder.update).toHaveBeenCalledTimes(1);
  });

  it('carte sans origin_title (ancienne) → titre = name_base', async () => {
    const { sb } = client([{ data: { ...CARD_ROW, origin_title: null } }, { error: null, count: 1 }, { error: null }]);
    await generateAndStoreStage(sb, 'c1', 'nv2');
    expect(generateStage).toHaveBeenCalledWith(expect.objectContaining({ title: 'Braisille' }), undefined);
  });
});

describe('scheduleMissingStages', () => {
  it('enregistre un seul after() qui génère chaque stade dans l’ordre', async () => {
    const { sb } = client([
      { data: { ...CARD_ROW, name_nv1: null, lore_nv1: null } }, { error: null, count: 1 }, { error: null },
      { data: CARD_ROW }, { error: null, count: 1 }, { error: null },
    ]);
    scheduleMissingStages(sb, 'c1', ['nv1', 'nv2']);
    expect(after).toHaveBeenCalledTimes(1);
    await (after as Mock).mock.calls[0][0]();
    expect((generateStage as Mock).mock.calls.map(c => c[0].stage)).toEqual(['nv1', 'nv2']);
  });

  it('liste vide → aucun after()', () => {
    const { sb } = client([]);
    scheduleMissingStages(sb, 'c1', []);
    expect(after).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2 : vérifier l'échec**

Run: `npx vitest run lib/stage-backfill.test.ts`
Expected: FAIL (`Failed to resolve import "@/lib/stage-backfill"`).

- [ ] **Step 3 : implémenter** — `lib/stage-backfill.ts`

```ts
// lib/stage-backfill.ts
// RG-20 (issue #158) : génère à la demande le stade Nv1/Nv2 d'une ANCIENNE
// carte (d'avant #150) quand une édition le rend atteignable. Best-effort,
// jamais bloquant : l'édition est déjà enregistrée.
//
// Identité : creature_identity n'est stockée nulle part (fusionnée dans les
// prompts, absente avant #142). Décision #158 : image_prompt_base entier sert
// d'identité — transmis au LLM et préfixé au prompt du nouveau stade.

import { after } from 'next/server';
import { generateStage, type GenerationRun } from '@/lib/llm';
import { generateCardImage } from '@/lib/image-gen';
import { uploadCardImage } from '@/lib/image-storage';
import { fuseCreatureIdentity } from '@/lib/card-creation';
import { resolveCreatureDesign, type CreatureFamily, type CreatureRegister } from '@/lib/creature-design';
import type { ServerSupabase } from '@/lib/quest-guards';
import type { MissingStage } from '@/lib/quest-edit';
import type { CardType } from '@/types';

export const STAGE_GENERATION_FAILED = 'Génération du stade indisponible — réessaie plus tard.';

type StageSourceRow = {
  type: CardType;
  category: string | null;
  origin_title: string | null;
  origin_creature_family: CreatureFamily | null;
  origin_creature_register: CreatureRegister | null;
  image_prompt_base: string;
  name_base: string;
  lore_base: string;
  name_nv1: string | null;
  lore_nv1: string | null;
  name_nv2: string | null;
};

export async function generateAndStoreStage(
  supabase: ServerSupabase,
  cardId: string,
  stage: MissingStage,
  run?: GenerationRun
): Promise<{ error?: string }> {
  const { data, error } = await supabase
    .from('cards')
    .select('type, category, origin_title, origin_creature_family, origin_creature_register, image_prompt_base, name_base, lore_base, name_nv1, lore_nv1, name_nv2')
    .eq('id', cardId)
    .single();
  const row = data as StageSourceRow | null;
  if (error || !row) return { error: 'Carte introuvable' };
  if (row[`name_${stage}`]) return {};

  // Stade précédent : la base pour Nv1 ; pour Nv2, Nv1 s'il existe.
  const previous =
    stage === 'nv2' && row.name_nv1
      ? { name: row.name_nv1, lore: row.lore_nv1 ?? row.lore_base }
      : { name: row.name_base, lore: row.lore_base };
  const title = row.origin_title ?? row.name_base;
  const design = resolveCreatureDesign({
    title: row.origin_title ?? '',
    element: row.type,
    familyOverride: row.origin_creature_family,
    registerOverride: row.origin_creature_register,
  });

  let generated: Awaited<ReturnType<typeof generateStage>>;
  try {
    generated = await generateStage(
      {
        stage,
        title,
        category: row.category ?? '',
        element: row.type,
        design,
        creatureIdentity: row.image_prompt_base,
        previous,
      },
      run
    );
  } catch (err) {
    console.error('[stage-backfill] LLM error:', err);
    return { error: STAGE_GENERATION_FAILED };
  }

  const prompt = fuseCreatureIdentity(row.image_prompt_base, generated.image_prompt) ?? generated.image_prompt;

  // Gardé par name_nvX IS NULL : si un after() et un retry manuel se croisent,
  // le second n'écrase pas le premier.
  const { error: updateError, count } = await supabase
    .from('cards')
    .update(
      { [`name_${stage}`]: generated.name, [`lore_${stage}`]: generated.lore, [`image_prompt_${stage}`]: prompt },
      { count: 'exact' }
    )
    .eq('id', cardId)
    .is(`name_${stage}`, null);
  if (updateError) {
    console.error('[stage-backfill] card update error:', updateError);
    return { error: 'Erreur base de données' };
  }
  if (!count) return {};

  // Illustration best-effort (RG-10) : un échec laisse le bouton
  // « Générer l'illustration » de l'inspecteur (RG-13).
  const image = await generateCardImage(
    prompt,
    { stage, family: design.family, register: design.register },
    { startedAt: run?.startedAt ?? Date.now() }
  );
  if (!image.ok) {
    console.warn(`[stage-backfill] image ${stage} non générée:`, image.error);
    return {};
  }
  const url = await uploadCardImage(supabase, cardId, stage, image.buffer, image.contentType);
  if (!url) return {};
  const { error: imageUpdateError } = await supabase
    .from('cards')
    .update({ [`image_url_${stage}`]: url })
    .eq('id', cardId);
  if (imageUpdateError) console.error('[stage-backfill] image url update error:', imageUpdateError);
  return {};
}

export function scheduleMissingStages(supabase: ServerSupabase, cardId: string, stages: MissingStage[]): void {
  if (stages.length === 0) return;
  after(async () => {
    for (const stage of stages) {
      try {
        const result = await generateAndStoreStage(supabase, cardId, stage, { startedAt: Date.now() });
        if (result.error) console.warn(`[stage-backfill] ${stage} non généré (bouton « Générer le stade »):`, result.error);
      } catch (err) {
        console.error(`[stage-backfill] ${stage} erreur inattendue:`, err);
      }
    }
  });
}
```

Si TypeScript refuse l'accès `row[\`name_${stage}\`]` ou le type `ImageGenResult` (`image.error` / `image.buffer`), vérifier la définition exacte de `ImageGenResult` dans `lib/image-gen.ts:13` et ajuster la lecture (narrowing sur `ok`) — sans `any`.

- [ ] **Step 4 : vérifier le succès**

Run: `npx vitest run lib/stage-backfill.test.ts`
Expected: PASS.

- [ ] **Step 5 : commit**

```bash
git add lib/stage-backfill.ts lib/stage-backfill.test.ts
git commit -m "feat: on-demand stage generation for legacy cards (RG-20, #158)"
```

---

### Task 4 : Server Actions d'édition (`lib/quest-edit-actions.ts`)

**Files:**
- Create: `lib/quest-edit-actions.ts`, `lib/quest-edit-actions.test.ts`

**Interfaces:**
- Consumes: Task 1 (validateurs, `MAX_QUESTS`, `MIN_QUESTS`, `EDIT_MESSAGES`, `nextSequenceOrder`, `missingReachableStages`, `EditResult`, `MissingStage`), Task 2 (gardes, `maybeArchiveCard`, `syncQuestCompletion`, `touchCardActivity`), Task 3 (`scheduleMissingStages`, `generateAndStoreStage`) ; `createClient` (`@/lib/supabase/server`), `getUserOrError` (`@/lib/auth-user`), `isStageReachable`.
- Produces (appelées par `CardInspector`, Task 7) :
  ```ts
  export async function addQuest(cardId: string, title: string): Promise<EditResult>;
  export async function updateQuest(questId: string, cardId: string, title: string, details: string): Promise<EditResult>;
  export async function deleteQuest(questId: string, cardId: string): Promise<EditResult>;
  export async function addQuestStep(questId: string, cardId: string, label: string): Promise<EditResult>;
  export async function updateQuestStep(stepId: string, questId: string, cardId: string, label: string): Promise<EditResult>;
  export async function deleteQuestStep(stepId: string, questId: string, cardId: string): Promise<EditResult>;
  export async function generateMissingStage(cardId: string, stage: MissingStage): Promise<EditResult>;
  ```

Ordre des requêtes de chaque action (le mock les consomme dans cet ordre — les tests en dépendent) :

| Action | Requêtes |
|---|---|
| `addQuest` | garde carte → liste `sequence_order` des quêtes → insert → touch |
| `updateQuest` | garde quête → update (`count`) → touch |
| `deleteQuest` | garde quête → count quêtes → delete (`count`) → archive total → archive done → [update ARCHIVED] → touch |
| `addQuestStep` | garde quête → liste `sequence_order` des sous-étapes → insert → sync lecture → sync update → touch |
| `updateQuestStep` | garde sous-étape → update (`count`) → touch |
| `deleteQuestStep` | garde sous-étape → delete (`count`) → sync lecture → [sync update] → archive total → archive done → [update ARCHIVED] → touch |
| `generateMissingStage` | garde carte → count quêtes → `generateAndStoreStage` (mocké) |

- [ ] **Step 1 : écrire les tests qui échouent** — `lib/quest-edit-actions.test.ts`

```ts
// lib/quest-edit-actions.test.ts
// RG-19 : Server Actions d'édition — garde HAND côté serveur (test qui échoue
// sans la garde), bornes 1–15, longueurs, recalcul, archivage, activité.
// RG-20 : déclenchement de la génération des stades devenus atteignables.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase } from './__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const { scheduleMissingStages, generateAndStoreStage } = vi.hoisted(() => ({
  scheduleMissingStages: vi.fn(),
  generateAndStoreStage: vi.fn(),
}));
vi.mock('@/lib/stage-backfill', () => ({ scheduleMissingStages, generateAndStoreStage }));

import {
  addQuest,
  updateQuest,
  deleteQuest,
  addQuestStep,
  updateQuestStep,
  deleteQuestStep,
  generateMissingStage,
} from '@/lib/quest-edit-actions';
import { EDIT_MESSAGES } from '@/lib/quest-edit';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

const USER = { id: 'user-1' };
const HAND_CARD = { data: { status: 'HAND', name_nv1: 'N1', name_nv2: 'N2' } };
const QUEST_OK = (steps = 0) => ({
  data: { card_id: 'c1', cards: { status: 'HAND' }, quest_steps: Array.from({ length: steps }, (_, i) => ({ id: `s${i}` })) },
});
const STEP_OK = { data: { quest_id: 'q1', quests: { card_id: 'c1', cards: { status: 'HAND' } } } };
const orders = (n: number) => ({ data: Array.from({ length: n }, (_, i) => ({ sequence_order: i + 1 })) });

function use(responses: Parameters<typeof makeSupabase>[0]['responses']): MockSupabase {
  const client = makeSupabase({ user: USER, responses });
  (createClient as unknown as Mock).mockResolvedValue(client);
  return client;
}

beforeEach(() => {
  vi.clearAllMocks();
  (generateAndStoreStage as Mock).mockResolvedValue({});
});

describe('garde HAND côté serveur (RG-19) — chaque action refuse DECK et ARCHIVED', () => {
  it.each(['DECK', 'ARCHIVED'])('addQuest sur carte %s → refus, aucun insert', async status => {
    const client = use([{ data: { status, name_nv1: null, name_nv2: null } }]);
    expect(await addQuest('c1', 'Titre')).toEqual({ error: EDIT_MESSAGES.notInHand });
    expect(client._builder.insert).not.toHaveBeenCalled();
  });
  it.each(['DECK', 'ARCHIVED'])('updateQuest / deleteQuest / addQuestStep sur carte %s → refus', async status => {
    const refused = { data: { card_id: 'c1', cards: { status }, quest_steps: [] } };
    let client = use([refused]);
    expect(await updateQuest('q1', 'c1', 'T', '')).toEqual({ error: EDIT_MESSAGES.notInHand });
    client = use([refused]);
    expect(await deleteQuest('q1', 'c1')).toEqual({ error: EDIT_MESSAGES.notInHand });
    expect(client._builder.delete).not.toHaveBeenCalled();
    client = use([refused]);
    expect(await addQuestStep('q1', 'c1', 'L')).toEqual({ error: EDIT_MESSAGES.notInHand });
    expect(client._builder.insert).not.toHaveBeenCalled();
  });
  it.each(['DECK', 'ARCHIVED'])('updateQuestStep / deleteQuestStep sur carte %s → refus', async status => {
    const refused = { data: { quest_id: 'q1', quests: { card_id: 'c1', cards: { status } } } };
    use([refused]);
    expect(await updateQuestStep('s1', 'q1', 'c1', 'L')).toEqual({ error: EDIT_MESSAGES.notInHand });
    const client = use([refused]);
    expect(await deleteQuestStep('s1', 'q1', 'c1')).toEqual({ error: EDIT_MESSAGES.notInHand });
    expect(client._builder.delete).not.toHaveBeenCalled();
  });
  it('sans session → « Non authentifié », aucune requête', async () => {
    const client = makeSupabase({ user: null });
    (createClient as unknown as Mock).mockResolvedValue(client);
    const res = await addQuest('c1', 'Titre');
    expect(res.error).toBeTruthy();
    expect(client.from).not.toHaveBeenCalled();
  });
});

describe('addQuest', () => {
  it('insère en fin de liste (max + 1), touche last_activity_at, revalide', async () => {
    const client = use([HAND_CARD, { data: [{ sequence_order: 1 }, { sequence_order: 5 }] }, { error: null }, { error: null }]);
    expect(await addQuest('c1', '  Poncer  ')).toEqual({});
    expect(client._builder.insert).toHaveBeenCalledWith({ card_id: 'c1', title: 'Poncer', instruction_details: '', sequence_order: 6 });
    expect(client._builder.update).toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });
  it('15 quêtes → refus « 15 quêtes maximum »', async () => {
    const client = use([HAND_CARD, orders(15)]);
    expect(await addQuest('c1', 'Titre')).toEqual({ error: EDIT_MESSAGES.maxQuests });
    expect(client._builder.insert).not.toHaveBeenCalled();
  });
  it('titre vide ou > 120 → refus avant toute requête', async () => {
    const client = use([]);
    expect(await addQuest('c1', '   ')).toEqual({ error: EDIT_MESSAGES.titleRequired });
    expect(await addQuest('c1', 'a'.repeat(121))).toEqual({ error: EDIT_MESSAGES.titleTooLong });
    expect(client.from).not.toHaveBeenCalled();
  });
  it('RG-20 : passage à 4 quêtes sur une ancienne carte sans Nv1 → génération planifiée', async () => {
    use([{ data: { status: 'HAND', name_nv1: null, name_nv2: null } }, orders(3), { error: null }, { error: null }]);
    await addQuest('c1', 'Titre');
    expect(scheduleMissingStages).toHaveBeenCalledWith(expect.anything(), 'c1', ['nv1']);
  });
  it('RG-20 : carte récente (nv1/nv2 présents) → rien de planifié', async () => {
    use([HAND_CARD, orders(9), { error: null }, { error: null }]);
    await addQuest('c1', 'Titre');
    expect(scheduleMissingStages).not.toHaveBeenCalled();
  });
  it('erreur insert → « Erreur base de données », pas de touch', async () => {
    const client = use([HAND_CARD, orders(2), { error: { message: 'boom' } }]);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await addQuest('c1', 'Titre')).toEqual({ error: 'Erreur base de données' });
    expect(client._builder.update).not.toHaveBeenCalled();
  });
});

describe('updateQuest', () => {
  it('titre + détail validés et écrits', async () => {
    const client = use([QUEST_OK(), { error: null, count: 1 }, { error: null }]);
    expect(await updateQuest('q1', 'c1', ' Nouveau ', ' Détail ')).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ title: 'Nouveau', instruction_details: 'Détail' }, { count: 'exact' });
  });
  it('détail > 2000 → refus', async () => {
    use([]);
    expect(await updateQuest('q1', 'c1', 'T', 'x'.repeat(2001))).toEqual({ error: EDIT_MESSAGES.detailsTooLong });
  });
  it('0 ligne modifiée → introuvable', async () => {
    use([QUEST_OK(), { error: null, count: 0 }]);
    expect(await updateQuest('q1', 'c1', 'T', '')).toEqual({ error: 'Quête introuvable' });
  });
});

describe('deleteQuest', () => {
  it('quête supprimée, pas d’archivage', async () => {
    const client = use([QUEST_OK(), { count: 3 }, { error: null, count: 1 }, { count: 2 }, { count: 1 }, { error: null }]);
    expect(await deleteQuest('q1', 'c1')).toEqual({});
    expect(client._builder.delete).toHaveBeenCalledWith({ count: 'exact' });
  });
  it('dernière quête → refus « Une carte garde au moins une quête »', async () => {
    const client = use([QUEST_OK(), { count: 1 }]);
    expect(await deleteQuest('q1', 'c1')).toEqual({ error: EDIT_MESSAGES.minQuests });
    expect(client._builder.delete).not.toHaveBeenCalled();
  });
  it('supprimer la seule quête non cochée → archivage, archived: true', async () => {
    const client = use([QUEST_OK(), { count: 3 }, { error: null, count: 1 }, { count: 2 }, { count: 2 }, { error: null }, { error: null }]);
    expect(await deleteQuest('q1', 'c1')).toEqual({ archived: true });
    expect(client._builder.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'ARCHIVED' }));
    expect(client._builder.update).toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
  });
});

describe('addQuestStep', () => {
  it('insère en fin de liste puis recalcule la quête (décoche une quête cochée)', async () => {
    const client = use([
      QUEST_OK(1), { data: [{ sequence_order: 1 }] }, { error: null },
      { data: [{ is_completed: true }, { is_completed: false }] }, { error: null }, { error: null },
    ]);
    expect(await addQuestStep('q1', 'c1', 'Vérifier')).toEqual({});
    expect(client._builder.insert).toHaveBeenCalledWith({ quest_id: 'q1', label: 'Vérifier', sequence_order: 2, is_completed: false });
    expect(client._builder.update).toHaveBeenCalledWith({ is_completed: false });
  });
  it('libellé vide → refus', async () => {
    use([]);
    expect(await addQuestStep('q1', 'c1', ' ')).toEqual({ error: EDIT_MESSAGES.labelRequired });
  });
});

describe('updateQuestStep', () => {
  it('libellé écrit', async () => {
    const client = use([STEP_OK, { error: null, count: 1 }, { error: null }]);
    expect(await updateQuestStep('s1', 'q1', 'c1', ' Poncer ')).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ label: 'Poncer' }, { count: 'exact' });
  });
});

describe('deleteQuestStep', () => {
  it('dernière sous-étape supprimée → mode manuel (aucun update de quête), pas d’archivage', async () => {
    const client = use([STEP_OK, { error: null, count: 1 }, { data: [] }, { count: 2 }, { count: 1 }, { error: null }]);
    expect(await deleteQuestStep('s1', 'q1', 'c1')).toEqual({});
    expect(client._builder.update).not.toHaveBeenCalledWith({ is_completed: expect.any(Boolean) });
  });
  it('supprimer la seule sous-étape non cochée complète la quête puis archive', async () => {
    use([
      STEP_OK, { error: null, count: 1 }, { data: [{ is_completed: true }] }, { error: null },
      { count: 1 }, { count: 1 }, { error: null }, { error: null },
    ]);
    expect(await deleteQuestStep('s1', 'q1', 'c1')).toEqual({ archived: true });
  });
});

describe('generateMissingStage (RG-20, bouton « Générer le stade »)', () => {
  it('stade atteignable → délègue à generateAndStoreStage', async () => {
    use([{ data: { status: 'HAND', name_nv1: 'A', name_nv2: null } }, { count: 10 }]);
    expect(await generateMissingStage('c1', 'nv2')).toEqual({});
    expect(generateAndStoreStage).toHaveBeenCalledWith(expect.anything(), 'c1', 'nv2', expect.objectContaining({ startedAt: expect.any(Number) }));
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
  });
  it('stade inatteignable → refus, pas de génération', async () => {
    use([{ data: { status: 'HAND', name_nv1: 'A', name_nv2: null } }, { count: 8 }]);
    expect(await generateMissingStage('c1', 'nv2')).toEqual({ error: "Ce stade n'est pas encore atteignable." });
    expect(generateAndStoreStage).not.toHaveBeenCalled();
  });
  it('stade invalide (requête forgée) → refus avant toute requête', async () => {
    const client = use([]);
    expect(await generateMissingStage('c1', 'base' as never)).toEqual({ error: 'Stade invalide' });
    expect(client.from).not.toHaveBeenCalled();
  });
  it('erreur de génération transmise', async () => {
    (generateAndStoreStage as Mock).mockResolvedValue({ error: 'Génération du stade indisponible — réessaie plus tard.' });
    use([{ data: { status: 'HAND', name_nv1: null, name_nv2: null } }, { count: 4 }]);
    expect(await generateMissingStage('c1', 'nv1')).toEqual({ error: 'Génération du stade indisponible — réessaie plus tard.' });
  });
});
```

- [ ] **Step 2 : vérifier l'échec**

Run: `npx vitest run lib/quest-edit-actions.test.ts`
Expected: FAIL (`Failed to resolve import "@/lib/quest-edit-actions"`).

- [ ] **Step 3 : implémenter** — `lib/quest-edit-actions.ts`

```ts
// lib/quest-edit-actions.ts
// Server Actions d'édition des quêtes (RG-19) et de génération d'un stade
// manquant (RG-20), issue #158. Chaque action relit le statut HAND en base
// (jamais déduit de l'UI), recalcule l'état dérivé (RG-07), archive si tout
// est coché et met à jour last_activity_at (RG-22).
'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getUserOrError } from '@/lib/auth-user';
import { isStageReachable } from '@/lib/card-evolution';
import {
  EDIT_MESSAGES,
  MAX_QUESTS,
  MIN_QUESTS,
  missingReachableStages,
  nextSequenceOrder,
  validateQuestDetails,
  validateQuestTitle,
  validateStepLabel,
  type EditResult,
  type MissingStage,
} from '@/lib/quest-edit';
import {
  guardCardInHand,
  guardQuestStep,
  loadQuestGuard,
  maybeArchiveCard,
  syncQuestCompletion,
  touchCardActivity,
} from '@/lib/quest-guards';
import { generateAndStoreStage, scheduleMissingStages } from '@/lib/stage-backfill';

const DB_ERROR = 'Erreur base de données';

export async function addQuest(cardId: string, title: string): Promise<EditResult> {
  const v = validateQuestTitle(title);
  if ('error' in v) return { error: v.error };

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardCardInHand(supabase, cardId);
  if ('error' in guard) return { error: guard.error };

  const { data: existing, error: listError } = await supabase
    .from('quests')
    .select('sequence_order')
    .eq('card_id', cardId);
  if (listError || !existing) {
    console.error('[addQuest] list error:', listError);
    return { error: DB_ERROR };
  }
  if (existing.length >= MAX_QUESTS) return { error: EDIT_MESSAGES.maxQuests };

  const { error } = await supabase.from('quests').insert({
    card_id: cardId,
    title: v.value,
    instruction_details: '',
    sequence_order: nextSequenceOrder(existing as Array<{ sequence_order: number }>),
  });
  if (error) {
    console.error('[addQuest]', error);
    return { error: DB_ERROR };
  }

  await touchCardActivity(supabase, cardId);
  // RG-20 : un ajout peut rendre un stade atteignable sur une ancienne carte.
  scheduleMissingStages(supabase, cardId, missingReachableStages(guard.card, existing.length + 1));
  revalidatePath('/exposition');
  return {};
}

export async function updateQuest(questId: string, cardId: string, title: string, details: string): Promise<EditResult> {
  const t = validateQuestTitle(title);
  if ('error' in t) return { error: t.error };
  const d = validateQuestDetails(details);
  if ('error' in d) return { error: d.error };

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await loadQuestGuard(supabase, questId, cardId);
  if (guard.error) return { error: guard.error };

  const { error, count } = await supabase
    .from('quests')
    .update({ title: t.value, instruction_details: d.value }, { count: 'exact' })
    .eq('id', questId);
  if (error) {
    console.error('[updateQuest]', error);
    return { error: DB_ERROR };
  }
  if (!count) return { error: 'Quête introuvable' };

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return {};
}

export async function deleteQuest(questId: string, cardId: string): Promise<EditResult> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await loadQuestGuard(supabase, questId, cardId);
  if (guard.error) return { error: guard.error };

  const { count: total, error: countError } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId);
  if (countError || total === null) {
    console.error('[deleteQuest] count error:', countError);
    return { error: DB_ERROR };
  }
  if (total <= MIN_QUESTS) return { error: EDIT_MESSAGES.minQuests };

  // Les sous-étapes partent en cascade (FK on delete cascade).
  const { error, count } = await supabase.from('quests').delete({ count: 'exact' }).eq('id', questId);
  if (error) {
    console.error('[deleteQuest]', error);
    return { error: DB_ERROR };
  }
  if (!count) return { error: 'Quête introuvable' };

  // Supprimer la seule quête non cochée complète la carte (RG-19).
  const archive = await maybeArchiveCard(supabase, cardId);
  if (archive.error) return { error: archive.error };

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return archive.archived ? { archived: true } : {};
}

export async function addQuestStep(questId: string, cardId: string, label: string): Promise<EditResult> {
  const v = validateStepLabel(label);
  if ('error' in v) return { error: v.error };

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await loadQuestGuard(supabase, questId, cardId);
  if (guard.error) return { error: guard.error };

  const { data: existing, error: listError } = await supabase
    .from('quest_steps')
    .select('sequence_order')
    .eq('quest_id', questId);
  if (listError || !existing) {
    console.error('[addQuestStep] list error:', listError);
    return { error: DB_ERROR };
  }

  const { error } = await supabase.from('quest_steps').insert({
    quest_id: questId,
    label: v.value,
    sequence_order: nextSequenceOrder(existing as Array<{ sequence_order: number }>),
    is_completed: false,
  });
  if (error) {
    console.error('[addQuestStep]', error);
    return { error: DB_ERROR };
  }

  // Une sous-étape non cochée décoche une quête cochée (RG-19). Aucun
  // archivage possible : la quête ne peut que perdre sa coche.
  const sync = await syncQuestCompletion(supabase, questId);
  if (sync.error) return sync;

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return {};
}

export async function updateQuestStep(stepId: string, questId: string, cardId: string, label: string): Promise<EditResult> {
  const v = validateStepLabel(label);
  if ('error' in v) return { error: v.error };

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardQuestStep(supabase, stepId, questId, cardId);
  if (guard.error) return guard;

  const { error, count } = await supabase
    .from('quest_steps')
    .update({ label: v.value }, { count: 'exact' })
    .eq('id', stepId);
  if (error) {
    console.error('[updateQuestStep]', error);
    return { error: DB_ERROR };
  }
  if (!count) return { error: 'Sous-étape introuvable' };

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return {};
}

export async function deleteQuestStep(stepId: string, questId: string, cardId: string): Promise<EditResult> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardQuestStep(supabase, stepId, questId, cardId);
  if (guard.error) return guard;

  const { error, count } = await supabase.from('quest_steps').delete({ count: 'exact' }).eq('id', stepId);
  if (error) {
    console.error('[deleteQuestStep]', error);
    return { error: DB_ERROR };
  }
  if (!count) return { error: 'Sous-étape introuvable' };

  const sync = await syncQuestCompletion(supabase, questId);
  if (sync.error) return sync;

  const archive = await maybeArchiveCard(supabase, cardId);
  if (archive.error) return { error: archive.error };

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return archive.archived ? { archived: true } : {};
}

export async function generateMissingStage(cardId: string, stage: MissingStage): Promise<EditResult> {
  const startedAt = Date.now();
  if (stage !== 'nv1' && stage !== 'nv2') return { error: 'Stade invalide' };

  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const guard = await guardCardInHand(supabase, cardId);
  if ('error' in guard) return { error: guard.error };

  const { count: total, error: countError } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId);
  if (countError || total === null) return { error: DB_ERROR };
  if (!isStageReachable(stage, total)) return { error: "Ce stade n'est pas encore atteignable." };

  const result = await generateAndStoreStage(supabase, cardId, stage, { startedAt });
  if (result.error) return result;

  revalidatePath('/exposition');
  return {};
}
```

Note : `addQuest` valide le titre **avant** `createClient` ; le test « titre vide → refus avant toute requête » l'exige. Le test « sans session » d'`addQuest` passe un titre valide.

- [ ] **Step 4 : vérifier le succès**

Run: `npx vitest run lib/quest-edit-actions.test.ts lib/actions.test.ts`
Expected: PASS. Si un test d'ordre échoue, corriger l'**implémentation** pour suivre le tableau d'ordre ci-dessus (c'est le contrat), pas le test.

- [ ] **Step 5 : vérifier la surface publique**

`lib/actions.test.ts` contient un test « surface Server Actions ». Ajouter dans le même `describe` :

```ts
  it("lib/quest-edit-actions n'exporte que les 7 Server Actions d'édition (aucun helper)", async () => {
    const mod = await import('@/lib/quest-edit-actions');
    expect(Object.keys(mod).sort()).toEqual(
      ['addQuest', 'addQuestStep', 'deleteQuest', 'deleteQuestStep', 'generateMissingStage', 'updateQuest', 'updateQuestStep']
    );
  });
```

`lib/actions.test.ts` ne mocke pas `@/lib/stage-backfill` : si l'import réel de `next/server` (`after`) ou de `@/lib/llm` casse le chargement, ajouter en tête de fichier `vi.mock('@/lib/stage-backfill', () => ({ scheduleMissingStages: vi.fn(), generateAndStoreStage: vi.fn() }));`.

Run: `npx vitest run lib/actions.test.ts`
Expected: PASS.

- [ ] **Step 6 : commit**

```bash
git add lib/quest-edit-actions.ts lib/quest-edit-actions.test.ts lib/actions.test.ts
git commit -m "feat: quest edit Server Actions with HAND guard, bounds and recompute (RG-19, #158)"
```

---

### Task 5 : célébration à la hausse seulement + quêtes finales à l'archivage

**Files:**
- Modify: `components/card/CardInspector.tsx` (props `onCompleted`, effet de célébration l.123–132, handlers l.134–178), `components/card/ExpositionClient.tsx` (`markArchived`, état `completedId`, l.18–57 et l.122)
- Test: `components/card/CardInspector.test.tsx`, `components/card/ExpositionClient.test.tsx`

**Interfaces:**
- Consumes: `isStageRise` (Task 1).
- Produces: `CardInspectorProps.onCompleted?: (finalQuests: Quest[]) => void` (utilisé en Task 7).

- [ ] **Step 1 : tests qui échouent**

Dans `components/card/CardInspector.test.tsx`, ajouter (près de la suite « célébration », mêmes conventions : `vi.useFakeTimers()` + `fireEvent`) :

```tsx
describe('célébration de stade — hausse uniquement (RG-19)', () => {
  it('décocher la 4e quête (Nv1 → Base) ne joue aucune célébration', () => {
    vi.useFakeTimers();
    const quests = Array.from({ length: 6 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: i < 4 })
    );
    const { container } = renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Q1' }));
    expect(container.querySelector('[class*="celebrateStage"]')).toBeNull();
    vi.useRealTimers();
  });

  it('cocher la 4e quête (Base → Nv1) joue la célébration de stade', () => {
    vi.useFakeTimers();
    const quests = Array.from({ length: 6 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: i < 3 })
    );
    const { container } = renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Q4' }));
    expect(container.querySelector('[class*="celebrateStage"]')).not.toBeNull();
    vi.useRealTimers();
  });
});

it('onCompleted reçoit les quêtes finales (toutes cochées) quand la coche finale est acceptée', async () => {
  const onCompleted = vi.fn();
  const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Seule', is_completed: false })];
  renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} onCompleted={onCompleted} />);
  await act(async () => {
    fireEvent.click(screen.getByRole('checkbox', { name: 'Seule' }));
  });
  expect(onCompleted).toHaveBeenCalledWith([expect.objectContaining({ id: 'q1', is_completed: true })]);
});
```

Vérifier comment les tests existants détectent `celebrateStage` (classe CSS module : en Vitest, `styles.celebrateStage` vaut une chaîne contenant `celebrateStage`) et aligner le sélecteur si besoin.

Dans `components/card/ExpositionClient.test.tsx`, ajouter un test : le `CardInspector` mocké (ou réel, selon le fichier) appelle `onCompleted([questFinale])` avec **une seule** quête alors que la carte en avait deux ; après retrait de la carte de `initialCards` (rerender), l'inspecteur n'affiche plus que cette quête, cochée. S'inspirer des tests « dernière quête cochée… » existants pour le montage et le rerender.

- [ ] **Step 2 : vérifier l'échec**

Run: `npx vitest run components/card/CardInspector.test.tsx components/card/ExpositionClient.test.tsx`
Expected: FAIL sur les nouveaux tests (célébration sur décoche ; `onCompleted` appelé sans argument).

- [ ] **Step 3 : implémenter**

`CardInspector.tsx` :

```tsx
import { isStageRise } from '@/lib/quest-edit';
// …
  /** Appelé quand l'opération qui complète la carte a été acceptée par le serveur (carte archivée), avec les quêtes finales. */
  onCompleted?: (finalQuests: Quest[]) => void;
```

Effet de célébration :

```tsx
  useEffect(() => {
    if (prevStageRef.current !== stage) {
      // RG-19 : une rétrogradation (suppression, décoche, sous-étape ajoutée)
      // ne joue jamais de célébration — seule une montée en joue une.
      const rose = isStageRise(prevStageRef.current, stage);
      prevStageRef.current = stage;
      if (rose && !suppressStagePulseRef.current) {
        setCelebration('stage');
        const t = setTimeout(() => setCelebration(null), STAGE_CELEBRATION_MS);
        return () => clearTimeout(t);
      }
    }
  }, [stage]);
```

Dans `handleToggleQuest` et `handleToggleStep`, calculer l'action optimiste une fois et passer les quêtes finales :

```tsx
    const action: QuestOptimisticAction = { type: 'toggleQuest', questId, completed: willComplete };
    startTransition(async () => {
      applyOptimisticToggle(action);
      const result = await toggleQuest(questId, card.id, willComplete);
      if (result.error) setToggleError(result.error);
      else if (isFinal) onCompleted?.(applyQuestOptimisticAction(optimisticQuests, action));
    });
```

(idem pour `toggleStep` avec `{ type: 'toggleStep', stepId, questId, completed: willComplete }`).

`ExpositionClient.tsx` :

```tsx
// Reflet local de l'archivage (RG-06) : statut ARCHIVED et quêtes finales
// toutes cochées — l'inspecteur passe en lecture seule. Les quêtes finales
// viennent de l'inspecteur (issue #158) : une suppression peut avoir archivé
// la carte, et le snapshot date d'avant cette suppression.
function markArchived(card: CardFull, finalQuests: Quest[]): CardFull {
  return {
    ...card,
    status: 'ARCHIVED',
    quests: finalQuests.map(q => ({
      ...q,
      is_completed: true,
      steps: q.steps?.map(st => ({ ...st, is_completed: true })),
    })),
  };
}
```

Remplacer l'état `completedId` par :

```tsx
  const [completed, setCompleted] = useState<{ id: string; quests: Quest[] } | null>(null);
```

et adapter :

```tsx
  const archivedSnapshot =
    !liveCard && snapshot && completed && snapshot.id === completed.id ? markArchived(snapshot, completed.quests) : null;
```

```tsx
          onCompleted={finalQuests => setCompleted({ id: selectedCard.id, quests: finalQuests })}
```

Mettre à jour le commentaire au-dessus de l'état (« Carte dont la dernière coche… ») pour mentionner « dernière coche ou édition ».

- [ ] **Step 4 : vérifier**

Run: `npx vitest run components/card`
Expected: PASS (nouveaux + existants).

- [ ] **Step 5 : commit**

```bash
git add components/card/CardInspector.tsx components/card/CardInspector.test.tsx components/card/ExpositionClient.tsx components/card/ExpositionClient.test.tsx
git commit -m "feat: celebrate stage rises only and pass final quests on archive (#158)"
```

---

### Task 6 : composant `QuestEditor` (mode édition)

**Files:**
- Create: `components/card/QuestEditor.tsx`, `components/card/QuestEditor.test.tsx`

**Interfaces:**
- Consumes: `QuestEditOp`, validateurs, `MAX_QUESTS`, `MIN_QUESTS`, `EDIT_MESSAGES`, `isTempId` (Task 1) ; type `Quest`.
- Produces:
  ```ts
  export interface QuestEditorProps {
    quests: Quest[];          // quêtes optimistes, triées ici par sequence_order
    disabled: boolean;        // transition en cours
    onEdit: (op: QuestEditOp) => void;
    onDone: () => void;
  }
  export function QuestEditor(props: QuestEditorProps): JSX.Element;
  ```

Comportement (contrat testé) :
- Chaque quête : `<input>` titre (`aria-label="Titre de la quête {n}"`), `<details>` « Détail » contenant un `<textarea aria-label="Détail de la quête {n}">`, bouton 🗑 `aria-label="Supprimer la quête « {titre} »"`, bouton « + Sous-étape ».
- Chaque sous-étape : `<input aria-label="Sous-étape {m} de la quête {n}">`, bouton 🗑 `aria-label="Supprimer la sous-étape « {libellé} »"`.
- Renommage : commit au **blur** ou sur **Entrée** ; **Échap** restaure. Valeur inchangée → rien. Valeur invalide → valeur d'origine restaurée + message `role="alert"` (validateur), aucun `onEdit`.
- Détail : commit au blur (`updateQuest` avec le titre courant).
- Ajout : « + Ajouter une quête » / « + Sous-étape » ouvrent un champ brouillon (`aria-label="Nouvelle quête"` / `"Nouvelle sous-étape"`, focus automatique). Entrée ou blur avec valeur valide → `onEdit(add…)` avec `tempId` `tmp-{n}` ; vide → brouillon fermé sans rien émettre ; Échap → fermé.
- 15 quêtes : « + Ajouter une quête » désactivé, aide « 15 quêtes maximum » reliée par `aria-describedby`.
- 1 quête : 🗑 de quête désactivé, aide « Une carte garde au moins une quête » reliée par `aria-describedby`.
- Élément temporaire (`isTempId`) : champ `readOnly` et 🗑 désactivé.
- « Terminé » → `onDone`.
- Aucune case à cocher n'est rendue dans ce composant (les coches restent dans la vue normale).

- [ ] **Step 1 : tests qui échouent** — `components/card/QuestEditor.test.tsx`

```tsx
// @vitest-environment jsdom
// components/card/QuestEditor.test.tsx
// Mode édition des quêtes (RG-19, issue #158) : champs, brouillons d'ajout,
// bornes 1–15, éléments temporaires, clavier.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { QuestEditor } from './QuestEditor';
import type { Quest } from '@/types';

afterEach(() => cleanup());

function q(id: string, order: number, o: Partial<Quest> = {}): Quest {
  return { id, card_id: 'c1', title: `Quête ${id}`, instruction_details: '', sequence_order: order, is_completed: false, ...o };
}

function setup(quests: Quest[]) {
  const onEdit = vi.fn();
  const onDone = vi.fn();
  render(<QuestEditor quests={quests} disabled={false} onEdit={onEdit} onDone={onDone} />);
  return { onEdit, onDone };
}

describe('QuestEditor', () => {
  it('renommer une quête : commit au blur avec le titre nettoyé', () => {
    const { onEdit } = setup([q('q1', 1, { instruction_details: 'Détail' })]);
    const input = screen.getByRole('textbox', { name: 'Titre de la quête 1' });
    fireEvent.change(input, { target: { value: '  Poncer  ' } });
    fireEvent.blur(input);
    expect(onEdit).toHaveBeenCalledWith({ type: 'updateQuest', questId: 'q1', title: 'Poncer', details: 'Détail' });
  });

  it('Entrée commit, valeur inchangée n’émet rien', () => {
    const { onEdit } = setup([q('q1', 1)]);
    const input = screen.getByRole('textbox', { name: 'Titre de la quête 1' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('vider un titre restaure l’ancien et n’appelle rien', () => {
    const { onEdit } = setup([q('q1', 1)]);
    const input = screen.getByRole('textbox', { name: 'Titre de la quête 1' });
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.blur(input);
    expect(onEdit).not.toHaveBeenCalled();
    expect(input).toHaveValue('Quête q1');
    expect(screen.getByRole('alert')).toHaveTextContent('Le titre est obligatoire.');
  });

  it('Échap restaure sans émettre', () => {
    const { onEdit } = setup([q('q1', 1)]);
    const input = screen.getByRole('textbox', { name: 'Titre de la quête 1' });
    fireEvent.change(input, { target: { value: 'Autre' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input).toHaveValue('Quête q1');
    fireEvent.blur(input);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('détail : commit au blur avec le titre courant', () => {
    const { onEdit } = setup([q('q1', 1)]);
    const area = screen.getByRole('textbox', { name: 'Détail de la quête 1' });
    fireEvent.change(area, { target: { value: 'Grain 120' } });
    fireEvent.blur(area);
    expect(onEdit).toHaveBeenCalledWith({ type: 'updateQuest', questId: 'q1', title: 'Quête q1', details: 'Grain 120' });
  });

  it('ajouter une quête via le brouillon (Entrée)', () => {
    const { onEdit } = setup([q('q1', 1)]);
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une quête' }));
    const draft = screen.getByRole('textbox', { name: 'Nouvelle quête' });
    expect(draft).toHaveFocus();
    fireEvent.change(draft, { target: { value: 'Peindre' } });
    fireEvent.keyDown(draft, { key: 'Enter' });
    expect(onEdit).toHaveBeenCalledWith({ type: 'addQuest', tempId: expect.stringMatching(/^tmp-/), title: 'Peindre' });
    expect(screen.queryByRole('textbox', { name: 'Nouvelle quête' })).toBeNull();
  });

  it('brouillon vide quitté → fermé sans rien émettre', () => {
    const { onEdit } = setup([q('q1', 1)]);
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une quête' }));
    fireEvent.blur(screen.getByRole('textbox', { name: 'Nouvelle quête' }));
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox', { name: 'Nouvelle quête' })).toBeNull();
  });

  it('ajouter une sous-étape', () => {
    const { onEdit } = setup([q('q1', 1)]);
    fireEvent.click(screen.getByRole('button', { name: '+ Sous-étape' }));
    const draft = screen.getByRole('textbox', { name: 'Nouvelle sous-étape' });
    fireEvent.change(draft, { target: { value: 'Scotcher' } });
    fireEvent.blur(draft);
    expect(onEdit).toHaveBeenCalledWith({ type: 'addStep', questId: 'q1', tempId: expect.stringMatching(/^tmp-/), label: 'Scotcher' });
  });

  it('renommer et supprimer une sous-étape', () => {
    const { onEdit } = setup([
      q('q1', 1, { steps: [{ id: 's1', quest_id: 'q1', sequence_order: 1, label: 'Scotcher', is_completed: false }] }),
    ]);
    const input = screen.getByRole('textbox', { name: 'Sous-étape 1 de la quête 1' });
    fireEvent.change(input, { target: { value: 'Bâcher' } });
    fireEvent.blur(input);
    expect(onEdit).toHaveBeenCalledWith({ type: 'updateStep', questId: 'q1', stepId: 's1', label: 'Bâcher' });
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la sous-étape « Scotcher »' }));
    expect(onEdit).toHaveBeenCalledWith({ type: 'deleteStep', questId: 'q1', stepId: 's1' });
  });

  it('supprimer une quête émet deleteQuest', () => {
    const { onEdit } = setup([q('q1', 1), q('q2', 2)]);
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la quête « Quête q2 »' }));
    expect(onEdit).toHaveBeenCalledWith({ type: 'deleteQuest', questId: 'q2' });
  });

  it('dernière quête : 🗑 désactivé avec aide', () => {
    setup([q('q1', 1)]);
    const del = screen.getByRole('button', { name: 'Supprimer la quête « Quête q1 »' });
    expect(del).toBeDisabled();
    expect(del).toHaveAccessibleDescription('Une carte garde au moins une quête');
  });

  it('15 quêtes : ajout désactivé avec aide', () => {
    setup(Array.from({ length: 15 }, (_, i) => q(`q${i + 1}`, i + 1)));
    const add = screen.getByRole('button', { name: '+ Ajouter une quête' });
    expect(add).toBeDisabled();
    expect(add).toHaveAccessibleDescription('15 quêtes maximum');
  });

  it("un élément temporaire n'est ni renommable ni supprimable", () => {
    setup([q('q1', 1), q('tmp-9', 2, { title: 'En cours' })]);
    expect(screen.getByRole('textbox', { name: 'Titre de la quête 2' })).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: 'Supprimer la quête « En cours »' })).toBeDisabled();
  });

  it('aucune case à cocher en mode édition ; « Terminé » appelle onDone', () => {
    const { onDone } = setup([q('q1', 1, { is_completed: true })]);
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Terminé' }));
    expect(onDone).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2 : vérifier l'échec**

Run: `npx vitest run components/card/QuestEditor.test.tsx`
Expected: FAIL (module introuvable).

- [ ] **Step 3 : implémenter** — `components/card/QuestEditor.tsx`

```tsx
// components/card/QuestEditor.tsx
'use client';

// Mode édition des quêtes (RG-19, issue #158). Présentationnel : émet des
// QuestEditOp, CardInspector les confirme, les applique en optimiste et
// appelle les Server Actions. Les coches n'existent pas ici.

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import {
  EDIT_MESSAGES,
  MAX_QUESTS,
  MIN_QUESTS,
  isTempId,
  validateQuestDetails,
  validateQuestTitle,
  validateStepLabel,
  type FieldResult,
  type QuestEditOp,
} from '@/lib/quest-edit';
import type { Quest } from '@/types';

export interface QuestEditorProps {
  quests: Quest[];
  disabled: boolean;
  onEdit: (op: QuestEditOp) => void;
  onDone: () => void;
}

let tempSeq = 0;
function nextTempId(): string {
  tempSeq += 1;
  return `tmp-${tempSeq}`;
}

const INPUT_CLASS =
  'min-h-11 w-full rounded-md border border-surface-raised bg-void px-2 text-sm text-ink focus:border-primary focus:outline-none read-only:opacity-60';
const ICON_BUTTON_CLASS =
  'flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted transition-colors hover:text-danger disabled:cursor-not-allowed disabled:opacity-40';
const LINK_BUTTON_CLASS =
  'flex min-h-11 items-center rounded-md px-2 text-xs font-medium text-primary transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-40';

// Champ texte qui s'enregistre au blur ou sur Entrée, et se restaure sur
// Échap ou sur valeur invalide. Le `key` posé par le parent (id + valeur)
// le resynchronise quand le serveur renvoie une autre valeur.
function CommitInput(props: {
  label: string;
  initial: string;
  readOnly: boolean;
  validate: (raw: string) => FieldResult;
  onCommit: (value: string) => void;
}) {
  const [value, setValue] = useState(props.initial);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  function commit() {
    if (props.readOnly) return;
    const result = props.validate(value);
    if ('error' in result) {
      setValue(props.initial);
      setError(result.error);
      return;
    }
    setError(null);
    setValue(result.value);
    if (result.value !== props.initial) props.onCommit(result.value);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setValue(props.initial);
      setError(null);
    }
  }

  return (
    <div className="min-w-0 flex-1">
      <input
        type="text"
        aria-label={props.label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        value={value}
        readOnly={props.readOnly}
        onChange={e => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        className={INPUT_CLASS}
      />
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

// Brouillon d'ajout : Entrée ou blur avec une valeur valide → émis ; vide →
// fermé sans rien émettre ; Échap → fermé.
function DraftInput(props: {
  label: string;
  validate: (raw: string) => FieldResult;
  onSubmit: (value: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const doneRef = useRef(false);
  const errorId = useId();

  function submit() {
    if (doneRef.current) return;
    if (!value.trim()) {
      doneRef.current = true;
      props.onClose();
      return;
    }
    const result = props.validate(value);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    doneRef.current = true;
    props.onSubmit(result.value);
    props.onClose();
  }

  return (
    <div className="min-w-0 flex-1">
      <input
        type="text"
        autoFocus
        aria-label={props.label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        value={value}
        onChange={e => setValue(e.target.value)}
        onBlur={submit}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submit();
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            doneRef.current = true;
            props.onClose();
          }
        }}
        className={INPUT_CLASS}
      />
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function QuestEditor({ quests, disabled, onEdit, onDone }: QuestEditorProps) {
  const [draftQuest, setDraftQuest] = useState(false);
  const [draftStepFor, setDraftStepFor] = useState<string | null>(null);
  const minHelpId = useId();
  const maxHelpId = useId();
  const sorted = [...quests].sort((a, b) => a.sequence_order - b.sequence_order);
  const atMin = quests.length <= MIN_QUESTS;
  const atMax = quests.length >= MAX_QUESTS;

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3" role="list">
        {sorted.map((quest, index) => {
          const n = index + 1;
          const temp = isTempId(quest.id);
          const steps = [...(quest.steps ?? [])].sort((a, b) => a.sequence_order - b.sequence_order);
          return (
            <li key={quest.id} className="rounded-md border border-surface-raised p-2">
              <div className="flex items-start gap-1">
                <CommitInput
                  key={`${quest.id}:${quest.title}`}
                  label={`Titre de la quête ${n}`}
                  initial={quest.title}
                  readOnly={temp}
                  validate={validateQuestTitle}
                  onCommit={title => onEdit({ type: 'updateQuest', questId: quest.id, title, details: quest.instruction_details })}
                />
                <button
                  type="button"
                  aria-label={`Supprimer la quête « ${quest.title} »`}
                  aria-describedby={atMin ? minHelpId : undefined}
                  disabled={disabled || temp || atMin}
                  onClick={() => onEdit({ type: 'deleteQuest', questId: quest.id })}
                  className={ICON_BUTTON_CLASS}
                >
                  <TrashIcon />
                </button>
              </div>

              <details className="mt-1">
                <summary className="min-h-8 cursor-pointer text-xs text-muted">Détail</summary>
                <textarea
                  key={`${quest.id}:${quest.instruction_details}`}
                  aria-label={`Détail de la quête ${n}`}
                  defaultValue={quest.instruction_details}
                  readOnly={temp}
                  rows={3}
                  onBlur={e => {
                    const d = validateQuestDetails(e.target.value);
                    if ('error' in d || d.value === quest.instruction_details) return;
                    onEdit({ type: 'updateQuest', questId: quest.id, title: quest.title, details: d.value });
                  }}
                  className="mt-1 w-full rounded-md border border-surface-raised bg-void p-2 text-xs text-ink focus:border-primary focus:outline-none"
                />
              </details>

              {steps.length > 0 && (
                <ul className="mt-1 flex flex-col gap-1 pl-4" role="list">
                  {steps.map((step, stepIndex) => {
                    const stepTemp = isTempId(step.id);
                    return (
                      <li key={step.id} className="flex items-start gap-1">
                        <CommitInput
                          key={`${step.id}:${step.label}`}
                          label={`Sous-étape ${stepIndex + 1} de la quête ${n}`}
                          initial={step.label}
                          readOnly={stepTemp}
                          validate={validateStepLabel}
                          onCommit={label => onEdit({ type: 'updateStep', questId: quest.id, stepId: step.id, label })}
                        />
                        <button
                          type="button"
                          aria-label={`Supprimer la sous-étape « ${step.label} »`}
                          disabled={disabled || stepTemp}
                          onClick={() => onEdit({ type: 'deleteStep', questId: quest.id, stepId: step.id })}
                          className={ICON_BUTTON_CLASS}
                        >
                          <TrashIcon />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="mt-1 pl-4">
                {draftStepFor === quest.id ? (
                  <DraftInput
                    label="Nouvelle sous-étape"
                    validate={validateStepLabel}
                    onSubmit={label => onEdit({ type: 'addStep', questId: quest.id, tempId: nextTempId(), label })}
                    onClose={() => setDraftStepFor(null)}
                  />
                ) : (
                  <button
                    type="button"
                    disabled={disabled || temp}
                    onClick={() => setDraftStepFor(quest.id)}
                    className={LINK_BUTTON_CLASS}
                  >
                    + Sous-étape
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {draftQuest ? (
        <DraftInput
          label="Nouvelle quête"
          validate={validateQuestTitle}
          onSubmit={title => onEdit({ type: 'addQuest', tempId: nextTempId(), title })}
          onClose={() => setDraftQuest(false)}
        />
      ) : (
        <button
          type="button"
          disabled={disabled || atMax}
          aria-describedby={atMax ? maxHelpId : undefined}
          onClick={() => setDraftQuest(true)}
          className={LINK_BUTTON_CLASS}
        >
          + Ajouter une quête
        </button>
      )}
      {atMax && (
        <p id={maxHelpId} className="text-xs text-muted">
          {EDIT_MESSAGES.maxQuests}
        </p>
      )}
      {atMin && (
        <p id={minHelpId} className="text-xs text-muted">
          {EDIT_MESSAGES.minQuests}
        </p>
      )}

      <button
        type="button"
        onClick={onDone}
        className="flex min-h-11 items-center justify-center self-end rounded-md bg-primary px-4 text-sm font-medium text-white"
      >
        Terminé
      </button>
    </div>
  );
}
```

Les tokens de couleur (`text-danger`, `bg-void`, `border-surface-raised`, `text-primary`) sont ceux déjà utilisés par `CardInspector.tsx` ; ne pas en inventer (Tailwind v4, tokens dans `app/globals.css`).

- [ ] **Step 4 : vérifier**

Run: `npx vitest run components/card/QuestEditor.test.tsx`
Expected: PASS.

Run: `npm run lint`
Expected: aucune erreur sur `QuestEditor.tsx` (en particulier `react-hooks/*` — aucun `setState` dans un effet).

- [ ] **Step 5 : commit**

```bash
git add components/card/QuestEditor.tsx components/card/QuestEditor.test.tsx
git commit -m "feat: QuestEditor edit-mode component (RG-19, #158)"
```

---

### Task 7 : intégration dans `CardInspector` (mode édition, confirmations, RG-20)

**Files:**
- Modify: `components/card/CardInspector.tsx`
- Test: `components/card/CardInspector.test.tsx`, `components/card/a11y.test.tsx` (mock `@/lib/quest-edit-actions`)

**Interfaces:**
- Consumes: Server Actions (Task 4), `applyQuestEdit`, `editConfirmation`, `editImpact`, `missingReachableStages`, `EDIT_MESSAGES`, `QuestEditOp`, `EditResult` (Task 1), `QuestEditor` (Task 6), `onCompleted(finalQuests)` (Task 5).
- Produces: comportement UI final.

- [ ] **Step 1 : tests qui échouent**

En tête de `components/card/CardInspector.test.tsx` (et de `components/card/a11y.test.tsx`, avec des `vi.fn()` simples), ajouter :

```tsx
vi.mock('@/lib/quest-edit-actions', () => ({
  addQuest: vi.fn(),
  updateQuest: vi.fn(),
  deleteQuest: vi.fn(),
  addQuestStep: vi.fn(),
  updateQuestStep: vi.fn(),
  deleteQuestStep: vi.fn(),
  generateMissingStage: vi.fn(),
}));
import { addQuest, deleteQuest, deleteQuestStep, generateMissingStage } from '@/lib/quest-edit-actions';
```

et dans `beforeEach` : `(addQuest as unknown as Mock).mockResolvedValue({});` idem pour `deleteQuest`, `deleteQuestStep`, `generateMissingStage`.

Nouveaux tests :

```tsx
describe('édition des quêtes (RG-19, issue #158)', () => {
  const two = () => [
    quest({ id: 'q1', sequence_order: 1, title: 'Quête A' }),
    quest({ id: 'q2', sequence_order: 2, title: 'Quête B' }),
  ];

  it('bouton « Modifier » visible en HAND, absent en ARCHIVED', () => {
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Modifier les quêtes' })).toBeInTheDocument();
    cleanup();
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={two()} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Modifier les quêtes' })).toBeNull();
  });

  it('mode édition : coches retirées, « Terminé » rend le focus au bouton Modifier', () => {
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Titre de la quête 1' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Terminé' }));
    expect(screen.getByRole('button', { name: 'Modifier les quêtes' })).toHaveFocus();
  });

  it('ajouter une quête appelle addQuest(cardId, titre) et l’affiche aussitôt', async () => {
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une quête' }));
    const draft = screen.getByRole('textbox', { name: 'Nouvelle quête' });
    fireEvent.change(draft, { target: { value: 'Peindre' } });
    await act(async () => {
      fireEvent.keyDown(draft, { key: 'Enter' });
    });
    expect(addQuest).toHaveBeenCalledWith('card-1', 'Peindre');
  });

  it('supprimer une quête demande confirmation (texte de la fiche) puis appelle deleteQuest', async () => {
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la quête « Quête B »' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Supprimer la quête ?');
    expect(screen.getByRole('dialog')).toHaveTextContent('« Quête B » sera supprimée.');
    expect(deleteQuest).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    });
    expect(deleteQuest).toHaveBeenCalledWith('q2', 'card-1');
  });

  it('annuler la confirmation n’appelle rien', () => {
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la quête « Quête B »' }));
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(deleteQuest).not.toHaveBeenCalled();
  });

  it('suppression qui archive : confirmation « Terminer le projet ? », célébration complète, onCompleted(quêtes finales)', async () => {
    vi.useFakeTimers();
    (deleteQuest as unknown as Mock).mockResolvedValue({ archived: true });
    const onCompleted = vi.fn();
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Faite', is_completed: true }),
      quest({ id: 'q2', sequence_order: 2, title: 'Inutile' }),
    ];
    const { container } = renderWithToast(
      <CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} onCompleted={onCompleted} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la quête « Inutile »' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Terminer le projet ?');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Supprimer et terminer' }));
    });
    expect(container.querySelector('[class*="celebrateComplete"]')).not.toBeNull();
    expect(onCompleted).toHaveBeenCalledWith([expect.objectContaining({ id: 'q1', is_completed: true })]);
    vi.useRealTimers();
  });

  it('suppression d’une sous-étape sans effet de stade : immédiate, sans dialogue', async () => {
    const quests = [
      quest({
        id: 'q1', sequence_order: 1, title: 'Avec étapes',
        steps: [step({ id: 's1', sequence_order: 1, label: 'Un' }), step({ id: 's2', sequence_order: 2, label: 'Deux' })],
      }),
      quest({ id: 'q2', sequence_order: 2, title: 'Autre' }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Supprimer la sous-étape « Un »' }));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(deleteQuestStep).toHaveBeenCalledWith('s1', 'q1', 'card-1');
  });

  it('échec serveur → toast « Modification non enregistrée — réessaie. »', async () => {
    (addQuest as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une quête' }));
    const draft = screen.getByRole('textbox', { name: 'Nouvelle quête' });
    fireEvent.change(draft, { target: { value: 'X' } });
    await act(async () => {
      fireEvent.keyDown(draft, { key: 'Enter' });
    });
    expect(await screen.findByText('Modification non enregistrée — réessaie.')).toBeInTheDocument();
  });

  it('refus NOT_IN_HAND → toast dédié', async () => {
    (addQuest as unknown as Mock).mockResolvedValue({ error: "Cette carte n'est plus dans l'Exposition." });
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une quête' }));
    const draft = screen.getByRole('textbox', { name: 'Nouvelle quête' });
    fireEvent.change(draft, { target: { value: 'X' } });
    await act(async () => {
      fireEvent.keyDown(draft, { key: 'Enter' });
    });
    expect(await screen.findByText("Cette carte n'est plus dans l'Exposition.")).toBeInTheDocument();
  });
});

describe('RG-20 — bouton « Générer le stade »', () => {
  const four = () => Array.from({ length: 4 }, (_, i) => quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}` }));

  it('ancienne carte à 4 quêtes sans Nv1 → bouton, appel generateMissingStage', async () => {
    renderWithToast(<CardInspector card={{ ...CARD, name_nv1: null }} quests={four()} materials={[]} onClose={vi.fn()} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Générer le stade (Nv. 1)' }));
    });
    expect(generateMissingStage).toHaveBeenCalledWith('card-1', 'nv1');
  });

  it('carte récente (name_nv1 présent) → pas de bouton', () => {
    renderWithToast(<CardInspector card={{ ...CARD, name_nv1: 'N1' }} quests={four()} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Générer le stade/ })).toBeNull();
  });

  it('échec → message role=alert, bouton toujours là', async () => {
    (generateMissingStage as unknown as Mock).mockResolvedValue({ error: 'Génération du stade indisponible — réessaie plus tard.' });
    renderWithToast(<CardInspector card={{ ...CARD, name_nv1: null }} quests={four()} materials={[]} onClose={vi.fn()} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Générer le stade (Nv. 1)' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Génération du stade indisponible — réessaie plus tard.');
    expect(screen.getByRole('button', { name: 'Générer le stade (Nv. 1)' })).toBeInTheDocument();
  });
});
```

**Piège fixture :** la fixture `CARD` de `CardInspector.test.tsx` n'a pas de `name_nv1`/`name_nv2`. Dès 4 quêtes, le bouton RG-20 « Générer le stade » apparaîtra dans les tests existants et peut casser des sélecteurs (`getByRole('alert')`, comptage de boutons). Ajouter `name_nv1: 'N1', name_nv2: 'N2'` à `CARD` (carte « récente ») ; les tests RG-20 ci-dessus surchargent explicitement `name_nv1: null`. Même vérification pour `makeCard` dans `a11y.test.tsx`.

Vérifier que `ConfirmDialog` expose `role="dialog"` et que ses boutons s'appellent bien `confirmLabel` et « Annuler » (lire `components/ui/ConfirmDialog.tsx` en entier) ; ajuster les sélecteurs des tests si le rôle diffère (`alertdialog`).

- [ ] **Step 2 : vérifier l'échec**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: FAIL sur les nouveaux tests.

- [ ] **Step 3 : implémenter dans `CardInspector.tsx`**

Imports :

```tsx
import {
  addQuest, updateQuest, deleteQuest, addQuestStep, updateQuestStep, deleteQuestStep, generateMissingStage,
} from '@/lib/quest-edit-actions';
import {
  applyQuestEdit, editConfirmation, editImpact, isStageRise, missingReachableStages, EDIT_MESSAGES,
  type EditConfirmation, type EditResult, type MissingStage, type QuestEditOp,
} from '@/lib/quest-edit';
import { QuestEditor } from '@/components/card/QuestEditor';
```

Étendre l'action optimiste :

```tsx
type QuestOptimisticAction =
  | { type: 'toggleQuest'; questId: string; completed: boolean }
  | { type: 'toggleStep'; stepId: string; questId: string; completed: boolean }
  | { type: 'edit'; op: QuestEditOp };

function applyQuestOptimisticAction(state: Quest[], action: QuestOptimisticAction): Quest[] {
  if (action.type === 'edit') return applyQuestEdit(state, action.op);
  // … branches existantes inchangées
}
```

Aiguillage vers les Server Actions (fonction de module, hors composant) :

```tsx
function callEditAction(cardId: string, op: QuestEditOp): Promise<EditResult> {
  switch (op.type) {
    case 'addQuest': return addQuest(cardId, op.title);
    case 'updateQuest': return updateQuest(op.questId, cardId, op.title, op.details);
    case 'deleteQuest': return deleteQuest(op.questId, cardId);
    case 'addStep': return addQuestStep(op.questId, cardId, op.label);
    case 'updateStep': return updateQuestStep(op.stepId, op.questId, cardId, op.label);
    case 'deleteStep': return deleteQuestStep(op.stepId, op.questId, cardId);
  }
}

// Seuls le refus « hors Exposition » et les bornes sont montrés tels quels ;
// toute autre erreur serveur prend le message générique de la fiche.
const SHOWN_AS_IS = new Set<string>([EDIT_MESSAGES.notInHand, EDIT_MESSAGES.maxQuests, EDIT_MESSAGES.minQuests]);
```

États, dans le composant :

```tsx
  const [editing, setEditing] = useState(false);
  const [pendingEdit, setPendingEdit] = useState<{ op: QuestEditOp; confirmation: EditConfirmation } | null>(null);
  const [stagePending, startStageTransition] = useTransition();
  const [generatingStage, setGeneratingStage] = useState<MissingStage | null>(null);
  const [stageError, setStageError] = useState<string | null>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
```

Après le calcul de `readOnly` :

```tsx
  // RG-19 : édition en HAND uniquement ; une carte complétée (même en
  // optimiste) sort du mode édition d'elle-même.
  const canEdit = card.status === 'HAND' && !readOnly;
  const isEditing = editing && canEdit;
  const missingStages = card.status === 'HAND' ? missingReachableStages(card, questsTotal) : [];
```

Handlers :

```tsx
  function runEdit(op: QuestEditOp) {
    const after = applyQuestEdit(optimisticQuests, op);
    const { completes } = editImpact(optimisticQuests, after);
    if (completes) {
      suppressStagePulseRef.current = true;
      setCelebration('complete');
      setTimeout(() => setCelebration(null), COMPLETE_CELEBRATION_MS);
    }
    startTransition(async () => {
      applyOptimisticToggle({ type: 'edit', op });
      const result = await callEditAction(card.id, op);
      if (result.error) showToast(SHOWN_AS_IS.has(result.error) ? result.error : EDIT_MESSAGES.saveFailed);
      else if (result.archived) onCompleted?.(after);
    });
  }

  function handleEdit(op: QuestEditOp) {
    const confirmation = editConfirmation(optimisticQuests, op);
    if (confirmation) setPendingEdit({ op, confirmation });
    else runEdit(op);
  }

  function closeEditor() {
    setEditing(false);
    // Rendre le focus au déclencheur (navigation clavier, RG-19).
    requestAnimationFrame(() => editButtonRef.current?.focus());
  }

  function handleGenerateStage(s: MissingStage) {
    setGeneratingStage(s);
    setStageError(null);
    startStageTransition(async () => {
      const result = await generateMissingStage(card.id, s);
      if (result.error) setStageError(result.error);
      else showToast('Stade généré');
      setGeneratingStage(null);
    });
  }
```

Note test focus : `requestAnimationFrame` n'est pas exécuté de façon synchrone en jsdom. Si le test « Terminé rend le focus » échoue pour cette raison, remplacer par un `useEffect` qui focalise `editButtonRef` quand `isEditing` passe de `true` à `false` (ref `wasEditingRef`), sans `setState` dans l'effet.

Bouton RG-20, juste après le bloc « Retry illustrations » :

```tsx
          {/* RG-20 : stade devenu atteignable sur une ancienne carte, jamais généré. */}
          {missingStages.map(s => (
            <button
              key={`stage-${s}`}
              type="button"
              onClick={() => handleGenerateStage(s)}
              disabled={stagePending}
              className="flex min-h-11 items-center justify-center rounded-md border border-surface-raised px-3 text-xs text-muted transition-colors hover:text-ink disabled:opacity-50"
            >
              {stagePending && generatingStage === s ? 'Génération du stade…' : `Générer le stade (${STAGE_LABELS[s]})`}
            </button>
          ))}
          {stageError && (
            <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
              {stageError}
            </p>
          )}
```

Section Quêtes : remplacer l'en-tête `<h2>` par un en-tête avec bouton, et rendre `QuestEditor` en mode édition :

```tsx
          <section aria-label="Quêtes">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-xs font-medium uppercase tracking-widest text-muted">Quêtes</h2>
              {canEdit && !isEditing && (
                <button
                  ref={editButtonRef}
                  type="button"
                  aria-label="Modifier les quêtes"
                  onClick={() => setEditing(true)}
                  className="flex min-h-11 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted transition-colors hover:text-ink"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  Modifier
                </button>
              )}
            </div>
            {isEditing ? (
              <QuestEditor quests={optimisticQuests} disabled={isPending} onEdit={handleEdit} onDone={closeEditor} />
            ) : (
              <ul className="flex flex-col gap-2" role="list">
                {/* … liste existante inchangée … */}
              </ul>
            )}
          </section>
```

Focus à l'ouverture : `QuestEditor` doit focaliser le premier champ titre à son montage. Ajouter dans `QuestEditor` un prop optionnel `autoFocusFirst?: boolean` passé à `true` ici, et poser `autoFocus` sur le `CommitInput` de la première quête quand il est vrai (étendre `CommitInput` d'un prop `autoFocus?: boolean`). Mettre à jour `QuestEditorProps` en conséquence (Task 6 reste verte : le prop est optionnel).

Dialogue de confirmation, à côté des deux existants :

```tsx
      {pendingEdit && (
        <ConfirmDialog
          open
          title={pendingEdit.confirmation.title}
          description={pendingEdit.confirmation.description}
          confirmLabel={pendingEdit.confirmation.confirmLabel}
          onConfirm={() => {
            const { op } = pendingEdit;
            setPendingEdit(null);
            runEdit(op);
          }}
          onCancel={() => setPendingEdit(null)}
        />
      )}
```

`isStageRise` est déjà importé en Task 5 ; ne pas le dupliquer dans l'import.

- [ ] **Step 4 : vérifier**

Run: `npx vitest run components/card`
Expected: PASS (nouveaux + existants, dont `a11y.test.tsx` avec le mock ajouté).

Run: `npm run lint && npx tsc --noEmit`
Expected: lint propre ; aucune nouvelle erreur de typage.

- [ ] **Step 5 : vérification visuelle**

Lancer l'app (skill `run`, ou `npm run dev`) et, sur une carte `HAND` de test : ouvrir l'inspecteur, « Modifier », ajouter / renommer / supprimer une quête et une sous-étape, vérifier les dialogues, le toast d'erreur (couper le réseau dans les DevTools), et la mise en page mobile (largeur 375 px : cibles ≥ 44 px, pas de débordement horizontal). Noter tout écart et le corriger avant de committer.

- [ ] **Step 6 : commit**

```bash
git add components/card/CardInspector.tsx components/card/CardInspector.test.tsx components/card/a11y.test.tsx components/card/QuestEditor.tsx
git commit -m "feat: quest edit mode in the inspector with confirmations and stage button (#158)"
```

---

### Task 8 : e2e — parcours réel d'édition

**Files:**
- Create: `e2e/quest-edit.spec.ts`
- Modify: `e2e/helpers/admin.ts` (si un helper de lecture des quêtes manque)

**Interfaces:**
- Consumes: `seedCard(userId, { status: 'HAND', name_base })` (2 quêtes « Étape 1 » / « Étape 2 »), `cleanupUserCards`, `getUserIdByEmail` (`e2e/helpers/admin.ts`).

Rester sous 4 quêtes au total : au-delà, RG-20 déclencherait un vrai appel LLM (la carte seedée n'a pas de `name_nv1`).

- [ ] **Step 1 : écrire le spec**

```ts
// e2e/quest-edit.spec.ts
// RG-19 (issue #158) : édition des quêtes depuis l'inspecteur, persistée en base.
import { test, expect } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

function serverAction(page: import('@playwright/test').Page) {
  return page.waitForResponse(
    resp => resp.request().method() === 'POST' && resp.url().includes('/exposition') && resp.status() === 200
  );
}

test('ajouter, renommer et supprimer une quête et une sous-étape (RG-19)', async ({ page }) => {
  await seedCard(userId, { status: 'HAND', name_base: 'Carte éditable' });

  await page.goto('/exposition');
  await page.getByText('Carte éditable').click();
  await page.getByRole('button', { name: 'Modifier les quêtes' }).click();

  // Ajouter une quête
  await page.getByRole('button', { name: '+ Ajouter une quête' }).click();
  await page.getByRole('textbox', { name: 'Nouvelle quête' }).fill('Étape 3');
  await Promise.all([serverAction(page), page.getByRole('textbox', { name: 'Nouvelle quête' }).press('Enter')]);

  // Renommer la première
  const first = page.getByRole('textbox', { name: 'Titre de la quête 1' });
  await first.fill('Étape renommée');
  await Promise.all([serverAction(page), first.press('Enter')]);

  // Ajouter puis supprimer une sous-étape
  await page.getByRole('button', { name: '+ Sous-étape' }).first().click();
  await page.getByRole('textbox', { name: 'Nouvelle sous-étape' }).fill('Sous-étape e2e');
  await Promise.all([serverAction(page), page.getByRole('textbox', { name: 'Nouvelle sous-étape' }).press('Enter')]);
  await Promise.all([
    serverAction(page),
    page.getByRole('button', { name: 'Supprimer la sous-étape « Sous-étape e2e »' }).click(),
  ]);

  // Supprimer la deuxième (confirmation)
  await page.getByRole('button', { name: 'Supprimer la quête « Étape 2 »' }).click();
  await expect(page.getByRole('dialog')).toContainText('Supprimer la quête ?');
  await Promise.all([serverAction(page), page.getByRole('button', { name: 'Supprimer', exact: true }).click()]);

  await page.getByRole('button', { name: 'Terminé' }).click();

  // Persistance : recharger et vérifier en vue normale.
  await page.reload();
  await page.getByText('Carte éditable').click();
  await expect(page.getByRole('checkbox', { name: 'Étape renommée' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Étape 3' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Étape 2' })).toHaveCount(0);
  await expect(page.getByText('Sous-étape e2e')).toHaveCount(0);
});

test('la dernière quête ne peut pas être supprimée', async ({ page }) => {
  await seedCard(userId, { status: 'HAND', name_base: 'Carte minimale' });
  await page.goto('/exposition');
  await page.getByText('Carte minimale').click();
  await page.getByRole('button', { name: 'Modifier les quêtes' }).click();
  await Promise.all([
    serverAction(page),
    (async () => {
      await page.getByRole('button', { name: 'Supprimer la quête « Étape 2 »' }).click();
      await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
    })(),
  ]);
  await expect(page.getByRole('button', { name: 'Supprimer la quête « Étape 1 »' })).toBeDisabled();
  await expect(page.getByText('Une carte garde au moins une quête')).toBeVisible();
});
```

- [ ] **Step 2 : exécuter**

Prérequis : la migration `20261013120000_cards_last_activity_at.sql` doit être appliquée sur la base visée par les e2e (sinon `touchCardActivity` logue une erreur mais les tests passent ; vérifier quand même l'absence d'erreur dans la sortie serveur).

Run: `npx playwright test e2e/quest-edit.spec.ts`
Expected: 2 tests PASS. Si la base e2e partagée n'a pas encore la colonne, l'indiquer dans le rapport plutôt que de contourner.

- [ ] **Step 3 : commit**

```bash
git add e2e/quest-edit.spec.ts e2e/helpers/admin.ts
git commit -m "test: e2e quest editing flow (#158)"
```

---

### Task 9 : documentation, prérequis de déploiement, PR

**Files:**
- Modify: `lib/CLAUDE.md`, `components/card/CLAUDE.md`, `CLAUDE.md` (racine), `SPECS_FONCTIONNELLES.md`, `ADR.md`, `docs/features/edition-quetes.md`

- [ ] **Step 1 : `lib/CLAUDE.md`** — ajouter deux entrées :
  - **Édition des quêtes (RG-19, issue #158)** : logique pure `lib/quest-edit.ts` (même `applyQuestEdit` côté optimiste et référence des tests serveur) ; Server Actions `lib/quest-edit-actions.ts` ; gardes partagées `lib/quest-guards.ts` (module ordinaire, jamais `'use server'`) ; `syncQuestCompletion` = seule implémentation du recalcul RG-07 (coches et édition) ; sans sous-étape, `is_completed` n'est jamais touché (mode manuel) ; `maybeArchiveCard` renvoie `archived` ; `touchCardActivity` best-effort. Mettre à jour l'entrée « Gardes serveur des coches » (les gardes vivent désormais dans `lib/quest-guards.ts`) et l'entrée « Sous-étapes » (`maybeArchiveCard` déplacé).
  - **RG-20 (stades à la demande)** : `lib/stage-backfill.ts` ; identité = `image_prompt_base` entier (décision #158, `creature_identity` non stockée) ; update gardé par `name_nvX IS NULL` ; déclenché par `addQuest` via `after()`, retry par `generateMissingStage` ; image best-effort. Mettre à jour la phrase de l'entrée « 3 stades toujours générés » qui annonce `generateStage` « pour l'édition des quêtes (issue #158) ».

- [ ] **Step 2 : `components/card/CLAUDE.md`** — entrée « Mode édition des quêtes (#158) » : `QuestEditor` présentationnel, orchestration dans `CardInspector` (`handleEdit` → `editConfirmation` → `runEdit`), ids `tmp-` non éditables, célébration de stade **à la hausse seulement** (y compris pour les décoches — changement de comportement), `onCompleted(finalQuests)` et `markArchived(snapshot, finalQuests)` dans `ExpositionClient` (compléter l'entrée « `ExpositionClient` : `selectedCard`… »). Menu « ⋯ » volontairement non livré.

- [ ] **Step 3 : `SPECS_FONCTIONNELLES.md`** — RG-19 et RG-20 passent de « spécifiées » à implémentées (#158) ; ligne 184 : `last_activity_at` créée par #158 (mise à jour par l'édition ; coches et `DECK → HAND` restent à brancher par F #160). Ajouter sous RG-20 : « identité = `image_prompt_base` (décision #158) ».

- [ ] **Step 4 : `ADR.md`** — nouvelle section « Prérequis de déploiement — issue #158 (édition des quêtes) » : appliquer `20261013120000_cards_last_activity_at.sql` **avant** le déploiement du code (sinon `touchCardActivity` logue une erreur à chaque édition — non bloquant mais bruyant) ; migration additive, sans backfill (défaut `now()`).

- [ ] **Step 5 : `CLAUDE.md` racine** — dans « Règles métier critiques », retirer RG-19/RG-20 de la liste « spécifiées, pas encore implémentées » et ajouter une ligne : « **RG-19/RG-20** : implémentées (#158) — voir `lib/CLAUDE.md`. »

- [ ] **Step 6 : `docs/features/edition-quetes.md`** — sous « Parcours utilisateur », noter que le menu « ⋯ » arrive avec la première feature qui l'utilise (#162 ou #151) ; sous RG-20, noter la décision d'identité. Cocher les critères d'acceptation couverts.

- [ ] **Step 7 : vérification complète**

Run: `npx vitest run && npm run lint && npx tsc --noEmit && npm run build`
Expected: tous les tests verts ; lint propre ; aucune nouvelle erreur `tsc` ; build webpack OK.

- [ ] **Step 8 : commit, push, PR**

```bash
git add lib/CLAUDE.md components/card/CLAUDE.md CLAUDE.md SPECS_FONCTIONNELLES.md ADR.md docs/features/edition-quetes.md
git commit -m "docs: quest editing (RG-19/RG-20) conventions and deployment prerequisite (#158)"
git push -u origin feat/edition-quetes
gh pr create --title "feat: quest editing after creation (RG-19, RG-20) (#158)" --body-file <corps rédigé avec le skill mattpocock-skills:pr, se terminant par la ligne d'attribution Claude Code>
```

Le corps de PR mentionne : migration à appliquer avant merge (ADR), les deux décisions (identité RG-20, menu « ⋯ » reporté), le changement de comportement « pas de célébration sur décoche », et `Closes #158`.

- [ ] **Step 9 : CI et Kanban**

Attendre la CI verte (jobs parfois bloqués : cancel + rerun). Ne pas merger avant. Après merge, fermer #158 et déplacer la carte dans la colonne « Terminé » du projet GitHub « Atrium backlog ».
