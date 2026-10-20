# Salles, PR 3 « Panthéon » (#193) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faire du Panthéon un catalogue de planches : une carte par planche, avec sa plaque (n° de catalogue, projet, date d'achèvement, durée du projet) et un bouton « Ouvrir la fiche », un cachet, les UR/LR tirées hors-texte sous une lumière rasante, et l'air de la salle déclaré par zones relatives. « Supprimer » vit **uniquement** dans l'inspecteur (menu ⋯ de 0c), jamais sur la plaque (décision du propriétaire 2026-10-21).

**Architecture:** Logique pure (durée, date, numéro de catalogue, papier de la planche) dans `lib/pantheon-plaque.ts`. Composants de salle sous `components/salle/pantheon/` (CSS Modules pour matières et lumière, Tailwind pour la mise en page, jetons `--color-mat-*`) ; `PantheonClient` garde son chemin, ses exports (`groupByRarity`, `RARITY_SECTION_ORDER`, `RARITY_SECTION_LABELS`) et ses règles de tri/filtre, mais s'habille de `RoomShell` / `RoomHead` (PR 0b) et rend des `Planche`. La zone d'air est un tableau d'`AirZone` en unités relatives, jamais en pixels de page.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, CSS Modules, Vitest 4 + jsdom, Playwright.

**Spec:** `docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md` (§3 anti-buts, §5 PR 3, §6 contrat 0a/0b, §7 contenu d'un plan de salle, §8 choix 3). Prototype (non suivi par git) : `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/concours-salles-2/d/boucle-11/pantheon.html` et `salles.css` ; gain boucle 12 : `…/d/boucle-12/NOTES.md`, `salles.css:430-441`. Issue : `gh issue view 193 --comments`.

## Global Constraints

- Branche `feat/salles-3-pantheon` depuis `main` à jour **après** fusion de 0a, 0b et 0c (cette PR dépend de 0c : « Supprimer » est dans la fiche), puis de 1, 4 et 5 (ordre de fusion de la spec §5 : 0a, 0b, 0c, puis 1/4/5, puis 2 et 3, puis 6), dans un worktree isolé. Jamais de commit sur `main`, **pas de push**.
- Tout est jeton : aucun hex, `oklch()`, `white`/`black`, `dark:` dans un composant ou un module CSS ; couleurs de matière = `--color-mat-<nom>` (`sheet-1..4`, `plate`, `plate-2`, `plate-ink`, `plate-muted`, `plate-rule`, `rake`, `stamp`, `stamp-ht`, `rule`, `rule-strong`, `shadow`, `shadow-deep`) ; il n'existe **pas** de `--color-mat-ink` : l'encre de thème est `--color-ink`, et le masque d'encre du cachet est la variable `--mat-ink` (0a). `--mat-plate-glow` est un nombre (opacité) : l'utiliser sous ce nom exact, sans le convertir. Aucune nouvelle valeur dans `app/globals.css` (les deux blocs nuit restent textuellement identiques).
- Ne jamais surcharger en nuit `scrim`, `on-scrim`, `card-*`, `type-*` ; le recto de carte est le vrai `CardBase`, inchangé.
- Animer uniquement `opacity`, `translate`, `rotate`, `scale` ; jamais `filter`, `backdrop-filter`, `mix-blend-mode` sur une couche animée ; le bloc `prefers-reduced-motion` est celui de `Air` (0b). **Aucune animation dans les composants de la planche** (lumière rasante et halo statiques).
- Air du Panthéon : ≤ 3 couches visibles sur téléphone, ≤ 6 sur bureau, dans les marges du mur, **jamais sur une planche, un texte ni la barre de navigation**. Sur téléphone de jour : retirer la zone (`mobile: null`), jamais ajouter du mouvement.
- Noms exacts conservés : `h1` « Panthéon » (un seul par page), `ul[role="list"] > li` avec `aria-label={card.name_base}`, sections `h2` « Légendaires (LR) » / « Ultra Rares (UR) » / « Super Rares Spéciales (SSR) » / « Super Rares (SR) », sous-titre exact `N carte(s) terminée(s)` (« 1 carte terminée », « 2 cartes terminées »), `getByLabel('Trier par')` / `getByLabel('Filtrer')`, nom de carte visible et cliquable (`getByText('Carte évoluée').click()`), jeton de classe `statusArchived` et sceau « Achevée » sur la carte (le cachet de la plaque ne les double pas). La suppression (`Actions de la carte` → « Supprimer… » → `alertdialog` « Supprimer définitivement ») est le contrat de 0c, dans l'inspecteur : cette PR ne la touche pas.
- Cibles ≥ 44 px ; trois états (chargement, erreur, vide) ; un seul `Button` primaire par zone ; tout bouton par `Button`, tout modal par `Dialog` ; `Button` vaut `type="button"`.
- **Aucune suppression locale** : pas de menu ⋯ de plaque, pas de `QuestActionsMenu`, pas de `ConfirmDialog` ni d'appel à `deleteCard` dans `components/salle/pantheon/` ni dans `PantheonClient` (décision du propriétaire 2026-10-21). Aucun `try/catch` vide.
- Textes en français ; identifiants et commits en anglais (`type: description`), pied de commit `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Mettre à jour `CLAUDE.md` (racine), `DESIGN.md` et `SPECS_FONCTIONNELLES.md` dans le même lot (Task 8).

## Dépendances sur 0a, 0b et 0c (à vérifier avant la Task 1)

- [ ] **Étape P1 :** `git log --oneline -15` et lire `components/salle/` : doivent exister `Wall`, `Air` (`AirZone`, `AirLayer`), `RoomShell` (`salle`, `air`, `children`), `RoomHead` (`title`, `meta?`, `children?`), `Grain` (`id`, `kind`, `className?`), `lib/salle-grain.ts`, `lib/texture-placement.ts` exportant `fnv1a`, `public/salles/lumiere/halo.webp`, `scripts/salles/measure-idle.mjs`. Si un nom diffère, adapter le plan à ce qui est fusionné et le dire dans le compte rendu ; ne rien recréer.
- [ ] **Étape P2 (dépendance sur 0c, certaine) :** le plan 0c (`docs/superpowers/plans/2026-10-21-salles-0c-inspecteur-lecture-seule.md`) place « Supprimer » dans le menu ⋯ de l'inspecteur (`Actions de la carte` → `menuitem` « Supprimer… » → `alertdialog` `Supprimer {name_base} ?` → « Supprimer définitivement », `deleteCard` appelé par `CardInspector`) et a adapté les specs (`e2e/card-lifecycle.spec.ts` E-09c, `e2e/journal.spec.ts`, `e2e/touch-targets.spec.ts`). Vérifier dans le code fusionné que ce menu existe pour une carte `ARCHIVED` ; sinon, arrêt et signalement (ne pas ajouter de suppression ici).
- [ ] **Étape P3 (hypothèse sur 0b) :** `Air` n'affiche que `sun` et `leaves` de jour, `lamp` et `motes` de nuit (comme `salles.css` du prototype), et `RoomShell` est importable depuis un composant client. Sinon, le dire et adapter la Task 4.
- [ ] **Étape P4 :** état de base vert : `npx tsc --noEmit`, `npm run lint`, `npx vitest run components/card/PantheonClient.test.tsx lib/__tests__/design-contrast.test.ts`.

## Review Focus

Entrées que la spec laisse sans réponse et qui peuvent casser une personne réelle, la plus probable d'abord. Chaque ligne a son test dans la tâche indiquée.

1. **Carte archivée sans `archived_at`** (cartes d'avant la migration, seeds e2e) : aucune date inventée, pas de ligne « Achevé le », pas de durée, pas de `NaN` ni « Invalid Date » à l'écran (Task 1 et 3).
2. **Dates incohérentes** (`archived_at` antérieure à `created_at`, chaîne illisible, `created_at` absent) : durée `null`, jamais négative ; `created_at` absent avec `archived_at` valide : date seule (Task 1).
3. **Projet sans `origin_title`** : l'en-tête de plaque est omis au lieu de répéter `name_base` (sinon `getByText('Carte évoluée')` devient ambigu en Playwright) ; **titre très long ou sans espace** : coupe à 320 px sans déborder sous le bouton « Ouvrir la fiche » ni le cachet (Task 3 et 7).
4. **Filtre de catégorie sans résultat** (« Sans catégorie » quand toutes les cartes ont une catégorie) : un message d'état, pas une grille vide muette ; absent quand la collection elle-même est vide (Task 5).
5. **Carte supprimée depuis l'inspecteur** (chemin de 0c) : à la revalidation, la planche quitte la grille, l'inspecteur se démonte sans erreur (carte redérivée de `initialCards`), les numéros de catalogue sont recalculés sur la collection restante, et la dernière suppression montre l'état vide (Task 5 et 7).

---

## Décisions du propriétaire (2026-10-21), tranchées

- **« Supprimer » vit uniquement dans l'inspecteur** (menu ⋯ de 0c). La plaque ne propose que « Ouvrir la fiche » (ou le clic sur la carte) : ni menu ⋯ de plaque, ni `QuestActionsMenu`/`triggerClassName`, ni `ConfirmDialog` ou `deleteCard` locaux.
- **Cachet distinct du sceau.** Le prototype imprime « ATRIUM · ACHEVÉ » ; l'issue #193 (commentaire de #153) demande de ne pas doubler le sceau « Achevée » de la carte. Le cachet porte « ATRIUM · CATALOGUE » et l'année d'achèvement.
- **Numéro de catalogue = rang d'archivage sur toute la collection**, 1 = la plus ancienne, calculé avant filtre et tri (stable quand on filtre).
- **Aucune couche d'air sur téléphone** : la planche pleine largeur ne laisse pas de marge, et la spec demande de retirer la zone plutôt que d'ajouter du mouvement. L'idle du Panthéon au téléphone vient donc de la seule lumière statique des planches sombres (aucune lumière animée sur téléphone de jour, ni de nuit).

## Choix du plan (à relire)

1. **Usure d'encre du cachet portée par `--mat-ink`** (0a : masque `url('/salles/tex/ink.webp')`, fixe jour et nuit), opacité 0,7 ; la lisibilité du cachet composé à cette opacité sur `sheet-*` et `plate*` est garantie par les paires composées de 0a (décision du propriétaire 2026-10-21 : 0a renforce `stamp` et `stamp-ht`).
2. **Pas de planche « à l'italienne »** (carte à gauche, légende à droite, prototype `.fullart` à partir de 64 rem) : le prototype la réserve à la liste filtrée UR/LR, qui n'existe pas dans l'application. Toutes les planches sont verticales ; le hors-texte se distingue par le papier sombre, le halo et la lumière rasante, statiques.
3. **« Le hors-texte garde sa bande d'ombre »** est traduit par une zone `leaves` dans la marge (jamais sur une planche) quand la liste affichée ne contient que des UR/LR ; le Panthéon nominal de bureau de jour porte le soleil du tilleul (boucle 12). La bande qui glissait sur les légendes sombres du prototype n'est pas portée : elle contredit « jamais sur une planche ».
4. **Intro de salle** (une phrase, `md` et plus seulement) : texte laissé au constructeur par la spec §9, repris du prototype en version courte.

---

## File Structure

| Fichier | Responsabilité |
|---|---|
| `lib/pantheon-plaque.ts` (+ `.test.ts`) | pur : durée, date, année, numéro de catalogue, papier, étapes atteintes, libellés de rareté de la plaque |
| `components/salle/pantheon/Cachet.tsx` | cachet de collection en SVG, décoratif |
| `components/salle/pantheon/Plaque.tsx` | légende : n°, projet, faits, stades, bouton « Ouvrir la fiche » |
| `components/salle/pantheon/Planche.tsx` + `Planche.module.css` | un `li` : papier, carte (vrai `CardBase`), cachet, plaque ; variante hors-texte UR/LR |
| `components/salle/pantheon/air.ts` | `pantheonAirZones`, `airVariantFor` |
| `components/salle/pantheon/PantheonEmpty.tsx`, `PantheonError.tsx`, `PantheonLoading.tsx` | états vide, erreur, chargement |
| `components/card/PantheonClient.tsx` | modifié : `RoomShell` / `RoomHead`, grille de `Planche`, ouverture de la fiche depuis la plaque, message de filtre vide ; `PantheonClient.module.css` supprimé (la suppression reste dans l'inspecteur, 0c) |
| `app/pantheon/page.tsx`, `app/pantheon/loading.tsx` | modifiés : états via les composants ci-dessus |
| `e2e/helpers/admin.ts` | modifié : `SeedCard` + `seedArchivedCard` acceptent dates et `origin_title` |
| `e2e/pantheon-plaque.spec.ts`, `e2e/pantheon-air.spec.ts` | nouveaux |
| `lib/__tests__/design-contrast.test.ts` | seulement les paires que 0a ne couvre pas déjà (en principe aucune) |

---

### Task 1: Logique pure de la plaque

**Files:**
- Create: `lib/pantheon-plaque.ts`
- Test: `lib/pantheon-plaque.test.ts`

**Interfaces:**
- Consumes: `fnv1a(input: string): number` de `lib/texture-placement.ts` (exporté par 0a) ; `isStageReachable(stage: CardStage, questsTotal: number): boolean` de `lib/card-evolution.ts` ; types `Card`, `CardRarity`, `CardStage` de `@/types`.
- Produces :
  - `PLAQUE_RARITY_LABELS: Record<CardRarity, string>` = `{ SR: 'Super rare', SSR: 'Super rare spéciale', UR: 'Ultra rare', LR: 'Légendaire' }` (casse : jamais « Légendaires », « Ultra Rares », « Super Rares », qui sont les `h2` de section lus par les e2e)
  - `projectDurationDays(createdAt?: string | null, archivedAt?: string | null): number | null`
  - `formatDuration(days: number | null): string | null`
  - `formatAchievedDate(archivedAt?: string | null): string | null`
  - `achievedYear(archivedAt?: string | null): string | null`
  - `archivedSortKey(card: Pick<Card, 'archived_at' | 'created_at'>): string` (déplacé de `PantheonClient.tsx` : `archived_at ?? created_at ?? ''`)
  - `catalogueNumbers(cards: Array<Pick<Card, 'id' | 'archived_at' | 'created_at'>>): Record<string, number>`
  - `isHorsTexte(rarity: CardRarity): boolean`
  - `sheetIndex(id: string): 1 | 2 | 3 | 4` et `plateVariant(id: string): 1 | 2`
  - `reachedStages(questsTotal: number): CardStage[]`

- [ ] **Step 1: Write the failing tests** (`lib/pantheon-plaque.test.ts`)
  - `projectDurationDays` : `('2026-08-03T10:00:00Z', '2026-09-14T10:00:00Z')` → `42` ; même instant → `0` ; 23 h d'écart → `0` ; 47 h → `1` ; `createdAt` absent (`undefined`, `null`) → `null` ; `archivedAt` absent → `null` ; `archivedAt` antérieure à `createdAt` → `null` ; `'pas une date'` des deux côtés → `null`.
  - `formatDuration` : `null` → `null` ; `0` → `'moins d’un jour'` ; `1` → `'1 jour'` ; `2` → `'2 jours'` ; `42` → `'42 jours'`.
  - `formatAchievedDate('2026-09-14T10:00:00Z')` correspond à `/^14 sept\.? 2026$/` ; `null`, `undefined`, `'x'` → `null` ; `'2026-12-31T23:30:00Z'` → date du 1er janvier 2027 (fuseau `Europe/Paris`, comme `lib/journal.ts`).
  - `achievedYear` : `'2026-09-14T10:00:00Z'` → `'2026'` ; absent → `null`.
  - `catalogueNumbers` : trois cartes archivées à des dates différentes → n° 1 pour la plus ancienne, 3 pour la plus récente ; une carte sans `archived_at` retombe sur `created_at` ; égalité de clé départagée par `id` ; le résultat ne dépend pas de l'ordre du tableau d'entrée ; `[]` → `{}`.
  - `isHorsTexte` : vrai pour `UR` et `LR`, faux pour `SR` et `SSR`.
  - `sheetIndex` : stable pour un même `id`, toujours dans 1..4, les quatre valeurs atteintes sur 200 identifiants ; `plateVariant` : stable, 1..2, les deux atteintes.
  - `reachedStages` : `0` et `3` → `['base']` ; `4` à `9` → `['base', 'nv1']` ; `10` et plus → `['base', 'nv1', 'nv2']`.

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run lib/pantheon-plaque.test.ts`
Expected: FAIL (module introuvable).

- [ ] **Step 3: Implement `lib/pantheon-plaque.ts`** avec les signatures ci-dessus. Durée = `Math.floor((archived − created) / 86_400_000)` ; toute valeur `NaN` ou négative → `null`. Date et année via `Intl.DateTimeFormat('fr-FR', …)` avec `timeZone: 'Europe/Paris'` (jour numérique, mois court, année numérique ; l'année seule pour `achievedYear`). `sheetIndex = (fnv1a('planche-' + id) % 4) + 1` ; `plateVariant = (fnv1a('plate-' + id) % 2) + 1`. `reachedStages` filtre `['base','nv1','nv2']` par `isStageReachable`. Module sans import serveur.

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run lib/pantheon-plaque.test.ts && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/pantheon-plaque.ts lib/pantheon-plaque.test.ts
git commit -m "feat: pantheon plaque logic (duration, date, catalogue number)"
```

---

### Task 2: (supprimée)

Décision du propriétaire 2026-10-21 : pas de menu ⋯ sur la plaque, donc rien à ajouter à `QuestActionsMenu` (dont 0c est le seul auteur, `triggerClassName` compris). La numérotation des tâches suivantes est conservée.

---

### Task 3: Planche, plaque et cachet

**Files:**
- Create: `components/salle/pantheon/Cachet.tsx`, `Plaque.tsx`, `Planche.tsx`, `Planche.module.css`
- Test: `components/salle/pantheon/Planche.test.tsx`
- Modify: `lib/__tests__/design-contrast.test.ts` (paires)

**Interfaces:**
- Consumes: Task 1 (`PLAQUE_RARITY_LABELS`, `projectDurationDays`, `formatDuration`, `formatAchievedDate`, `achievedYear`, `isHorsTexte`, `sheetIndex`, `plateVariant`, `reachedStages`) ; `Grain` (0a) ; `--mat-ink` (0a, masque du cachet) ; `CardBase` (props `card`, `questsCompleted`, `questsTotal`, `stage`, `onClick` comme dans `PantheonClient` actuel) ; `getStage` de `lib/card-evolution.ts` ; `Button` (0b).
- Produces :
  - `Cachet({ year, ht }: { year: string | null; ht?: boolean })` : `<svg data-cachet aria-hidden="true">` ; anneau de texte « ATRIUM · CATALOGUE · ATRIUM · CATALOGUE · » (volontairement **pas** « Achevé » : le sceau « Achevée » reste sur la carte, issue #193 commentaire #153), année au centre, `—` si `year` est `null` ; id du `textPath` par `useId()` ; couleur `--color-mat-stamp` (ou `-stamp-ht` si `ht`), masque `mask-image: var(--mat-ink)`, opacité 0,7 (celle que 0a compose dans ses paires de contraste), rotation fixe `rotate: -12deg` en CSS (pas de tirage aléatoire).
  - `Plaque(props: { card: Pick<Card, 'id' | 'name_base' | 'rarity' | 'origin_title' | 'created_at' | 'archived_at'>; catalogueNo: number; questsTotal: number; ht: boolean; onOpen: () => void })`.
  - `Planche(props: { card: Card & { quests: Quest[] }; catalogueNo: number; onOpen: () => void })` : rend `<li aria-label={card.name_base}>` ; hors-texte si `isHorsTexte(card.rarity)`.

- [ ] **Step 1: Write the failing tests** (`Planche.test.tsx`, jsdom, mêmes mocks que `PantheonClient.test.tsx` si `CardBase` en a besoin ; fabrique `makeCard`) :
  - Structure : `li` de nom accessible `name_base` ; la carte est un `button` de nom `/^Alpha — Feu/` ; un clic appelle `onOpen`.
  - Plaque nominale (`archived_at: '2026-09-14T10:00:00Z'`, `created_at: '2026-08-03T10:00:00Z'`, 5 quêtes, `catalogueNo=4`) :
    - texte « N° 4 du catalogue · Super rare spéciale » ;
    - `dt` « Achevé le » avec `dd` `/14 sept/`, `dt` « Durée » avec `dd` « 42 jours » ;
    - liste `aria-label="Stades atteints"` avec « Base » et « Nv. 1 », sans « Nv. 2 » ; « Nv. 1 » porte `aria-current="true"`.
  - **Review Focus 1** (sans `archived_at`) : aucun `dl`, aucun texte « Achevé le », aucun `NaN` ni `Invalid` dans `container.textContent`.
  - **Review Focus 2** : `archived_at` avant `created_at` → date présente, pas de « Durée » ; `created_at` absent → date seule.
  - **Review Focus 3** :
    - `origin_title: null` → `getAllByText('Alpha')` ne renvoie qu'un élément (le nom de la carte) ;
    - `origin_title: 'Entretenir le poêle'` → un `h3` à ce texte ;
    - titre de 200 caractères sans espace → le `h3` porte `break-words` et son conteneur `min-w-0`.
  - Ouverture :
    - dans le `li`, un bouton `Ouvrir la fiche` (`within(getByRole('listitem', { name: 'Alpha' }))`) qui appelle `onOpen` ;
    - **aucun** bouton `Actions : …`, aucun `menu`, aucun texte « Supprimer » dans la planche (décision du propriétaire 2026-10-21 : la suppression est dans l'inspecteur).
  - Hors-texte : `data-hors-texte="true"` sur UR et LR, absent sur SR et SSR ; le cachet est `aria-hidden` et ne contient pas « Achevé ».
  - `Cachet` : deux cachets sur une page n'ont pas le même id de `textPath` ; `year={null}` affiche `—`.
- [ ] **Step 2: Run to verify failure** — `npx vitest run components/salle/pantheon/Planche.test.tsx` → FAIL.
- [ ] **Step 3: Implement** les trois composants et le module CSS (prototype `pantheon.html:17-58` comme référence, CSS Modules pour matières et lumière, Tailwind pour la mise en page) :
  - `Planche` : conteneur `relative isolate flex flex-col`, `--sheet: var(--color-mat-sheet-{sheetIndex})` (ou, hors-texte, `--plate: var(--color-mat-plate[-2])` selon `plateVariant`) posé en style inline sur le conteneur ; `<Grain id={'planche-' + card.id} kind="paper" />` en premier enfant (lire le module de `Grain` : s'il n'est pas déjà en absolu sous le contenu, lui passer une classe du module `Planche`) ; zone carte `p-5 md:p-7` contenant un conteneur `w-full max-w-[268px] md:max-w-[290px]` autour de `CardBase` (largeur de la carte ≥ 250 px sur un téléphone de 390 px : jamais en mode compact) ; le `Cachet` est posé en bas à droite de la zone plaque (`absolute`, `pointer-events-none`).
  - Hors-texte (UR, LR) : papier sombre `--color-mat-plate*`, texte `--color-mat-plate-ink` / `-plate-muted`, filets `--color-mat-plate-rule`, **halo statique** derrière la carte (`/salles/lumiere/halo.webp`, opacité = `plate-glow`, `z-index` sous la carte) et **lumière rasante statique** (dégradé radial doux en `%`, couleur `--color-mat-rake`, en haut à gauche de la zone carte). Pas de cadre ajouté, pas d'animation ; l'or de la LR est porté par la carte et son halo.
  - `Plaque` : `data-plaque`, `min-h-[7.5rem]`, `pr-[5.25rem]` (le cachet ne recouvre jamais le texte), `min-w-0`, `break-words` sur le `h3` ; faits en `dl` seulement si date ou durée connue ; bloc des stades en `ul[role="list"]` (`aria-label="Stades atteints"`, libellés « Base », « Nv. 1 », « Nv. 2 », dernier = courant avec `aria-current="true"`, sous-libellé « final » / « atteint ») ; en pied, `Button variant="quiet"` « Ouvrir la fiche » (44 px, `onClick={onOpen}`, texte lisible sur le papier : `text-ink`, ou `text-mat-plate-ink` en hors-texte par le suffixe important de Tailwind v4). Pas de menu ⋯.
  - `CardBase` reçoit `questsCompleted`, `questsTotal`, `stage={getStage(...)}` calculés comme dans l'actuel `renderCard` de `PantheonClient`.
- [ ] **Step 4: Contrast pairs** : 0a couvre déjà `ink` et `muted` sur `mat-sheet-1` à `mat-sheet-4`, `mat-plate-ink` et `mat-plate-muted` sur `mat-plate` / `mat-plate-2`, et les tampons **composés** à leur opacité réelle (`mat-stamp` sur `mat-sheet-*`, `mat-stamp-ht` sur `mat-plate*`, ≥ 4,5:1 jour et nuit, décision du propriétaire 2026-10-21). Ne rien dupliquer ; n'ajouter une paire (au format de 0a) que pour un couple texte/fond que la planche utilise et que 0a ne teste pas. Si une paire échoue, le signaler au lead (les jetons sont ceux de 0a, aucun littéral ici, aucun seuil abaissé).
- [ ] **Step 5: Run to verify pass** — `npx vitest run components/salle/pantheon lib/__tests__/design-contrast.test.ts && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 6: Commit** — `git add components/salle/pantheon lib/__tests__/design-contrast.test.ts && git commit -m "feat: pantheon plate, plaque and collection stamp"`

---

### Task 4: Zone d'air du Panthéon

**Files:**
- Create: `components/salle/pantheon/air.ts`
- Test: `components/salle/pantheon/air.test.ts`

**Interfaces:**
- Consumes: `AirZone`, `AirLayer` de `components/salle/Air.tsx` (0b) ; `isHorsTexte` (Task 1).
- Produces :
  - `type PantheonAirVariant = 'nominal' | 'hors-texte'`
  - `airVariantFor(cards: Array<{ rarity: CardRarity }>): PantheonAirVariant` : `'hors-texte'` si la liste affichée est non vide et ne contient que des UR/LR, sinon `'nominal'`.
  - `pantheonAirZones(variant: PantheonAirVariant): AirZone[]`

- [ ] **Step 1: Write the failing tests** :
  - `airVariantFor([])` → `'nominal'` ; `[SR, LR]` → `'nominal'` ; `[UR, LR]` → `'hors-texte'`.
  - Pour chaque variante :
    - `zones.length <= 6` ;
    - `zones.filter(z => z.mobile !== null).length === 0` (aucune couche sur téléphone : la planche occupe toute la largeur, il n'y a pas de marge) ;
    - aucune valeur `x`, `y`, `w`, `h` ne finit par `px` (jamais de pixels de page, spec §3) ;
    - les `period` sont deux à deux distincts (durées premières entre elles, `CLAUDE.md` racine) et entre 6 et 12 s ;
    - `lo < hi` et `hi <= 1` partout.
  - Nominal : couches `sun` (deux zones superposées qui se relaient en opacité) + `lamp` + `motes` ; **aucune** couche `leaves` (une ombre sans source est un anti-but) ; hors-texte : une zone `leaves` (la bande d'ombre conservée) + `lamp` + `motes`, aucune `sun`.
- [ ] **Step 2: Run to verify failure** — `npx vitest run components/salle/pantheon/air.test.ts` → FAIL.
- [ ] **Step 3: Implement.** Valeurs de départ (unités relatives au conteneur `RoomShell` ; à valider par les captures et le test e2e de la Task 7, spec §9) : `sun` ×2 : `x '60%'`, `y '0.5rem'`, `w '34%'`, `h '15rem'`, `lo 0.05` / `0`, `hi 0.95` / `0.9`, `period 7.3` / `8.1`, `mobile: null` ; `leaves` (hors-texte) : même boîte, `hi 0.6`, `period 7.3` ; `lamp` : `x '55%'`, `y '0.5rem'`, `w '40%'`, `h '9rem'`, `lo 0.1`, `hi 0.8`, `period 9.3`, `mobile: null` ; `motes` : `x '62%'`, `y '1rem'`, `w '28%'`, `h '6rem'`, `lo 0.4`, `hi 0.95`, `period 10.7`, `mobile: null`. Décalages `delay` négatifs et distincts. Les zones sont dans la bande de mur à droite de `RoomHead`, au-dessus de la première rangée de planches.
- [ ] **Step 4: Run to verify pass** — même commande + `npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat: pantheon air zones"`

---

### Task 5: PantheonClient en catalogue

**Files:**
- Modify: `components/card/PantheonClient.tsx`
- Delete: `components/card/PantheonClient.module.css`
- Test: `components/card/PantheonClient.test.tsx`

**Interfaces:**
- Consumes: `Planche` (Task 3), `pantheonAirZones` / `airVariantFor` (Task 4), `catalogueNumbers` / `archivedSortKey` (Task 1), `RoomShell` / `RoomHead` (0b), `CardInspector` tel que 0c le livre (menu `Actions de la carte` avec « Supprimer… » pour une carte `ARCHIVED`). **Pas** de `ConfirmDialog`, `useToast`, `deleteCard` ni `deleteCardDescription` dans `PantheonClient`.
- Produces: `PantheonClient` avec les mêmes props (`initialCards`, `stats`, `photoCountById?`) et les mêmes exports (`RARITY_SECTION_ORDER`, `RARITY_SECTION_LABELS`, `groupByRarity`) ; `sortCards` utilise `archivedSortKey`.

- [ ] **Step 1: Write / adapt the tests** (`PantheonClient.test.tsx`) :
  - Vérifier que le `vi.mock('@/lib/actions', …)` exporte `deleteCard` et `pickCard` (appelés par `CardInspector` depuis 0c ; 0c a ajouté `pickCard`) ; ajouter `deleteCard: vi.fn()` s'il manque.
  - **Contrats existants à garder verts sans modifier leurs assertions** :
    - « 2 cartes terminées » ; clic sur le `button` `/^Alpha — Feu/` ouvre l'inspecteur, « Fermer l'inspecteur » le ferme ; #177 (compte du journal) ;
    - tri par rareté : `getAllByRole('listitem')` → `['Alpha', 'Gamma', 'Beta']` ; filtre catégorie et « Sans catégorie » par `getByRole('listitem', { name })` ; tri par date d'archivage et repli `created_at` ;
    - bandeau stats (`getByText('SR')`, `'LR'`, `'3'` avec `initialCards=[]`) ; `groupByRarity` ;
    - sections `getAllByText(/^(Légendaires|Ultra Rares|Super Rares)/)` → `['Légendaires (LR)', 'Super Rares (SR)']` (aucun texte de plaque ne commence par ces mots) ; section absente quand la rareté n'est pas possédée ; filtre appliqué avant le sectionnement.
  - Nouveaux :
    - un seul `h1` « Panthéon » ; aucune classe `hero` dans le DOM ;
    - les numéros de catalogue suivent l'ordre d'archivage **indépendamment du tri affiché** (la plus ancienne = « N° 1 » quel que soit le tri).
  - **Review Focus 4** : avec deux cartes toutes catégorisées, choisir « Sans catégorie » affiche un `role="status"` « Aucune carte dans cette catégorie. » et un bouton qui remet « Toutes les catégories » ; avec `initialCards=[]` ce message n'apparaît pas.
  - « Ouvrir la fiche » de la plaque (`within(getByRole('listitem', { name: 'Alpha' }))`) ouvre l'inspecteur comme le clic sur la carte ; aucune planche ne contient de bouton `Actions : …` ni de texte « Supprimer » (la suppression est dans l'inspecteur, testée par 0c dans `CardInspector.test.tsx`).
  - **Review Focus 5** (carte supprimée depuis l'inspecteur, chemin de 0c) : inspecteur ouvert sur `Alpha`, puis `rerender` avec `initialCards` sans `Alpha` → plus de dialogue, aucune erreur, la planche `Alpha` a disparu et les numéros de catalogue des cartes restantes sont recalculés (« N° 1 » = la plus ancienne restante) ; `rerender` avec `initialCards=[]` → état vide.
- [ ] **Step 2: Run to verify failure** — `npx vitest run components/card/PantheonClient.test.tsx` → FAIL sur les nouveaux cas (et sur l'import du module CSS supprimé si fait trop tôt : supprimer le CSS à l'étape suivante).
- [ ] **Step 3: Implement.** Envelopper dans `<RoomShell salle="pantheon" air={pantheonAirZones(airVariantFor(displayCards))}>` (le wrapper `max-w-page` vient de `RoomShell`, la classe reste) ; `<RoomHead title="Panthéon" meta={`${n} carte${s} terminée${s}`}>` (chaîne unique) avec en enfants : la rangée de puces de rareté (même structure qu'aujourd'hui : `<span><span class="font-mono …">{n}</span> {R}</span>`, bordures `border-mat-rule`, fond transparent) et, `hidden md:block`, une phrase d'introduction (« Le catalogue des projets menés à leur terme : chaque carte y a sa planche et sa légende. ») ; garder les deux `Select` (`w-auto!`) ; grille `ul[role="list"]` `grid grid-cols-1 gap-7 md:grid-cols-2 md:gap-8 lg:grid-cols-3 min-[88rem]:grid-cols-4` (une colonne sur téléphone, quatre planches par rangée à partir de 88 rem), mêmes sections par rareté, le `h2` de section en classes Tailwind (`font-display text-xs uppercase tracking-widest text-muted`, `mt-10` entre sections) à la place du module CSS ; `catalogueNumbers(initialCards)` calculé une fois par rendu (pas sur la liste filtrée). Aucune logique de suppression : `onOpen` de chaque `Planche` = `() => setSelectedId(card.id)` ; l'inspecteur reste monté avec `key={selected.id}`, carte redérivée de `initialCards` et les mêmes props qu'aujourd'hui (la suppression, sa confirmation et son toast sont ceux de 0c). Supprimer `PantheonClient.module.css` (aucun autre import : `grep -rn "PantheonClient.module" .`).
- [ ] **Step 4: Run to verify pass** — `npx vitest run components/card/PantheonClient.test.tsx components/salle/pantheon && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 5: Commit** — `git add -A components/card components/salle && git commit -m "feat: pantheon catalogue grid of plates"`

---

### Task 6: États vide, erreur et chargement

**Files:**
- Create: `components/salle/pantheon/PantheonEmpty.tsx`, `PantheonError.tsx`, `PantheonLoading.tsx`
- Modify: `app/pantheon/page.tsx` (l.61-86), `app/pantheon/loading.tsx`
- Test: `components/salle/pantheon/PantheonStates.test.tsx`

**Interfaces:**
- Consumes: `RoomShell`, `RoomHead` (0b), `Cachet` (Task 3), `pantheonAirZones('nominal')`, `buttonClasses` de `components/ui/Button.tsx`, `next/link`.
- Produces: trois composants sans props. Chacun rend son propre `RoomShell salle="pantheon"` + `RoomHead title="Panthéon"` (un seul `h1`).

- [ ] **Step 1: Write the failing tests** :
  - `PantheonEmpty` :
    - un `h1` « Panthéon » ;
    - texte « Aucune carte au Panthéon pour l’instant. » ;
    - phrase d'aide « Quand un projet atteint sa dernière quête, sa carte entre ici avec sa légende : date d’achèvement et durée du chantier. » ;
    - lien « Voir l’Exposition » vers `/exposition` ;
    - cachet `—` décoratif, aucun sous-titre « carte terminée ».
  - `PantheonError` : `role="alert"` contenant « Erreur de chargement. Réessaie. » (phrase actuelle conservée) et le titre « Le catalogue n’a pas pu s’ouvrir » ; lien « Réessayer » vers `/pantheon` ; un seul `h1`. La page **ne lève pas** : l'erreur reste un rendu (comportement actuel de `app/pantheon/page.tsx`, ne pas le changer en `throw`).
  - `PantheonLoading` : `role="status"` de nom ou texte « Chargement du Panthéon… » (réservé aux lecteurs d'écran), `aria-busy="true"` sur la grille, quatre planches fantômes ; aucune animation CSS infinie hors `skeletonPulse`-équivalent sous `motion-safe:`.
- [ ] **Step 2: Run to verify failure** — `npx vitest run components/salle/pantheon/PantheonStates.test.tsx` → FAIL.
- [ ] **Step 3: Implement** les trois composants (prototype `pantheon.html:236-246`), puis `app/pantheon/page.tsx` : branches erreur et vide rendent `<PantheonError />` / `<PantheonEmpty />` ; `loading.tsx` rend `<PantheonLoading />` ; `getPantheonData` et `metadata` inchangés. Les liens-boutons passent par `buttonClasses({ variant: 'secondary' })` (« Réessayer » en `primary` : un seul bouton primaire).
- [ ] **Step 4: Run to verify pass** — `npx vitest run components/salle/pantheon app/metadata.test.ts && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat: pantheon empty, error and loading states"`

---

### Task 7: Specs e2e (plaque, ouverture, air) et contrats existants

**Files:**
- Modify: `e2e/helpers/admin.ts` (`SeedCard` : `created_at?: string`, `archived_at?: string`, `origin_title?: string` ; `insertCard` les insère quand ils sont fournis ; `seedArchivedCard(userId, opts)` accepte `archivedAt?`, `createdAt?`, `originTitle?` et les transmet)
- Create: `e2e/pantheon-plaque.spec.ts`, `e2e/pantheon-air.spec.ts`

**Interfaces:**
- Consumes: helpers `seedArchivedCard`, `cleanupUserCards`, `getUserIdByEmail` ; composants des Tasks 3 à 6 (`[data-plaque]`, `[data-air]`, bouton « Ouvrir la fiche ») ; chemin de suppression de 0c dans l'inspecteur (`Actions de la carte` → `menuitem` « Supprimer… » → `alertdialog` → « Supprimer définitivement »).
- Produces: deux specs ; helper étendu (rétrocompatible : options absentes = comportement actuel).

- [ ] **Step 1: Write `e2e/pantheon-plaque.spec.ts`** (seed et nettoyage comme `pantheon-stages.spec.ts`) :
  - Carte LR `originTitle: 'Entretenir le poêle à bois'`, `createdAt: '2026-08-03T10:00:00Z'`, `archivedAt: '2026-09-14T10:00:00Z'` :
    - la plaque montre `getByText('42 jours')`, `/14 sept/` et « Légendaire » ;
    - sa planche porte `data-hors-texte="true"`.
  - Carte SR sans dates : aucune « Durée » ; la planche ne contient pas « Invalid ».
  - **Première vue (téléphone, 390 × 844)**, une carte SR seedée, `page.setViewportSize` :
    - la largeur du bouton de carte est ≥ 250 px ;
    - le bas de `[data-plaque] dl` est ≤ 844 − 64 (hauteur de la barre d'onglets) ;
    - si l'assertion échoue, réduire le padding de la zone carte et le rembourrage de la tête de salle, pas la taille de la carte.
  - **Ouverture** :
    - dans la planche, le bouton « Ouvrir la fiche » mesure ≥ 44 px de haut et ouvre `getByRole('dialog', { name: /Inspecteur/ })` ;
    - la planche ne contient aucun bouton `Actions : …` ni texte « Supprimer ».
  - **Dernière suppression, par l'inspecteur** (chemin de 0c, E-09c le couvre déjà pour le cas général) : une seule carte seedée, ouvrir sa fiche, `Actions de la carte` → « Supprimer… » → « Supprimer définitivement » → la planche disparaît (`getByRole('listitem', { name })` à zéro) et l'état vide « Aucune carte au Panthéon pour l’instant. » s'affiche.
  - **Titre long** (Review Focus 3) : `originTitle` de 150 caractères sans espace à 320 px de large, `document.documentElement.scrollWidth <= innerWidth` (pas de défilement horizontal).
- [ ] **Step 2: Write `e2e/pantheon-air.spec.ts`** : `page.emulateMedia({ reducedMotion: 'reduce' })` (lumière figée à un bel instant : mesures déterministes) ; seed d'une SR, d'une SSR, d'une UR, d'une LR ; à 1440 × 900 puis 1800 × 1000, jour (`colorScheme: 'light'`) et nuit (`'dark'`) : pour chaque `[data-air]` **visible**, sa boîte (`boundingBox`) ne coupe ni le `h1`, ni `main [role="list"] > li`, ni `header`, ni `nav` (marge 0) ; nombre de couches visibles ≤ 6 ; à 390 × 844 aucun `[data-air]` visible. Si une zone touche une planche ou le texte, **corriger les valeurs de `air.ts`** (Task 4), jamais assouplir le test.
- [ ] **Step 3: Run the new specs** (nécessite `.env.local` : `node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/pantheon-plaque.spec.ts e2e/pantheon-air.spec.ts`). Sans environnement Supabase local, noter que ces specs sont validées par la CI et vérifier au moins `npx tsc --noEmit` et `npm run lint`. Expected: PASS.
- [ ] **Step 4: Run the existing contracts** (même mode) : `pantheon-rarity-sections`, `pantheon-stages`, `core-loop`, `quest-steps`, `card-rarity-visuals` (`/^Archivée SR — /`, classe `statusArchived`, sceau « Achevée », `progressbar` `aria-valuenow=100`), `card-lifecycle` (E-09c : suppression par le menu de l'inspecteur, contrat de 0c inchangé), `journal`, `touch-targets`, `responsive`, `isolation`, `theme`. Les échecs qui viennent de « Supprimer » dans l'inspecteur relèvent de 0c (Étape P2) : ne pas les masquer ici, les rapporter. Tout autre échec se corrige dans ce plan.
- [ ] **Step 5: Commit** — `git add e2e && git commit -m "test: pantheon plaque and air e2e"`

---

### Task 8: Documentation et vérification manuelle

**Files:**
- Modify: `CLAUDE.md` (racine), `components/card/CLAUDE.md`, `DESIGN.md`, `SPECS_FONCTIONNELLES.md`

- [ ] **Step 1: CLAUDE.md racine** : ajouter une entrée « Panthéon = catalogue de planches (issue #193) » qui consigne :
  - une carte par planche ; n° de catalogue = rang d'archivage sur toute la collection, indépendant du tri ; projet = `origin_title`, omis s'il manque ; date = `archived_at` en `Europe/Paris` ; durée = `archived_at − created_at` en jours entiers, absente si une date manque ou si l'écart est négatif ; logique dans `lib/pantheon-plaque.ts` ;
  - cachet « ATRIUM · CATALOGUE » volontairement distinct du sceau « Achevée » de la carte ;
  - hors-texte = UR/LR : papier sombre, halo et lumière rasante **statiques** ;
  - « Supprimer » vit **uniquement** dans le menu ⋯ de l'inspecteur (0c) ; la plaque ne propose que « Ouvrir la fiche » (décision du propriétaire 2026-10-21) ;
  - zone d'air déclarée dans `components/salle/pantheon/air.ts` : 0 couche sur téléphone, ≤ 6 sur bureau, jamais sur une planche ;
  - le `h3` de plaque n'est pas un `h2` de section (les e2e comptent `getByText(/^(Légendaires|…)/)`) ;
  - piège Playwright : un texte de plaque identique au nom de la carte rend `getByText(nom)` ambigu ;
  - piège Vitest : le mock de `@/lib/actions` doit exporter `deleteCard` et `pickCard` dans tout test qui monte `PantheonClient` (l'inspecteur de 0c les appelle).
  - Retirer du paragraphe `RoomTitle` toute mention du hero en dégradé du Panthéon s'il en reste.
- [ ] **Step 2: `components/card/CLAUDE.md`** : dans l'entrée « `CardInspector` ouvert pour une carte `ARCHIVED` », noter que `PantheonClient` rend des `Planche` dont la plaque n'offre que « Ouvrir la fiche » (la suppression reste dans le menu de l'inspecteur, 0c) ; `PantheonClient.module.css` n'existe plus.
- [ ] **Step 3: `DESIGN.md`** : à la section « Room title », retirer « the gradient hero stays (#193) » ; ajouter une section « Panthéon : planches et plaques » (matières `mat-sheet-*` / `mat-plate*`, hors-texte, plaque, cachet, grille 1/2/3/4 colonnes aux seuils 48/64/88 rem, zone d'air). **`SPECS_FONCTIONNELLES.md`** : à la ligne `archived_at`, ajouter « (tri du Panthéon, date d'achèvement affichée sur la plaque ; la durée du projet = `archived_at − created_at`, calculée à l'affichage, jamais stockée) ».
- [ ] **Step 4: Vérification manuelle d'idle et captures.**
  - Seeder les cartes d'audit (`node --env-file=.env.local scripts/dev-mock/seed-audit-cards.mjs`, 3 archivées), puis `npm run build && npm run start`.
  - Lancer `node scripts/salles/measure-idle.mjs` (arguments : en-tête du script, 0a) sur `/pantheon` en **bureau jour, bureau nuit, téléphone jour, téléphone nuit**.
  - Critères de mesure :
    - images/s égales au témoin figé (60) sous CPU 4× ;
    - couches animées : 0 au téléphone, ≤ 6 au bureau ;
    - écart d'images entre 0-5 s et 5-10 s non nul au bureau (la lumière vit).
  - Captures jour et nuit, bureau 1440 et 1800, téléphone 390 :
    - la barre de navigation n'est pas éclairée ;
    - aucune lumière sur une planche ni sur un texte ;
    - le texte de la plaque et de `RoomHead` est lisible sur le mur ;
    - la plaque de la première carte est dans la première vue au téléphone, l'attaque est lisible.
  - **Nettoyer** ensuite (`scripts/dev-mock/cleanup-audit-cards.mjs`) : les e2e vident le compte.
- [ ] **Step 5: Vérification finale** — `npx tsc --noEmit && npm run lint && npx vitest run && npm run build` → tout vert ; `git status` propre hors fichiers prévus.
- [ ] **Step 6: Commit** — `git add CLAUDE.md components/card/CLAUDE.md DESIGN.md SPECS_FONCTIONNELLES.md && git commit -m "docs: pantheon catalogue (issue #193)"`

---

## Self-Review (faite à l'écriture)

- **Couverture de la spec §7 :** fichiers listés (File Structure) ; contrats e2e/unitaires cités (Global Constraints, Task 5, Task 7 Step 4) ; mock du prototype abandonné (données de démo, sélecteur d'état, `data-state` du body, positions d'air en pixels, `idle.html`, boutons `onclick` globaux, cachet « ACHEVÉ ») ; états nominal, vide, chargement, erreur (Task 6), carte supprimée depuis l’inspecteur de 0c (Task 5, Task 7), hors-texte (Task 3) ; zone d'air (Task 4, Task 7) ; vérification manuelle (Task 8 Step 4) ; `CLAUDE.md` (Task 8).
- **Types :** `Planche` consomme `Card & { quests: Quest[] }` comme `CardFull` de `PantheonClient` ; `catalogueNo` et `onOpen` portent les mêmes noms dans Task 3 et Task 5 (aucune prop de suppression) ; `pantheonAirZones` / `airVariantFor` identiques dans Task 4, 5 et 6.
- **Défauts du verdict boucle 11 évités :** air en `%` et `rem` relatifs au conteneur (test « pas de `px` »), variante d'air passée par données (`airVariantFor`) et non par un `data-state` du `body`, noms préfixés (`Cachet`, `Planche`, `Plaque`, `data-planche`, `data-plaque`, `data-cachet`).
- **Proportion :** aucune fonction n'est écrite, seulement signatures, valeurs de la spec et assertions ; les valeurs d'air sont des points de départ validés par le test e2e et les captures (spec §9).
