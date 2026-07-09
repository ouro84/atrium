# Toggle de quête instantané + inspecteur qui survit à l'archivage (issues #97, #98) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cocher une quête reflète instantanément l'état (optimistic UI, React 19 `useOptimistic`) au lieu d'attendre le round-trip serveur (#97), et l'inspecteur reste ouvert sur la carte archivée jusqu'à fermeture manuelle au lieu de disparaître pendant/juste après la célébration finale (#98).

**Architecture:** Deux changements complémentaires. (1) `CardInspector.tsx` remplace le pattern `optimisticId` (issue #44) par `useOptimistic` généralisé à tout toggle de quête/sous-étape, déclenche la Server Action immédiatement (plus de `setTimeout` retardant la mutation), et déduit `readOnly` de la complétion optimiste (`questsCompleted === questsTotal`) sans attendre la confirmation serveur. (2) `ExpositionClient.tsx` remplace `selectedId` (dérivé par `.find()` sur `initialCards`, qui ne contient que les cartes `status='HAND'`) par un snapshot local `selectedCard` indépendant des re-renders serveur qui suivent `revalidatePath('/exposition')` — la carte archivée sort de la grille mais l'inspecteur ouvert la garde jusqu'à fermeture manuelle.

**Tech Stack:** Next.js App Router (Client Components), React 19 (`useOptimistic`), Server Actions (`lib/actions.ts`, inchangé), Vitest + Testing Library.

## Global Constraints

- TypeScript strict — pas de `any`.
- Scope volontairement limité au ressenti perçu (#97) : pas d'optimisation des requêtes serveur (`maybeArchiveCard`, `revalidatePath`) — `lib/actions.ts` reste inchangé.
- Le Panthéon (`PantheonClient.tsx`) n'est pas touché — cartes déjà `ARCHIVED`, pas de toggle possible.
- Tests : Vitest + `@testing-library/react`. `fireEvent`+`act` uniquement pour observer un état synchrone avant résolution de promesse ; `userEvent` sinon (convention déjà en place dans `CardInspector.test.tsx`).
- Spec source : `docs/superpowers/specs/2026-07-09-optimistic-quest-toggle-issues-97-98-design.md`.

---

### Task 1: CardInspector — optimistic UI généralisé, mutation immédiate, readOnly étendu, erreurs affichées

**Files:**
- Modify: `components/card/CardInspector.tsx:1-9` (imports)
- Modify: `components/card/CardInspector.tsx:22-55` (constantes, reducer, state dérivé, `readOnly`)
- Modify: `components/card/CardInspector.tsx:74-120` (`handleToggleQuest`/`handleToggleStep`)
- Modify: `components/card/CardInspector.tsx:283-378` (affichage erreur + section Quêtes)
- Test: `components/card/CardInspector.test.tsx`

**Interfaces:**
- Consumes: `toggleQuest(questId, cardId, completed): Promise<{error?: string}>`, `toggleQuestStep(stepId, questId, cardId, completed): Promise<{error?: string}>` (`lib/actions.ts`, inchangés).
- Produces: `readOnly: boolean` (dérivé, utilisé par le JSX existant des checkboxes/tabs — signature inchangée, seule la formule change) ; aucune nouvelle prop exposée au composant parent.

- [ ] **Step 1: Écrire les tests qui échouent (remplacent C-27a/C-27b, ajoutent 3 cas)**

Dans `components/card/CardInspector.test.tsx`, remplacer les tests `C-27a` et `C-27b` (lignes ~195-232) par :

```tsx
  it('C-27a (révisé issues #97/#98) : dernière quête → coche instantanée + mutation immédiate (plus de délai)', async () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Dernière', is_completed: false })];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    const cb = screen.getByRole('checkbox', { name: 'Dernière' });
    await userEvent.click(cb);

    expect(cb).toBeChecked();
    expect(toggleQuest).toHaveBeenCalledWith('q1', 'card-1', true);
  });

  it('C-27b (révisé) : dès la complétion optimiste à 100%, les autres checkboxes passent en lecture seule', async () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Dernière', is_completed: false }),
      quest({ id: 'q2', sequence_order: 2, title: 'Autre', is_completed: true }),
    ];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Dernière' }));

    expect(screen.getByRole('checkbox', { name: 'Autre' })).toBeDisabled();
  });
```

Puis ajouter, dans le même `describe('CardInspector', ...)`, trois nouveaux tests :

```tsx
  it('issue #97 : coche visuelle instantanée avant résolution de la Server Action (optimistic UI)', async () => {
    let resolveToggle: (value: { error?: string }) => void = () => {};
    (toggleQuest as unknown as Mock).mockReturnValue(
      new Promise(resolve => { resolveToggle = resolve; })
    );
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Quête A', is_completed: false }),
      quest({ id: 'q2', sequence_order: 2, title: 'Quête B', is_completed: false }),
    ];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    act(() => { fireEvent.click(screen.getByRole('checkbox', { name: 'Quête A' })); });

    expect(screen.getByRole('checkbox', { name: 'Quête A' })).toBeChecked();

    await act(async () => { resolveToggle({}); });
  });

  it('issue #98 : questsCompleted===questsTotal (optimiste) → readOnly même si card.status reste HAND', async () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Dernière', is_completed: false })];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Dernière' }));

    expect(screen.getByRole('checkbox', { name: 'Dernière' })).toBeDisabled();
  });

  it('issue #97 : échec de toggleQuest → message d’erreur affiché (role=alert)', async () => {
    (toggleQuest as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Quête A', is_completed: false }),
      quest({ id: 'q2', sequence_order: 2, title: 'Quête B', is_completed: false }),
    ];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Quête A' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
  });
```

- [ ] **Step 2: Lancer les tests pour vérifier qu'ils échouent**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: FAIL sur les 5 tests ci-dessus — `C-27a` échoue car `toggleQuest` n'est pas encore appelé sans avancer les timers (le code actuel retarde encore l'appel de 1600ms) ; le test "optimistic UI" échoue si aucune régression n'existe déjà (à vérifier au run — but il n'est pas censé passer avant l'implémentation ci-dessous car `resolveToggle` ne débloque rien tant que l'ancien code utilise `optimisticId`, qui lui fonctionne déjà pour CE cas précis de complétion finale — donc ce test peut déjà passer par coïncidence ; le point de contrôle réel est `C-27a`/`C-27b`, qui échouent nécessairement contre l'implémentation actuelle) ; `issue #98 readOnly` échoue (checkbox pas encore disabled, `readOnly` ne dépend que de `card.status`) ; `issue #97 erreur` échoue (`toggleError` n'existe pas encore, aucun `role=alert`).

- [ ] **Step 3: Remplacer les imports (lignes 1-9)**

```tsx
// components/card/CardInspector.tsx
'use client';

import { useEffect, useOptimistic, useRef, useState, useTransition, type CSSProperties } from 'react';
import { CardBase, TYPE_COLORS, STAGE_LABELS } from '@/components/card/CardBase';
import { getStage, getProgressPercent, isStageUnlocked, isStageReachable } from '@/lib/card-evolution';
import { toggleQuest, toggleQuestStep, regenerateCardImage } from '@/lib/actions';
import type { Card, CardStage, Quest, Material } from '@/types';
import styles from './CardInspector.module.css';
```

- [ ] **Step 4: Remplacer les constantes + state dérivé + `readOnly` (lignes 22-55)**

```tsx
// Durées de célébration (issue #44) — le timer ne fait plus que retirer la
// classe d'animation CSS (issues #97/#98 : la mutation serveur part
// immédiatement, elle n'attend plus la fin de la célébration).
const STAGE_CELEBRATION_MS = 1400;
const COMPLETE_CELEBRATION_MS = 1600;

type QuestOptimisticAction =
  | { type: 'toggleQuest'; questId: string; completed: boolean }
  | { type: 'toggleStep'; stepId: string; questId: string; completed: boolean };

function applyQuestOptimisticAction(state: Quest[], action: QuestOptimisticAction): Quest[] {
  if (action.type === 'toggleQuest') {
    return state.map(q => (q.id === action.questId ? { ...q, is_completed: action.completed } : q));
  }
  return state.map(q => {
    if (q.id !== action.questId) return q;
    const steps = (q.steps ?? []).map(s =>
      s.id === action.stepId ? { ...s, is_completed: action.completed } : s
    );
    return { ...q, steps, is_completed: steps.length > 0 ? steps.every(s => s.is_completed) : q.is_completed };
  });
}

export function CardInspector({ card, quests, materials, onClose }: CardInspectorProps) {
  const [isPending, startTransition] = useTransition();
  const [flipped, setFlipped] = useState(false);
  const [celebration, setCelebration] = useState<'stage' | 'complete' | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [optimisticQuests, applyOptimisticToggle] = useOptimistic(quests, applyQuestOptimisticAction);
  const [imagePending, startImageTransition] = useTransition();
  const [regeneratingStage, setRegeneratingStage] = useState<CardStage | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const questsCompleted = optimisticQuests.filter(q => q.is_completed).length;
  const questsTotal = optimisticQuests.length;
  const stage = getStage(questsCompleted, questsTotal);
  const progress = getProgressPercent(questsCompleted, questsTotal);

  const [viewStage, setViewStage] = useState<CardStage>(stage);
  const [trackedStage, setTrackedStage] = useState<CardStage>(stage);
  if (stage !== trackedStage) {
    setTrackedStage(stage);
    setViewStage(stage);
  }

  // Une carte à 100% de quêtes est toujours archivée (RG-04) : on le déduit
  // localement dès la coche optimiste, sans attendre la confirmation serveur
  // (issue #98 — l'inspecteur reste ouvert, il ne dépend plus d'un refetch).
  const readOnly = card.status === 'ARCHIVED' || (questsTotal > 0 && questsCompleted === questsTotal);
  const visibleStages: CardStage[] = (['base', 'nv1', 'nv2'] as const)
    .filter(s => isStageReachable(s, questsTotal) && (isStageUnlocked(s, questsCompleted) || !readOnly));
```

Ne pas toucher au reste du composant entre cette ligne et `handleToggleQuest` (le bloc `prevStageRef`/`suppressStagePulseRef`/`useEffect` de célébration de stade reste identique).

- [ ] **Step 5: Remplacer `handleToggleQuest`/`handleToggleStep` (lignes 74-120)**

```tsx
  function handleToggleQuest(questId: string, currentState: boolean) {
    const willComplete = !currentState;
    const isFinal = willComplete && questsTotal > 0 && questsCompleted + 1 === questsTotal;
    setToggleError(null);

    if (isFinal) {
      suppressStagePulseRef.current = true;
      setCelebration('complete');
      setTimeout(() => setCelebration(null), COMPLETE_CELEBRATION_MS);
    }

    startTransition(async () => {
      applyOptimisticToggle({ type: 'toggleQuest', questId, completed: willComplete });
      const result = await toggleQuest(questId, card.id, willComplete);
      if (result.error) setToggleError(result.error);
    });
  }

  function handleToggleStep(stepId: string, questId: string, currentState: boolean) {
    const willComplete = !currentState;
    setToggleError(null);

    if (willComplete) {
      const quest = optimisticQuests.find(q => q.id === questId);
      const steps = quest?.steps ?? [];
      const otherStepsCompleted = steps.filter(s => s.id !== stepId).every(s => s.is_completed);
      const willCompleteQuest = otherStepsCompleted && quest?.is_completed !== true;
      const isFinal = willCompleteQuest && questsTotal > 0 && questsCompleted + 1 === questsTotal;

      if (isFinal) {
        suppressStagePulseRef.current = true;
        setCelebration('complete');
        setTimeout(() => setCelebration(null), COMPLETE_CELEBRATION_MS);
      }
    }

    startTransition(async () => {
      applyOptimisticToggle({ type: 'toggleStep', stepId, questId, completed: willComplete });
      const result = await toggleQuestStep(stepId, questId, card.id, willComplete);
      if (result.error) setToggleError(result.error);
    });
  }
```

- [ ] **Step 6: Afficher `toggleError` et utiliser `optimisticQuests` dans la section Quêtes (lignes 283-378)**

Juste avant le commentaire `{/* Quests */}` (ligne 283 d'origine, juste après le bloc `{imageError && (...)}`), insérer :

```tsx
          {toggleError && (
            <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
              {toggleError}
            </p>
          )}

```

Puis, dans la section `<section aria-label="Quêtes">`, remplacer `[...quests]` par `[...optimisticQuests]`, et les deux lignes de calcul de coche :

```tsx
                  const questChecked = quest.is_completed || optimisticId === quest.id;
```
→
```tsx
                  const questChecked = quest.is_completed;
```

et

```tsx
                              const stepChecked = s.is_completed || optimisticId === s.id;
```
→
```tsx
                              const stepChecked = s.is_completed;
```

Le reste de la section (tri, regroupement visuel, JSX des `<li>`/`<label>`/`<input>`) reste identique.

- [ ] **Step 7: Lancer tous les tests de CardInspector pour vérifier qu'ils passent**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: PASS — tous les tests, y compris les 3 nouveaux et les 2 révisés, plus tous les tests existants (tri, sous-étapes, flip, stage switcher, lecture seule archivée) sans régression.

- [ ] **Step 8: Vérifier le typecheck**

Run: `npx tsc --noEmit`
Expected: aucune erreur.

- [ ] **Step 9: Commit**

```bash
git add components/card/CardInspector.tsx components/card/CardInspector.test.tsx
git commit -m "fix: optimistic UI généralisé + mutation immédiate sur toggle de quête (issue #97)"
```

---

### Task 2: ExpositionClient — découpler l'inspecteur de la liste re-fetchée par le serveur

**Files:**
- Modify: `components/card/ExpositionClient.tsx`
- Test: `components/card/ExpositionClient.test.tsx`

**Interfaces:**
- Consumes: `CardInspector` (props inchangées : `card`, `quests`, `materials`, `onClose`).
- Produces: rien de nouveau exposé — `ExpositionClient` garde la même prop `initialCards: CardFull[]`.

- [ ] **Step 1: Écrire le test qui échoue**

Dans `components/card/ExpositionClient.test.tsx`, ajouter `within` à l'import Testing Library existant :

```tsx
import { render, screen, cleanup, within } from '@testing-library/react';
```

Puis ajouter, dans `describe('ExpositionClient', ...)`, après le test `C-32` :

```tsx
  it('issue #98 : la carte sélectionnée reste affichée dans l’inspecteur même si initialCards ne la contient plus (post-archivage)', async () => {
    const card = makeCard('c1', 'Alpha');
    const { rerender } = render(<ExpositionClient initialCards={[card]} />);

    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    expect(screen.getByRole('complementary')).toBeInTheDocument();

    // Simule le revalidatePath('/exposition') qui suit l'archivage : le
    // Server Component refetch ne renvoie plus la carte (status devenu
    // 'ARCHIVED', donc exclue du filtre status='HAND').
    rerender(<ExpositionClient initialCards={[]} />);

    expect(screen.getByRole('complementary')).toBeInTheDocument();
    expect(
      within(screen.getByRole('complementary')).getByRole('heading', { name: 'Alpha' })
    ).toBeInTheDocument();
  });
```

- [ ] **Step 2: Lancer le test pour vérifier qu'il échoue**

Run: `npx vitest run components/card/ExpositionClient.test.tsx -t "issue #98"`
Expected: FAIL — après `rerender(<ExpositionClient initialCards={[]} />)`, `selected` (dérivé par `.find()` sur le nouveau `initialCards` vide) devient `null`, l'inspecteur se démonte, `screen.getByRole('complementary')` lève une erreur "Unable to find role".

- [ ] **Step 3: Découpler le state de sélection**

Dans `components/card/ExpositionClient.tsx`, remplacer :

```tsx
export function ExpositionClient({ initialCards }: { initialCards: CardFull[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = initialCards.find(c => c.id === selectedId) ?? null;
```

par :

```tsx
export function ExpositionClient({ initialCards }: { initialCards: CardFull[] }) {
  const [selectedCard, setSelectedCard] = useState<CardFull | null>(null);
```

Remplacer l'ouverture au clic sur une carte :

```tsx
                  onClick={() => setSelectedId(card.id)}
```

par :

```tsx
                  onClick={() => setSelectedCard(card)}
```

Remplacer le rendu de l'inspecteur :

```tsx
      {selected && (
        <CardInspector
          card={selected}
          quests={selected.quests}
          materials={selected.materials}
          onClose={() => setSelectedId(null)}
        />
      )}
```

par :

```tsx
      {selectedCard && (
        <CardInspector
          card={selectedCard}
          quests={selectedCard.quests}
          materials={selectedCard.materials}
          onClose={() => setSelectedCard(null)}
        />
      )}
```

- [ ] **Step 4: Lancer tous les tests d'ExpositionClient pour vérifier qu'ils passent**

Run: `npx vitest run components/card/ExpositionClient.test.tsx`
Expected: PASS — `C-30` à `C-33` (non régression : empty state, compteur, bouton remiser, ouverture/fermeture) et le nouveau test `issue #98`.

- [ ] **Step 5: Lancer la suite complète (non-régression globale)**

Run: `npx vitest run`
Expected: PASS sur l'ensemble (y compris `PantheonClient.test.tsx`, non touché, et `a11y.test.tsx`).

- [ ] **Step 6: Vérifier le typecheck**

Run: `npx tsc --noEmit`
Expected: aucune erreur.

- [ ] **Step 7: Commit**

```bash
git add components/card/ExpositionClient.tsx components/card/ExpositionClient.test.tsx
git commit -m "fix: l'inspecteur survit à l'archivage au lieu de se fermer prématurément (issue #98)"
```
