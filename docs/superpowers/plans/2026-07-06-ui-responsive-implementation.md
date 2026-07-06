# UI Responsive Desktop + Mobile (issue #22) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rendre l'app fluide sur grand écran (remplit l'espace jusqu'à ~1800px, colonnes multiples) et navigable sur mobile (nav en hamburger/drawer sous 768px), sans jamais dépasser 320px pour une carte ni introduire de scroll horizontal.

**Architecture:** Container fluide + token `@theme` (Tailwind v4, CSS-first, pas de `tailwind.config`), grilles étendues avec des paliers de breakpoints supplémentaires (`xl`, `2xl`) plutôt qu'un `grid-template-columns: repeat(auto-fill, …)` calculé — plus prévisible pour satisfaire exactement les seuils testés (2 colonnes <768px, ≥4 colonnes ≥1920px) sans effet de bord sur la taille des cartes. `AppNav` passe en Client Component avec état local pour le drawer mobile.

**Tech Stack:** Next.js App Router, TypeScript strict, Tailwind CSS v4, Vitest + Testing Library, Playwright (multi-viewport).

## Global Constraints

- Cap carte conservé : `components/card/CardBase.module.css` (`.card { max-width: 320px }`, `.skeleton` idem) — **ne pas toucher**, RG visuelle déjà correcte pour "cartes nettes à ≤320px" quelle que soit la largeur de la colonne (le composant s'auto-limite).
- Tailwind v4 CSS-first : tout nouveau token va dans `@theme` (`app/globals.css`), **jamais** de `tailwind.config.js/ts`.
- Toute classe de breakpoint/container ajoutée doit être vérifiée contre la doc Tailwind v4 (les exemples en ligne sont majoritairement v3 — piège documenté dans CLAUDE.md).
- `CardInspector` (drawer plein écran mobile) : déjà conforme, **hors périmètre**, ne pas y toucher.
- État vide/loading/error existants sur `/hand`, `/deck`, `/pantheon` : ne pas régresser (RG "Trois états UI minimum" de CLAUDE.md).
- Tests de comportement de drawer/hamburger : asserter sur `aria-expanded`, jamais sur une visibilité CSS (cohérent avec le piège flip recto/verso de `CardInspector` documenté dans CLAUDE.md — jsdom n'évalue pas les media queries).
- ⚠️ Ce plan cible les noms de fichiers/routes **actuels** (`app/hand`, `app/deck`, `app/lab`, `HandClient.tsx`). Si le renommage vocabulaire de l'issue #34 est exécuté **avant** ce plan, les chemins et libellés ci-dessous doivent être adaptés (`app/exposition`, `app/reserve`, `ExpositionClient.tsx`, libellés "Exposition"/"Réserve") avant d'appliquer les diffs. Voir la note de fin de plan.

---

### Task 1: Container fluide + token `@theme`

**Files:**
- Modify: `app/globals.css:3-42` (bloc `@theme`)
- Modify: `components/ui/AppNav.tsx:17-19`
- Modify: `components/card/HandClient.tsx:20,32`
- Modify: `app/deck/page.tsx:63,74`
- Modify: `app/pantheon/page.tsx:16,25,35`

**Interfaces:**
- Produces: classe utilitaire Tailwind `max-w-page` (~1800px), disponible partout après le token `@theme`.

- [ ] **Step 1: Ajouter le token de container dans `app/globals.css`**

Chercher :
```css
  /* ── Z-index scale ──────────────────────────────────── */
  --z-dropdown: 10;
  --z-sticky: 20;
  --z-modal-backdrop: 30;
  --z-modal: 40;
  --z-toast: 50;
  --z-tooltip: 60;
}
```
Remplacer par :
```css
  /* ── Z-index scale ──────────────────────────────────── */
  --z-dropdown: 10;
  --z-sticky: 20;
  --z-modal-backdrop: 30;
  --z-modal: 40;
  --z-toast: 50;
  --z-tooltip: 60;

  /* ── Container widths (issue #22) ─────────────────────
     Tailwind v4 génère les utilitaires `max-w-*` depuis le
     namespace `--container-*`. */
  --container-page: 112.5rem; /* 1800px */
}
```

- [ ] **Step 2: Élargir le container de `AppNav`**

Chercher (`components/ui/AppNav.tsx`) :
```tsx
      <nav
        className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3"
        aria-label="Navigation principale"
      >
```
Remplacer par :
```tsx
      <nav
        className="mx-auto flex max-w-page items-center justify-between px-4 py-3 sm:px-6 lg:px-10"
        aria-label="Navigation principale"
      >
```

- [ ] **Step 3: Élargir le container de `HandClient.tsx` (état vide + état plein)**

Chercher :
```tsx
      <div className="mx-auto max-w-6xl px-6 py-12">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Main</h1>
        <p className="text-sm text-muted">
          Ta main est vide.{' '}
```
Remplacer par :
```tsx
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Main</h1>
        <p className="text-sm text-muted">
          Ta main est vide.{' '}
```

Chercher :
```tsx
      <div className="mx-auto max-w-6xl px-6 py-12">
        <div className="mb-8 flex items-center justify-between">
          <h1 className="font-display text-xl font-semibold text-ink">Main</h1>
```
Remplacer par :
```tsx
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <div className="mb-8 flex items-center justify-between">
          <h1 className="font-display text-xl font-semibold text-ink">Main</h1>
```

- [ ] **Step 4: Élargir le container de `app/deck/page.tsx` (état vide + état plein)**

Chercher :
```tsx
      <div className="mx-auto max-w-6xl px-6 py-12">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Deck</h1>
        <p className="text-sm text-muted">
          Ton deck est vide.{' '}
```
Remplacer par :
```tsx
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Deck</h1>
        <p className="text-sm text-muted">
          Ton deck est vide.{' '}
```

Chercher :
```tsx
    <div className="mx-auto max-w-6xl px-6 py-12">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-ink">Deck</h1>
```
Remplacer par :
```tsx
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-ink">Deck</h1>
```

- [ ] **Step 5: Élargir le container de `app/pantheon/page.tsx` (error + empty + plein)**

Chercher :
```tsx
      <div className="mx-auto max-w-6xl px-6 py-12">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Panthéon</h1>
        <p role="alert" className="text-sm text-red-600">Erreur de chargement. Réessaie.</p>
      </div>
```
Remplacer par :
```tsx
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Panthéon</h1>
        <p role="alert" className="text-sm text-red-600">Erreur de chargement. Réessaie.</p>
      </div>
```

Chercher :
```tsx
      <div className="mx-auto max-w-6xl px-6 py-12">
        <h1 className="font-display mb-4 text-xl font-semibold text-ink">Panthéon</h1>
        <p className="text-sm text-muted">
```
Remplacer par :
```tsx
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <h1 className="font-display mb-4 text-xl font-semibold text-ink">Panthéon</h1>
        <p className="text-sm text-muted">
```

Chercher :
```tsx
    <div className="mx-auto max-w-6xl px-6 py-12">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-ink">Panthéon</h1>
```
Remplacer par :
```tsx
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-ink">Panthéon</h1>
```

- [ ] **Step 6: Vérifier qu'aucun test existant ne casse**

Run: `npx vitest run components/card/HandClient.test.tsx`
Expected: PASS (ces tests ne portent pas sur les classes CSS, seulement les rôles/texte)

- [ ] **Step 7: Commit**

```bash
git add app/globals.css components/ui/AppNav.tsx components/card/HandClient.tsx app/deck/page.tsx app/pantheon/page.tsx
git commit -m "feat: container fluide max-w-page (issue #22)"
```

---

### Task 2: Grilles responsive — paliers de colonnes supplémentaires

**Files:**
- Modify: `components/card/HandClient.tsx:38` (grille Main, max 5 cartes)
- Modify: `app/deck/page.tsx:84` (grille Deck, nombre illimité)
- Modify: `app/pantheon/page.tsx:43` (grille Panthéon, nombre illimité)

**Interfaces:** aucune — classes CSS uniquement.

- [ ] **Step 1: Étendre la grille de `HandClient.tsx` (plafond 5 cartes → 5 colonnes max)**

Chercher :
```tsx
        <ul className="grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-5" role="list">
```
Remplacer par :
```tsx
        <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" role="list">
```

- [ ] **Step 2: Étendre la grille de `app/deck/page.tsx` (nombre illimité → jusqu'à 6 colonnes)**

Chercher :
```tsx
      <ul className="grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-4" role="list">
```
Remplacer par :
```tsx
      <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" role="list">
```

- [ ] **Step 3: Étendre la grille de `app/pantheon/page.tsx` (nombre illimité → jusqu'à 6 colonnes)**

Chercher :
```tsx
      <ul className="grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-4" role="list">
```
Remplacer par :
```tsx
      <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" role="list">
```

- [ ] **Step 4: Vérifier qu'aucun test existant ne casse**

Run: `npx vitest run components/card/HandClient.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add components/card/HandClient.tsx app/deck/page.tsx app/pantheon/page.tsx
git commit -m "feat: ajoute des paliers xl/2xl aux grilles de cartes (issue #22)"
```

---

### Task 3: `AppNav` — hamburger mobile + drawer + token `--z-sticky`

**Files:**
- Modify: `components/ui/AppNav.tsx` (réécriture intégrale)

**Interfaces:**
- Produces: bouton hamburger `aria-expanded` + `aria-controls="app-nav-drawer"`, panneau `#app-nav-drawer` monté conditionnellement.
- Consumes: `signOut` depuis `@/lib/auth-actions` (inchangé).

- [ ] **Step 1: Réécrire `components/ui/AppNav.tsx`**

```tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from '@/lib/auth-actions';

const NAV_ITEMS = [
  { href: '/hand',     label: 'Main' },
  { href: '/deck',     label: 'Deck' },
  { href: '/pantheon', label: 'Panthéon' },
] as const;

export function AppNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-[var(--z-sticky)] border-b border-surface-raised bg-void/90 backdrop-blur-sm">
      <nav
        className="mx-auto flex max-w-page items-center justify-between px-4 py-3 sm:px-6 lg:px-10"
        aria-label="Navigation principale"
      >
        <span className="font-display text-sm font-semibold tracking-widest text-primary uppercase">
          Atrium
        </span>

        <ul className="hidden items-center gap-1 md:flex" role="list">
          {NAV_ITEMS.map(({ href, label }) => {
            const active = pathname.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={[
                    'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                    active
                      ? 'bg-surface text-ink'
                      : 'text-muted hover:text-ink',
                  ].join(' ')}
                >
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="hidden items-center gap-2 md:flex">
          <Link
            href="/lab"
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            + Créer
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              aria-label="Se déconnecter"
              className="rounded-md border border-surface-raised px-3 py-1.5 text-sm text-muted transition-colors hover:text-ink"
            >
              Déconnexion
            </button>
          </form>
        </div>

        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          aria-expanded={open}
          aria-controls="app-nav-drawer"
          aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
          className="rounded-md border border-surface-raised p-2 text-ink md:hidden"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            {open ? (
              <path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            ) : (
              <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </nav>

      {open && (
        <div id="app-nav-drawer" className="border-t border-surface-raised bg-void px-4 py-4 md:hidden">
          <ul className="flex flex-col gap-1" role="list">
            {NAV_ITEMS.map(({ href, label }) => {
              const active = pathname.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setOpen(false)}
                    className={[
                      'block rounded-md px-3 py-2 text-sm font-medium transition-colors',
                      active
                        ? 'bg-surface text-ink'
                        : 'text-muted hover:text-ink',
                    ].join(' ')}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex flex-col gap-2 border-t border-surface-raised pt-3">
            <Link
              href="/lab"
              onClick={() => setOpen(false)}
              className="rounded-md bg-primary px-3 py-2 text-center text-sm font-semibold text-white transition-opacity hover:opacity-90"
            >
              + Créer
            </Link>
            <form action={signOut}>
              <button
                type="submit"
                aria-label="Se déconnecter"
                className="w-full rounded-md border border-surface-raised px-3 py-2 text-sm text-muted transition-colors hover:text-ink"
              >
                Déconnexion
              </button>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/ui/AppNav.tsx
git commit -m "feat: hamburger + drawer mobile dans AppNav, token --z-sticky (issue #22)"
```

---

### Task 4: Test d'intégration `AppNav` (RTL)

**Files:**
- Create: `components/ui/AppNav.test.tsx`

**Interfaces:**
- Consumes: `AppNav` depuis `./AppNav` ; mock `next/navigation.usePathname` et `@/lib/auth-actions.signOut`.

- [ ] **Step 1: Écrire le test (doit d'abord échouer si `AppNav.tsx` n'a pas encore le hamburger — sinon, si la Task 3 est déjà faite, il doit passer directement)**

```tsx
// @vitest-environment jsdom
// components/ui/AppNav.test.tsx
// Nav responsive (issue #22) : hamburger sous md, drawer togglable via aria-expanded —
// pas un test de visibilité CSS (jsdom n'évalue pas les media queries, même piège que
// le flip recto/verso de CardInspector documenté dans CLAUDE.md).

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/hand' }));
vi.mock('@/lib/auth-actions', () => ({ signOut: vi.fn() }));

import { AppNav } from './AppNav';

afterEach(() => cleanup());

describe('AppNav — responsive', () => {
  it('le hamburger est fermé par défaut (aria-expanded=false)', () => {
    render(<AppNav />);
    expect(screen.getByRole('button', { name: 'Ouvrir le menu' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('cliquer le hamburger l’ouvre et affiche le drawer', async () => {
    render(<AppNav />);
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le menu' }));

    expect(screen.getByRole('button', { name: 'Fermer le menu' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('link', { name: 'Deck' }).length).toBeGreaterThan(1);
  });

  it('cliquer un lien du drawer le referme', async () => {
    render(<AppNav />);
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le menu' }));

    const drawerLinks = screen.getAllByRole('link', { name: 'Deck' });
    await userEvent.click(drawerLinks[drawerLinks.length - 1]);

    expect(screen.getByRole('button', { name: 'Ouvrir le menu' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('les liens de nav principaux sont toujours présents dans le DOM', () => {
    render(<AppNav />);
    expect(screen.getAllByRole('link', { name: 'Main' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Panthéon' }).length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Lancer les tests**

Run: `npx vitest run components/ui/AppNav.test.tsx`
Expected: PASS (4 tests)

- [ ] **Step 3: Commit**

```bash
git add components/ui/AppNav.test.tsx
git commit -m "test: couverture RTL du hamburger/drawer AppNav (issue #22)"
```

---

### Task 5: e2e multi-viewport (Playwright)

**Files:**
- Create: `e2e/responsive.spec.ts`

**Interfaces:**
- Consumes: `seedCard`, `cleanupUserCards`, `getUserIdByEmail` depuis `./helpers/admin` (existant, inchangé).

- [ ] **Step 1: Écrire `e2e/responsive.spec.ts`**

```ts
// e2e/responsive.spec.ts
// Vérifications multi-viewport (issue #22) : hamburger mobile, colonnes desktop,
// aucun scroll horizontal. Session = compte A (storageState).
import { test, expect } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
  for (let i = 1; i <= 6; i++) {
    await seedCard(userId, { name_base: `Grille ${i}`, status: 'DECK' });
  }
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test.describe('mobile (375px)', () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test('hamburger présent, drawer ouvre/ferme, grille 2 colonnes, pas de scroll horizontal', async ({ page }) => {
    await page.goto('/deck');

    const toggle = page.getByRole('button', { name: 'Ouvrir le menu' });
    await expect(toggle).toBeVisible();

    await toggle.click();
    await expect(page.getByRole('button', { name: 'Fermer le menu' })).toBeVisible();
    await page.getByRole('button', { name: 'Fermer le menu' }).click();
    await expect(page.getByRole('button', { name: 'Ouvrir le menu' })).toBeVisible();

    // 2 colonnes : les cartes 0 et 1 partagent la même ligne, la carte 2 est plus bas.
    const items = page.locator('[role="list"] > li');
    const box0 = await items.nth(0).boundingBox();
    const box1 = await items.nth(1).boundingBox();
    const box2 = await items.nth(2).boundingBox();
    expect(box0 && box1 ? Math.abs(box0.y - box1.y) : 999).toBeLessThan(5);
    expect(box0 && box2 ? box2.y - box0.y : 0).toBeGreaterThan(10);

    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasHorizontalScroll).toBe(false);
  });
});

test.describe('desktop large (1920px)', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('hamburger absent, container borné, au moins 4 colonnes visibles', async ({ page }) => {
    await page.goto('/deck');

    await expect(page.getByRole('button', { name: 'Ouvrir le menu' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Deck' }).first()).toBeVisible();

    const items = page.locator('[role="list"] > li');
    const firstBox = await items.nth(0).boundingBox();
    let sameRowCount = 0;
    for (let i = 0; i < 6; i++) {
      const box = await items.nth(i).boundingBox();
      if (box && firstBox && Math.abs(box.y - firstBox.y) < 5) sameRowCount++;
    }
    expect(sameRowCount).toBeGreaterThanOrEqual(4);

    const containerWidth = await page.evaluate(() => {
      const h1 = document.querySelector('h1');
      return h1?.closest('div')?.getBoundingClientRect().width ?? 0;
    });
    expect(containerWidth).toBeLessThanOrEqual(1820);

    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasHorizontalScroll).toBe(false);
  });
});

test.describe('redimensionnement', () => {
  test('aucun scroll horizontal à plusieurs largeurs', async ({ page }) => {
    await page.goto('/deck');

    for (const width of [375, 480, 768, 1024, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const hasHorizontalScroll = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(hasHorizontalScroll).toBe(false);
    }
  });
});
```

- [ ] **Step 2: Lancer la suite e2e ciblée**

Run: `npx playwright test e2e/responsive.spec.ts`
Expected: PASS (nécessite `E2E_USER_EMAIL`/`E2E_USER_PASSWORD` configurés localement + `npm run dev` accessible ; sinon vérifier a minima `npx tsc --noEmit` sur `e2e/responsive.spec.ts`)

- [ ] **Step 3: Commit**

```bash
git add e2e/responsive.spec.ts
git commit -m "test: specs e2e multi-viewport (issue #22)"
```

---

### Task 6: Vérification finale

**Files:** aucun — audit et validation uniquement.

- [ ] **Step 1: Suite Vitest complète**

Run: `npm run test:run`
Expected: PASS

- [ ] **Step 2: Lint**

Run: `npm run lint`
Expected: aucune erreur

- [ ] **Step 3: Build**

Run: `npm run build`
Expected: build réussi

- [ ] **Step 4: Vérification visuelle manuelle**

Lancer `npm run dev`, ouvrir `/hand`, `/deck`, `/pantheon` :
- Réduire la fenêtre à ~375px : hamburger visible, drawer ouvre/ferme, 2 colonnes, pas de scroll horizontal.
- Élargir à ~1920px : hamburger disparaît sous `md`, nav complète visible, contenu s'étale jusqu'à ~1800px, ≥4 colonnes.
- Redimensionner progressivement entre les deux : pas de saut brutal ni de scroll horizontal à aucun palier.

- [ ] **Step 5: Commit final si des ajustements visuels ont été nécessaires**

```bash
git add -A
git commit -m "fix: ajustements de vérification finale UI responsive (issue #22)"
```

(Ne créer ce commit que si la vérification manuelle a révélé un ajustement — sinon cette tâche ne produit aucun commit.)

---

## Note d'intégration avec l'issue #34 (vocabulaire)

Ce plan a été écrit contre les noms de fichiers/routes **actuels** (`/hand`, `/deck`, `/lab`, `HandClient.tsx`). Le plan de l'issue #34 (`docs/superpowers/plans/2026-07-06-vocabulaire-implementation.md`) réécrit **intégralement** ces mêmes fichiers (routes renommées en `/exposition`, `/reserve`, `/atelier`) en partant du contenu **avant** ce plan #22.

Si les deux plans sont exécutés sur une même branche, l'ordre change le travail à faire :
- **#22 puis #34 (recommandé)** : le plan #34 doit être ré-écrit après coup pour repartir du contenu produit par #22 (container fluide, grilles étendues, hamburger) — sinon ses étapes "réécrire le fichier entier" écrasent le travail de #22.
- **#34 puis #22** : ce plan #22 doit être adapté en amont — chemins `app/hand` → `app/exposition`, `app/deck` → `app/reserve`, `HandClient.tsx` → `ExpositionClient.tsx`, libellés "Main"/"Deck" → "Exposition"/"Réserve" dans les diffs ci-dessus, et le lien `+ Créer` vers `/atelier`.

Dans les deux cas, ne pas exécuter les deux plans "tels quels" en parallèle sans réconciliation — les diffs sur `AppNav.tsx`, `HandClient.tsx`/`ExpositionClient.tsx` et les pages `deck`/`reserve`/`pantheon` se chevauchent.
