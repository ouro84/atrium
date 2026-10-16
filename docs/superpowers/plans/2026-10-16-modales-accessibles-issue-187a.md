# Primitives d'interface et modales accessibles — PR a/2 : dialogues, toasts, pages d'état (issue #187) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faire de l'inspecteur, du plein écran, du reveal et de la confirmation de vrais dialogues modaux (focus, piège de Tab, Échap, fond inerte, retour du focus), donner aux toasts une zone permanente accessible, et ajouter `loading`/`error`/`not-found`/`global-error` et un titre par route.

**Architecture:** `components/ui/dialog-stack.ts` tient la pile des dialogues ouverts et applique `inert` à tout ce qui n'est pas le dialogue du dessus. `components/ui/Dialog.tsx` (client) rend voile + panneau dans un portal sur `document.body`, s'enregistre dans la pile, gère focus initial, Tab, Échap (seulement en haut de pile et si personne n'a déjà consommé la touche), verrou du scroll et retour du focus. `ConfirmDialog`, `CardInspector`, `CardFullscreen` et `RevealOverlay` passent dessus. `ToastProvider` rend une zone `role="status"` permanente, portée hors de l'app (exemptée d'`inert`), qui empile aussi `UpdateToast`.

**Tech Stack:** Next.js 16 App Router, React 19 (`createPortal`, `useId`), TypeScript strict, Tailwind CSS v4, Vitest + Testing Library (jsdom 29), Playwright (CI).

**Spec:** issue #187 · `components/card/CLAUDE.md` · `CLAUDE.md` · audit #152 (« Faux modal » de l'inspecteur, plein écran qui ignore Échap, toasts bornés à 50 %). Le plan b (`2026-10-16-primitives-issue-187b.md`) fait `Button`/`Field` et les cibles de 44 px.

**Décisions prises avant le plan (grilling validé par l'utilisateur le 2026-10-16) :**
- **Dialog maison**, pas `<dialog>` natif : portal dans `body`, `role="dialog"` (ou `alertdialog`) + `aria-modal="true"`, ids via `useId`, focus initial, piège de Tab (`components/ui/focus-trap.ts`), Échap, retour du focus, verrou du scroll, `inert` sur le reste de l'app, **pile** (plein écran par-dessus l'inspecteur, confirmation par-dessus l'inspecteur), z-index via l'échelle `--z-*` existante (aucun littéral).
- L'**inspecteur garde sa forme de tiroir** ; `a11y.test.tsx:92` passe à `getByRole('dialog', { name: /Inspecteur/ })`. Son habillage reste à #195.
- **Reveal** : focus initial sur « Passer » ; Échap = « Passer » pendant la séquence, « Continuer » à la fin.
- **Toasts** : une seule zone, `role="status"` toujours présente dans le DOM ; pleine largeur avec marges (`inset-x-4`) sur mobile, centrée `max-w-md` sur desktop ; **pause du minuteur au survol et au focus** ; `UpdateToast` empilé dans la même zone.
- **Bas d'écran** (contrat avec #189) : les toasts sont posés à `bottom: calc(var(--app-bottom-inset, 0px) + 1rem)`. Si #189 n'est pas encore mergée, la variable vaut 0 par le repli.
- **Pages d'état** : `loading.tsx` et `error.tsx` pour `exposition`, `reserve`, `pantheon`, `atelier`, `profil` ; `app/error.tsx` racine ; `app/not-found.tsx` (« Salle introuvable ») ; `app/global-error.tsx` (propres `<html>`/`<body>`, importe `globals.css`, actif seulement en build de prod, testé par rendu unitaire).
- **Titres** : `title: { default: 'Atrium', template: '%s · Atrium' }` à la racine ; par route : Exposition, Réserve, Panthéon, Atelier, Profil, Connexion, Nouveau mot de passe, Hors ligne (et Card Lab). Pour les pages client (`login`, `reset-password`), un `layout.tsx` de segment porte le titre.

## Global Constraints

- Branche `feat/modales-187a` depuis `main` à jour ; jamais de commit sur `main`. **Ne pas pousser.** Le plan b se fera sur `feat/primitives-187b` **créée depuis la tête de `feat/modales-187a`**.
- Copier ce plan (et le plan b) dans le worktree sous `docs/superpowers/plans/` ; commiter ce plan avec la Task 1. `npm ci` si `node_modules` est absent.
- Commits `type: description courte`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- TypeScript strict, jamais `any`, jamais de `try/catch` vide.
- **Couleurs : jetons uniquement** (`bg-scrim/40`, `bg-surface`, `text-ink`, `border-surface-raised`…). Aucun hex, `oklch()` littéral, `bg-white`, `dark:`.
- **Libellés existants inchangés** (les specs e2e les ciblent) : « Fermer l'inspecteur », « Fermer la vue plein écran », « Passer », « Continuer », « Annuler », « Rafraîchir », « Nouvelle version disponible », les `confirmLabel` existants, `aria-label` `Inspecteur : {name}` et `Vue plein écran : …`.
- **Ne pas toucher** : `AppNav`/barre d'onglets (#189), `h1` des salles (#186), `CardBase` (#188), l'habillage de l'inspecteur (#195), les boutons et champs (plan b).
- Vérifications locales : `npx vitest run <fichier>`, `npm run test:run`, `npm run lint`, `npx tsc --noEmit`. **Pas de Playwright en local** : les specs e2e touchées sont adaptées et validées par la CI.

## Review Focus

- **Échap dans un élément imbriqué** (menu « ⋯ » ouvert, édition de quête, panneau de découpage, légende de photo en cours d'édition) : l'utilisateur attend que seul cet élément se ferme, pas l'inspecteur → le `Dialog` ignore un Échap déjà consommé (`defaultPrevented`), et chaque écouteur imbriqué appelle `preventDefault()` (tests Task 3).
- **Toast « Coché · Annuler » affiché pendant que l'inspecteur est ouvert** : le bouton « Annuler » doit rester cliquable → la zone de toasts est hors de l'arbre rendu inerte (`data-dialog-exempt`), test (Task 5).
- **Confirmation ouverte depuis l'inspecteur ou depuis la visionneuse** : Échap ferme seulement la confirmation, le focus revient dans l'inspecteur, l'inspecteur redevient interactif → pile + retour du focus (tests Task 1 et Task 2).
- **Fermeture de l'inspecteur par une action qui démonte la carte** (Supprimer, Remiser) : le focus revient sur un élément encore présent ou sur `body`, sans erreur → retour du focus seulement si l'élément est toujours dans le document (test Task 1).
- **Deux dialogues montés au même instant** (ancienne collision `confirm-dialog-title`) : ids uniques via `useId` (test Task 2).

---

### Task 1: Pile de dialogues et composant `Dialog`

**Files:**
- Create: `components/ui/dialog-stack.ts`, `components/ui/Dialog.tsx`
- Test: `components/ui/dialog-stack.test.ts`, `components/ui/Dialog.test.tsx`

**Interfaces:**
- Consumes: `trapTab(e: KeyboardEvent, container: HTMLElement): void`, `FOCUSABLE_SELECTOR` (`components/ui/focus-trap.ts`).
- Produces:
  - `dialog-stack.ts` : `pushDialog(el: HTMLElement): void`, `removeDialog(el: HTMLElement): void`, `isTopDialog(el: HTMLElement): boolean`, `openDialogCount(): number`, `lockScroll(): void`, `unlockScroll(): void`, `exemptFocusables(): HTMLElement[]`.
    - À chaque changement de pile : pour chaque enfant direct de `document.body`, poser l'**attribut** `inert` (`setAttribute('inert', '')`, jsdom 29 n'implémente pas la propriété `inert` : les tests vérifient `hasAttribute('inert')`) sauf s'il est le dialogue du dessus, porte `data-dialog-exempt`, ou est l'overlay de dev Next (`tagName === 'NEXTJS-PORTAL'`). Pile vide → retirer les `inert` posés par la pile, et seulement ceux-là (mémoriser ceux qu'on a posés).
    - Verrou du scroll **à compteur** : `lockScroll()` incrémente, `unlockScroll()` décrémente ; `body.style.overflow = 'hidden'` dès 1, valeur d'origine restaurée à 0. `pushDialog`/`removeDialog` l'appellent ; `PhotoViewer` (qui n'est pas un `Dialog`) l'appelle aussi à la place de son propre verrou (`PhotoViewer.tsx:61-64`). Ainsi un démontage simultané (inspecteur fermé visionneuse ouverte, carte supprimée) ne laisse jamais `overflow: hidden`.
    - `exemptFocusables()` : focusables (`FOCUSABLE_SELECTOR`) des éléments `[data-dialog-exempt]` (la zone de toasts), pour le piège de Tab.
  - `type DialogLayer = 'modal' | 'viewer' | 'confirm'` → voile/panneau en `z-[var(--z-modal-backdrop)]`/`z-[var(--z-modal)]`, `z-[var(--z-viewer)]`, `z-[var(--z-confirm-backdrop)]`/`z-[var(--z-confirm)]`.
  - `Dialog(props: DialogProps): JSX.Element | null` avec
    ```ts
    interface DialogProps {
      open: boolean;
      onClose: () => void;                 // Échap (haut de pile) et clic sur le voile
      label?: string;                      // aria-label
      labelledBy?: string;                 // aria-labelledby (prioritaire sur label)
      describedBy?: string;
      role?: 'dialog' | 'alertdialog';     // défaut 'dialog'
      layer?: DialogLayer;                 // défaut 'modal'
      initialFocusRef?: React.RefObject<HTMLElement | null>;  // défaut : premier focusable du panneau, sinon le panneau (tabIndex=-1)
      closeOnBackdrop?: boolean;           // défaut true
      panelClassName?: string;
      backdropClassName?: string;          // défaut 'bg-scrim/40'
      children: React.ReactNode;
    }
    ```
  - Comportement clavier : un seul écouteur `keydown` sur `window` en **phase de bouillonnement**, **jamais en capture**. Ordre garanti : dans Next App Router, `hydrateRoot(document)` pose les écouteurs React sur `document`, comme les écouteurs natifs `document` existants (`QuestActionsMenu`) ; en test RTL, React écoute sur le conteneur ; dans les deux cas `window` en bouillonnement passe après. Il n'agit que si `isTopDialog(panneau)` et `!event.defaultPrevented`. Échap → `event.preventDefault()` puis `onClose()`. Tab → cycle sur les focusables du panneau **suivis de** `exemptFocusables()` (le bouton « Annuler » d'un toast reste atteignable au clavier) ; implémenter ce cycle dans `Dialog` (ou étendre `trapTab` d'un paramètre `extra: HTMLElement[]` en gardant sa signature actuelle compatible).
  - Montage : mémorise `document.activeElement`, `pushDialog`, focus initial. Démontage ou `open` → `false` : `removeDialog`, puis `focus()` sur l'élément mémorisé **seulement s'il est encore dans le document** (`isConnected`).
  - Rendu : `createPortal(<div data-dialog-root>{voile}{panneau}</div>, document.body)` ; rien avant le montage côté client (pas de `document` au rendu serveur).

- [ ] **Step 1: Write the failing tests.**
  - `dialog-stack.test.ts` (jsdom, assertions sur `hasAttribute('inert')`) : avec `<div id="app">` et deux racines A puis B dans `body` : après `pushDialog(A)`, `#app` inerte, A non ; après `pushDialog(B)`, A inerte ; après `removeDialog(B)`, A non inerte ; après `removeDialog(A)`, `#app` non inerte et `body.style.overflow` restauré ; un élément `data-dialog-exempt` et un `<nextjs-portal>` ne sont jamais inertes ; un `inert` posé avant la pile sur un autre élément est conservé ; `lockScroll()` ×2 puis `unlockScroll()` ×1 → toujours `hidden`, second `unlockScroll()` → valeur d'origine ; `removeDialog` puis `unlockScroll` dans l'ordre inverse → valeur d'origine.
  - `Dialog.test.tsx` : `getByRole('dialog', { name: 'Test' })` a `aria-modal="true"` ; le focus initial va sur le premier bouton ; Tab depuis le dernier bouton revient au premier ; avec un bouton dans un `[data-dialog-exempt]`, Tab depuis le dernier bouton du panneau va sur ce bouton exempté, puis revient au premier du panneau ; Échap appelle `onClose` ; **un Échap dont un écouteur interne a fait `preventDefault()` n'appelle pas `onClose`** ; avec deux `Dialog` empilés, Échap n'appelle que le `onClose` du dessus ; à la fermeture, le focus revient sur le bouton déclencheur ; si le déclencheur a été retiré du DOM, aucune erreur et le focus n'est pas forcé ; clic sur le voile → `onClose`, sauf `closeOnBackdrop={false}`.
- [ ] **Step 2: Run** `npx vitest run components/ui/dialog-stack.test.ts components/ui/Dialog.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** `dialog-stack.ts` et `Dialog.tsx`.
- [ ] **Step 4: Run** les tests — Expected: PASS.
- [ ] **Step 5: Commit** — `feat: accessible Dialog primitive with a dialog stack (#187)` (avec les deux plans copiés).

---

### Task 2: `ConfirmDialog` et `CardInspector` sur `Dialog`

**Files:**
- Modify: `components/ui/ConfirmDialog.tsx` (API publique inchangée)
- Modify: `components/card/CardInspector.tsx:400-425` (voile + `<aside>`)
- Modify: `e2e/card-lifecycle.spec.ts:104`, `e2e/pantheon-stages.spec.ts:22`, `e2e/card-fullscreen.spec.ts:39` (`getByRole('complementary')` → `getByRole('dialog', { name: /Inspecteur/ })`) et tout autre `complementary` trouvé par `grep -rn "complementary" e2e components`
- Test: `components/ui/ConfirmDialog.test.tsx`, `components/card/a11y.test.tsx:92`, `components/card/CardInspector.test.tsx`

**Interfaces:**
- Consumes: `Dialog`, `DialogLayer` (Task 1).
- Produces:
  - `ConfirmDialog({ open, title, description, confirmLabel, onConfirm, onCancel })` — **props inchangées** ; rendu `Dialog role="alertdialog" layer="confirm"`, `labelledBy`/`describedBy` issus de `useId()`, focus initial sur « Annuler » (`initialFocusRef`), voile = annuler. Supprimer son écouteur `document` et son piège à deux boutons.
  - `CardInspector` : `Dialog open layer="modal" label={`Inspecteur : ${card.name_base}`} onClose={onClose} initialFocusRef={closeButtonRef} backdropClassName="bg-scrim/20 backdrop-blur-sm" panelClassName="fixed inset-y-0 right-0 flex w-full max-w-md flex-col bg-void shadow-xl md:max-w-2xl"`. Plus de `z-[30]`/`z-[40]` littéraux, plus de `role="complementary"`.

- [ ] **Step 1: Write the failing tests.**
  - `a11y.test.tsx:92` : `getByRole('dialog', { name: /Inspecteur/ })` avec `aria-modal="true"` et le bouton « Fermer l'inspecteur » ; à l'ouverture, ce bouton a le focus.
  - `CardInspector.test.tsx` : Échap appelle `onClose` ; confirmation de suppression ouverte + Échap → la confirmation se ferme, `onClose` n'est pas appelé, l'inspecteur redevient non inerte et le focus revient dans l'inspecteur.
  - `ConfirmDialog.test.tsx` : deux `ConfirmDialog` ouverts en même temps ont des `aria-labelledby` différents ; les tests existants restent verts.
- [ ] **Step 2: Run** `npx vitest run components/card/a11y.test.tsx components/card/CardInspector.test.tsx components/ui/ConfirmDialog.test.tsx` — Expected: les nouveaux tests FAIL.
- [ ] **Step 3: Implement**, puis adapter les specs e2e listées.
- [ ] **Step 4: Run** les mêmes fichiers puis `npm run test:run` — Expected: PASS (les Échap imbriqués sont traités en Task 3 ; leurs tests actuels montent les composants seuls et restent verts).
- [ ] **Step 5: Commit** — `feat: inspector and confirm dialog become real modal dialogs (#187)`.

---

### Task 3: Échap imbriqués et visionneuse photo

**Files:**
- Modify: `components/card/QuestActionsMenu.tsx:33-37`, `components/card/QuestEditor.tsx:85`, `components/card/QuestSplitPanel.tsx:164`, `components/card/PhotoViewer.tsx:58-97`
- Test: `components/card/QuestActionsMenu.test.tsx`, `components/card/CardInspector.test.tsx`, `components/card/PhotoViewer.test.tsx` ; e2e de référence (non modifié, validé en CI) : `e2e/journal.spec.ts:64` (Échap sur la visionneuse, l'inspecteur doit rester ouvert)

**Interfaces:**
- Consumes: `lockScroll`/`unlockScroll` (Task 1).
- Produces:
  - Chaque écouteur Échap imbriqué appelle `event.preventDefault()` **quand il consomme la touche** : menu « ⋯ » fermé, édition de quête annulée, panneau de découpage fermé, légende quittée ou visionneuse fermée.
  - `PhotoViewer` garde son écouteur en capture sur `window` (la logique « Escape ne ferme que la confirmation », l.90-92, reste telle quelle) ; il appelle aussi `preventDefault()` quand il traite Tab (sinon le piège de l'inspecteur reprendrait la main) ; son verrou du scroll local (l.61-64) est remplacé par `lockScroll()`/`unlockScroll()`.

- [ ] **Step 1: Write the failing tests.**
  - `CardInspector.test.tsx` : menu « ⋯ » ouvert + Échap → le menu se ferme, `onClose` n'est pas appelé ; édition de quête en cours + Échap → l'édition est annulée, l'inspecteur reste.
  - `PhotoViewer.test.tsx` : les tests existants restent verts ; ajouter : visionneuse ouverte dans un `Dialog` parent + Échap → seule la visionneuse se ferme ; démonter le `Dialog` parent alors que la visionneuse est ouverte → `document.body.style.overflow` revient à sa valeur d'origine.
- [ ] **Step 2: Run** `npx vitest run components/card/CardInspector.test.tsx components/card/PhotoViewer.test.tsx components/card/QuestActionsMenu.test.tsx` — Expected: les nouveaux tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** puis `npm run test:run` — Expected: PASS.
- [ ] **Step 5: Commit** — `fix: nested Escape handlers no longer close the inspector (#187)`.

---

### Task 4: Plein écran et reveal sur `Dialog`

**Files:**
- Modify: `components/card/CardFullscreen.tsx:55-80`, `components/card/CardFullscreen.module.css:6`
- Modify: `components/atelier/RevealOverlay.tsx:160-245`, `components/atelier/RevealOverlay.module.css:1-4`
- Modify: `e2e/card-fullscreen.spec.ts:28,31,36,51` et tout `getByRole('dialog')` non nommé restant dans `e2e/` (`grep -rn "getByRole('dialog')" e2e`)
- Test: `components/card/CardFullscreen.test.tsx`, `components/atelier/RevealOverlay.test.tsx`

**Interfaces:**
- Consumes: `Dialog` (Task 1).
- Produces:
  - `CardFullscreen` : `Dialog layer="viewer" label={`Vue plein écran : ${…}`}` (libellé actuel), focus initial sur « ← Retour » / « Fermer la vue plein écran » (bouton existant), Échap → `onClose`. Supprimer le `onKeyDown` local et le `z-index: 50` du module CSS (le `Dialog` porte la couche).
  - `RevealOverlay` : `Dialog layer="modal" label="Révélation de ta carte" closeOnBackdrop={false} onClose={phase === 'sequence' ? onSkip : onContinue}` (noms réels des gestionnaires « Passer » et « Continuer » du composant). Focus initial sur « Passer » ; quand « Continuer » apparaît, le focus s'y déplace. La live region `<p role="status" aria-live="polite">` existante reste dans le panneau. Supprimer `position: fixed; inset: 0; z-index: 50` du `.overlay` du module CSS si le `Dialog` le fournit (garder le reste du style). `RevealOverlay.module.css.test.ts` peut figer ces règles : l'adapter.

- [ ] **Step 1: Write the failing tests.**
  - `CardFullscreen.test.tsx` : à l'ouverture, le focus est dans le dialogue « Vue plein écran » ; Échap appelle `onClose` sans que le focus ait été placé à la main.
  - `RevealOverlay.test.tsx` : `getByRole('dialog', { name: 'Révélation de ta carte' })` ; focus initial sur « Passer » ; Échap pendant la séquence → même effet que « Passer » ; Échap à la fin → même effet que « Continuer » ; clic hors du panneau → rien.
- [ ] **Step 2: Run** `npx vitest run components/card/CardFullscreen.test.tsx components/atelier/RevealOverlay.test.tsx components/atelier/RevealOverlay.module.css.test.ts` — Expected: les nouveaux tests FAIL.
- [ ] **Step 3: Implement**, puis adapter `e2e/card-fullscreen.spec.ts` : l'inspecteur étant désormais un dialogue, cibler `getByRole('dialog', { name: /Vue plein écran/ })` au lieu de `getByRole('dialog')` (l.28, 31, 36, 51).
- [ ] **Step 4: Run** `npm run test:run` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat: fullscreen and reveal become modal dialogs (#187)`.

---

### Task 5: Zone de toasts permanente

**Files:**
- Modify: `components/ui/ToastProvider.tsx`, `components/ui/UpdateToast.tsx`, `app/layout.tsx`
- Test: `components/ui/ToastProvider.test.tsx`, `components/ui/UpdateToast.test.tsx`

**Interfaces:**
- Produces:
  - `ToastProvider({ children, persistent }: { children: ReactNode; persistent?: ReactNode })` — API `showToast(message, { action?, durationMs? })` et `useToast()` **inchangées**. Après montage, rend par `createPortal` sur `document.body` un conteneur `data-dialog-exempt` `fixed inset-x-4 z-[var(--z-toast)] md:inset-x-auto md:left-1/2 md:w-full md:max-w-md md:-translate-x-1/2`, posé à `bottom: calc(var(--app-bottom-inset, 0px) + 1rem)`, `flex flex-col gap-2`, qui contient toujours `<div role="status" aria-label="Notifications" aria-live="polite" aria-atomic="true">` (vide quand aucun toast). Le nom « Notifications » lève l'ambiguïté avec les autres `role="status"` en mode strict Playwright (un élément vide de taille nulle n'est pas exclu par `getByRole`). `persistent` est rendu en tête de pile, hors de la live region.
  - Minuteur : `onMouseEnter` et `onFocus` (capture du focus dans le toast) le suspendent en mémorisant le temps restant ; `onMouseLeave` et la perte du focus le relancent avec le temps restant.
  - `UpdateToast` : plus de `role="status"` ni de positionnement propre ; carte `rounded-md border border-surface-raised bg-surface px-4 py-3 text-sm shadow-lg`. `app/layout.tsx` : `<ToastProvider persistent={<UpdateToast />}>` (retirer `<UpdateToast />` de la fin).

- [ ] **Step 1: Write the failing tests** (`vi.useFakeTimers()`).
  - La live region `role="status"` existe **avant** tout toast.
  - `showToast('Coché')` → le texte apparaît dans la live region.
  - Survol pendant 2,5 s d'un toast de 3 s puis attente de 10 s → toujours visible ; `mouseLeave` puis 0,6 s → disparu.
  - Focus sur le bouton « Annuler » → minuteur suspendu ; `blur` → relancé.
  - La zone porte `data-dialog-exempt` et n'est pas un descendant du conteneur de rendu (`container.contains(zone) === false`).
  - `UpdateToast.test.tsx` : adapter (plus de `role="status"` propre) ; « Rafraîchir » reste un bouton.
- [ ] **Step 2: Run** `npx vitest run components/ui/ToastProvider.test.tsx components/ui/UpdateToast.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** puis `npm run test:run` (beaucoup de tests utilisent `useToast` via le provider) — Expected: PASS. Rendre non ambiguës **toutes** les specs qui font `getByRole('status')` sans nom : `e2e/next-quests.spec.ts:46` → `getByRole('status', { name: 'Notifications' })` ; `e2e/reveal-overlay.spec.ts:22,42,57,99,141,183` et **`e2e/smoke.spec.ts:52`** (le smoke ne tourne qu'après un déploiement en prod : une casse ici serait découverte après le merge) → cibler la live region du reveal, par exemple `page.getByRole('dialog', { name: 'Révélation de ta carte' }).getByRole('status')`. Vérifier avec `grep -rn "getByRole('status')" e2e` qu'il n'en reste aucune.
- [ ] **Step 5: Commit** — `feat: permanent toast region with pause on hover and focus (#187)`.

---

### Task 6: Pages d'état et titres de page

**Files:**
- Create: `components/ui/RouteLoading.tsx`, `components/ui/RouteError.tsx`, `components/ui/GlobalErrorContent.tsx`
- Create: `app/{exposition,reserve,pantheon,atelier,profil}/loading.tsx` et `error.tsx`, `app/error.tsx`, `app/not-found.tsx`, `app/global-error.tsx`
- Create: `app/login/layout.tsx`, `app/reset-password/layout.tsx`
- Modify: `app/layout.tsx:29-37` (`metadata.title`), `app/{exposition,reserve,pantheon,atelier,profil,offline}/page.tsx` et `app/dev/card-lab/page.tsx` (`export const metadata`)
- Test: `components/ui/RouteLoading.test.tsx`, `components/ui/RouteError.test.tsx`, `app/not-found.test.tsx`, `components/ui/GlobalErrorContent.test.tsx`, `app/metadata.test.ts`

**Interfaces:**
- Produces:
  - `RouteLoading(): JSX.Element` — `<div role="status" aria-live="polite">` centré avec `<Logo size={40} />` en `motion-safe:animate-pulse text-primary` et le texte `Chargement…`.
  - `RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }): JSX.Element` (`'use client'`) — `useEffect(() => console.error('[RouteError]', error), [error])` ; titre `Cette salle n'a pas pu s'ouvrir`, texte `Une erreur est survenue. Réessaie dans un instant.`, bouton `Réessayer` qui appelle `reset()` (classes primaires actuelles, le plan b le passera sur `Button`).
  - Chaque `loading.tsx` = `export default function Loading() { return <RouteLoading />; }` ; chaque `error.tsx` = `'use client'` + `RouteError`.
  - `app/not-found.tsx` : titre `Salle introuvable`, texte `Cette page n'existe pas ou a été déplacée.`, lien `Retour à l'Exposition` vers `/exposition`.
  - `app/global-error.tsx` (`'use client'`) : coquille `<html lang="fr"><body><GlobalErrorContent error={error} reset={reset} /></body></html>` avec `import './globals.css'` ; le contenu vit dans `components/ui/GlobalErrorContent.tsx` (testable sans rendre `<html>` dans un `div`) : titre `Atrium est indisponible`, texte `Une erreur empêche l'application de s'ouvrir. Réessaie dans un instant.`, bouton `Réessayer` → `reset()`, `console.error('[GlobalError]', error)`. Pas d'accès au cookie de thème (rendu jour, compromis assumé).
  - Titres : racine `title: { default: 'Atrium', template: '%s · Atrium' }` (`appleWebApp.title` reste `Atrium`) ; `metadata.title` = `Exposition`, `Réserve`, `Panthéon`, `Atelier`, `Profil`, `Hors ligne`, `Card Lab` ; `app/login/layout.tsx` → `Connexion`, `app/reset-password/layout.tsx` → `Nouveau mot de passe` (layouts qui ne rendent que `children`).

- [ ] **Step 1: Write the failing tests.**
  - `RouteError.test.tsx` : le clic sur « Réessayer » appelle `reset` ; `console.error` est appelé avec l'erreur.
  - `RouteLoading.test.tsx` : `getByRole('status')` contient « Chargement… ».
  - `app/not-found.test.tsx` : titre « Salle introuvable » et lien vers `/exposition`.
  - `components/ui/GlobalErrorContent.test.tsx` : rend le titre « Atrium est indisponible » et « Réessayer » → `reset` ; `console.error` appelé.
  - `app/metadata.test.ts` : importer les `metadata` de la racine et des pages listées, vérifier les titres exacts ci-dessus et le `template` `'%s · Atrium'`.
- [ ] **Step 2: Run** `npx vitest run components/ui/RouteLoading.test.tsx components/ui/RouteError.test.tsx app/not-found.test.tsx components/ui/GlobalErrorContent.test.tsx app/metadata.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** Si l'import d'une page serveur dans `metadata.test.ts` tire Supabase ou `next/headers`, mocker ces modules dans le test (patron des tests existants), sans changer le code des pages.
- [ ] **Step 4: Run** puis `npm run test:run`, `npm run lint`, `npx tsc --noEmit` — Expected: vert.
- [ ] **Step 5: Documentation** : `CLAUDE.md` nouvelle entrée « Dialogues modaux = `Dialog` + pile `dialog-stack` (issue #187) » (portal, `inert` sauf `data-dialog-exempt`, Échap sur `window` en bouillonnement qui ignore `defaultPrevented`, **tout écouteur Échap imbriqué doit appeler `preventDefault()`**, couches `--z-*`, toasts exemptés et posés sur `--app-bottom-inset`) ; `components/card/CLAUDE.md` : l'inspecteur est un `role="dialog"` ; `DESIGN.md` §5 : toasts (zone, pause, largeur) et pages d'état.
- [ ] **Step 6: Commit** — `feat: route loading, error, not-found and page titles (#187)` puis `docs: document modal dialogs and toasts (#187)`.
