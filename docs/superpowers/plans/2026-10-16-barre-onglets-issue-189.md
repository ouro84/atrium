# Navigation : barre d'onglets en bas sur mobile (issue #189) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer le hamburger mobile par une barre d'onglets fixe en bas (Exposition, Réserve, Atelier au centre, Panthéon, Profil), garder la barre du haut sur desktop sans Déconnexion, et déplacer la Déconnexion dans `/profil`.

**Architecture:** `components/ui/nav-items.ts` porte la liste des salles et la règle d'état actif (pure, testée). `components/ui/TabBar.tsx` (client) rend la barre du bas sous `md` ; `AppNav.tsx` garde la barre du haut, cachée sous `md`, et monte `TabBar`. Un attribut `data-nav="tabbar"` posé sur `<body>` par `app/layout.tsx` (seulement si connecté) active la variable CSS `--app-bottom-inset`, que `main` utilise en `padding-bottom` et que les toasts (#187) liront plus tard. La Déconnexion devient `components/profil/SessionSection.tsx`, en fin de `/profil`.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS v4 (CSS-first, `@theme static`), Vitest + Testing Library (jsdom), Playwright (CI uniquement).

**Spec:** issue #189 · `CLAUDE.md` (« Nav mobile = hamburger/drawer… », à réécrire) · `DESIGN.md` §5 Navigation · maquette « Maquettes des salles » de l'artefact https://claude.ai/artifact/P7mG5KoRtaJEvk4TKgkRt9 (`.tabbar` : 5 colonnes, Atelier en disque pourpre surélevé, onglet actif en pourpre gras).

**Décisions prises avant le plan (grilling validé par l'utilisateur le 2026-10-16) :**
- 5 onglets dans cet ordre : **Exposition, Réserve, Atelier, Panthéon, Profil**. Atelier au centre, en **disque pourpre surélevé** (`bg-primary` / `text-on-primary`), libellé en pourpre gras.
- Icônes **SVG au trait faites maison**, 24 px, `currentColor`, dans `components/ui/nav-icons.tsx`. **Aucune nouvelle dépendance.** L'onglet Profil a une icône, **pas l'avatar coloré** (#196 traitera l'avatar).
- **Mobile (< `md`) : plus d'en-tête du tout** (ni logo, ni hamburger, ni drawer). La frise de salle (#186) ouvrira chaque page.
- **Desktop (≥ `md`) : barre du haut conservée**, **sans Déconnexion**, avec un état actif pour **Atelier** et **Profil** (avatar) en plus des salles.
- **Déconnexion** : section « Session » **en fin de `/profil`**, bouton **secondaire** « Se déconnecter », Server Action `signOut` existante (`lib/auth-actions.ts`). #196 reclassera la section.
- **Contrat avec #187** : `--app-bottom-inset` = hauteur de la barre + `env(safe-area-inset-bottom, 0px)` sous `md` quand la barre existe, `0px` sinon. `main` reçoit ce `padding-bottom`. #187 posera les toasts à `bottom: calc(var(--app-bottom-inset, 0px) + 1rem)` — **ne pas toucher aux toasts ici**.

## Global Constraints

- Branche `feat/barre-onglets-189` depuis `main` à jour ; jamais de commit sur `main`. **Ne pas pousser** : le coordinateur relit, rebase, pousse et ouvre la PR.
- Copier ce plan dans le worktree (`docs/superpowers/plans/2026-10-16-barre-onglets-issue-189.md`) et le commiter avec la Task 1.
- Si `node_modules` est absent du worktree : `npm ci` avant toute commande.
- Commits `type: description courte` (`feat:`, `refactor:`, `test:`, `docs:`), terminés par la ligne `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- TypeScript strict, jamais `any`. Jamais de `try/catch` vide.
- **Couleurs : jetons uniquement** (`bg-primary`, `text-on-primary`, `text-muted`, `bg-void/95`, `border-surface-raised`, `ring-offset-void`…). Aucun hex, aucun `oklch()` littéral, aucun `bg-white`/`text-white`, aucun `dark:`.
- Tailwind v4 : vérifier toute classe douteuse sur la doc v4 (ex. `pb-[var(--app-bottom-inset)]`, `supports-*`).
- **Ne pas modifier** `generateViewport()` (pas de `viewportFit: 'cover'` : sans lui, `env(safe-area-inset-bottom)` vaut 0 et iOS cale déjà la page au-dessus de l'indicateur d'accueil).
- **Ne pas toucher** : `components/ui/ToastProvider.tsx`, `UpdateToast.tsx` (propriété de #187), les `h1` des salles (propriété de #186), les composants de carte.
- Libellés exacts : onglets `Exposition`, `Réserve`, `Atelier`, `Panthéon`, `Profil` ; nav du bas `aria-label="Onglets"` ; nav du haut `aria-label="Navigation principale"` (inchangé) ; titre de section `Session` ; bouton `Se déconnecter`.
- **Pas de Playwright en local** : les specs e2e sont modifiées puis validées par la CI. Vérifications locales : `npx vitest run <fichier>`, `npm run test:run`, `npm run lint`, `npx tsc --noEmit`.

## Review Focus

- **Dernière rangée de cartes masquée par la barre** sur mobile après défilement jusqu'en bas : l'utilisateur attend de voir la dernière carte en entier → `padding-bottom` de `main` (test e2e Task 4).
- **Pages déconnectées** (`/login`, `/reset-password`, `/offline`) : aucune barre, aucun espace réservé en bas → `data-nav` posé seulement si `user` (test Task 3 sur l'attribut, e2e Task 4 sur `/login`).
- **Sous-routes et préfixes** : `/reserve?category=x` active Réserve ; `/profil` n'active pas Panthéon ; `/` n'active rien ; `/atelier` active Atelier dans les deux barres (test Task 1).
- **Deux landmarks `navigation` homonymes** : lecteur d'écran perdu si les deux s'appellent « Navigation principale » → noms distincts (test Task 2).
- **Lien Profil en double** (avatar desktop + onglet) : les tests et le e2e doivent cibler le bon (`within(nav)`), sinon `getByRole` échoue en « multiple elements » (tests Task 2, specs Task 4).

---

### Task 1: Liste des salles et règle d'état actif

**Files:**
- Create: `components/ui/nav-items.ts`
- Create: `components/ui/nav-icons.tsx`
- Test: `components/ui/nav-items.test.ts`
- Copy: ce plan dans `docs/superpowers/plans/`

**Interfaces:**
- Produces:
  - `type NavIconName = 'exposition' | 'reserve' | 'atelier' | 'pantheon' | 'profil'`
  - `interface NavItem { href: string; label: string; icon: NavIconName }`
  - `ROOM_ITEMS: readonly NavItem[]` = Exposition `/exposition`, Réserve `/reserve`, Panthéon `/pantheon` (liens texte de la barre du haut)
  - `TAB_ITEMS: readonly NavItem[]` = Exposition, Réserve, Atelier `/atelier`, Panthéon, Profil `/profil` (dans cet ordre)
  - `isActive(pathname: string, href: string): boolean` — vrai si `pathname === href` ou commence par `href + '/'`
  - `NavIcon({ name, className }: { name: NavIconName; className?: string }): JSX.Element` — SVG 24×24, `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `strokeWidth={1.6}`, `aria-hidden="true"`

- [ ] **Step 1: Write the failing test** `components/ui/nav-items.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import { TAB_ITEMS, ROOM_ITEMS, isActive } from './nav-items';

describe('nav-items', () => {
  it('ordonne les onglets avec Atelier au centre', () => {
    expect(TAB_ITEMS.map(i => i.label)).toEqual(['Exposition', 'Réserve', 'Atelier', 'Panthéon', 'Profil']);
    expect(TAB_ITEMS[2].href).toBe('/atelier');
  });
  it('garde les trois salles pour la barre du haut', () => {
    expect(ROOM_ITEMS.map(i => i.href)).toEqual(['/exposition', '/reserve', '/pantheon']);
  });
  it.each([
    ['/reserve', '/reserve', true],
    ['/reserve/x', '/reserve', true],
    ['/atelier', '/atelier', true],
    ['/profil', '/pantheon', false],
    ['/reserve-old', '/reserve', false],
    ['/', '/exposition', false],
  ])('isActive(%s, %s) = %s', (pathname, href, expected) => {
    expect(isActive(pathname, href)).toBe(expected);
  });
});
```

(`usePathname()` ne contient jamais la query string : `/reserve?category=x` arrive comme `/reserve`.)

- [ ] **Step 2: Run** `npx vitest run components/ui/nav-items.test.ts` — Expected: FAIL (module absent).
- [ ] **Step 3: Implement** `nav-items.ts` et `nav-icons.tsx`. Icônes au trait, lisibles à 24 px : Exposition = colonne à chapiteau, Réserve = étagère à deux planches, Atelier = marteau, Panthéon = couronne de laurier, Profil = buste (tête + épaules). Formes simples (`path`/`circle`/`rect`), `strokeLinecap="round"`, `strokeLinejoin="round"`.
- [ ] **Step 4: Run** `npx vitest run components/ui/nav-items.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat: add nav items and line icons for the tab bar (#189)` (avec le plan copié).

---

### Task 2: Barre d'onglets et barre du haut sans Déconnexion

**Files:**
- Create: `components/ui/TabBar.tsx`
- Modify: `components/ui/AppNav.tsx` (tout le fichier)
- Test: `components/ui/AppNav.test.tsx` (réécrit), `components/ui/TabBar.test.tsx`

**Interfaces:**
- Consumes: `TAB_ITEMS`, `ROOM_ITEMS`, `isActive`, `NavIcon` (Task 1).
- Produces:
  - `TabBar(): JSX.Element` (client, `usePathname`), sans props.
  - `AppNav({ email, firstName, lastName })` : **props inchangées** ; rend un fragment `<header>` (barre du haut) + `<TabBar />`.

**Rendu attendu :**
- `<header>` : `hidden md:block sticky top-0 z-[var(--z-sticky)] …` (classes actuelles conservées). Plus de bouton hamburger, plus de drawer, plus de `useState`, plus d'import `signOut`. Liens `ROOM_ITEMS` avec `aria-current` via `isActive`. Lien « Atelier » (`bg-primary text-on-primary`) avec `aria-current="page"` et un anneau `ring-2 ring-primary ring-offset-2 ring-offset-void` quand actif. Avatar `/profil` (initiales, `getAvatarColor`, `aria-label="Profil"`), même anneau quand actif.
- **Cibles ≥ 44 px dès cette PR** (187b n'y touchera pas) : liens des salles et lien Atelier en `inline-flex min-h-11 items-center` (au lieu de `py-1.5`), avatar en `h-11 w-11` (au lieu de `h-9 w-9`).
- `TabBar` : `<nav aria-label="Onglets" className="fixed inset-x-0 bottom-0 z-[var(--z-sticky)] border-t border-surface-raised bg-void/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom,0px)] md:hidden">` contenant `<ul role="list" className="grid h-16 grid-cols-5">`. Chaque `<li>` contient un `Link` pleine cellule (`flex h-full min-h-11 flex-col items-center justify-center gap-0.5 text-xs`), icône + libellé, `aria-current="page"` si actif ; actif = `text-primary font-semibold`, inactif = `text-muted`. Atelier : l'icône est dans un disque `h-14 w-14 -mt-6 rounded-full bg-primary text-on-primary shadow-md` (ombre autorisée : élément flottant), libellé `text-primary font-semibold` qu'il soit actif ou non. Hauteur de barre : `4rem` (`h-16`) — c'est la valeur reprise par `--app-bottom-inset` (Task 3).

- [ ] **Step 1: Write the failing tests.** Réécrire `AppNav.test.tsx` (garder l'en-tête de commentaire mis à jour : jsdom n'évalue pas les media queries, on teste la structure et `aria-current`, jamais la visibilité). `usePathname` devient un mock modifiable (`const pathname = vi.hoisted(() => ({ value: '/exposition' }))`).

```tsx
it('rend deux navigations aux noms distincts', () => {
  render(<AppNav email="ada@x.io" firstName="Ada" lastName="Lovelace" />);
  expect(screen.getByRole('navigation', { name: 'Navigation principale' })).toBeInTheDocument();
  expect(screen.getByRole('navigation', { name: 'Onglets' })).toBeInTheDocument();
});
it("n'a plus de hamburger ni de déconnexion", () => {
  render(<AppNav email="ada@x.io" />);
  expect(screen.queryByRole('button', { name: /menu/i })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Se déconnecter' })).toBeNull();
});
it('rend les 5 onglets dans l’ordre', () => {
  render(<AppNav email="ada@x.io" />);
  const tabs = within(screen.getByRole('navigation', { name: 'Onglets' })).getAllByRole('link');
  expect(tabs.map(t => t.textContent)).toEqual(['Exposition', 'Réserve', 'Atelier', 'Panthéon', 'Profil']);
});
it.each(['/atelier', '/profil', '/reserve'])('marque %s actif dans les deux barres', path => {
  pathname.value = path;
  render(<AppNav email="ada@x.io" />);
  const label = { '/atelier': 'Atelier', '/profil': 'Profil', '/reserve': 'Réserve' }[path]!;
  const tabs = within(screen.getByRole('navigation', { name: 'Onglets' }));
  const top = within(screen.getByRole('navigation', { name: 'Navigation principale' }));
  expect(tabs.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
  expect(top.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
});
it('garde les initiales sur l’avatar (repli email)', () => {
  render(<AppNav email="zelie@x.io" />);
  const top = within(screen.getByRole('navigation', { name: 'Navigation principale' }));
  expect(top.getByRole('link', { name: 'Profil' })).toHaveTextContent('ZE');
});
```

Garder aussi le test `testid logo` existant et le test initiales « AL » (scopés à la nav du haut). `TabBar.test.tsx` : un test `aria-current` absent sur les 4 autres onglets quand `/exposition` est actif.

- [ ] **Step 2: Run** `npx vitest run components/ui/AppNav.test.tsx components/ui/TabBar.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** `TabBar.tsx` et la nouvelle `AppNav.tsx` selon « Rendu attendu ».
- [ ] **Step 4: Run** les deux fichiers de test — Expected: PASS. Puis `npx tsc --noEmit` et `npm run lint` — Expected: aucun problème.
- [ ] **Step 5: Commit** — `feat: bottom tab bar on mobile, top bar without sign-out (#189)`.

---

### Task 3: Espace réservé en bas et section « Session » du profil

**Files:**
- Modify: `app/layout.tsx` (`<body>`), `app/globals.css` (`@layer base`)
- Create: `components/profil/SessionSection.tsx`
- Modify: `app/profil/page.tsx` (ajout en dernière section)
- Test: `components/profil/SessionSection.test.tsx`, `lib/__tests__/app-bottom-inset.test.ts`

**Interfaces:**
- Consumes: `signOut(): Promise<void>` (`lib/auth-actions.ts`).
- Produces (contrat pour #187, à documenter) :
  - `<body data-nav="tabbar">` quand `user` existe, aucun attribut sinon.
  - CSS : `body[data-nav="tabbar"] { --app-bottom-inset: calc(4rem + env(safe-area-inset-bottom, 0px)); }` puis, dans `@media (width >= 48rem)`, `--app-bottom-inset: 0px;` ; `main { padding-bottom: var(--app-bottom-inset, 0px); }`.
  - `SessionSection(): JSX.Element` — `<section aria-labelledby="profil-session">` avec `<h2 id="profil-session">Session</h2>` (mêmes classes que les autres `h2` de la page) et `<form action={signOut}><button type="submit">Se déconnecter</button></form>`. Bouton secondaire, classes du ghost actuel : `min-h-11 rounded-md border border-surface-raised px-4 text-sm text-muted transition-colors hover:text-ink` (187b le passera sur `Button`).

- [ ] **Step 1: Write the failing tests.**
  - `SessionSection.test.tsx` (jsdom, `vi.mock('@/lib/auth-actions', () => ({ signOut: vi.fn() }))`) : `getByRole('region', { name: 'Session' })` existe ; `getByRole('button', { name: 'Se déconnecter' })` a `type="submit"` et son `closest('form')` n'est pas nul.
  - `lib/__tests__/app-bottom-inset.test.ts` (node) : lit `app/globals.css` en texte et vérifie que le fichier contient `body[data-nav="tabbar"]`, `--app-bottom-inset: calc(4rem + env(safe-area-inset-bottom, 0px))`, `--app-bottom-inset: 0px` et `padding-bottom: var(--app-bottom-inset, 0px)`. Il garde le contrat contre une suppression silencieuse (pas un test de rendu).
- [ ] **Step 2: Run** `npx vitest run components/profil/SessionSection.test.tsx lib/__tests__/app-bottom-inset.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** `app/layout.tsx` : `<body data-nav={user ? 'tabbar' : undefined}>`. `globals.css` : les règles ci-dessus dans `@layer base`, avec un commentaire qui nomme le contrat (#189 définit, #187 consomme pour les toasts). `app/profil/page.tsx` : `<SessionSection />` après la section Dodojo.
- [ ] **Step 4: Run** les deux tests — Expected: PASS ; `npm run test:run` — Expected: tout vert (aucun autre test ne dépend de la Déconnexion dans la nav).
- [ ] **Step 5: Commit** — `feat: reserve bottom space for the tab bar, sign-out in profile (#189)`.

---

### Task 4: Specs e2e et documentation

**Files:**
- Modify: `e2e/responsive.spec.ts`, `e2e/touch-targets.spec.ts`, `e2e/auth.spec.ts:41`
- Modify: `CLAUDE.md` (entrée « Nav mobile = hamburger/drawer… »), `DESIGN.md` (§5 Navigation, frontmatter `nav-link-*` si besoin), `components/ui/` (aucun CLAUDE.md dédié)

**Interfaces:**
- Consumes: noms accessibles de la Task 2 (`navigation` « Onglets », liens par libellé) et le bouton « Se déconnecter » de la Task 3.

- [ ] **Step 1: Réécrire les specs.**
  - `responsive.spec.ts` mobile (375px) : remplacer le scénario hamburger par : `getByRole('navigation', { name: 'Onglets' })` visible et contient 5 liens ; `getByRole('navigation', { name: 'Navigation principale' })` caché (`toBeHidden()`). Garder la grille 2 colonnes (`main [role="list"] > li`) et l'absence de scroll horizontal. Ajouter : après `window.scrollTo(0, document.body.scrollHeight)`, le bas du dernier `main [role="list"] > li` est ≤ au haut de la barre « Onglets » (boundingBox). Le `beforeAll` existant seede 6 cartes DECK : 3 rangées à 375 px, la page défile. Ajouter d'abord une assertion `document.documentElement.scrollHeight > window.innerHeight` pour que le test échoue au lieu de passer à vide si la page ne défile plus. Ajouter un test `/login` (contexte sans session : `test.use({ storageState: { cookies: [], origins: [] } })`) : aucune navigation « Onglets ».
  - `responsive.spec.ts` desktop (1920px) : remplacer `hamburger absent` par `navigation « Onglets »` cachée ; garder le reste.
  - `touch-targets.spec.ts` : remplacer le test hamburger par « chaque onglet ≥ 44×44 px » (boucle sur les 5 liens de la nav « Onglets ») ; ajouter un `test.describe` desktop (1280×800) « liens de la barre du haut, Atelier et avatar ≥ 44 px de haut ».
  - `auth.spec.ts:41` : `await page.goto('/profil');` avant le clic sur « Se déconnecter » (le bouton n'est plus dans la nav).
- [ ] **Step 2: Mettre à jour la doc.**
  - `CLAUDE.md` : remplacer l'entrée « Nav mobile = hamburger/drawer… » par « Nav mobile = barre d'onglets en bas (issue #189) » : 5 onglets, en-tête caché sous `md`, deux landmarks « Navigation principale » / « Onglets », `isActive` dans `nav-items.ts`, Déconnexion dans `/profil` (`SessionSection`), contrat `data-nav="tabbar"` + `--app-bottom-inset` (consommé par les toasts de #187), piège e2e conservé (`main [role="list"] > li` : la barre du bas a aussi un `ul role="list"`), et lien Profil en double (cibler via `within(nav)`).
  - `DESIGN.md` §5 Navigation : barre du haut desktop (salles, CTA Atelier, avatar, états actifs avec anneau), barre d'onglets mobile (hauteur 4rem + safe area, Atelier en disque pourpre surélevé, actif = `primary` gras), plus de Déconnexion dans la nav.
- [ ] **Step 3: Run** `npm run test:run`, `npm run lint`, `npx tsc --noEmit` — Expected: tout vert. (Les specs Playwright sont validées par la CI.)
- [ ] **Step 4: Commit** — `test: adapt e2e specs to the tab bar (#189)` puis `docs: document the mobile tab bar (#189)` (ou un seul commit `docs:` si plus simple).
