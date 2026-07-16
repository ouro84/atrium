# Confirmation de suppression + suppression depuis le Panthéon Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rendre la suppression de carte impossible à déclencher par un simple misclic (confirmation obligatoire) et l'autoriser depuis le Panthéon, pas seulement la Réserve — RG-06 assoupli en conséquence.

**Architecture:** Un composant modal générique `ConfirmDialog` (`components/ui/`) est créé puis câblé à deux endroits : le bouton Supprimer existant de `ReserveClient` (grille) et un nouveau bouton Supprimer dans `CardInspector` (visible uniquement pour une carte `ARCHIVED`, seul contexte où `CardInspector` est ouvert en lecture seule sur une carte du Panthéon). La Server Action `deleteCardAction` déménage de `lib/reserve-actions.ts` vers un fichier neutre `lib/card-actions.ts` (elle n'est plus spécifique à la Réserve) et retourne désormais `{ error?: string }` au lieu de `void`, pour que les deux appelants puissent afficher l'erreur au lieu de la logguer silencieusement. `lib/actions.ts` (`deleteCard`) autorise `DECK` et `ARCHIVED` (`.in('status', [...])` au lieu de `.eq('status', 'DECK')`).

**Tech Stack:** React 19 (Server Actions, `useTransition`), TypeScript strict, Vitest + Testing Library, Playwright.

## Global Constraints

- TypeScript strict — aucun `any` introduit.
- RG-06 dans `SPECS_FONCTIONNELLES.md` mis à jour dans le même commit que `lib/actions.ts` (règle du `CLAUDE.md` racine).
- Une carte `HAND` (Exposition) ne doit jamais devenir supprimable — RG-02 reste inchangée (remiser ou compléter, pas supprimer).
- Aucune régression sur `exposeCardAction` (`lib/reserve-actions.ts`) — reste inchangé, non concerné par ce plan.
- Pas de mécanisme d'annulation/undo après suppression confirmée — suppression toujours définitive.

---

### Task 1: RG-06 assoupli — `deleteCard` accepte `DECK` et `ARCHIVED`

**Files:**
- Modify: `lib/actions.ts:224-246` (`deleteCard`)
- Modify: `lib/actions.test.ts:353-399` (describe `deleteCard — RG-06`)
- Modify: `SPECS_FONCTIONNELLES.md:67` (RG-06)

**Interfaces:**
- Produit : `deleteCard(cardId: string): Promise<{ error?: string }>` — signature inchangée, seul le filtre de statut et le message d'erreur changent. Consommé par `lib/card-actions.ts` (Task 2).

- [ ] **Step 1: Modifier les tests existants (doivent échouer avant l'implémentation)**

Remplacer dans `lib/actions.test.ts` (lignes 353-399) :

```ts
describe('deleteCard — RG-06 (suppression DECK uniquement)', () => {
  it('I-11 : carte DECK supprimée (count>0) → succès, revalide /reserve', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ error: null, count: 1 }],
    });
    useSupabase(client);

    const res = await deleteCard('card-1');

    expect(res).toEqual({});
    expect(client._builder.delete).toHaveBeenCalledWith({ count: 'exact' });
    expect(client._builder.eq).toHaveBeenCalledWith('status', 'DECK');
    expect(revalidatePath).toHaveBeenCalledWith('/reserve');
  });

  it('I-12a : carte non DECK / inexistante (count=0) → message non supprimable', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null, count: 0 }] });
    useSupabase(client);

    const res = await deleteCard('card-1');

    expect(res.error).toBe('Carte introuvable ou non supprimable depuis la Réserve.');
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('I-12b : count null → message non supprimable', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null, count: null }] });
    useSupabase(client);
    expect((await deleteCard('card-1')).error).toBe(
      'Carte introuvable ou non supprimable depuis la Réserve.'
    );
  });

  it('I-12c : erreur DB → « Erreur base de données »', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: { message: 'x' }, count: null }] });
    useSupabase(client);
    expect((await deleteCard('card-1')).error).toBe('Erreur base de données');
  });

  it('I-13d : sans session → « Non authentifié »', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);
    expect(await deleteCard('card-1')).toEqual({ error: 'Non authentifié' });
    expect(client.from).not.toHaveBeenCalled();
  });
});
```

par :

```ts
describe('deleteCard — RG-06 (suppression depuis Réserve ou Panthéon)', () => {
  it('I-11 : carte DECK supprimée (count>0) → succès, revalide /reserve et /pantheon', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ error: null, count: 1 }],
    });
    useSupabase(client);

    const res = await deleteCard('card-1');

    expect(res).toEqual({});
    expect(client._builder.delete).toHaveBeenCalledWith({ count: 'exact' });
    expect(client._builder.in).toHaveBeenCalledWith('status', ['DECK', 'ARCHIVED']);
    expect(revalidatePath).toHaveBeenCalledWith('/reserve');
    expect(revalidatePath).toHaveBeenCalledWith('/pantheon');
  });

  it('I-11b : carte ARCHIVED supprimée (count>0) → succès (nouveau, Panthéon)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ error: null, count: 1 }],
    });
    useSupabase(client);

    const res = await deleteCard('card-2');

    expect(res).toEqual({});
    expect(client._builder.in).toHaveBeenCalledWith('status', ['DECK', 'ARCHIVED']);
  });

  it('I-12a : carte HAND / inexistante (count=0) → message non supprimable', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null, count: 0 }] });
    useSupabase(client);

    const res = await deleteCard('card-1');

    expect(res.error).toBe('Carte introuvable ou non supprimable.');
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('I-12b : count null → message non supprimable', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null, count: null }] });
    useSupabase(client);
    expect((await deleteCard('card-1')).error).toBe('Carte introuvable ou non supprimable.');
  });

  it('I-12c : erreur DB → « Erreur base de données »', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: { message: 'x' }, count: null }] });
    useSupabase(client);
    expect((await deleteCard('card-1')).error).toBe('Erreur base de données');
  });

  it('I-13d : sans session → « Non authentifié »', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);
    expect(await deleteCard('card-1')).toEqual({ error: 'Non authentifié' });
    expect(client.from).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Lancer les tests, vérifier l'échec attendu**

Run: `npx vitest run lib/actions.test.ts -t "deleteCard"`
Expected: FAIL — `client._builder.in` n'est jamais appelé (le code utilise encore `.eq('status', 'DECK')`), et les messages d'erreur attendus (`'Carte introuvable ou non supprimable.'`) ne correspondent plus au message actuel.

- [ ] **Step 3: Implémenter — `lib/actions.ts`**

Remplacer (lignes 224-246) :

```ts
export async function deleteCard(cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error, count } = await supabase
    .from('cards')
    .delete({ count: 'exact' })
    .eq('id', cardId)
    .eq('status', 'DECK'); // RG-06 : suppression DECK uniquement

  if (error) {
    console.error('[deleteCard]', error);
    return { error: 'Erreur base de données' };
  }
  if (count === null || count === 0) {
    return { error: 'Carte introuvable ou non supprimable depuis la Réserve.' };
  }

  revalidatePath('/reserve');
  return {};
}
```

par :

```ts
export async function deleteCard(cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error, count } = await supabase
    .from('cards')
    .delete({ count: 'exact' })
    .eq('id', cardId)
    .in('status', ['DECK', 'ARCHIVED']); // RG-06 : suppression Réserve + Panthéon, jamais en Exposition

  if (error) {
    console.error('[deleteCard]', error);
    return { error: 'Erreur base de données' };
  }
  if (count === null || count === 0) {
    return { error: 'Carte introuvable ou non supprimable.' };
  }

  revalidatePath('/reserve');
  revalidatePath('/pantheon');
  return {};
}
```

- [ ] **Step 4: Lancer les tests, vérifier le succès**

Run: `npx vitest run lib/actions.test.ts -t "deleteCard"`
Expected: PASS (6 tests).

- [ ] **Step 5: Mettre à jour `SPECS_FONCTIONNELLES.md:67`**

Remplacer :

```
* **RG-06 — Suppression :** Une carte ne peut être supprimée définitivement **que depuis la Réserve** (`DECK`). Une carte en `HAND` ou en `ARCHIVED` ne peut pas être supprimée. Cette contrainte protège contre le misclic sur un projet actif et rend le Panthéon immuable.
```

par :

```
* **RG-06 — Suppression :** Une carte ne peut être supprimée définitivement **que depuis la Réserve** (`DECK`) **ou le Panthéon** (`ARCHIVED`). Une carte en `HAND` (Exposition, projet actif) ne peut jamais être supprimée — RG-02 impose de la remiser ou de la compléter, pas de la supprimer. Une confirmation explicite est requise avant toute suppression (action définitive, sans corbeille).
```

- [ ] **Step 6: Commit**

```bash
git add lib/actions.ts lib/actions.test.ts SPECS_FONCTIONNELLES.md
git commit -m "$(cat <<'EOF'
feat: assouplit RG-06, la suppression est possible depuis le Panthéon

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: Déplacer `deleteCardAction` vers `lib/card-actions.ts` (plus spécifique à la Réserve)

**Files:**
- Create: `lib/card-actions.ts`
- Modify: `lib/reserve-actions.ts` (retirer `deleteCardAction`)
- Modify: `components/card/ReserveClient.tsx` (import)
- Modify: `components/card/ReserveClient.test.tsx` (mock)

**Interfaces:**
- Produit : `deleteCardAction(cardId: string): Promise<{ error?: string }>` (nouveau retour — avant `void` — pour que Task 4/5 puissent afficher l'erreur). Consommé par Task 4 (`ReserveClient`) et Task 5 (`CardInspector`).

- [ ] **Step 1: Créer `lib/card-actions.ts`**

```ts
// lib/card-actions.ts
'use server';

import { deleteCard } from '@/lib/actions';

export async function deleteCardAction(cardId: string): Promise<{ error?: string }> {
  const result = await deleteCard(cardId);
  if (result.error) console.error('[deleteCardAction]', result.error);
  return result;
}
```

- [ ] **Step 2: Retirer `deleteCardAction` de `lib/reserve-actions.ts`**

Remplacer tout le fichier `lib/reserve-actions.ts` par :

```ts
// lib/reserve-actions.ts
'use server';

import { pickCard } from '@/lib/actions';

export async function exposeCardAction(cardId: string): Promise<void> {
  const result = await pickCard(cardId);
  if (result.error) console.error('[exposeCardAction]', result.error);
}
```

- [ ] **Step 3: Mettre à jour l'import dans `components/card/ReserveClient.tsx`**

Remplacer :

```ts
import { exposeCardAction, deleteCardAction } from '@/lib/reserve-actions';
```

par :

```ts
import { exposeCardAction } from '@/lib/reserve-actions';
import { deleteCardAction } from '@/lib/card-actions';
```

- [ ] **Step 4: Mettre à jour le mock dans `components/card/ReserveClient.test.tsx`**

Remplacer :

```ts
vi.mock('@/lib/reserve-actions', () => ({ exposeCardAction: vi.fn(), deleteCardAction: vi.fn() }));
```

par :

```ts
vi.mock('@/lib/reserve-actions', () => ({ exposeCardAction: vi.fn() }));
vi.mock('@/lib/card-actions', () => ({ deleteCardAction: vi.fn() }));
```

- [ ] **Step 5: Lancer les tests, vérifier le succès (pas de nouveau comportement à ce stade, juste le déplacement)**

Run: `npx vitest run lib/reserve-actions.test.ts components/card/ReserveClient.test.tsx 2>/dev/null; npx vitest run components/card/ReserveClient.test.tsx`
Expected: PASS — `lib/reserve-actions.ts` n'a pas de fichier de test dédié (wrapper trivial, non testé isolément, comme avant) ; `ReserveClient.test.tsx` passe toujours (le mock retourne toujours `undefined` par défaut sur `deleteCardAction`, compatible avec l'ancien `handleDelete` qui ne lit pas encore le retour — ce sera changé Task 4).

- [ ] **Step 6: Commit**

```bash
git add lib/card-actions.ts lib/reserve-actions.ts components/card/ReserveClient.tsx components/card/ReserveClient.test.tsx
git commit -m "$(cat <<'EOF'
refactor: déplace deleteCardAction vers lib/card-actions.ts (plus Réserve-only)

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: Composant `ConfirmDialog` générique

**Files:**
- Modify: `app/globals.css:43-49` (échelle z-index)
- Create: `components/ui/ConfirmDialog.tsx`
- Create: `components/ui/ConfirmDialog.test.tsx`

**Interfaces:**
- Produit : `ConfirmDialog({ open, title, description, confirmLabel, onConfirm, onCancel }: { open: boolean; title: string; description: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void }): JSX.Element | null`. Consommé par Task 4 (`ReserveClient`) et Task 5 (`CardInspector`).

- [ ] **Step 1: Ajouter les tokens z-index dédiés dans `app/globals.css`**

Remplacer (lignes 43-49) :

```css
  /* ── Z-index scale ──────────────────────────────────── */
  --z-dropdown: 10;
  --z-sticky: 20;
  --z-modal-backdrop: 30;
  --z-modal: 40;
  --z-toast: 50;
  --z-tooltip: 60;
```

par :

```css
  /* ── Z-index scale ──────────────────────────────────── */
  --z-dropdown: 10;
  --z-sticky: 20;
  --z-modal-backdrop: 30;
  --z-modal: 40;
  --z-toast: 50;
  --z-tooltip: 60;
  /* ConfirmDialog doit passer au-dessus de CardInspector (z-modal=40, drawer
     hardcodé en z-[40]) quand il est ouvert depuis son intérieur (Panthéon). */
  --z-confirm-backdrop: 70;
  --z-confirm: 80;
```

- [ ] **Step 2: Écrire le composant `components/ui/ConfirmDialog.tsx`**

```tsx
// components/ui/ConfirmDialog.tsx
'use client';

import { useEffect, useRef } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, description, confirmLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelButtonRef.current?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onCancel();
        return;
      }
      if (e.key !== 'Tab') return;
      const first = cancelButtonRef.current;
      const last = confirmButtonRef.current;
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-[var(--z-confirm-backdrop)] bg-ink/40 backdrop-blur-sm"
        onClick={onCancel}
        aria-hidden="true"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
        className="fixed left-1/2 top-1/2 z-[var(--z-confirm)] w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-md border border-surface-raised bg-surface p-6 shadow-xl"
      >
        <h2 id="confirm-dialog-title" className="font-display text-sm font-semibold text-ink">
          {title}
        </h2>
        <p id="confirm-dialog-description" className="mt-2 text-sm text-muted">
          {description}
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onCancel}
            className="flex min-h-11 items-center justify-center rounded-md border border-surface-raised px-4 text-xs font-medium text-ink transition-colors hover:bg-surface-raised"
          >
            Annuler
          </button>
          <button
            ref={confirmButtonRef}
            type="button"
            onClick={onConfirm}
            className="flex min-h-11 items-center justify-center rounded-md bg-danger px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </>
  );
}
```

- [ ] **Step 3: Écrire les tests `components/ui/ConfirmDialog.test.tsx`**

```tsx
// @vitest-environment jsdom
// components/ui/ConfirmDialog.test.tsx
// Modale de confirmation générique : ouverture conditionnelle, focus initial
// sur "Annuler" (action destructive — pas de confirmation par défaut au
// clavier), Escape, clic sur le fond.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { ConfirmDialog } from './ConfirmDialog';

afterEach(() => cleanup());

describe('ConfirmDialog', () => {
  it('open=false → rien de rendu', () => {
    render(
      <ConfirmDialog
        open={false}
        title="Supprimer ?"
        description="Action définitive."
        confirmLabel="Supprimer"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('open=true → dialog affiché, focus initial sur "Annuler"', () => {
    render(
      <ConfirmDialog
        open={true}
        title="Supprimer ?"
        description="Action définitive."
        confirmLabel="Supprimer"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus();
  });

  it('clic sur "Annuler" → onCancel appelé, pas onConfirm', async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog open title="T" description="D" confirmLabel="Supprimer" onConfirm={onConfirm} onCancel={onCancel} />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('clic sur le bouton de confirmation → onConfirm appelé', async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog open title="T" description="D" confirmLabel="Supprimer définitivement" onConfirm={onConfirm} onCancel={vi.fn()} />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('Escape → onCancel appelé', () => {
    const onCancel = vi.fn();
    render(
      <ConfirmDialog open title="T" description="D" confirmLabel="Supprimer" onConfirm={vi.fn()} onCancel={onCancel} />
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('clic sur le fond (backdrop) → onCancel appelé', async () => {
    const onCancel = vi.fn();
    const { container } = render(
      <ConfirmDialog open title="T" description="D" confirmLabel="Supprimer" onConfirm={vi.fn()} onCancel={onCancel} />
    );
    const backdrop = container.querySelector('[aria-hidden="true"]') as HTMLElement;
    await userEvent.click(backdrop);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 4: Lancer les tests, vérifier le succès**

Run: `npx vitest run components/ui/ConfirmDialog.test.tsx`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add app/globals.css components/ui/ConfirmDialog.tsx components/ui/ConfirmDialog.test.tsx
git commit -m "$(cat <<'EOF'
feat: ajoute ConfirmDialog, modale de confirmation générique réutilisable

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: Câbler `ConfirmDialog` dans `ReserveClient` (bouton Supprimer existant)

**Files:**
- Modify: `components/card/ReserveClient.tsx`
- Modify: `components/card/ReserveClient.test.tsx`

**Interfaces:**
- Consomme : `ConfirmDialog` (Task 3), `deleteCardAction` (Task 2, retourne désormais `{ error?: string }`).

- [ ] **Step 1: Écrire les tests (doivent échouer avant l'implémentation)**

Ajouter dans `components/card/ReserveClient.test.tsx`, à la fin du `describe('ReserveClient', ...)` (avant l'accolade fermante) :

```ts
  it('clic sur Supprimer ouvre une confirmation, n\'appelle pas deleteCardAction avant confirmation', async () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Alpha' }));

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(deleteCardAction).not.toHaveBeenCalled();
  });

  it('confirmer la suppression appelle deleteCardAction', async () => {
    (deleteCardAction as ReturnType<typeof vi.fn>).mockResolvedValue({});
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Alpha' }));
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));

    expect(deleteCardAction).toHaveBeenCalledWith('c1');
  });

  it('annuler la confirmation ne supprime rien', async () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Alpha' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(deleteCardAction).not.toHaveBeenCalled();
  });

  it('échec de suppression → toast d\'erreur affiché', async () => {
    (deleteCardAction as ReturnType<typeof vi.fn>).mockResolvedValue({ error: 'Erreur base de données' });
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Alpha' }));
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Erreur base de données');
  });
```

Ajouter aussi l'import en haut du fichier :

```ts
import { deleteCardAction } from '@/lib/card-actions';
```

- [ ] **Step 2: Lancer les tests, vérifier l'échec**

Run: `npx vitest run components/card/ReserveClient.test.tsx`
Expected: FAIL — le clic sur "Supprimer Alpha" appelle encore directement `deleteCardAction` (pas de dialog), donc `getByRole('alertdialog')` échoue et `deleteCardAction` est appelé avant toute confirmation.

- [ ] **Step 3: Implémenter — `components/card/ReserveClient.tsx`**

Ajouter l'import (après les imports existants) :

```tsx
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
```

Remplacer :

```tsx
function handleDelete(cardId: string) {
    startTransition(async () => {
      await deleteCardAction(cardId);
    });
  }
```

par :

```tsx
  const [confirmingCard, setConfirmingCard] = useState<CardWithProgress | null>(null);

  function handleConfirmDelete() {
    if (!confirmingCard) return;
    const card = confirmingCard;
    setConfirmingCard(null);
    startTransition(async () => {
      const result = await deleteCardAction(card.id);
      if (result.error) showToast(result.error);
    });
  }
```

(retirer l'ancienne fonction `handleDelete`, remplacée par `setConfirmingCard(card)` directement au clic — voir step suivant.)

Dans `renderCard`, remplacer :

```tsx
          <button
            type="button"
            onClick={() => handleDelete(card.id)}
            aria-label={`Supprimer ${card.name_base}`}
            className="flex min-h-11 w-full items-center justify-center rounded-md border border-surface-raised px-3 text-xs text-muted transition-colors hover:border-danger-dim hover:text-danger"
          >
            Supprimer
          </button>
```

par :

```tsx
          <button
            type="button"
            onClick={() => setConfirmingCard(card)}
            aria-label={`Supprimer ${card.name_base}`}
            className="flex min-h-11 w-full items-center justify-center rounded-md border border-surface-raised px-3 text-xs text-muted transition-colors hover:border-danger-dim hover:text-danger"
          >
            Supprimer
          </button>
```

Enfin, envelopper le `return` principal (celui de la grille non-vide, pas celui de l'état vide) dans un fragment et ajouter le dialog. Remplacer :

```tsx
  return (
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
```

par :

```tsx
  return (
    <>
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
```

et remplacer la fermeture finale (dernière ligne du fichier avant l'accolade de fonction) :

```tsx
    </div>
  );
}
```

par :

```tsx
    </div>
    {confirmingCard && (
      <ConfirmDialog
        open
        title={`Supprimer ${confirmingCard.name_base} ?`}
        description="Cette action est définitive. La carte et sa progression seront perdues."
        confirmLabel="Supprimer définitivement"
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmingCard(null)}
      />
    )}
    </>
  );
}
```

- [ ] **Step 4: Lancer les tests, vérifier le succès**

Run: `npx vitest run components/card/ReserveClient.test.tsx`
Expected: PASS (tous les tests, y compris les 4 nouveaux et les tests existants inchangés).

- [ ] **Step 5: Commit**

```bash
git add components/card/ReserveClient.tsx components/card/ReserveClient.test.tsx
git commit -m "$(cat <<'EOF'
feat: confirmation obligatoire avant suppression en Réserve

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 5: Bouton Supprimer dans `CardInspector` (Panthéon uniquement)

**Files:**
- Modify: `components/card/CardInspector.tsx`
- Modify: `components/card/CardInspector.test.tsx`

**Interfaces:**
- Consomme : `ConfirmDialog` (Task 3), `deleteCardAction` (Task 2).
- Ne modifie pas `onClose` — la fermeture de l'inspecteur après suppression réussie se produit naturellement : `PantheonClient.selected` est dérivé de `initialCards` à chaque rendu (pattern déjà en place, issues #84/#110), donc une fois `revalidatePath('/pantheon')` appliqué et la carte absente de la liste, `selected` devient `null` et l'inspecteur se ferme sans code supplémentaire.

- [ ] **Step 1: Écrire les tests (doivent échouer avant l'implémentation)**

Ajouter dans `components/card/CardInspector.test.tsx`, en haut du fichier, le mock et l'import :

```ts
vi.mock('@/lib/card-actions', () => ({ deleteCardAction: vi.fn() }));
```

(à ajouter à côté du `vi.mock('@/lib/actions', ...)` existant, pas à l'intérieur)

```ts
import { deleteCardAction } from '@/lib/card-actions';
```

Dans le `beforeEach` existant, ajouter :

```ts
  (deleteCardAction as unknown as Mock).mockResolvedValue({});
```

Ajouter un nouveau describe, à la fin du fichier :

```tsx
describe('CardInspector — suppression (RG-06 assoupli, Panthéon)', () => {
  it('carte HAND → pas de bouton Supprimer', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument();
  });

  it('carte ARCHIVED → bouton Supprimer ouvre une confirmation, appelle deleteCardAction après confirmation', async () => {
    const archived: Card = { ...CARD, status: 'ARCHIVED' };
    renderWithToast(<CardInspector card={archived} quests={[]} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(deleteCardAction).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));
    expect(deleteCardAction).toHaveBeenCalledWith('card-1');
  });

  it('annuler la confirmation ne supprime rien', async () => {
    const archived: Card = { ...CARD, status: 'ARCHIVED' };
    renderWithToast(<CardInspector card={archived} quests={[]} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(deleteCardAction).not.toHaveBeenCalled();
  });

  it('échec de suppression → message d\'erreur affiché', async () => {
    (deleteCardAction as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    const archived: Card = { ...CARD, status: 'ARCHIVED' };
    renderWithToast(<CardInspector card={archived} quests={[]} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
  });
});
```

- [ ] **Step 2: Lancer les tests, vérifier l'échec**

Run: `npx vitest run components/card/CardInspector.test.tsx -t "suppression"`
Expected: FAIL — aucun bouton "Supprimer" n'existe encore dans `CardInspector`.

- [ ] **Step 3: Implémenter — `components/card/CardInspector.tsx`**

Ajouter les imports (après les imports existants) :

```tsx
import { deleteCardAction } from '@/lib/card-actions';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
```

Ajouter les states, juste après la déclaration de `regenerateError` :

```tsx
  const [deletePending, startDeleteTransition] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  function handleDelete() {
    setDeleteError(null);
    setConfirmingDelete(false);
    startDeleteTransition(async () => {
      const result = await deleteCardAction(card.id);
      if (result.error) {
        setDeleteError(result.error);
        return;
      }
      showToast('Carte supprimée');
    });
  }
```

Ajouter le bouton et le message d'erreur juste après le bloc `{regenerateError && (...)}`, avant `{toggleError && (...)}` :

```tsx
          {card.status === 'ARCHIVED' && (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              disabled={deletePending}
              className="flex min-h-11 items-center justify-center rounded-md border border-surface-raised px-3 text-xs text-muted transition-colors hover:border-danger-dim hover:text-danger disabled:opacity-50"
            >
              {deletePending ? 'Suppression en cours…' : 'Supprimer'}
            </button>
          )}
          {deleteError && (
            <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
              {deleteError}
            </p>
          )}
```

Ajouter le dialog juste avant la fermeture du fragment racine, après `</aside>` :

```tsx
      </aside>

      {confirmingDelete && (
        <ConfirmDialog
          open
          title={`Supprimer ${card.name_base} ?`}
          description="Cette action est définitive. La carte et sa progression seront perdues."
          confirmLabel="Supprimer définitivement"
          onConfirm={handleDelete}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
    </>
  );
}
```

(remplace la fermeture actuelle `</aside>\n    </>\n  );\n}`)

- [ ] **Step 4: Lancer les tests, vérifier le succès**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: PASS (tous les tests du fichier, existants + nouveaux).

- [ ] **Step 5: Commit**

```bash
git add components/card/CardInspector.tsx components/card/CardInspector.test.tsx
git commit -m "$(cat <<'EOF'
feat: bouton Supprimer dans l'inspecteur pour les cartes du Panthéon

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 6: Test e2e — suppression depuis le Panthéon

**Files:**
- Modify: `e2e/card-lifecycle.spec.ts`

**Interfaces:**
- Consomme : `seedArchivedCard(userId, { name, questsTotal, questsCompleted }): Promise<string>` (déjà exporté par `e2e/helpers/admin.ts`, utilisé par `e2e/pantheon-stages.spec.ts`).

- [ ] **Step 1: Ajouter l'import et le test**

Remplacer la ligne d'en-tête et l'import (lignes 1-6) :

```ts
// e2e/card-lifecycle.spec.ts
// Parcours de cycle de vie non couverts par core-loop :
// RG-01 Exposition pleine (E-06), RG-03 gel de la Réserve (E-08), RG-06 suppression (E-09),
// remisage/reprise HAND↔DECK (E-07). Session = compte A (storageState).
import { test, expect } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
```

par :

```ts
// e2e/card-lifecycle.spec.ts
// Parcours de cycle de vie non couverts par core-loop :
// RG-01 Exposition pleine (E-06), RG-03 gel de la Réserve (E-08), RG-06 suppression (E-09, E-09c),
// remisage/reprise HAND↔DECK (E-07). Session = compte A (storageState).
import { test, expect } from '@playwright/test';
import { seedCard, seedArchivedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
```

Ajouter, à la fin du fichier (après le test `E-07`) :

```ts

test('E-09c — Suppression (RG-06) : possible depuis le Panthéon, après confirmation', async ({ page }) => {
  await seedArchivedCard(userId, { name: 'Souvenir de test', questsTotal: 3, questsCompleted: 3 });

  await page.goto('/pantheon');
  await page.getByText('Souvenir de test').click();

  const inspector = page.getByRole('complementary');
  await inspector.getByRole('button', { name: 'Supprimer' }).click();

  // Confirmation requise : la carte est toujours là tant que non confirmé.
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByText('Souvenir de test')).toBeVisible();

  await inspector.getByRole('button', { name: 'Supprimer' }).click();
  await page.getByRole('button', { name: 'Supprimer définitivement' }).click();

  await expect(page.getByText('Souvenir de test')).toHaveCount(0);
});
```

- [ ] **Step 2: Lancer le test e2e**

Run: `npx playwright test e2e/card-lifecycle.spec.ts -g "E-09c"`
Expected: PASS. (Nécessite un serveur de dev lancé et les credentials e2e configurés — cf. `.env.local`/GitHub Secrets ; ne pas bloquer sur ce test si l'environnement e2e local n'est pas configuré, il tournera en CI.)

- [ ] **Step 3: Commit**

```bash
git add e2e/card-lifecycle.spec.ts
git commit -m "$(cat <<'EOF'
test: e2e suppression depuis le Panthéon avec confirmation (E-09c)

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

## Notes pour l'exécutant

- Tâches 1 → 2 → (3 en parallèle possible avec 1/2, aucune dépendance) → 4 et 5 dépendent de 2 et 3 → 6 dépend de 4 et 5 en place.
- `ReferentielsClient.tsx` (suppression de catégorie) a le même défaut d'absence de confirmation — volontairement hors périmètre, `ConfirmDialog` est conçu générique pour pouvoir l'y brancher plus tard sans modification.
