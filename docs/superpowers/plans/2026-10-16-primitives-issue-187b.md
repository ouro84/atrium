# Primitives d'interface et modales accessibles — PR b/2 : `Button`, `Field`, cibles de 44 px (issue #187) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer les ~20 boutons primaires et ~30 champs recopiés par des primitives communes `Button` et `Field` (`Input`, `Select`, `Textarea`, `CheckboxField`), avec des cibles d'au moins 44 px partout et des champs en 16 px sur mobile.

**Architecture:** `components/ui/Button.tsx` exporte `buttonClasses()` (pur, testable, réutilisé pour les `Link` stylés en bouton) et `Button`. `components/ui/Field.tsx` exporte `Field` (label, aide, erreur, ids reliés) et les contrôles stylés `Input`, `Select`, `Textarea`, `CheckboxField`. Puis migration fichier par fichier, sans changer un seul libellé ni un seul nom accessible.

**Tech Stack:** React 19 (ref en prop), TypeScript strict, Tailwind CSS v4, Vitest + Testing Library, Playwright (CI).

**Spec:** issue #187 (« bouton primaire recopié ~15 fois, champs ~12 fois en 3 variantes », « cibles ≥ 44 px : sous-étapes ~25 px, onglets de stade 32 px, selects ~30 px, boutons de catégorie ~26 px », « champs en 16 px sur mobile (zoom iOS), bordures de champ ≥ 3:1 ») · `DESIGN.md` §5 Buttons (l.237-240) et Inputs (l.294-299). Plan a : `2026-10-16-modales-accessibles-issue-187a.md` (déjà exécuté sur la branche parente).

**Décisions prises avant le plan (grilling validé par l'utilisateur le 2026-10-16) :**
- `Button` : variantes `primary | secondary | danger | quiet`, **une seule taille** `min-h-11`, plus `buttonClasses()` pour les `Link`.
- `quiet` couvre l'actuel « danger ghost » et les boutons texte, via un ton : `tone?: 'neutral' | 'primary' | 'danger'` (défaut `neutral`, ignoré hors `quiet`).
- `Field` habille `Input`, `Select`, `Textarea` ; **une seule densité** `min-h-11`, texte `text-base md:text-sm` (16 px sur mobile : plus de zoom iOS). Les filtres compacts à 30 px disparaissent. Une teinte `inline` pour l'édition en ligne (`QuestEditor`, `QuestSplitPanel`).
- **Cases à cocher** : la case garde sa taille visuelle, son `label` donne une zone de tap de 44 px.
- **44 px à toutes les tailles d'écran**, pas seulement sur mobile.
- Ordre de merge : cette PR passe **en dernier**, après #189, #186, #188 et 187a. Le coordinateur, au rebase, fait passer par `Button`/`Field` les boutons ajoutés par ces PR (ex. `SessionSection` de #189).

## Global Constraints

- Branche `feat/primitives-187b` créée **depuis la tête de `feat/modales-187a`**. Jamais de commit sur `main`. **Ne pas pousser.** Commiter ce plan avec la Task 1.
- Commits `type: description courte`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- TypeScript strict, jamais `any`. Couleurs : jetons uniquement ; `ring-offset-void` pour un anneau décalé.
- **Aucun libellé, `aria-label`, `name`, `id`, `type` ni gestionnaire ne change** pendant la migration : seules les classes et la balise passent par la primitive. Les specs e2e ciblent ces noms.
- **Ne pas toucher** : `components/ui/AppNav.tsx` et `TabBar.tsx` (propriété de #189 ; le coordinateur migrera au rebase), `ThemeSetting` (choix radio stylés, à part), les onglets de contenu du profil `StatsClient` hors taille.
- Un test existant qui fige une classe (ex. `ThemeSetting.test.tsx:34` `min-h-11`, `CardJournal.test.tsx:67`) doit rester vrai ; ne pas l'affaiblir.
- Vérifications locales : `npx vitest run <fichier>`, `npm run test:run`, `npm run lint`, `npx tsc --noEmit`. **Pas de Playwright en local.**

## Review Focus

- **Bouton dans un formulaire sans `type`** : `Button` doit valoir `type="button"` par défaut, sinon un bouton « Annuler » soumettrait le formulaire → test Task 1 ; les boutons de soumission existants passent `type="submit"` explicitement (Task 2).
- **Bouton désactivé pendant une action** (`disabled` + `aria-busy`) : apparence `opacity-50` et `cursor-not-allowed`, clic sans effet → test Task 1.
- **Champ en erreur** (login, Atelier, catégories) : l'erreur est annoncée et reliée au champ (`aria-describedby`, `aria-invalid`) → test Task 1, migration Task 2.
- **Sous-étape cochée au doigt sur mobile** : la zone de tap de la ligne mesure au moins 44 px sans changer l'alignement des quêtes → `CheckboxField`/libellé `min-h-11` (Task 3, e2e).
- **Formulaire Atelier sur iPhone** : aucun zoom à la mise au point d'un champ → `text-base` sous `md` partout (Task 2, vérifié par un test de classes sur `Input`/`Select`/`Textarea`).

---

### Task 1: Primitives `Button` et `Field`

**Files:**
- Create: `components/ui/Button.tsx`, `components/ui/Field.tsx`
- Test: `components/ui/Button.test.tsx`, `components/ui/Field.test.tsx`
- Copy: ce plan dans `docs/superpowers/plans/` s'il n'y est pas déjà

**Interfaces:**
- Produces:
  ```ts
  type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'quiet';
  type ButtonTone = 'neutral' | 'primary' | 'danger';
  interface ButtonStyleOptions { variant?: ButtonVariant; tone?: ButtonTone; fullWidth?: boolean; className?: string }
  function buttonClasses(options?: ButtonStyleOptions): string;
  function Button(props: React.ButtonHTMLAttributes<HTMLButtonElement> & ButtonStyleOptions & { ref?: React.Ref<HTMLButtonElement> }): JSX.Element; // type="button" par défaut

  type FieldTone = 'surface' | 'inline';
  interface FieldControlProps { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }
  function Field(props: { label: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode; id?: string; labelClassName?: string; children: (control: FieldControlProps) => React.ReactNode }): JSX.Element;
  function Input(props: React.InputHTMLAttributes<HTMLInputElement> & { tone?: FieldTone; ref?: React.Ref<HTMLInputElement> }): JSX.Element;
  function Select(props: React.SelectHTMLAttributes<HTMLSelectElement> & { tone?: FieldTone; ref?: React.Ref<HTMLSelectElement> }): JSX.Element;
  function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { tone?: FieldTone; ref?: React.Ref<HTMLTextAreaElement> }): JSX.Element;
  function CheckboxField(props: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: React.ReactNode; labelClassName?: string; ref?: React.Ref<HTMLInputElement> }): JSX.Element;
  ```
- Classes (valeurs fixées) :
  - Base bouton : `inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50` (+ `w-full` si `fullWidth`).
  - `primary` : `bg-primary text-on-primary hover:opacity-90` · `secondary` : `border border-surface-raised text-ink hover:bg-surface-raised` · `danger` : `bg-danger text-on-danger hover:opacity-90` · `quiet` + `neutral` : `text-muted hover:bg-surface-raised hover:text-ink` · `quiet` + `primary` : `text-primary hover:bg-primary/10` · `quiet` + `danger` : `text-muted hover:bg-danger/10 hover:text-danger`.
  - Contrôle `surface` : `min-h-11 w-full rounded-md border border-border-input bg-surface px-3 text-base text-ink md:text-sm focus:border-primary focus:outline-none disabled:opacity-50 read-only:opacity-60` ; `inline` : même chose avec `bg-void` ; `Textarea` ajoute `py-2`.
  - `CheckboxField` : `<label className="inline-flex min-h-11 cursor-pointer items-center gap-3">` + `<input type="checkbox" className="h-4 w-4 rounded border-border-input accent-primary">` + libellé.
  - `Field` : `useId()` si `id` absent ; aide `id={`${id}-hint`}`, erreur `id={`${id}-error`}` en `text-danger text-sm` avec `role="alert"` ; `aria-describedby` = ids présents joints par un espace ; `aria-invalid` seulement si `error`.

- [ ] **Step 1: Write the failing tests.**
  - `Button.test.tsx` : `buttonClasses()` contient `bg-primary` et `min-h-11` ; `buttonClasses({ variant: 'quiet', tone: 'danger' })` contient `hover:text-danger` et pas `bg-primary` ; `<Button>OK</Button>` a `type="button"` ; `<Button type="submit">` garde `submit` ; `disabled` empêche `onClick` ; `className` est ajoutée en dernier.
  - `Field.test.tsx` : `getByLabelText('Email')` trouve l'`Input` ; avec `hint` et `error`, `aria-describedby` contient les deux ids et `aria-invalid="true"` ; l'erreur a `role="alert"` ; `Input`, `Select`, `Textarea` ont `text-base` et `md:text-sm` ; `tone="inline"` donne `bg-void` ; `CheckboxField` est cochable par clic sur son libellé et son `label` a `min-h-11`.
- [ ] **Step 2: Run** `npx vitest run components/ui/Button.test.tsx components/ui/Field.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `feat: Button and Field primitives (#187)`.

---

### Task 2: Migration des boutons et des champs

**Files (modifier, dans cet ordre, un commit par groupe) :**
- Entrée : `app/login/page.tsx`, `app/reset-password/page.tsx`
- Profil : `components/profil/IdentiteClient.tsx`, `ReferentielsClient.tsx`, `DodojoClient.tsx`
- Atelier : `components/atelier/AtelierForm.tsx` (les champs `bg-surface-raised` passent en `surface`)
- Salles : `components/card/ExpositionClient.tsx`, `ReserveClient.tsx`, `PantheonClient.tsx`, `NextQuestsPanel.tsx`
- Inspecteur : `components/card/CardInspector.tsx`, `CardJournal.tsx`, `PhotoViewer.tsx`, `QuestEditor.tsx` (constantes l.39-41 → `tone="inline"`), `QuestSplitPanel.tsx` (l.32, l.38)
- UI : `components/ui/ConfirmDialog.tsx` (Annuler = `secondary`, confirmer = `danger`), `components/ui/UpdateToast.tsx` (« Rafraîchir » = `primary`), `components/ui/ToastProvider.tsx` (action = `quiet` + `primary`), `components/ui/RouteError.tsx`, `app/not-found.tsx` (lien = `buttonClasses({ variant: 'primary' })`), `app/global-error.tsx`
- Dev : `components/dev/CardLabClient.tsx`
- Test: les tests existants de chaque fichier

**Interfaces:**
- Consumes: `Button`, `buttonClasses`, `Field`, `Input`, `Select`, `Textarea`, `CheckboxField` (Task 1).
- Correspondances : bouton plein `bg-primary` → `primary` ; bordé `border-surface-raised text-muted` (ghost) → `secondary` ; `bg-danger` → `danger` ; `hover:text-danger` / `hover:border-danger-dim` (danger ghost : Réserve l.129, inspecteur l.601, catégories l.137) → `quiet` + `danger` ; `text-primary hover:bg-primary/10` → `quiet` + `primary` ; bouton sur voile de `PhotoViewer` (`bg-on-scrim/10 hover:bg-danger`, l.212) **reste tel quel** (contraste sur `scrim`, hors palette des primitives). Champ formulaire → `Field` + `Input`/`Select`/`Textarea` ; filtres compacts → `Select` (taille standard) ; édition en ligne → `tone="inline"`.

- [ ] **Step 0: Inventaire des soumissions.** `Button` vaut `type="button"` par défaut : un `<button>` de soumission sans `type` cesserait de soumettre une fois migré (« Se connecter » casserait `e2e/auth.setup.ts`, donc **toute** la CI e2e). Lister tous les `<button` sans attribut `type` situés dans un `<form>` (`grep -rn "<button" app components --include=*.tsx | grep -v "type="`, puis vérifier le `<form>` parent) et écrire la liste dans le rapport. Pour chaque formulaire concerné (login, reset, Identité, catégories, Atelier « Invoquer la carte », éditeurs de quête, légende de photo, Session), ajouter **avant** la migration un test qui soumet au clic et vérifie l'appel du gestionnaire ou de l'action ; il doit passer avant et après.
- [ ] **Step 1:** Pour chaque groupe, remplacer balises et classes, garder libellés, `aria-*`, `name`, `type`, gestionnaires. Chaque bouton de l'inventaire du Step 0 prend `type="submit"` explicitement.
- [ ] **Step 2: Run** après chaque groupe `npx vitest run <fichiers de test du groupe>` — Expected: PASS ; corriger le composant, pas le test, sauf un test qui figeait une classe désormais portée par la primitive (le remplacer par une assertion équivalente sur la primitive).
- [ ] **Step 3:** Vérifier qu'il ne reste plus de bouton recopié, quel que soit l'ordre des classes : `grep -rnE "bg-primary|bg-danger|border-surface-raised.*text-muted" app components --include=*.tsx | grep -v test | grep -v "Button\|buttonClasses"` — Expected: seulement `AppNav.tsx`/`TabBar.tsx` (#189, hors périmètre), les primitives elles-mêmes et les usages non-bouton (pastilles, onglets actifs) justifiés un par un dans le rapport.
- [ ] **Step 4: Run** `npm run test:run`, `npm run lint`, `npx tsc --noEmit` — Expected: vert.
- [ ] **Step 5: Commit** par groupe — `refactor: use Button and Field in <groupe> (#187)`.

---

### Task 3: Cibles de 44 px restantes

**Files:**
- Modify: `components/card/CardInspector.tsx:501-520` (onglets de stade), `:642-660` (onglets de contenu), `:740-820` (cases de quête et de sous-étape), `components/card/QuestEditor.tsx:293,341`, `components/card/ReserveClient.tsx:202`, `components/profil/StatsClient.tsx:15-30`, `components/profil/ReferentielsClient.tsx` (boutons de catégorie)
- Modify: `e2e/touch-targets.spec.ts`
- Test: `components/card/CardInspector.test.tsx` (aucune régression), `e2e/touch-targets.spec.ts` (CI)

**Interfaces:**
- Consumes: `CheckboxField` (Task 1) pour les cases ; `min-h-11` (et `min-w-11` pour un bouton carré) sur les `role="tab"`.

- [ ] **Step 1:** Onglets (`role="tab"`) : `min-h-11` (et `min-w-11` pour les onglets de stade), sans changer `aria-selected`, `id`, `aria-controls`. Cases à cocher de quête, de sous-étape et du filtre Réserve : `CheckboxField` ou libellé enveloppant `min-h-11`, case visuelle inchangée. Boutons de catégorie : `Button` (`secondary` ou `quiet`).
- [ ] **Step 2:** `e2e/touch-targets.spec.ts` : ajouter, en 390×844, « onglets de stade de l'inspecteur ≥ 44 px de haut » et « filtre de la Réserve ≥ 44 px de haut » (cartes déjà seedées par le `beforeAll`) ; et « libellé de sous-étape ≥ 44 px de haut » avec une carte `seedCardWithSteps` (`e2e/helpers/admin.ts`). Ne pas toucher au test du hamburger (#189 l'aura déjà remplacé ; au rebase, garder la version de #189).
- [ ] **Step 3: Run** `npm run test:run`, `npm run lint`, `npx tsc --noEmit` — Expected: vert.
- [ ] **Step 4: Documentation** : `DESIGN.md` §5 Buttons et Inputs réécrits autour des primitives (variantes, tons, taille unique 44 px, champs 16 px sous `md`, `CheckboxField`) ; `CLAUDE.md` : entrée « Primitives `Button`/`Field` (issue #187) » — tout nouveau bouton ou champ passe par elles, `buttonClasses()` pour un `Link`, aucune cible sous 44 px.
- [ ] **Step 5: Commit** — `feat: 44px touch targets for tabs and checkboxes (#187)` puis `docs: document Button and Field primitives (#187)`.
