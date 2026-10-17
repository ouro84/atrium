# Profil restructuré (issue #196) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faire de `/profil` une page en sections titrées (Identité, Statistiques, Apparence, Catégories, Dodojo, Session) avec un seul CTA primaire par section, des catégories lisibles sur mobile, des statistiques en barres et un avatar pourpre.

**Architecture:** Une primitive de section (`ProfilSection` : `section` + `h2` + filet gravé) remplace les `div` à plat de `app/profil/page.tsx`. Le contenu se pose directement sur le voile de l'atrium (pas de panneau). Statistiques : une vue unique en HTML (le SVG et les onglets disparaissent). Catégories : une liste responsive avec un interrupteur `role="switch"` (le tableau disparaît). L'avatar devient pourpre partout (`getAvatarColor` supprimé).

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS v4, Vitest + Testing Library, Playwright (CI seulement).

**Spec:** issue #196 (`gh issue view 196 --comments`) · audit #152, constat G21 (profil « désorganisé », « 4 CTA primaires de même poids », « en-têtes de tableau superposés, 20 boutons empilés », « statistiques brutes sans barre ») · `CLAUDE.md` racine (primitives `Button`/`Field`, jetons de couleur, `RoomTitle`) · `DESIGN.md` §5.

**Décisions prises avant le plan (grilling validé par l'utilisateur le 2026-10-17) :**
- **Ordre des sections** : Identité, Statistiques, Apparence, Catégories, Dodojo, Session. Chaque section = `<section aria-labelledby>` + `h2` ; les noms accessibles « Statistiques », « Apparence », « Dodojo » doivent rester exacts (e2e `profil-stats`, `theme`, `dodojo` font `getByRole('region', { name })`).
- **Pas de panneau de pierre** : contenu sur le voile, `h2` en Cinzel, filet gravé fin au-dessus de chaque section (`border-t border-engrave/25`), grand espacement. Colonne unique `max-w-3xl` sous la frise `RoomTitle` (inchangée). Une feuille unique translucide derrière la colonne n'est ajoutée **que** si les captures du coordinateur montrent un défaut de lisibilité : ne pas l'ajouter.
- **Un seul CTA primaire par section** (= un seul `Button variant="primary"` visible par section et par état). Identité : « Enregistrer » primaire ; le changement de mot de passe passe dans un `<details>` « Changer le mot de passe » avec un bouton `secondary`.
- **Avatar pourpre** : `bg-primary text-on-primary` sur le profil et dans `AppNav` ; `getAvatarColor` et `AVATAR_COLORS` sont supprimés (`getInitials` reste).
- **Catégories** : une seule liste responsive (mobile et desktop). Ligne = nom, pastille de type (aplat `bg-type-x` + texte `text-type-x-ink` + icône `TYPE_ICONS`), interrupteur « Active » (`role="switch"`, 44 px), « Supprimer » en `Button variant="quiet" tone="danger"`. Catégorie inactive : nom en `text-muted`. Formulaire d'ajout en tête : « Ajouter » est le seul primaire.
- **Statistiques** : vue unique, sans onglets. Trois chiffres clés en Cinzel (cartes créées, cartes archivées, heures investies), barres horizontales HTML par rareté (pourpre `bg-primary`, valeur en texte au bout), puis barres par catégorie. `StatsChart` est supprimé.
- Les compteurs d'en-tête d'Identité (« N cartes au Panthéon », « N catégories actives ») disparaissent : le premier fait doublon avec les statistiques, le second passe en ligne d'intro de la section Catégories (« N actives sur M »). La requête `activeResult` et `archivedResult` de `page.tsx` sont donc retirées (les valeurs se calculent depuis `categories` et `stats`).

## Global Constraints

- Branche `feat/profil-196` depuis `main` à jour ; jamais de commit sur `main`. **Ne pas pousser.**
- Copier ce plan dans le worktree (`docs/superpowers/plans/2026-10-17-profil-restructure-issue-196.md`) et le commiter avec la Task 1. `npm ci` si `node_modules` est absent.
- Commits `type: description courte`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- TypeScript strict, jamais `any`, jamais de `try/catch` vide. Textes affichés en français.
- **Couleurs : jetons uniquement** (`text-ink`, `text-muted`, `bg-primary`, `text-on-primary`, `border-engrave/25`, `bg-type-*` + `text-type-*-ink`). Aucun hex, aucun `oklch()` littéral, aucun `dark:`. Une couleur de type n'est jamais un texte posé sur le fond (aplat + `-ink` seulement).
- Tout bouton passe par `components/ui/Button.tsx`, tout champ par `components/ui/Field.tsx` (exception admise : l'interrupteur `role="switch"`, qui n'est pas un bouton d'action ; il garde une cible ≥ 44 × 44 px).
- **Ne pas toucher** : `components/card/**` (#153 en parallèle). En particulier, continuer d'importer `TYPE_LABELS` et `TYPE_ICONS` depuis `@/components/card/CardBase` (ne pas les déplacer).
- **Ne pas modifier** `ThemeSetting.tsx` ni `DodojoClient.tsx` au-delà de ce que le plan demande (libellés « Auto/Jour/Nuit », « Connecter Dodojo », lien « Ouvrir Dodojo » vérifiés en e2e).
- Vérifications locales : `npx vitest run <fichier>`, `npm run test:run`, `npm run lint`, `npx tsc --noEmit`. **Pas de Playwright en local** (les specs e2e modifiées tournent en CI). Aucune écriture en base, aucun appel payant. Ne jamais copier `.env.local` dans le worktree.

## Review Focus

- **Aucune carte archivée** (compte neuf) : la section Statistiques affiche les trois chiffres à 0 et une phrase « Aucune carte au Panthéon pour l'instant. » au lieu de barres vides → test dans Task 3.
- **Nom de catégorie long** (« Électronique embarquée et domotique ») à 390 px : la ligne passe à la ligne sans déborder ni chevaucher l'interrupteur → classes `min-w-0` + `break-words` sur le nom, vérifié sur capture par le coordinateur ; test de structure dans Task 4 (le nom est dans son propre élément).
- **Interrupteur au clavier** : Espace/Entrée basculent l'état (bouton natif), `aria-checked` suit la valeur serveur après `router.refresh()` → test dans Task 4.
- **Catégorie « Sans catégorie »** dans les stats (carte archivée sans catégorie) : apparaît comme une barre comme les autres → test dans Task 3.
- **Un seul primaire par section** : vérifié par un test par composant (Tasks 2, 3, 4) et un test de page (Task 5) qui compte les boutons primaires par section. **Détection d'un bouton primaire** partout : `const isPrimary = (b: HTMLElement) => /(?:^|\s)bg-primary(?:\s|$)/.test(b.className)` (un `quiet tone="primary"` porte `hover:bg-primary/10`, qui ne doit pas compter). Dans Apparence, `ThemeSetting` pose `bg-primary` sur l'option pressée : une seule à la fois, ce n'est pas une violation.

---

### Task 1: Avatar pourpre, `getAvatarColor` supprimé

**Files:**
- Modify: `lib/profile.ts`, `lib/profile.test.ts`
- Modify: `components/ui/AppNav.tsx:5,25` (et l'endroit où `avatarColor` est utilisé)
- Modify: `components/profil/IdentiteClient.tsx:5,32,76`
- Test: `components/ui/AppNav.test.tsx` (vérifier s'il asserte une classe de couleur ; adapter)

**Interfaces:**
- Produces: `lib/profile.ts` n'exporte plus que `getInitials(firstName?, lastName?, email?): string`. Classe d'avatar commune : `AVATAR_CLASSES = 'bg-primary text-on-primary'`, exportée depuis `lib/profile.ts`.

- [ ] **Step 1 : test** — dans `lib/profile.test.ts`, remplacer le `describe('getAvatarColor')` par :

```ts
describe('AVATAR_CLASSES', () => {
  it('avatar pourpre unique, jamais une couleur de type (#196)', () => {
    expect(AVATAR_CLASSES).toBe('bg-primary text-on-primary');
    expect(AVATAR_CLASSES).not.toMatch(/type-/);
  });
});
```

- [ ] **Step 2 : lancer** `npx vitest run lib/profile.test.ts` → FAIL (`AVATAR_CLASSES` absent).
- [ ] **Step 3 : implémenter** — supprimer `AVATAR_COLORS` et `getAvatarColor`, exporter `AVATAR_CLASSES`. Remplacer les deux usages (`AppNav.tsx`, `IdentiteClient.tsx`). `grep -rn "getAvatarColor\|AVATAR_COLORS" app components lib` doit être vide.
- [ ] **Step 4 : lancer** `npx vitest run lib/profile.test.ts components/ui/AppNav.test.tsx components/profil/IdentiteClient.test.tsx` → PASS.
- [ ] **Step 5 : commit** `feat: avatar pourpre unique (#196)`.

### Task 2: Identité — un seul primaire, mot de passe repliable

**Files:**
- Modify: `components/profil/IdentiteClient.tsx`
- Test: `components/profil/IdentiteClient.test.tsx`

**Interfaces:**
- Produces: `IdentiteClient({ email, createdAt, firstName, lastName })` — les props `archivedCount` et `activeCategoriesCount` sont **supprimées**.

- [ ] **Step 1 : tests** (ajouter ; adapter les existants qui cassent : `IdentiteClient.test.tsx:20-21,31-36` — I-01 passe les props supprimées et attend « 3 » et « 10 » : retirer props et assertions ; `:70,81` — I-04/I-05 cliquent le bouton `'Changer le mot de passe'` : ouvrir d'abord le `summary`, puis cibler le bouton « Mettre à jour le mot de passe ») :

```ts
it('un seul bouton primaire visible : « Enregistrer » (#196)', () => {
  render(<IdentiteClient email="a@b.c" createdAt="2026-07-01T00:00:00Z" firstName="" lastName="" />);
  const primaries = screen.getAllByRole('button').filter(isPrimary);
  expect(primaries.map(b => b.textContent)).toEqual(['Enregistrer']);
});

it('le changement de mot de passe est replié dans « Changer le mot de passe », bouton secondaire', async () => {
  render(<IdentiteClient email="a@b.c" createdAt="2026-07-01T00:00:00Z" firstName="" lastName="" />);
  const summary = screen.getByText('Changer le mot de passe', { selector: 'summary' });
  expect(summary.closest('details')).not.toHaveAttribute('open');
  await userEvent.click(summary);
  const submit = screen.getByRole('button', { name: 'Mettre à jour le mot de passe' });
  expect(submit.className).not.toContain('bg-primary');
});

it('n’affiche plus les compteurs Panthéon / catégories (déplacés)', () => {
  render(<IdentiteClient email="a@b.c" createdAt="2026-07-01T00:00:00Z" firstName="" lastName="" />);
  expect(screen.queryByText(/cartes au Panthéon/)).not.toBeInTheDocument();
});
```

- [ ] **Step 2 : lancer** `npx vitest run components/profil/IdentiteClient.test.tsx` → FAIL.
- [ ] **Step 3 : implémenter** — en-tête : avatar 64 px (`AVATAR_CLASSES`), email, « Membre depuis … ». Formulaire nom/prénom + « Enregistrer » (primaire, `type="submit"`). Puis `<details>` avec `<summary>` « Changer le mot de passe » (cible ≥ 44 px : `min-h-11 flex items-center cursor-pointer`), contenant le formulaire mot de passe et un `Button variant="secondary" type="submit"` « Mettre à jour le mot de passe ». Erreurs et `form.reset()` inchangés.
- [ ] **Step 4 : lancer** le même test → PASS.
- [ ] **Step 5 : commit** `feat: identité avec un seul CTA primaire (#196)`.

### Task 3: Statistiques — vue unique en barres

**Files:**
- Modify: `components/profil/StatsClient.tsx`, `components/profil/StatsClient.test.tsx`
- Delete: `components/profil/StatsChart.tsx`, `components/profil/StatsChart.test.tsx`
- Create: `components/profil/StatBars.tsx` (barres réutilisées pour rareté et catégorie)
- Modify: `e2e/profil-stats.spec.ts`

**Interfaces:**
- Consumes: `CardStats` de `lib/stats.ts` (inchangé).
- Produces: `StatBars({ label, items }: { label: string; items: { key: string; label: string; value: number }[] })` — `<ul aria-label={label}>` ; chaque `li` contient le libellé, une barre décorative (`aria-hidden`, largeur `value / max * 100 %`, minimum visuel 2 % si `value > 0`, `bg-primary`, piste `bg-primary/15`) et la valeur en texte.

- [ ] **Step 1 : tests** dans `StatsClient.test.tsx` (remplacer les tests d'onglets) :

```ts
it('vue unique : plus d’onglets Chiffres/Graphique (#196)', () => {
  render(<StatsClient stats={stats} />);
  expect(screen.queryByRole('tab')).not.toBeInTheDocument();
});

it('trois chiffres clés', () => {
  render(<StatsClient stats={stats} />);
  expect(screen.getByText('cartes créées')).toBeInTheDocument();
  expect(screen.getByText('cartes archivées')).toBeInTheDocument();
  expect(screen.getByText('h investies')).toBeInTheDocument();
});

it('barres par rareté : 4 entrées SR→LR avec leur valeur en texte', () => {
  render(<StatsClient stats={stats} />);
  const list = screen.getByRole('list', { name: 'Cartes archivées par rareté' });
  expect(within(list).getAllByRole('listitem').map(li => li.textContent)).toEqual(['SR1', 'SSR0', 'UR2', 'LR0']);
});

it('barres par catégorie, « Sans catégorie » compris', () => {
  render(<StatsClient stats={{ ...stats, byCategory: [{ category: 'Bricolage', count: 2 }, { category: 'Sans catégorie', count: 1 }] }} />);
  const list = screen.getByRole('list', { name: 'Cartes archivées par catégorie' });
  expect(within(list).getByText('Sans catégorie')).toBeInTheDocument();
});

it('aucune carte archivée → phrase d’état vide, aucune liste de barres', () => {
  render(<StatsClient stats={{ totalCreated: 0, totalArchived: 0, totalHours: 0, byRarity: { SR: 0, SSR: 0, UR: 0, LR: 0 }, byCategory: [] }} />);
  expect(screen.getByText('Aucune carte au Panthéon pour l’instant.')).toBeInTheDocument();
  expect(screen.queryByRole('list')).not.toBeInTheDocument();
});
```

(`stats` fixture : `totalCreated: 5, totalArchived: 3, totalHours: 12, byRarity: { SR: 1, SSR: 0, UR: 2, LR: 0 }, byCategory: [{ category: 'Bricolage', count: 3 }]`. Le `textContent` d'un `li` = libellé + valeur, sans espace : la barre décorative n'a pas de texte.)

- [ ] **Step 2 : lancer** `npx vitest run components/profil/StatsClient.test.tsx` → FAIL.
- [ ] **Step 3 : implémenter** `StatBars` puis `StatsClient` : rangée de trois chiffres dans un `<dl>` ou des `<div>` (**jamais** un `<ul>`, sinon le test d'état vide casse) (`font-display text-2xl text-ink` + libellé `text-muted`), puis `StatBars label="Cartes archivées par rareté"` (ordre `VALID_RARITIES`), puis `StatBars label="Cartes archivées par catégorie"`. État vide si `totalArchived === 0`. Supprimer `StatsChart` et son test.
- [ ] **Step 4 : lancer** le même test → PASS.
- [ ] **Step 5 : e2e** — réécrire le test de `e2e/profil-stats.spec.ts` (seed inchangé) : dans la région « Statistiques », `cartes archivées`, `h investies` visibles ; `getByRole('list', { name: 'Cartes archivées par rareté' })` contient `UR` et `SR` ; `getByRole('list', { name: 'Cartes archivées par catégorie' })` contient `Bricolage` ; aucun `tab`. Titre du test : `Profil : statistiques en vue unique, barres par rareté et par catégorie (#196)`.
- [ ] **Step 6 : commit** `feat: statistiques du profil en barres (#196)`.

### Task 4: Catégories — liste responsive et interrupteur

**Files:**
- Modify: `components/profil/ReferentielsClient.tsx`, `components/profil/ReferentielsClient.test.tsx`

**Interfaces:**
- Consumes: `createCategory`, `toggleCategoryActive(id, isActive)`, `deleteCategory(id)` de `lib/referentiels-actions` (inchangés) ; `TYPE_LABELS`, `TYPE_ICONS` de `@/components/card/CardBase`.
- Produces: `ReferentielsClient({ initialCategories })` (signature inchangée). Ligne d'intro : « {actives} actives sur {total} » (`{total}` = `initialCategories.length`).

- [ ] **Step 1 : tests** (remplacer ceux qui ciblent `table`/`columnheader` et les boutons « Désactiver X ») :

```ts
it('liste, pas de tableau (#196)', () => {
  render(<ReferentielsClient initialCategories={cats} />);
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(screen.getByRole('list', { name: 'Catégories' })).toBeInTheDocument();
});

it('chaque catégorie a un interrupteur « Active » qui reflète is_active', () => {
  render(<ReferentielsClient initialCategories={cats} />);
  expect(screen.getByRole('switch', { name: 'Bricolage active' })).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByRole('switch', { name: 'Peinture active' })).toHaveAttribute('aria-checked', 'false');
});

it('cliquer l’interrupteur appelle toggleCategoryActive avec la valeur inverse', async () => {
  render(<ReferentielsClient initialCategories={cats} />);
  await userEvent.click(screen.getByRole('switch', { name: 'Bricolage active' }));
  expect(toggleCategoryActive).toHaveBeenCalledWith('cat-1', false);
});

it('pastille de type : libellé lisible, aplat + -ink', () => {
  render(<ReferentielsClient initialCategories={cats} />);
  const chip = within(screen.getByRole('list', { name: 'Catégories' })).getByText('Terre');
  expect(chip.closest('[data-type-chip]')?.className).toMatch(/bg-type-earth.*text-type-earth-ink|text-type-earth-ink.*bg-type-earth/);
});

it('« Ajouter » est le seul bouton primaire de la section', () => {
  render(<ReferentielsClient initialCategories={cats} />);
  const primaries = screen.getAllByRole('button').filter(isPrimary);
  expect(primaries.map(b => b.textContent)).toEqual(['Ajouter']);
});

it('intro « N actives sur M »', () => {
  render(<ReferentielsClient initialCategories={cats} />);
  expect(screen.getByText('1 active sur 2')).toBeInTheDocument();
});
```

(`cats` : `cat-1` Bricolage / EARTH / actif, `cat-2` Peinture / WATER / inactif. Accord : « 1 active », « 2 actives ».) Garder les tests existants de suppression (confirmation) et d'erreur, en adaptant le sélecteur au nom `Supprimer Bricolage`.

- [ ] **Step 2 : lancer** `npx vitest run components/profil/ReferentielsClient.test.tsx` → FAIL.
- [ ] **Step 3 : implémenter** — formulaire d'ajout inchangé (Nom, Élément, « Ajouter »). Intro `<p className="text-muted">`. Liste `<ul aria-label="Catégories">` ; chaque `li` en `flex flex-wrap items-center gap-3 border-t border-engrave/15 py-2` : nom (`min-w-0 flex-1 break-words`, `text-muted` si inactif), pastille `data-type-chip` (`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-type-{x} text-type-{x}-ink` avec l'icône), interrupteur, « Supprimer ». Table de classes de pastille statique par type (Tailwind ne voit pas les classes construites dynamiquement) : `const TYPE_CHIP_CLASSES: Record<CardType, string>`. Interrupteur : `<button type="button" role="switch" aria-checked={cat.is_active} aria-label={`${cat.name} active`}>` de 44 × 44 px minimum contenant une piste visuelle (`h-6 w-11 rounded-full`, `bg-primary` si actif sinon `bg-surface-raised` + `border border-border-input`, pastille `bg-surface` translatée) et un focus visible `focus-visible:outline-primary`.
- [ ] **Step 4 : lancer** le même test → PASS.
- [ ] **Step 5 : commit** `feat: catégories du profil en liste avec interrupteur (#196)`.

### Task 5: Page en sections titrées + docs

**Files:**
- Create: `components/profil/ProfilSection.tsx`, `components/profil/ProfilSection.test.tsx`
- Modify: `app/profil/page.tsx`, `components/profil/SessionSection.tsx` (utilise `ProfilSection`, `id="profil-session"`, titre « Session »)
- Create: `app/profil/page.test.tsx` uniquement si un test de page Server Component est faisable avec les mocks existants (voir `app/metadata.test.ts`) ; sinon tester l'ordre des sections via un composant présentatif `ProfilLayout` extrait de la page.
- Modify: `DESIGN.md` §5 (sous-section « Profil »), `CLAUDE.md` racine (une ligne sous les primitives : interrupteur `role="switch"` des catégories hors primitive, à 44 px)

**Interfaces:**
- Produces: `ProfilSection({ id, title, children }: { id: string; title: string; children: ReactNode })` → `<section aria-labelledby={id} className="border-t border-engrave/25 pt-8">` + `<h2 id={id} className="font-display mb-6 text-lg font-semibold text-ink">`.

- [ ] **Step 1 : tests** — `ProfilSection.test.tsx` : `getByRole('region', { name: 'Statistiques' })` existe pour `title="Statistiques"` et contient l'enfant. Test d'ordre (page ou `ProfilLayout`) : les `h2` dans l'ordre `['Identité', 'Statistiques', 'Apparence', 'Catégories', 'Dodojo', 'Session']` ; dans chaque région, au plus un bouton `isPrimary`.
- [ ] **Step 2 : lancer** → FAIL.
- [ ] **Step 3 : implémenter** — `page.tsx` : conteneur `mx-auto flex max-w-3xl flex-col gap-10 px-4 py-8 sm:px-6 sm:py-12` ; `RoomTitle` inchangé (`title="Profil"`, sans sous-titre) ; six `ProfilSection` dans l'ordre (ids `profil-identite`, `profil-stats`, `profil-apparence`, `profil-categories`, `profil-dodojo`, `profil-session`). Retirer les requêtes `archivedResult` et `activeResult` (plus utilisées) ; la `Promise.all` garde `categories`, `statsCardsResult`, `dodojoStatus`. Les `role="region" aria-label` actuels disparaissent (remplacés par `aria-labelledby`).
- [ ] **Step 4 : lancer** `npm run test:run`, `npm run lint`, `npx tsc --noEmit` → verts.
- [ ] **Step 5 : docs** — `DESIGN.md` : nouvelle sous-section « Profil » placée **à la fin de §5** (juste avant §6, pour ne pas entrer en conflit avec la réécriture de « Cards / Containers » par #153a) : ordre des sections, pas de panneau (filets gravés), un primaire par section, avatar pourpre, interrupteur des catégories. `CLAUDE.md` : la ligne ci-dessus. Mettre à jour le paragraphe « Nav mobile » du `CLAUDE.md` s'il mentionne la couleur de l'avatar.
- [ ] **Step 6 : commit** `feat: profil en sections titrées (#196)`.

## Rapport final attendu

Commits (hash + message), résultat de `npm run test:run` / lint / tsc, écarts au plan et pourquoi, points à vérifier sur capture (lisibilité sur le voile jour et nuit, ligne de catégorie longue à 390 px, interrupteur en nuit).
