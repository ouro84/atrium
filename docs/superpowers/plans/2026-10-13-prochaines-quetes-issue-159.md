# Prochaines quêtes (RG-21, issue #159) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Afficher en haut de `/exposition` un bandeau repliable « Prochaines quêtes » : une ligne par carte `HAND` avec sa prochaine action, cochable en un tap.

**Architecture:** La sélection de la prochaine action, la coche optimiste et le calcul de l'issue d'une coche (simple / montée de stade / archivage) sont des fonctions pures dans `lib/next-quests.ts`. `ExpositionClient` remonte l'état optimiste des cartes dans un hook `useExpositionChecks` (partagé par le bandeau et la grille), qui appelle les Server Actions existantes `toggleQuest` / `toggleQuestStep`. Le bandeau `NextQuestsPanel` est présentationnel ; son état replié/déplié vit dans `useNextQuestsOpen` (`localStorage` + `matchMedia`).

**Tech Stack:** Next.js 16 App Router, React 19 (`useOptimistic`, `useSyncExternalStore`), TypeScript strict, Tailwind v4, Vitest + Testing Library (jsdom), Playwright.

**Spec:** `docs/features/prochaines-quetes.md` (fait foi) · RG-21 dans `SPECS_FONCTIONNELLES.md` · issue #159.

**Décisions prises avant le plan (session du 2026-10-13) :**
- **Célébration hors inspecteur** : sur montée de stade ou archivage déclenché depuis le bandeau, l'animation existante (`celebrateStage` / `celebrateComplete`) joue sur la carte **de la grille**, puis un toast **sans** « Annuler ». Une carte archivée reste affichée à sa place dans la grille le temps de sa célébration (1,6 s), même après la revalidation qui la retire de `initialCards`.
- **Badges** « Assoupie » (RG-22, #160) et « Dans Dodojo » (RG-25, #151) : **emplacement prévu** (`NextQuestRow.badges`), toujours vide dans #159, invisible sans données. #160 et #151 l'alimenteront.
- **Célébration et toast après la réponse serveur** (pas au clic) : jamais de fausse célébration si le serveur refuse. La coche elle-même reste optimiste (la ligne avance tout de suite).
- **`last_activity_at`** : RG-21 dit « une coche met à jour `last_activity_at` comme toute coche ». Les coches ne le font pas encore (`lib/CLAUDE.md` : « à brancher par F (#160) »). **Hors périmètre de #159** — aucune nouvelle Server Action, aucune modif de `toggleQuest`/`toggleQuestStep`.

## Global Constraints

- Branche `feat/next-quests-159`, jamais de commit sur `main`, jamais de merge avant CI verte.
- Commits `type: description` (anglais), chaque message se termine par la ligne `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- TypeScript strict, aucun `any`. Jamais de `try/catch` vide : toute erreur capturée est loggée ou affichée.
- Textes UI en français, exactement : titre « Prochaines quêtes » ; toast « Coché » + action « Annuler » (5 s) ; libellé projet tronqué à **40 caractères**.
- Aucune nouvelle Server Action, aucune nouvelle route, aucun feature flag (RG-21).
- Mobile-first Tailwind : classes de base = mobile, `md:` = desktop (768 px). Cibles tactiles ≥ 44 px (`min-h-11`, `h-11 w-11`).
- Ne jamais renommer `pickCard` / `pauseCard` / `deleteCard` / `toggleQuest` / `toggleQuestStep`.
- Tests avec fake timers : `fireEvent`, jamais `userEvent` (il bloque avec `vi.useFakeTimers` dans ce projet).

## Review Focus

1. **Double tap rapide sur une case** : la ligne avance dès le 1er tap ; un 2e tap ne doit pas cocher l'action suivante par accident → la case de cette carte est désactivée tant que sa coche est en cours (test Task 6).
2. **`localStorage` indisponible** (navigation privée, stockage bloqué) : le bandeau s'affiche avec l'état par défaut, aucun crash, l'erreur est loggée (test Task 4).
3. **Titre de projet long ou avec emoji** : tronqué à 40 caractères avec « … », sans couper un emoji en deux (test Task 1).
4. **Dernière carte de l'Exposition archivée depuis le bandeau** : la célébration reste visible avant l'état vide (test Task 6).
5. **Server Action qui rejette** (réseau coupé) : retour arrière de la coche + toast générique, jamais l'error boundary (test Task 6).

---

### Task 1: Logique pure `lib/next-quests.ts`

**Files:**
- Create: `lib/next-quests.ts`
- Test: `lib/next-quests.test.ts`
- Modify: `components/card/CardInspector.tsx:44-60` (le reducer délègue les coches à `applyQuestToggle`)

**Interfaces:**
- Consumes: `editImpact`, `isStageRise` (`lib/quest-edit.ts`) ; types `Card`, `CardStage`, `Quest` (`types/index.ts`).
- Produces :
  - `type QuestToggle = { type: 'toggleQuest'; questId: string; completed: boolean } | { type: 'toggleStep'; stepId: string; questId: string; completed: boolean }`
  - `type NextAction = { kind: 'quest'; questId: string; label: string } | { kind: 'step'; questId: string; stepId: string; label: string; questTitle: string }`
  - `type CheckOutcome = { kind: 'archive' } | { kind: 'stage'; stage: CardStage } | { kind: 'plain' }`
  - `const PROJECT_LABEL_MAX = 40`
  - `isQuestDone(quest: Quest): boolean`
  - `getNextAction(quests: Quest[]): NextAction | null`
  - `projectLabel(card: Pick<Card, 'origin_title' | 'name_base'>): string`
  - `toggleFor(action: NextAction, completed: boolean): QuestToggle`
  - `applyQuestToggle(quests: Quest[], toggle: QuestToggle): Quest[]`
  - `checkOutcome(before: Quest[], after: Quest[]): CheckOutcome`

- [ ] **Step 1: Créer la branche**

```bash
git checkout main && git pull && git checkout -b feat/next-quests-159
```

- [ ] **Step 2: Écrire les tests (échouent)**

`lib/next-quests.test.ts` :

```ts
// lib/next-quests.test.ts
// RG-21 (issue #159) : prochaine action, libellé projet, coche optimiste, issue d'une coche.
import { describe, it, expect } from 'vitest';
import { applyQuestToggle, checkOutcome, getNextAction, projectLabel, toggleFor } from './next-quests';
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
```

- [ ] **Step 3: Lancer les tests, vérifier l'échec**

Run: `npx vitest run lib/next-quests.test.ts`
Expected: FAIL — `Failed to resolve import "./next-quests"`.

- [ ] **Step 4: Implémenter `lib/next-quests.ts`**

```ts
// lib/next-quests.ts
// Vue « Prochaines quêtes » (RG-21, issue #159) : logique pure, sans React ni
// Supabase. Partagée par le bandeau de l'Exposition et la coche optimiste de
// CardInspector (applyQuestToggle).
import type { Card, CardStage, Quest } from '@/types';
import { editImpact, isStageRise } from '@/lib/quest-edit';

export const PROJECT_LABEL_MAX = 40;

export type QuestToggle =
  | { type: 'toggleQuest'; questId: string; completed: boolean }
  | { type: 'toggleStep'; stepId: string; questId: string; completed: boolean };

export type NextAction =
  | { kind: 'quest'; questId: string; label: string }
  | { kind: 'step'; questId: string; stepId: string; label: string; questTitle: string };

export type CheckOutcome =
  | { kind: 'archive' }
  | { kind: 'stage'; stage: CardStage }
  | { kind: 'plain' };

function byOrder(a: { sequence_order: number }, b: { sequence_order: number }): number {
  return a.sequence_order - b.sequence_order;
}

// RG-07 : avec sous-étapes, l'état d'une quête est dérivé de ses sous-étapes.
export function isQuestDone(quest: Quest): boolean {
  const steps = quest.steps ?? [];
  return steps.length > 0 ? steps.every(s => s.is_completed) : quest.is_completed;
}

// Première sous-étape non cochée de la première quête non cochée, sinon la
// quête elle-même. null si tout est coché (une carte HAND n'en est jamais là :
// elle aurait été archivée).
export function getNextAction(quests: Quest[]): NextAction | null {
  const quest = [...quests].sort(byOrder).find(q => !isQuestDone(q));
  if (!quest) return null;
  const step = [...(quest.steps ?? [])].sort(byOrder).find(s => !s.is_completed);
  if (step) return { kind: 'step', questId: quest.id, stepId: step.id, label: step.label, questTitle: quest.title };
  return { kind: 'quest', questId: quest.id, label: quest.title };
}

// Titre du projet (origin_title), repli sur name_base pour les cartes d'avant
// la migration. Tronqué par caractère Unicode (Array.from) : un emoji n'est
// jamais coupé en deux.
export function projectLabel(card: Pick<Card, 'origin_title' | 'name_base'>): string {
  const title = card.origin_title?.trim() || card.name_base;
  const chars = Array.from(title);
  return chars.length > PROJECT_LABEL_MAX ? `${chars.slice(0, PROJECT_LABEL_MAX - 1).join('')}…` : title;
}

export function toggleFor(action: NextAction, completed: boolean): QuestToggle {
  return action.kind === 'quest'
    ? { type: 'toggleQuest', questId: action.questId, completed }
    : { type: 'toggleStep', stepId: action.stepId, questId: action.questId, completed };
}

// Coche optimiste — même recalcul RG-07 que syncQuestCompletion côté serveur.
export function applyQuestToggle(quests: Quest[], toggle: QuestToggle): Quest[] {
  if (toggle.type === 'toggleQuest') {
    return quests.map(q => (q.id === toggle.questId ? { ...q, is_completed: toggle.completed } : q));
  }
  return quests.map(q => {
    if (q.id !== toggle.questId) return q;
    const steps = (q.steps ?? []).map(s => (s.id === toggle.stepId ? { ...s, is_completed: toggle.completed } : s));
    return { ...q, steps, is_completed: steps.length > 0 ? steps.every(s => s.is_completed) : q.is_completed };
  });
}

// Célébration seulement sur archivage ou montée de stade (RG-21) ; une baisse
// de stade est une coche « simple ».
export function checkOutcome(before: Quest[], after: Quest[]): CheckOutcome {
  const { stageBefore, stageAfter, completes } = editImpact(before, after);
  if (completes) return { kind: 'archive' };
  if (isStageRise(stageBefore, stageAfter)) return { kind: 'stage', stage: stageAfter };
  return { kind: 'plain' };
}
```

- [ ] **Step 5: Lancer les tests, vérifier le succès**

Run: `npx vitest run lib/next-quests.test.ts`
Expected: PASS (tous).

- [ ] **Step 6: Brancher `CardInspector` sur `applyQuestToggle` (DRY)**

Dans `components/card/CardInspector.tsx`, ajouter l'import :

```ts
import { applyQuestToggle, type QuestToggle } from '@/lib/next-quests';
```

et remplacer le type et le reducer (lignes 44-60) par :

```ts
type QuestOptimisticAction = QuestToggle | { type: 'edit'; op: QuestEditOp };

function applyQuestOptimisticAction(state: Quest[], action: QuestOptimisticAction): Quest[] {
  if (action.type === 'edit') return applyQuestEdit(state, action.op);
  return applyQuestToggle(state, action);
}
```

- [ ] **Step 7: Vérifier l'absence de régression**

Run: `npx vitest run components/card lib/next-quests.test.ts && npx tsc --noEmit`
Expected: PASS, aucune erreur de typage.

- [ ] **Step 8: Commit**

```bash
git add lib/next-quests.ts lib/next-quests.test.ts components/card/CardInspector.tsx
git commit -m "feat: next-action selection and optimistic toggle helpers (RG-21)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Module de célébration partagé

**Files:**
- Create: `components/card/celebration.module.css`, `components/card/celebration.ts`
- Test: `components/card/celebration.test.ts`
- Modify: `components/card/CardInspector.module.css:64-117` (bloc déplacé), `components/card/CardInspector.tsx:38-41` (constantes) et `:352-353` (classes)

**Interfaces:**
- Produces :
  - `type CelebrationKind = 'stage' | 'complete'`
  - `const STAGE_CELEBRATION_MS = 1400`, `const COMPLETE_CELEBRATION_MS = 1600`
  - `celebrationClass(kind: CelebrationKind | null): string` — renvoie la classe CSS module (`celebrateStage` / `celebrateComplete`) ou `''`.
  - L'animation lit `--card-type-color` sur l'élément animé ou un ancêtre.

- [ ] **Step 1: Écrire le test (échoue)**

```ts
// components/card/celebration.test.ts
import { describe, it, expect } from 'vitest';
import { celebrationClass } from './celebration';

describe('celebrationClass', () => {
  it('classe de stade, de complétion, ou rien', () => {
    expect(celebrationClass('stage')).toMatch(/celebrateStage/);
    expect(celebrationClass('complete')).toMatch(/celebrateComplete/);
    expect(celebrationClass(null)).toBe('');
  });
});
```

Run: `npx vitest run components/card/celebration.test.ts`
Expected: FAIL — `Failed to resolve import "./celebration"`.

- [ ] **Step 2: Déplacer le CSS**

Couper **verbatim** les lignes 64 à 117 de `components/card/CardInspector.module.css` (du commentaire `/* ── Stage / completion celebration (issue #44) ── */` jusqu'à la fin du second bloc `@media (prefers-reduced-motion: reduce)`, fin de fichier) et les coller dans le nouveau `components/card/celebration.module.css`. Remplacer le commentaire d'en-tête collé par :

```css
/* ── Stage / completion celebration (issues #44, #159) ───────────────────── */
/* Partagé par CardInspector (sur .flipScene, jamais .flipCard qui porte le
   rotateY du flip) et la grille de l'Exposition (wrapper de la carte, coche
   depuis le bandeau « Prochaines quêtes »). Lit --card-type-color sur
   l'élément ou un ancêtre. */
```

Le bloc `@media (prefers-reduced-motion: reduce) { .flipCard … }` (lignes 58-62) reste dans `CardInspector.module.css`.

- [ ] **Step 3: Créer `components/card/celebration.ts`**

```ts
// components/card/celebration.ts
// Célébrations de stade et de complétion (issues #44, #97/#98, #159). Le timer
// ne fait que retirer la classe d'animation : il ne retarde jamais la mutation.
import styles from './celebration.module.css';

export type CelebrationKind = 'stage' | 'complete';

export const STAGE_CELEBRATION_MS = 1400;
export const COMPLETE_CELEBRATION_MS = 1600;

export function celebrationClass(kind: CelebrationKind | null): string {
  if (kind === 'stage') return styles.celebrateStage;
  if (kind === 'complete') return styles.celebrateComplete;
  return '';
}
```

- [ ] **Step 4: Brancher `CardInspector`**

Dans `components/card/CardInspector.tsx` :
1. Supprimer le commentaire et les deux constantes `STAGE_CELEBRATION_MS` / `COMPLETE_CELEBRATION_MS` (lignes 36-41).
2. Ajouter l'import :
   ```ts
   import { celebrationClass, COMPLETE_CELEBRATION_MS, STAGE_CELEBRATION_MS, type CelebrationKind } from '@/components/card/celebration';
   ```
3. Typer l'état : `useState<CelebrationKind | null>(null)`.
4. Remplacer les deux lignes de classes (352-353) :
   ```ts
                celebration === 'stage' ? styles.celebrateStage : '',
                celebration === 'complete' ? styles.celebrateComplete : '',
   ```
   par :
   ```ts
                celebrationClass(celebration),
   ```

- [ ] **Step 5: Vérifier**

Run: `npx vitest run components/card && npx tsc --noEmit`
Expected: PASS — y compris les tests de célébration existants de `CardInspector.test.tsx` (sélecteurs `[class*="celebrateStage"]` / `[class*="celebrateComplete"]`, lignes ~720-1008).

- [ ] **Step 6: Commit**

```bash
git add components/card/celebration.ts components/card/celebration.module.css components/card/celebration.test.ts components/card/CardInspector.tsx components/card/CardInspector.module.css
git commit -m "refactor: share stage and completion celebration styles" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Toast avec action et durée

**Files:**
- Modify: `components/ui/ToastProvider.tsx`
- Test: `components/ui/ToastProvider.test.tsx`

**Interfaces:**
- Produces :
  - `interface ToastAction { label: string; onClick: () => void }`
  - `interface ToastOptions { action?: ToastAction; durationMs?: number }`
  - `showToast(message: string, options?: ToastOptions): void` — rétrocompatible (`showToast(message)` inchangé, 3 s).
  - Clic sur l'action : ferme le toast **puis** appelle `onClick`.

- [ ] **Step 1: Ajouter les tests (échouent)**

Ajouter dans `components/ui/ToastProvider.test.tsx`, après `Trigger` :

```tsx
function ActionTrigger({ onUndo }: { onUndo: () => void }) {
  const { showToast } = useToast();
  return (
    <button type="button" onClick={() => showToast('Coché', { durationMs: 5000, action: { label: 'Annuler', onClick: onUndo } })}>
      Cocher
    </button>
  );
}
```

et dans le `describe` :

```tsx
  it('toast avec action : bouton rendu, clic → callback puis fermeture', () => {
    const onUndo = vi.fn();
    render(
      <ToastProvider>
        <ActionTrigger onUndo={onUndo} />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Cocher' }).click());
    expect(screen.getByRole('status')).toHaveTextContent('Coché');

    act(() => screen.getByRole('button', { name: 'Annuler' }).click());
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('durationMs remplace la durée par défaut', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <ActionTrigger onUndo={vi.fn()} />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Cocher' }).click());

    act(() => vi.advanceTimersByTime(3000));
    expect(screen.getByRole('status')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('toast sans action : aucun bouton', () => {
    render(
      <ToastProvider>
        <Trigger message="Carte remisée en Réserve" />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Déclencher' }).click());
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
  });
```

Run: `npx vitest run components/ui/ToastProvider.test.tsx`
Expected: FAIL — pas de bouton « Annuler ».

- [ ] **Step 2: Implémenter**

Remplacer le contenu de `components/ui/ToastProvider.tsx` par :

```tsx
'use client';

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  /** Bouton dans le toast (ex. « Annuler », RG-21) : le clic ferme le toast puis appelle onClick. */
  action?: ToastAction;
  durationMs?: number;
}

interface ToastContextValue {
  showToast: (message: string, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_DURATION_MS = 3000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; action?: ToastAction } | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    setToast(null);
  }, []);

  const showToast = useCallback((message: string, options?: ToastOptions) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setToast({ message, action: options?.action });
    timeoutRef.current = setTimeout(() => setToast(null), options?.durationMs ?? TOAST_DURATION_MS);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-[var(--z-toast)] flex -translate-x-1/2 items-center gap-2 rounded-md border border-surface-raised bg-surface px-4 py-2 text-sm text-ink shadow-lg"
        >
          <span>{toast.message}</span>
          {toast.action && (
            <>
              <span aria-hidden="true" className="text-muted">·</span>
              <button
                type="button"
                onClick={() => {
                  const action = toast.action;
                  dismiss();
                  action?.onClick();
                }}
                className="min-h-11 rounded-md px-2 font-semibold text-primary transition-colors hover:bg-primary/10"
              >
                {toast.action.label}
              </button>
            </>
          )}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast doit être utilisé sous ToastProvider');
  return ctx;
}
```

- [ ] **Step 3: Vérifier**

Run: `npx vitest run components/ui components/card && npx tsc --noEmit`
Expected: PASS (les appels existants `showToast(message)` sont inchangés).

- [ ] **Step 4: Commit**

```bash
git add components/ui/ToastProvider.tsx components/ui/ToastProvider.test.tsx
git commit -m "feat: toast action button and custom duration" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Hook `useNextQuestsOpen` (repli mémorisé)

**Files:**
- Create: `components/card/useNextQuestsOpen.ts`
- Test: `components/card/useNextQuestsOpen.test.ts`

**Interfaces:**
- Produces :
  - `const NEXT_QUESTS_OPEN_KEY = 'atrium.nextQuests.open'`
  - `useNextQuestsOpen(): { open: boolean | null; toggle: () => void }` — `open === null` pendant l'hydratation (le serveur ne connaît ni le viewport ni le stockage) ; ensuite valeur mémorisée, sinon défaut : replié si `(min-width: 768px)`, déplié sinon ; replié si `matchMedia` n'existe pas (jsdom).

**Pourquoi ce montage :** `useSyncExternalStore` renvoie `false` au rendu serveur et à l'hydratation, `true` ensuite. L'état initial est calculé **pendant le rendu** quand `hydrated` passe à `true` (pattern `trackedStage` du projet, pas de `setState` dans un effet). Une seule lecture du stockage par montage.

- [ ] **Step 1: Écrire les tests (échouent)**

```ts
// @vitest-environment jsdom
// components/card/useNextQuestsOpen.test.ts
// RG-21 : replié par défaut sur desktop, déplié sur mobile, choix mémorisé,
// aucun crash sans localStorage.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useNextQuestsOpen, NEXT_QUESTS_OPEN_KEY } from './useNextQuestsOpen';

function viewport(desktop: boolean) {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: desktop })));
}

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useNextQuestsOpen', () => {
  it('desktop sans choix mémorisé → replié', () => {
    viewport(true);
    expect(renderHook(() => useNextQuestsOpen()).result.current.open).toBe(false);
  });

  it('mobile sans choix mémorisé → déplié', () => {
    viewport(false);
    expect(renderHook(() => useNextQuestsOpen()).result.current.open).toBe(true);
  });

  it('sans matchMedia → replié', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(renderHook(() => useNextQuestsOpen()).result.current.open).toBe(false);
  });

  it('le choix mémorisé l’emporte sur le défaut', () => {
    viewport(true);
    window.localStorage.setItem(NEXT_QUESTS_OPEN_KEY, 'true');
    expect(renderHook(() => useNextQuestsOpen()).result.current.open).toBe(true);
  });

  it('toggle inverse l’état et le mémorise', () => {
    viewport(true);
    const { result } = renderHook(() => useNextQuestsOpen());
    act(() => result.current.toggle());
    expect(result.current.open).toBe(true);
    expect(window.localStorage.getItem(NEXT_QUESTS_OPEN_KEY)).toBe('true');
    act(() => result.current.toggle());
    expect(result.current.open).toBe(false);
    expect(window.localStorage.getItem(NEXT_QUESTS_OPEN_KEY)).toBe('false');
  });

  it('localStorage indisponible : défaut appliqué, toggle fonctionne, erreurs loggées', () => {
    viewport(false);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });

    const { result } = renderHook(() => useNextQuestsOpen());
    expect(result.current.open).toBe(true);
    act(() => result.current.toggle());
    expect(result.current.open).toBe(false);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
```

Run: `npx vitest run components/card/useNextQuestsOpen.test.ts`
Expected: FAIL — import introuvable.

- [ ] **Step 2: Implémenter**

```ts
// components/card/useNextQuestsOpen.ts
'use client';

import { useState, useSyncExternalStore } from 'react';

// État replié/déplié du bandeau « Prochaines quêtes » (RG-21, issue #159).
export const NEXT_QUESTS_OPEN_KEY = 'atrium.nextQuests.open';
const DESKTOP_QUERY = '(min-width: 768px)';

const noopSubscribe = () => () => {};

function readStored(): boolean | null {
  try {
    const raw = window.localStorage.getItem(NEXT_QUESTS_OPEN_KEY);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return null;
  } catch (error) {
    console.warn('[NextQuests] lecture de localStorage impossible', error);
    return null;
  }
}

function writeStored(open: boolean): void {
  try {
    window.localStorage.setItem(NEXT_QUESTS_OPEN_KEY, String(open));
  } catch (error) {
    console.warn('[NextQuests] écriture dans localStorage impossible', error);
  }
}

// Replié par défaut sur desktop (md:), déplié sur mobile. Sans matchMedia
// (jsdom), replié : les tests qui ne stubbent rien voient la grille seule.
function defaultOpen(): boolean {
  if (typeof window.matchMedia !== 'function') return false;
  return !window.matchMedia(DESKTOP_QUERY).matches;
}

export function useNextQuestsOpen(): { open: boolean | null; toggle: () => void } {
  // false au rendu serveur et à l'hydratation, true ensuite : le serveur ne
  // connaît ni le viewport ni le stockage.
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [open, setOpen] = useState<boolean | null>(null);
  if (hydrated && open === null) {
    setOpen(readStored() ?? defaultOpen());
  }

  function toggle() {
    const next = !(open ?? false);
    setOpen(next);
    writeStored(next);
  }

  return { open, toggle };
}
```

- [ ] **Step 3: Vérifier**

Run: `npx vitest run components/card/useNextQuestsOpen.test.ts && npx tsc --noEmit && npm run lint`
Expected: PASS, lint propre (si `react-hooks` signale le `setOpen` pendant le rendu, c'est le pattern documenté `trackedStage` : vérifier que la condition `open === null` garantit un seul appel).

- [ ] **Step 4: Commit**

```bash
git add components/card/useNextQuestsOpen.ts components/card/useNextQuestsOpen.test.ts
git commit -m "feat: remembered collapse state for next quests panel" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Composant `NextQuestsPanel`

**Files:**
- Create: `components/card/NextQuestsPanel.tsx`
- Test: `components/card/NextQuestsPanel.test.tsx`

**Interfaces:**
- Consumes: `NextAction` (Task 1), `useNextQuestsOpen` (Task 4).
- Produces :
  - `interface NextQuestBadge { id: 'dormant' | 'dodojo'; label: string }` — emplacement pour RG-22 (#160) et RG-25 (#151), toujours `[]` dans #159.
  - `interface NextQuestRow { cardId: string; projectLabel: string; action: NextAction; badges: NextQuestBadge[] }`
  - `NextQuestsPanel(props: { rows: NextQuestRow[]; pendingCardIds: ReadonlySet<string>; onCheck: (row: NextQuestRow) => void; onOpen: (cardId: string) => void })` — rend `null` si `rows` est vide.
  - Accessibilité : `<section>` nommée « Prochaines quêtes » (rôle `region`) ; bouton d'en-tête `aria-expanded` ; case = `button` nommé `Cocher « {action.label} » — {projectLabel}` ; libellé = `button` qui ouvre l'inspecteur.
  - **Piège e2e :** le `<ul>` n'a **pas** d'attribut `role="list"` — `e2e/responsive.spec.ts` compte les colonnes via `main [role="list"] > li`, et le bandeau est dans `<main>`.

- [ ] **Step 1: Écrire les tests (échouent)**

```tsx
// @vitest-environment jsdom
// components/card/NextQuestsPanel.test.tsx
// Bandeau « Prochaines quêtes » (RG-21) : rendu, repli, noms accessibles, badges.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { NextQuestsPanel, type NextQuestRow } from './NextQuestsPanel';

function row(over: Partial<NextQuestRow> = {}): NextQuestRow {
  return {
    cardId: 'a',
    projectLabel: 'Refaire le garage',
    action: { kind: 'quest', questId: 'q1', label: 'Poncer les murs' },
    badges: [],
    ...over,
  };
}

function viewport(desktop: boolean) {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: desktop })));
}

function renderPanel(rows: NextQuestRow[], pending: ReadonlySet<string> = new Set()) {
  const onCheck = vi.fn();
  const onOpen = vi.fn();
  render(<NextQuestsPanel rows={rows} pendingCardIds={pending} onCheck={onCheck} onOpen={onOpen} />);
  return { onCheck, onOpen };
}

beforeEach(() => {
  window.localStorage.clear();
  viewport(false);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('NextQuestsPanel', () => {
  it('rien si aucune ligne', () => {
    renderPanel([]);
    expect(screen.queryByRole('region', { name: 'Prochaines quêtes' })).not.toBeInTheDocument();
  });

  it('mobile : déplié, case et libellé déclenchent leurs callbacks', () => {
    const r = row();
    const { onCheck, onOpen } = renderPanel([r]);
    const region = screen.getByRole('region', { name: 'Prochaines quêtes' });
    expect(within(region).getByRole('button', { name: 'Prochaines quêtes' })).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(within(region).getByRole('button', { name: 'Cocher « Poncer les murs » — Refaire le garage' }));
    expect(onCheck).toHaveBeenCalledWith(r);

    // Le libellé a pour nom son contenu texte ; la case commence par « Cocher ».
    fireEvent.click(within(region).getByRole('button', { name: /^Refaire le garage/ }));
    expect(onOpen).toHaveBeenCalledWith('a');
  });

  it('sous-étape : libellé de la sous-étape et titre de sa quête', () => {
    renderPanel([row({ action: { kind: 'step', questId: 'q1', stepId: 's2', label: 'Acheter la lasure', questTitle: 'Peindre' } })]);
    const item = within(screen.getByRole('region', { name: 'Prochaines quêtes' })).getByRole('listitem');
    expect(item).toHaveTextContent('Acheter la lasure');
    expect(item).toHaveTextContent('Peindre');
  });

  it('badges : rendus s’ils sont fournis, aucun sinon', () => {
    renderPanel([row(), row({ cardId: 'b', badges: [{ id: 'dormant', label: 'Assoupie · 15 j' }] })]);
    const items = within(screen.getByRole('region', { name: 'Prochaines quêtes' })).getAllByRole('listitem');
    expect(items[0]).not.toHaveTextContent('Assoupie');
    expect(items[1]).toHaveTextContent('Assoupie · 15 j');
  });

  it('desktop : replié par défaut, la liste apparaît au clic', () => {
    viewport(true);
    renderPanel([row()]);
    const toggle = screen.getByRole('button', { name: 'Prochaines quêtes' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listitem')).toBeInTheDocument();
  });

  it('case désactivée pendant la coche de cette carte', () => {
    renderPanel([row(), row({ cardId: 'b', projectLabel: 'Potager' })], new Set(['a']));
    expect(screen.getByRole('button', { name: 'Cocher « Poncer les murs » — Refaire le garage' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cocher « Poncer les murs » — Potager' })).toBeEnabled();
  });

  it('la liste n’a pas d’attribut role="list" (sélecteurs e2e de la grille)', () => {
    const { container } = render(
      <NextQuestsPanel rows={[row()]} pendingCardIds={new Set()} onCheck={vi.fn()} onOpen={vi.fn()} />
    );
    expect(container.querySelector('[role="list"]')).toBeNull();
  });
});
```

Run: `npx vitest run components/card/NextQuestsPanel.test.tsx`
Expected: FAIL — import introuvable.

- [ ] **Step 2: Implémenter**

```tsx
// components/card/NextQuestsPanel.tsx
'use client';

import type { NextAction } from '@/lib/next-quests';
import { useNextQuestsOpen } from '@/components/card/useNextQuestsOpen';

/** Emplacement des badges de ligne : « Assoupie » (RG-22, #160), « Dans Dodojo » (RG-25, #151). Vide dans #159. */
export interface NextQuestBadge {
  id: 'dormant' | 'dodojo';
  label: string;
}

export interface NextQuestRow {
  cardId: string;
  projectLabel: string;
  action: NextAction;
  badges: NextQuestBadge[];
}

interface NextQuestsPanelProps {
  rows: NextQuestRow[];
  pendingCardIds: ReadonlySet<string>;
  onCheck: (row: NextQuestRow) => void;
  onOpen: (cardId: string) => void;
}

// Bandeau « Prochaines quêtes » (RG-21, issue #159) : présentationnel, la coche
// est orchestrée par useExpositionChecks. Le <ul> n'a PAS de role="list"
// explicite : e2e/responsive.spec.ts compte les colonnes de la grille via
// `main [role="list"] > li`.
export function NextQuestsPanel({ rows, pendingCardIds, onCheck, onOpen }: NextQuestsPanelProps) {
  const { open, toggle } = useNextQuestsOpen();
  if (rows.length === 0) return null;

  return (
    <section aria-labelledby="next-quests-title" className="mb-6 rounded-lg bg-surface p-2 md:mb-8">
      <h2 id="next-quests-title" className="font-display text-base font-semibold text-ink">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open === true}
          aria-controls={open ? 'next-quests-list' : undefined}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-2 text-left transition-colors hover:bg-surface-raised"
        >
          Prochaines quêtes
          <svg
            width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"
            className={['flex-shrink-0 text-muted transition-transform', open ? 'rotate-180' : ''].join(' ')}
          >
            <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </h2>

      {open && (
        <ul id="next-quests-list" className="mt-1 flex flex-col">
          {rows.map(row => (
            <li key={row.cardId} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onCheck(row)}
                disabled={pendingCardIds.has(row.cardId)}
                aria-label={`Cocher « ${row.action.label} » — ${row.projectLabel}`}
                className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-md transition-colors hover:bg-primary/10 disabled:opacity-50"
              >
                <span aria-hidden="true" className="h-5 w-5 rounded border-2 border-primary" />
              </button>
              <button
                type="button"
                onClick={() => onOpen(row.cardId)}
                className="flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center rounded-md px-1 text-left transition-colors hover:bg-surface-raised"
              >
                <span className="flex max-w-full items-center gap-2 text-xs font-semibold text-muted">
                  <span className="truncate">{row.projectLabel}</span>
                  {row.badges.map(badge => (
                    <span key={badge.id} className="flex-shrink-0 rounded-full bg-surface-raised px-2 py-0.5 text-[0.6875rem] font-medium">
                      {badge.label}
                    </span>
                  ))}
                </span>
                <span className="max-w-full text-sm text-ink">
                  {row.action.label}
                  {row.action.kind === 'step' && <span className="text-muted"> · {row.action.questTitle}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
```

- [ ] **Step 3: Vérifier**

Run: `npx vitest run components/card/NextQuestsPanel.test.tsx && npx tsc --noEmit && npm run lint`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add components/card/NextQuestsPanel.tsx components/card/NextQuestsPanel.test.tsx
git commit -m "feat: next quests panel component (RG-21)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Orchestration des coches et intégration à l'Exposition

**Files:**
- Create: `components/card/useExpositionChecks.ts`
- Modify: `components/card/ExpositionClient.tsx`
- Test: `components/card/ExpositionClient.nextQuests.test.tsx`

**Interfaces:**
- Consumes: `applyQuestToggle`, `checkOutcome`, `toggleFor`, `getNextAction`, `projectLabel`, `QuestToggle`, `NextAction` (Task 1) ; `celebrationClass`, `CelebrationKind`, `STAGE_CELEBRATION_MS`, `COMPLETE_CELEBRATION_MS` (Task 2) ; `showToast(message, { action, durationMs })` (Task 3) ; `NextQuestsPanel`, `NextQuestRow` (Task 5) ; `toggleQuest`, `toggleQuestStep` (`lib/actions.ts`, inchangés) ; `STAGE_LABELS`, `TYPE_COLORS` (`CardBase.tsx`).
- Produces :
  - `useExpositionChecks(initialCards: CardFull[])` →
    `{ liveCards: CardFull[]; gridCards: CardFull[]; retainedIds: ReadonlySet<string>; celebrations: Readonly<Record<string, CelebrationKind>>; pendingCardIds: ReadonlySet<string>; check: (cardId: string, action: NextAction) => void }`
    - `liveCards` = cartes `HAND` avec coches optimistes (source du bandeau).
    - `gridCards` = `liveCards` + cartes archivées retenues pendant leur célébration, à leur index d'origine.
  - Exports de textes : `UNDO_TOAST_MS = 5000`, `CHECK_FAILED = 'Coche non enregistrée — réessaie.'`, `ARCHIVED_TOAST = 'Projet terminé — la carte a rejoint le Panthéon'`.

**Comportement :**
- Coche : `pending` ajoute la carte → transition : `applyOptimistic` puis Server Action → `pending` retire la carte.
- Succès : `archive` → carte retenue + `celebrateComplete` 1,6 s + toast `ARCHIVED_TOAST` ; `stage` → `celebrateStage` 1,4 s + toast `Évolution : {STAGE_LABELS[stage]}` ; `plain` → toast « Coché » 5 s avec « Annuler » (même Server Action, `completed: false`, sans toast de succès).
- Erreur (`result.error`) : toast du message serveur, retour arrière automatique (`useOptimistic`). Rejet : `console.error` + toast `CHECK_FAILED`.
- **Piège de test :** `useOptimistic` retombe sur `initialCards` à la fin de la transition. En prod, `revalidatePath('/exposition')` fournit les nouvelles cartes dans le même aller-retour ; en test il faut **rerender** avec les cartes à jour (ou asserter pendant que la promesse est en attente).

- [ ] **Step 1: Écrire les tests (échouent)**

```tsx
// @vitest-environment jsdom
// components/card/ExpositionClient.nextQuests.test.tsx
// Bandeau « Prochaines quêtes » (RG-21, issue #159) : coche optimiste, toasts,
// célébration sur la grille, carte archivée retenue le temps de sa célébration.
// useOptimistic retombe sur initialCards en fin de transition : la
// revalidation serveur est simulée par un rerender avec les cartes à jour.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/actions', () => ({ toggleQuest: vi.fn(), toggleQuestStep: vi.fn(), pauseCard: vi.fn() }));
vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ready: true, card: null, skip: vi.fn() }),
}));

import { ExpositionClient } from './ExpositionClient';
import { toggleQuest, toggleQuestStep } from '@/lib/actions';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { ARCHIVED_TOAST, CHECK_FAILED } from './useExpositionChecks';
import type { Card, Quest, QuestStep, Material } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

function makeQuest(cardId: string, n: number, done = false, steps: QuestStep[] = []): Quest {
  return { id: `${cardId}-q${n}`, card_id: cardId, title: `Étape ${n}`, instruction_details: 'D', sequence_order: n, is_completed: done, steps };
}

function makeStep(questId: string, n: number, done = false): QuestStep {
  return { id: `${questId}-s${n}`, quest_id: questId, label: `Sous-étape ${n}`, sequence_order: n, is_completed: done };
}

function makeCard(id: string, name: string, quests: Quest[], originTitle: string | null = null): CardFull {
  return {
    id, status: 'HAND', type: 'FIRE', rarity: 'SSR', hp: 40,
    image_prompt_base: 'a monster', image_url_base: 'https://example.test/a.png',
    name_base: name, lore_base: 'Lore', attack_1_name: 'Frappe', attack_1_dmg: 20,
    origin_title: originTitle, quests, materials: [],
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => { resolve = res; });
  return { promise, resolve };
}

function renderExpo(cards: CardFull[]) {
  const utils = render(<ToastProvider><ExpositionClient initialCards={cards} /></ToastProvider>);
  const rerenderExpo = (next: CardFull[]) => utils.rerender(<ToastProvider><ExpositionClient initialCards={next} /></ToastProvider>);
  return { ...utils, rerenderExpo };
}

const panel = () => screen.getByRole('region', { name: 'Prochaines quêtes' });
const checkBox = (label: string, project: string) =>
  within(panel()).getByRole('button', { name: `Cocher « ${label} » — ${project}` });

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  // Viewport mobile : bandeau déplié par défaut (RG-21).
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('ExpositionClient — Prochaines quêtes (RG-21)', () => {
  it('aucun bandeau quand l’Exposition est vide', () => {
    renderExpo([]);
    expect(screen.queryByRole('region', { name: 'Prochaines quêtes' })).not.toBeInTheDocument();
  });

  it('une ligne par carte, dans l’ordre de la grille, libellée par le titre du projet', () => {
    renderExpo([
      makeCard('a', 'Alpha', [makeQuest('a', 1)], 'Refaire le garage'),
      makeCard('b', 'Beta', [makeQuest('b', 1, true), makeQuest('b', 2)]),
    ]);
    const items = within(panel()).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Refaire le garage');
    expect(items[0]).toHaveTextContent('Étape 1');
    expect(items[1]).toHaveTextContent('Beta');
    expect(items[1]).toHaveTextContent('Étape 2');
  });

  it('coche optimiste, toast « Coché » puis « Annuler » qui décoche', async () => {
    const pending = deferred<{ error?: string }>();
    vi.mocked(toggleQuest).mockReturnValueOnce(pending.promise);
    const { rerenderExpo } = renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2), makeQuest('a', 3)])]);

    act(() => { fireEvent.click(checkBox('Étape 1', 'Alpha')); });
    expect(toggleQuest).toHaveBeenCalledWith('a-q1', 'a', true);
    // Optimiste : la ligne passe à l'action suivante avant la réponse serveur.
    expect(within(panel()).getByText('Étape 2')).toBeInTheDocument();

    await act(async () => { pending.resolve({}); });
    rerenderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1, true), makeQuest('a', 2), makeQuest('a', 3)])]);
    expect(screen.getByRole('status')).toHaveTextContent('Coché');

    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Annuler' })); });
    expect(toggleQuest).toHaveBeenLastCalledWith('a-q1', 'a', false);
  });

  it('sous-étape : coche la première non cochée via toggleQuestStep', async () => {
    vi.mocked(toggleQuestStep).mockResolvedValueOnce({});
    const q1 = makeQuest('a', 1, false, [makeStep('a-q1', 1, true), makeStep('a-q1', 2)]);
    renderExpo([makeCard('a', 'Alpha', [q1, makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(checkBox('Sous-étape 2', 'Alpha')); });
    expect(toggleQuestStep).toHaveBeenCalledWith('a-q1-s2', 'a-q1', 'a', true);
  });

  it('refus serveur : retour arrière et toast du message, sans « Annuler »', async () => {
    vi.mocked(toggleQuest).mockResolvedValueOnce({ error: "Cette carte n'est plus dans l'Exposition." });
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(checkBox('Étape 1', 'Alpha')); });
    expect(within(panel()).getByText('Étape 1')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent("Cette carte n'est plus dans l'Exposition.");
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
  });

  it('Server Action qui rejette : retour arrière et toast générique, sans error boundary', async () => {
    vi.mocked(toggleQuest).mockRejectedValueOnce(new Error('network'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(checkBox('Étape 1', 'Alpha')); });
    expect(within(panel()).getByText('Étape 1')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(CHECK_FAILED);
  });

  it('double tap : la case de la carte est désactivée tant que sa coche est en cours', () => {
    vi.mocked(toggleQuest).mockReturnValueOnce(new Promise(() => {}));
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2)])]);

    act(() => { fireEvent.click(checkBox('Étape 1', 'Alpha')); });
    const next = checkBox('Étape 2', 'Alpha');
    expect(next).toBeDisabled();
    fireEvent.click(next);
    expect(toggleQuest).toHaveBeenCalledTimes(1);
  });

  it('montée de stade : célébration sur la carte de la grille, toast sans « Annuler »', async () => {
    vi.useFakeTimers();
    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    // 3 quêtes cochées sur 6 : la 4e fait passer Base → Nv. 1 (seuil absolu, RG-04).
    const quests = [1, 2, 3].map(n => makeQuest('a', n, true)).concat([4, 5, 6].map(n => makeQuest('a', n)));
    const { container } = renderExpo([makeCard('a', 'Alpha', quests)]);

    await act(async () => { fireEvent.click(checkBox('Étape 4', 'Alpha')); });
    expect(container.querySelector('[class*="celebrateStage"]')).not.toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Évolution : Nv. 1');
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(1400); });
    expect(container.querySelector('[class*="celebrateStage"]')).toBeNull();
  });

  it('archivage de la dernière carte : célébration visible, puis état vide', async () => {
    vi.useFakeTimers();
    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    const { container, rerenderExpo } = renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1, true), makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(checkBox('Étape 2', 'Alpha')); });
    // Revalidation : la carte archivée quitte initialCards (filtre status = HAND).
    rerenderExpo([]);

    const celebrating = container.querySelector('[class*="celebrateComplete"]');
    expect(celebrating).not.toBeNull();
    expect(celebrating).toHaveTextContent('Alpha');
    expect(screen.queryByRole('button', { name: 'Remiser Alpha' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Prochaines quêtes' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(ARCHIVED_TOAST);
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(1600); });
    expect(container.querySelector('[class*="celebrateComplete"]')).toBeNull();
    expect(screen.getByText(/Ton exposition est vide/)).toBeInTheDocument();
  });

  it('le libellé ouvre l’inspecteur de la carte', () => {
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1)], 'Refaire le garage')]);
    fireEvent.click(within(panel()).getByRole('button', { name: /^Refaire le garage/ }));
    expect(screen.getByRole('complementary')).toBeInTheDocument();
  });
});
```

Run: `npx vitest run components/card/ExpositionClient.nextQuests.test.tsx`
Expected: FAIL — `./useExpositionChecks` introuvable.

- [ ] **Step 2: Implémenter `components/card/useExpositionChecks.ts`**

```ts
// components/card/useExpositionChecks.ts
'use client';

import { useOptimistic, useRef, useState, useTransition } from 'react';
import { toggleQuest, toggleQuestStep } from '@/lib/actions';
import { applyQuestToggle, checkOutcome, toggleFor, type NextAction, type QuestToggle } from '@/lib/next-quests';
import { COMPLETE_CELEBRATION_MS, STAGE_CELEBRATION_MS, type CelebrationKind } from '@/components/card/celebration';
import { STAGE_LABELS } from '@/components/card/CardBase';
import { useToast } from '@/components/ui/ToastProvider';
import type { Card, Material, Quest } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };
type CardToggle = { cardId: string; toggle: QuestToggle };
// Carte archivée par une coche du bandeau : gardée à sa place dans la grille
// le temps de sa célébration, alors qu'initialCards (filtre HAND) ne la
// contient plus après revalidation.
type Retained = { card: CardFull; index: number };

export const UNDO_TOAST_MS = 5000;
export const CHECK_FAILED = 'Coche non enregistrée — réessaie.';
export const ARCHIVED_TOAST = 'Projet terminé — la carte a rejoint le Panthéon';

function applyCardToggle(cards: CardFull[], { cardId, toggle }: CardToggle): CardFull[] {
  return cards.map(c => (c.id === cardId ? { ...c, quests: applyQuestToggle(c.quests, toggle) } : c));
}

function sendToggle(cardId: string, toggle: QuestToggle): Promise<{ error?: string }> {
  return toggle.type === 'toggleQuest'
    ? toggleQuest(toggle.questId, cardId, toggle.completed)
    : toggleQuestStep(toggle.stepId, toggle.questId, cardId, toggle.completed);
}

function withoutKey<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  const next = { ...record };
  delete next[key];
  return next;
}

// Coches depuis le bandeau « Prochaines quêtes » (RG-21, issue #159). L'état
// optimiste vit ici, au niveau de l'Exposition, pour que le bandeau et la
// progression de la grille bougent ensemble. Célébration et toast partent
// après la réponse serveur : jamais de fausse célébration sur un refus.
export function useExpositionChecks(initialCards: CardFull[]) {
  const [liveCards, applyOptimistic] = useOptimistic(initialCards, applyCardToggle);
  const [, startTransition] = useTransition();
  const [pendingCardIds, setPendingCardIds] = useState<ReadonlySet<string>>(new Set());
  const [celebrations, setCelebrations] = useState<Readonly<Record<string, CelebrationKind>>>({});
  const [retained, setRetained] = useState<Retained[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const { showToast } = useToast();

  function celebrate(cardId: string, kind: CelebrationKind) {
    const previous = timers.current.get(cardId);
    if (previous) clearTimeout(previous);
    setCelebrations(c => ({ ...c, [cardId]: kind }));
    timers.current.set(cardId, setTimeout(() => {
      timers.current.delete(cardId);
      setCelebrations(c => withoutKey(c, cardId));
      if (kind === 'complete') setRetained(r => r.filter(x => x.card.id !== cardId));
    }, kind === 'complete' ? COMPLETE_CELEBRATION_MS : STAGE_CELEBRATION_MS));
  }

  function run(cardId: string, toggle: QuestToggle, onSuccess: () => void) {
    setPendingCardIds(p => new Set(p).add(cardId));
    startTransition(async () => {
      applyOptimistic({ cardId, toggle });
      let result: { error?: string };
      try {
        result = await sendToggle(cardId, toggle);
      } catch (error) {
        // Rejet (réseau coupé) : sans ce catch, React 19 remonte l'erreur à
        // l'error boundary. Le retour arrière optimiste est automatique.
        console.error('[Exposition] toggle from next quests failed', error);
        result = { error: CHECK_FAILED };
      }
      setPendingCardIds(p => {
        const next = new Set(p);
        next.delete(cardId);
        return next;
      });
      if (result.error) showToast(result.error);
      else onSuccess();
    });
  }

  function check(cardId: string, action: NextAction) {
    const index = liveCards.findIndex(c => c.id === cardId);
    const card = liveCards[index];
    if (!card) return;
    const toggle = toggleFor(action, true);
    const after = applyQuestToggle(card.quests, toggle);
    const outcome = checkOutcome(card.quests, after);

    run(cardId, toggle, () => {
      if (outcome.kind === 'archive') {
        setRetained(r => [...r.filter(x => x.card.id !== cardId), { card: { ...card, quests: after }, index }]);
        celebrate(cardId, 'complete');
        showToast(ARCHIVED_TOAST);
      } else if (outcome.kind === 'stage') {
        celebrate(cardId, 'stage');
        showToast(`Évolution : ${STAGE_LABELS[outcome.stage]}`);
      } else {
        showToast('Coché', {
          durationMs: UNDO_TOAST_MS,
          action: { label: 'Annuler', onClick: () => run(cardId, toggleFor(action, false), () => {}) },
        });
      }
    });
  }

  const gridCards = [...liveCards];
  for (const r of retained) {
    if (!gridCards.some(c => c.id === r.card.id)) gridCards.splice(Math.min(r.index, gridCards.length), 0, r.card);
  }
  const retainedIds: ReadonlySet<string> = new Set(
    retained.map(r => r.card.id).filter(id => !liveCards.some(c => c.id === id))
  );

  return { liveCards, gridCards, retainedIds, celebrations, pendingCardIds, check };
}
```

- [ ] **Step 3: Intégrer dans `components/card/ExpositionClient.tsx`**

1. Imports — remplacer la ligne `import { useState, useTransition } from 'react';` et ajouter :

```tsx
import { useState, useTransition, type CSSProperties } from 'react';
import { TYPE_COLORS } from '@/components/card/CardBase';
import { NextQuestsPanel, type NextQuestRow } from '@/components/card/NextQuestsPanel';
import { useExpositionChecks } from '@/components/card/useExpositionChecks';
import { celebrationClass } from '@/components/card/celebration';
import { getNextAction, projectLabel } from '@/lib/next-quests';
```

2. Après `type CardFull = …`, ajouter :

```tsx
interface CelebrationStyle extends CSSProperties {
  '--card-type-color'?: string;
}
```

3. Dans le composant, après `const { showToast } = useToast();`, ajouter :

```tsx
  const checks = useExpositionChecks(initialCards);
  // RG-21 : une ligne par carte HAND, dans l'ordre de la grille. Badges
  // « Assoupie » (#160) et « Dans Dodojo » (#151) : emplacement prévu, vide ici.
  const rows: NextQuestRow[] = checks.liveCards.flatMap(card => {
    const action = getNextAction(card.quests);
    return action ? [{ cardId: card.id, projectLabel: projectLabel(card), action, badges: [] }] : [];
  });
```

Ne **pas** toucher à la dérivation de `selectedCard` (reste sur `initialCards`, issues #98/#110).

4. Condition d'état vide : `initialCards.length === 0` → `checks.gridCards.length === 0` (une carte archivée en pleine célébration reste visible).

5. Entre le `<div className="mb-8 flex …">` d'en-tête et la `<ul>` de la grille, insérer :

```tsx
          <NextQuestsPanel
            rows={rows}
            pendingCardIds={checks.pendingCardIds}
            onCheck={row => checks.check(row.cardId, row.action)}
            onOpen={setSelectedId}
          />
```

6. Grille : itérer sur `checks.gridCards` au lieu d'`initialCards`, et remplacer le contenu du `<li>` par :

```tsx
            {checks.gridCards.map(card => {
              const questsCompleted = card.quests.filter(q => q.is_completed).length;
              const questsTotal = card.quests.length;
              const retained = checks.retainedIds.has(card.id);
              const celebrationStyle: CelebrationStyle = { '--card-type-color': TYPE_COLORS[card.type] };
              return (
                <li key={card.id} className="flex flex-col gap-1.5 rounded-lg bg-surface p-2">
                  <div className={celebrationClass(checks.celebrations[card.id] ?? null)} style={celebrationStyle}>
                    <PendingCardArt
                      card={card}
                      questsCompleted={questsCompleted}
                      questsTotal={questsTotal}
                      stage={getStage(questsCompleted, questsTotal)}
                      onClick={retained ? undefined : () => setSelectedId(card.id)}
                    />
                  </div>
                  {!retained && (
                    <button
                      type="button"
                      onClick={() => handleRemiser(card.id)}
                      aria-label={`Remiser ${card.name_base}`}
                      className="flex min-h-11 w-full items-center justify-center rounded-md bg-primary/10 px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
                    >
                      Remiser
                    </button>
                  )}
                </li>
              );
            })}
```

Le compteur `{initialCards.length}/{MAX_HAND} cartes actives` reste sur `initialCards` (une carte retenue n'est plus active).

- [ ] **Step 4: Vérifier**

Run: `npx vitest run components/card && npx tsc --noEmit && npm run lint`
Expected: PASS — nouveaux tests **et** `ExpositionClient.test.tsx`, `ExpositionClient.completed.test.tsx`, `a11y.test.tsx` inchangés (sans `matchMedia` stubbé, le bandeau est replié : aucun texte en double).

- [ ] **Step 5: Commit**

```bash
git add components/card/useExpositionChecks.ts components/card/ExpositionClient.tsx components/card/ExpositionClient.nextQuests.test.tsx
git commit -m "feat: next quests panel on exposition with optimistic checks (RG-21)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Parcours e2e et non-régression

**Files:**
- Create: `e2e/next-quests.spec.ts`

**Interfaces:**
- Consumes: `seedCard`, `seedCardWithSteps`, `cleanupUserCards`, `getUserIdByEmail` (`e2e/helpers/admin.ts`). `seedCard` crée « Étape 1 » / « Étape 2 » ; `seedCardWithSteps` crée une carte `HAND` « Carte à sous-étapes » avec « Sous-étape 1 » / « Sous-étape 2 ». Les cartes seedées n'ont pas d'`origin_title` : le libellé est `name_base`.

- [ ] **Step 1: Écrire la spec**

```ts
// e2e/next-quests.spec.ts
// RG-21 (issue #159) : bandeau « Prochaines quêtes » sur /exposition.
import { test, expect, type Page } from '@playwright/test';
import { seedCard, seedCardWithSteps, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
});

test.afterEach(async () => {
  await cleanupUserCards(userId);
});

// Les Server Actions postent vers la page courante (/exposition).
// À créer AVANT le geste qui déclenche l'action (Promise.all).
function serverAction(page: Page) {
  return page.waitForResponse(
    resp => resp.request().method() === 'POST' && resp.url().includes('/exposition') && resp.status() === 200
  );
}

test.describe('mobile (390x844) — bandeau déplié par défaut', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('cocher la prochaine quête, puis annuler (RG-21)', async ({ page }) => {
    await seedCard(userId, { status: 'HAND', name_base: 'Projet bandeau' });
    await page.goto('/exposition');
    const panel = page.getByRole('region', { name: 'Prochaines quêtes' });
    await expect(panel.getByText('Étape 1')).toBeVisible();

    await Promise.all([
      serverAction(page),
      panel.getByRole('button', { name: 'Cocher « Étape 1 » — Projet bandeau' }).click(),
    ]);
    await expect(panel.getByText('Étape 2')).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Coché');

    await Promise.all([serverAction(page), page.getByRole('button', { name: 'Annuler' }).click()]);
    await expect(panel.getByText('Étape 1')).toBeVisible();

    await page.reload();
    await expect(page.getByRole('region', { name: 'Prochaines quêtes' }).getByText('Étape 1')).toBeVisible();
  });

  test('sous-étape : la ligne passe à la sous-étape suivante, persistée', async ({ page }) => {
    await seedCardWithSteps(userId);
    await page.goto('/exposition');
    const panel = page.getByRole('region', { name: 'Prochaines quêtes' });

    await Promise.all([
      serverAction(page),
      panel.getByRole('button', { name: 'Cocher « Sous-étape 1 » — Carte à sous-étapes' }).click(),
    ]);
    await expect(panel.getByText('Sous-étape 2')).toBeVisible();

    await page.reload();
    await expect(page.getByRole('region', { name: 'Prochaines quêtes' }).getByText('Sous-étape 2')).toBeVisible();
  });
});

test('desktop : replié par défaut, état mémorisé après rechargement', async ({ page }) => {
  await seedCard(userId, { status: 'HAND', name_base: 'Projet desktop' });
  await page.goto('/exposition');
  const toggle = page.getByRole('button', { name: 'Prochaines quêtes' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Prochaines quêtes' })).toHaveAttribute('aria-expanded', 'true');
});
```

- [ ] **Step 2: Lancer la nouvelle spec**

Run: `npx playwright test e2e/next-quests.spec.ts`
Expected: PASS (3 tests). Prérequis : `.env.local` avec les comptes e2e et `SUPABASE_SECRET_KEY`.

- [ ] **Step 3: Non-régression e2e complète**

Run: `npx playwright test`
Expected: PASS. Points à surveiller, sans changer le comportement produit :
- `e2e/responsive.spec.ts` / `e2e/touch-targets.spec.ts` (viewport mobile, bandeau déplié) : `name_base` apparaît aussi dans le bandeau. `touch-targets` clique `getByText('Cible tactile HAND').first()` — le 1er match est le libellé du bandeau, qui ouvre aussi l'inspecteur : attendu vert. Si un `getByText` strict casse, le scoper à la grille (`page.locator('main [role="list"]').getByText(…)`).
- Comptage de colonnes : le `<ul>` du bandeau n'a pas de `role="list"` (Task 5), `main [role="list"] > li` ne le voit pas.

- [ ] **Step 4: Suite complète + build**

Run: `npx vitest run && npx tsc --noEmit && npm run lint && npm run build`
Expected: tout vert.

- [ ] **Step 5: Commit**

```bash
git add e2e/next-quests.spec.ts
git commit -m "test: e2e next quests panel (RG-21)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Documentation (critère de merge)

**Files:**
- Modify: `SPECS_FONCTIONNELLES.md` (ligne 3 statut, ligne 149 RG-21)
- Modify: `CLAUDE.md` (racine, section « Règles métier critiques »)
- Modify: `components/card/CLAUDE.md` (nouvelle entrée)
- Modify: `docs/features/prochaines-quetes.md`, `docs/features/cartes-assoupies.md`, `docs/features/dodojo.md`

- [ ] **Step 1: `SPECS_FONCTIONNELLES.md`**

Ligne 3 : « Les règles RG-19 et RG-20 sont **implémentées** ([#158]…) ; RG-21 à RG-26… » → « Les règles RG-19, RG-20 ([#158](https://github.com/ouro84/atrium/issues/158)) et RG-21 ([#159](https://github.com/ouro84/atrium/issues/159)) sont **implémentées** ; RG-22 à RG-26 décrivent des features **spécifiées, pas encore implémentées** (voir « Nouvelles features »). »

Ligne 149 : `**RG-21 — Prochaines quêtes (à l'essai) :**` → `**RG-21 — Prochaines quêtes (à l'essai)** *(implémentée, #159)* **:**`, et ajouter en fin de règle : « Célébration sur la carte de la grille (la carte archivée y reste le temps de l'animation), toast sans « Annuler ». La mise à jour de `last_activity_at` par les coches arrive avec RG-22 (#160). »

- [ ] **Step 2: `CLAUDE.md` racine**

Remplacer la puce `**RG-21 à RG-26** (spécifiées, pas encore implémentées …)` par deux puces :

```markdown
- **RG-21** : implémentée (#159) — bandeau « Prochaines quêtes » sur `/exposition` ; voir `components/card/CLAUDE.md`.
- **RG-22 à RG-26** (spécifiées, pas encore implémentées — fiches `docs/features/`) : cartes assoupies à 14 j (RG-22), journal photo (RG-23), découpage IA (RG-24), envoi Dodojo (RG-25), synchro retour Dodojo (RG-26).
```

- [ ] **Step 3: `components/card/CLAUDE.md`** — ajouter en fin de fichier :

```markdown
**Bandeau « Prochaines quêtes » (RG-21, issue #159)** — `NextQuestsPanel.tsx` est **présentationnel** (lignes, case, libellé, repli) ; l'orchestration est dans `useExpositionChecks.ts`, monté par `ExpositionClient`. La logique pure (prochaine action, libellé projet tronqué à 40 caractères par caractère Unicode, `applyQuestToggle`, `checkOutcome`) vit dans `lib/next-quests.ts` ; `CardInspector` réutilise `applyQuestToggle` pour sa coche optimiste. **État optimiste au niveau de l'Exposition** (`useOptimistic` sur toutes les cartes) : le bandeau et la progression de la grille bougent ensemble ; `selectedCard` (inspecteur) reste dérivé d'`initialCards` (issues #98/#110, inchangé). **Célébration et toast après la réponse serveur**, pas au clic : `archive` → `celebrateComplete` sur la carte de la grille + toast « Projet terminé — la carte a rejoint le Panthéon » ; `stage` → `celebrateStage` + toast « Évolution : Nv. X » ; sinon toast « Coché · Annuler » 5 s (`showToast(message, { action, durationMs })`, `ToastProvider`). **Carte archivée retenue** (`retained`) : après revalidation elle n'est plus dans `initialCards` ; `gridCards` la réinsère à son index le temps de `COMPLETE_CELEBRATION_MS`, sans bouton Remiser ni clic. Styles de célébration partagés avec l'inspecteur : `celebration.module.css` / `celebration.ts` (`--card-type-color` posé sur le wrapper de la carte en grille). **Double tap** : la case d'une carte est `disabled` tant que sa coche est en cours (sinon le 2e tap cocherait l'action suivante). **Repli** : `useNextQuestsOpen` — `useSyncExternalStore` pour savoir si l'hydratation est faite, état calculé pendant le rendu (pattern `trackedStage`) ; replié par défaut si `(min-width: 768px)` **ou si `matchMedia` n'existe pas (jsdom)** — les tests qui veulent le bandeau déplié stubbent `matchMedia` à `{ matches: false }`. **Pièges de test** : `useOptimistic` retombe sur `initialCards` à la fin de la transition — simuler la revalidation par un `rerender` avec les cartes à jour, ou asserter pendant une promesse en attente. **Piège e2e** : le `<ul>` du bandeau n'a pas de `role="list"` explicite (`main [role="list"] > li` compte les colonnes de la grille dans `e2e/responsive.spec.ts`). **Badges** : `NextQuestRow.badges` est un emplacement vide — #160 y ajoute « Assoupie · N j » (`id: 'dormant'`), #151 « Dans Dodojo » (`id: 'dodojo'`). Tests : `lib/next-quests.test.ts`, `NextQuestsPanel.test.tsx`, `useNextQuestsOpen.test.ts`, `ExpositionClient.nextQuests.test.tsx`, `e2e/next-quests.spec.ts`.
```

- [ ] **Step 4: Fiches features**

`docs/features/prochaines-quetes.md` : cocher les six premiers critères d'acceptation (laisser « Revue à J+14 » décoché) et ajouter avant « Hors périmètre » :

```markdown
## Décisions d'implémentation (#159)

- Célébration hors inspecteur : animation de stade ou de complétion sur la carte de la grille, puis toast sans « Annuler ». Une carte archivée reste affichée à sa place le temps de l'animation.
- Célébration et toast partent après la réponse serveur ; la coche elle-même est optimiste.
- Badges « Assoupie » et « Dans Dodojo » : emplacement prévu (`NextQuestRow.badges`), alimenté par #160 et #151.
- `last_activity_at` sur les coches : branché par #160 (RG-22).
```

`docs/features/cartes-assoupies.md`, section « Critères d'acceptation », ajouter :

```markdown
- [ ] Badge « Assoupie · N j » aussi dans le bandeau « Prochaines quêtes » (`NextQuestRow.badges`, `id: 'dormant'`, issue #159).
- [ ] `toggleQuest` / `toggleQuestStep` mettent à jour `last_activity_at` (y compris depuis le bandeau).
```

`docs/features/dodojo.md`, section « Critères d'acceptation », ajouter :

```markdown
- [ ] Pastille « Dans Dodojo » dans le bandeau « Prochaines quêtes » (`NextQuestRow.badges`, `id: 'dodojo'`, issue #159).
```

- [ ] **Step 5: Commit**

```bash
git add SPECS_FONCTIONNELLES.md CLAUDE.md components/card/CLAUDE.md docs/features/prochaines-quetes.md docs/features/cartes-assoupies.md docs/features/dodojo.md
git commit -m "docs: next quests panel implemented (RG-21, #159)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 6: PR**

```bash
git push -u origin feat/next-quests-159
gh pr create --title "feat: next quests panel on exposition (RG-21) (#159)" --body "Closes #159 …"
```

Après merge et CI verte : déplacer #159 dans la colonne « Terminé » du projet GitHub, et poser un rappel pour la **revue à J+14** (décision conserver / ajuster / retirer notée dans l'issue).
