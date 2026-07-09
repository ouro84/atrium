# Fix bouton "Retourner" (issue #91) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rendre le libellé "Retourner"/"Revenir" de `CardInspector` réellement cliquable — aujourd'hui seul un clic sur la carte flip, pas sur le libellé sous elle.

**Architecture:** Déplacer les attributs d'interactivité (`role="button"`, `tabIndex`, `aria-pressed`, `aria-label`, `onClick`, `onKeyDown`) du `div.flipCard` vers son conteneur parent (`div.mx-auto...`), qui englobe déjà la fois la scène de flip ET le libellé. Le `div.flipCard` garde uniquement son rôle visuel (transform CSS, `data-flipped`). Pas de nouveau state, pas de nouvel élément — un déplacement d'attributs dans le JSX existant.

**Tech Stack:** Next.js App Router (Client Component), Tailwind v4, Vitest + Testing Library.

## Global Constraints

- TypeScript strict — pas de `any`.
- Pas de nouveau composant/fichier — modification in-place de `CardInspector.tsx`.
- Tests : Vitest + `@testing-library/react`, `userEvent` (pas `fireEvent` sauf fake timers ailleurs dans ce fichier — non concerné ici).
- Spec source : `docs/superpowers/specs/2026-07-09-flip-button-label-issue-91-design.md`.

---

### Task 1: Étendre la zone cliquable du flip au libellé "Retourner"

**Files:**
- Modify: `components/card/CardInspector.tsx:171-225`
- Test: `components/card/CardInspector.test.tsx`

**Interfaces:**
- Consumes: rien de nouveau — `flipped` (state existant), `handleFlipKeyDown` (fonction existante, inchangée), `flipStyle` (const existante).
- Produces: rien de nouveau exposé à l'extérieur du composant — changement purement interne au JSX.

- [ ] **Step 1: Écrire le test qui échoue**

Ajouter dans `components/card/CardInspector.test.tsx`, juste après le test `C-25c` (touche Entrée) :

```tsx
  it('#91 : clic sur le libellé "Retourner" (pas la carte) bascule aussi aria-pressed', async () => {
    render(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    const flipBtn = screen.getByRole('button', { name: 'Retourner la carte' });
    expect(flipBtn).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(screen.getByText('Retourner'));

    expect(flipBtn).toHaveAttribute('aria-pressed', 'true');
  });
```

- [ ] **Step 2: Lancer le test pour vérifier qu'il échoue**

Run: `npx vitest run components/card/CardInspector.test.tsx -t "#91"`
Expected: FAIL — `aria-pressed` reste `"false"` après le clic (le libellé n'est pas dans le sous-arbre du `role="button"` actuel).

- [ ] **Step 3: Déplacer l'interactivité vers le conteneur parent**

Remplacer le bloc `components/card/CardInspector.tsx:171-225` (le `<div className="mx-auto flex w-[200px] flex-col items-center gap-2">` jusqu'à sa fermeture) par :

```tsx
          <div
            className="mx-auto flex w-[200px] cursor-pointer flex-col items-center gap-2"
            role="button"
            tabIndex={0}
            aria-pressed={flipped}
            aria-label="Retourner la carte"
            onClick={() => setFlipped(f => !f)}
            onKeyDown={handleFlipKeyDown}
          >
            <div
              className={[
                styles.flipScene,
                celebration === 'stage' ? styles.celebrateStage : '',
                celebration === 'complete' ? styles.celebrateComplete : '',
              ].filter(Boolean).join(' ')}
            >
              <div className={styles.flipCard} data-flipped={flipped} style={flipStyle}>
                <div className={styles.face}>
                  <CardBase
                    card={card}
                    questsCompleted={questsCompleted}
                    questsTotal={questsTotal}
                    stage={viewStage}
                  />
                </div>
                <div className={`${styles.face} ${styles.back}`} aria-hidden={!flipped}>
                  <p className={styles.backLore}>{card.lore_base}</p>
                  <p className={[styles.backLore, !isStageUnlocked('nv1', questsCompleted) ? styles.backLoreLocked : ''].filter(Boolean).join(' ')}>
                    {isStageUnlocked('nv1', questsCompleted) ? (card.lore_nv1 ?? card.lore_base) : 'Verrouillé — atteins le niveau 1.'}
                  </p>
                  <p className={[styles.backLore, !isStageUnlocked('nv2', questsCompleted) ? styles.backLoreLocked : ''].filter(Boolean).join(' ')}>
                    {isStageUnlocked('nv2', questsCompleted) ? (card.lore_nv2 ?? card.lore_nv1 ?? card.lore_base) : 'Verrouillé — atteins le niveau 2.'}
                  </p>
                </div>
              </div>
            </div>
            <span
              aria-hidden="true"
              className="flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-widest text-muted"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path d="M21 3v5h-5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {flipped ? 'Revenir' : 'Retourner'}
            </span>
          </div>
```

Note : `role`, `tabIndex`, `aria-pressed`, `aria-label`, `onClick`, `onKeyDown` ne sont plus sur `div.flipCard` (qui garde seulement `className`, `data-flipped`, `style`) — ils sont maintenant sur le `div` parent qui englobe la scène de flip ET le libellé.

- [ ] **Step 4: Lancer tous les tests de CardInspector pour vérifier qu'ils passent**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: PASS — tous les tests, y compris `#91`, `C-25a`, `C-25b`, `C-25c` (non régression : le rôle/nom accessible existe toujours, juste porté par un autre élément DOM).

- [ ] **Step 5: Commit**

```bash
git add components/card/CardInspector.tsx components/card/CardInspector.test.tsx
git commit -m "fix: étend la zone cliquable du flip au libellé Retourner (issue #91)"
```
