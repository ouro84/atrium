# Réserve en chemises par catégorie (salles, PR 2, #191) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer la grille de boutons de `/reserve` par des chemises de papier fort rangées par catégorie, où chaque carte (vrai `CardBase`, gelé) repose dans sa pochette de papier cristal avec le nom du projet, l'avancement et les stades lisibles sans ouvrir l'inspecteur, et d'où « Exposer » et « Supprimer » ont disparu (ils vivent dans l'inspecteur, PR 0c).

**Architecture:** La logique de tri, de filtre, de regroupement et de calcul des stades est pure et vit dans `lib/reserve.ts`. Les composants propres à la salle vivent sous `components/salle/reserve/` (CSS Modules pour matières et lumière, Tailwind pour la mise en page, jetons `--color-mat-*`). `components/card/ReserveClient.tsx` garde son chemin (la page et son test le mockent) et assemble `RoomShell` + `RoomHead` + filtres + chemises + `CardInspector`. Une carte s'ouvre par un bouton étiré posé sur la pochette, jamais par un `onClick` de `CardBase` : le recto DECK reste non interactif (RG-03).

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, CSS Modules, Vitest 4 + jsdom, Playwright.

**Spec:** `docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md` (sections 2 à 8).
Prototype, non suivi par git : `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/concours-salles-2/d/boucle-11/reserve.html` (+ `salles.css`).
Gain de la boucle 12 : `…/d/boucle-12/reserve.html` (soleil du tilleul de jour, lampe `wash.webp` de nuit).
Verdict à ne pas reproduire : `…/jury/boucle-11/verdict-d.md`, section « Défauts concrets » (placement en pixels absolus, double `leaves.webp` en `!important`, classes en collision `.cats` `.chip` `.actions` `.tabs`).

**Dépendance sur 0b (certaine, spec §6).**
- `components/salle/RoomShell.tsx` : `RoomShell({ salle, air, children })`, wrapper qui garde `max-w-page`.
- `components/salle/RoomHead.tsx` : `RoomHead({ title, meta?, children? })`.
- `components/salle/Air.tsx` : `AirLayer`, `AirZone`, `Air`.
- `components/salle/Grain.tsx` (0a) : `Grain({ id, kind, className? })`.
- Jetons (0a) : `--color-mat-folder`, `-folder-edge`, `-tissue`, `-tissue-fold`, `-tissue-edge`, `-rule`, `-rule-strong`, `-shadow`, `-shadow-deep`.
- `Button` restylé (état indisponible dessiné, `aria-disabled` conservé).

**Dépendance sur 0c (certaine : plan `2026-10-21-salles-0c-inspecteur-lecture-seule.md`, fusionné avant cette PR).** 0c est le **seul propriétaire** des données de la Réserve et de l'ouverture de la fiche (décision du propriétaire 2026-10-21) ; cette PR ne fait que la **mise en page par chemises** sur cette base.
- `app/reserve/page.tsx` (+ `page.test.tsx`) : déjà livrés par 0c (quêtes avec sous-étapes, matériel, photos, `expositionFull`, `photoCountById`) ; **cette PR n'y touche pas**.
- `ReserveCard = Card & { quests: Quest[]; materials: Material[] }` : déclaré une seule fois par 0c dans `types/index.ts` ; on l'importe de `@/types`, on ne le redéclare jamais.
- `ReserveClient` de 0c : `selectedId` + carte redérivée de `initialCards`, `CardInspector` monté avec `card`, `quests`, `materials`, `photoCount`, `expositionFull`, `onClose` ; plus aucun bouton « Exposer » ni « Supprimer » dans la grille ; chaque carte enveloppée par un bouton `Consulter {name_base}`.
- Une carte `DECK` s'ouvre en lecture seule : toutes les coches désactivées (RG-03).
- « Exposer » est l'action principale de la fiche, nom accessible `Exposer {name_base}` ; elle appelle `pickCard`, affiche le toast « Carte exposée en Exposition » ; l'inspecteur se démonte quand la carte quitte `initialCards`.
- Exposition pleine : bouton `Exposer {name_base} · complet` (texte visible « Exposer · complet »), `aria-disabled="true"`, `aria-describedby` vers la raison écrite **au-dessus** (« L’Exposition est pleine (5 sur 5) : remise d’abord une carte pour exposer celle-ci. ») et lien « Voir l’Exposition ». Cette PR n'invente aucun autre texte.
- « Supprimer » : déclencheur `Actions de la carte` dans l'en-tête de la fiche, `menuitem` « Supprimer… », puis `alertdialog` `Supprimer {name_base} ?` (texte `deleteCardDescription(photoCount)`, confirmation « Supprimer définitivement »).
- Noms lus par les tests : `INSPECTOR_MESSAGES` de `lib/inspector-rules.ts` (0c) ; les e2e passent par l'objet unique `INSPECTOR_NAMES` de `e2e/helpers/reserve.ts` (tâche 8).

## Global Constraints

- Tout est jeton : pas de hex, d'`oklch()`, de `white`/`black`, de `dark:` ni de `data-theme` dans un composant. `lib/__tests__/design-contrast.test.ts` reste vert (texte ≥ 4,5:1, jour et nuit).
- Cartes : toujours le vrai `CardBase` (via `PendingCardArt`). DECK = gelé, non cliquable (RG-03). Mode compact sous 220 px de large (`@container (max-width: 219.98px)`) : la pochette de 230 px donne une carte de 220 px, hors compact.
- Tout bouton passe par `Button`, tout champ par `Field`. Aucune cible interactive sous 44 px. Trois états UI : chargement, erreur, vide.
- Sélecteur e2e `main [role="list"] > li` : il ne doit compter que les pochettes. Aucun attribut `role="list"` explicite ailleurs que sur la liste des pochettes de chaque chemise.
- Anti-buts de la spec : lumière en polygone ou dégradé linéaire ; couche animée sur un recto ou du texte ; plus de 3 couches animées sur téléphone (6 sur bureau) ; `filter`, `backdrop-filter`, `mix-blend-mode` sur une couche animée ; autre chose que `opacity`, `translate`, `rotate`, `scale` animé ; positions d'air en pixels absolus par page et par largeur.
- Téléphone de jour : RETIRER la zone d'air plutôt qu'ajouter du mouvement. Aucune zone sur un recto, un onglet ou le surtitre.
- Un seul message quand l'Exposition est pleine. « Exposer » et « Supprimer » ne sont plus dans la grille. Filtres : UNE seule rangée avant la première carte sur mobile. Carte ≥ 190 px de large sur mobile.
- Vocabulaire : Exposer, Remiser, Réserve, Atelier. `pickCard` et `deleteCard` ne se renomment pas. Texte « Exposition pleine — libère une place. » et lien « Voir l’Exposition » inchangés.
- Tout test qui rend `CardInspector` mocke `@/lib/journal-actions`, `@/lib/photo-compress`, `@/lib/supabase/client`, `@/lib/dodojo-send-actions`, `@/lib/quest-edit-actions` (avec `splitQuest`) et `@/lib/actions`.
- Commits `type: description`, branche `feat/salles-2-reserve`, jamais sur `main`, pas de push. `CLAUDE.md` mis à jour dans le même commit que la règle qu'il décrit (tâche 9).

## Review Focus

1. **Noms de catégorie quelconques** (espaces, accents, guillemets, `&`, une catégorie nommée « Sans catégorie », chaîne vide ou blanche) : ids et clés jamais dérivés du nom brut, une catégorie blanche vaut « sans catégorie », aucune collision de clé. Tests : tâche 1 (clés) et tâche 4 (ids uniques, `aria-labelledby` résolu).
2. **Filtre périmé** : la dernière carte de la catégorie filtrée est exposée ou supprimée (revalidation). Attendu : retour à « Toutes », jamais une salle vide avec un onglet fantôme. Tests : tâche 1 (`resolveFilter`) et tâche 7.
3. **Projet sans quête** (`questsTotal = 0`) : « Aucune quête », barre à 0 %, bande de stades réduite à Base, aucune division par zéro. Tests : tâches 1 et 3.
4. **Textes longs** (projet de 200 caractères, nom sans espace, emoji) : le projet est limité à 2 lignes en CSS mais le texte entier reste dans le DOM et dans la description du bouton ; aucun débordement horizontal de la page. Tests : tâche 3 (DOM) et tâche 8 (pas de scroll horizontal à 320 px).
5. **Clavier** : groupe d'onglets à tabulation itinérante (flèches, Début, Fin), menu de tri (Échap ferme et appelle `preventDefault`, focus rendu au bouton), Échap du menu ne ferme jamais l'inspecteur, le focus d'un onglet survit au re-rendu après sélection. Tests : tâche 5.

## File Structure

- Create `lib/reserve.ts` + `lib/reserve.test.ts` : types propres au rangement (pas `ReserveCard`, qui vient de `@/types`), tri, filtre, regroupement, stades, libellés.
- **Pas de modification** de `app/reserve/page.tsx` ni de `page.test.tsx` (livrés par 0c) : la tâche 2 n'est qu'une vérification.
- Create sous `components/salle/reserve/`, chacun avec son test :
  - `StageStrip.tsx`, `Sleeve.tsx` + `Sleeve.module.css`
  - `Folder.tsx` + `Folder.module.css`, `FullNotice.tsx`, `ReserveEmpty.tsx`
  - `ReserveFilters.tsx` + `ReserveFilters.module.css`, `SortMenu.tsx`
  - `ReserveSkeleton.tsx`, `ReserveError.tsx`, `reserve-air.ts`
  - `reserve-css.test.ts` (garde de tous les CSS Modules du dossier)
- Rewrite `components/card/ReserveClient.tsx` + son test ; modify `app/reserve/loading.tsx` et `app/reserve/error.tsx`.
- Create `e2e/helpers/reserve.ts`, `e2e/reserve.spec.ts` ; modify `e2e/responsive.spec.ts`, `touch-targets.spec.ts`, `card-lifecycle.spec.ts`, `core-loop.spec.ts`, `dormant-cards.spec.ts`.
- Modify `CLAUDE.md`, `components/card/CLAUDE.md`, `SPECS_FONCTIONNELLES.md`, `docs/INVENTAIRE_FONCTIONNEL.md` ; create `docs/features/reserve-chemises.md`.

**Prérequis avant la tâche 1** (rien à commiter) :
- [ ] `git switch -c feat/salles-2-reserve` depuis `main` à jour, dans un worktree isolé : 0a, 0b et 0c fusionnées, puis 1, 4 et 5 (ordre de fusion de la spec §5 : 0a, 0b, 0c, puis 1/4/5, puis 2 et 3, puis 6).
- [ ] Par `Grep`, vérifier que `components/salle/{RoomShell,RoomHead,Air,Grain}.tsx` existent avec les signatures de la spec §6, et que `--color-mat-folder` et `--color-mat-tissue` sont dans `app/globals.css`. Sinon : arrêt, la PR 0a/0b est incomplète, ne rien inventer.
- [ ] Vérifier dans le code fusionné de 0c : `export type ReserveCard` dans `types/index.ts`, `INSPECTOR_MESSAGES` dans `lib/inspector-rules.ts`, la prop `expositionFull` de `CardInspector`, le bouton `Consulter {name_base}` de `ReserveClient`. Un nom diffère : adapter la tâche 7 et `INSPECTOR_NAMES` (tâche 8) à ce qui est fusionné et le dire dans le compte rendu ; un élément manque : arrêt et signalement.

---

### Task 1: Logique pure de la Réserve

**Files:**
- Create: `lib/reserve.ts`
- Test: `lib/reserve.test.ts`

**Interfaces:**
- Consumes: `ReserveCard` de `@/types` (0c, jamais redéclaré ici).
- Produces, tout exporté de `lib/reserve.ts` (aucun import de React, importable côté client) :
  - `type ReserveSortKey = 'created_desc' | 'created_asc' | 'rarity'`
  - `RESERVE_SORTS: readonly { key: ReserveSortKey; label: string }[]`, libellés `Récent d’abord`, `Ancien d’abord`, `Rareté (SR d’abord)`
  - `FILTER_ALL = 'all'`, `FILTER_NONE = 'none'`. Une clé de catégorie est `cat:${nom trimé}`.
  - `interface CategoryTab { key: string; label: string; count: number }`
  - `categoryTabs(cards: ReserveCard[]): CategoryTab[]` : « Toutes » d'abord, catégories par `localeCompare('fr')`, « Sans catégorie » en dernier et seulement s'il en existe.
  - `resolveFilter(filter: string, cards: ReserveCard[]): string` : renvoie `FILTER_ALL` si la clé n'existe plus.
  - `interface ReserveFolder { key: string; label: string; cards: ReserveCard[] }`
  - `buildFolders(cards: ReserveCard[], filter: string, sort: ReserveSortKey): ReserveFolder[]` : chemises de la plus garnie à la moins garnie, égalité départagée par libellé, « Sans catégorie » toujours dernière ; le tri s'applique dans chaque chemise.
  - `progressOf(card: ReserveCard): { done: number; total: number; percent: number }`, dérivé de `card.quests` et de `getProgressPercent`.
  - `interface StageRow { stage: CardStage; label: 'Base' | 'Nv. 1' | 'Nv. 2'; state: 'reached' | 'current' | 'locked'; hint: string }`
  - `stageRows(done: number, total: number): StageRow[]` : Base toujours ; Nv. 1 si `isStageReachable('nv1', total)` ; Nv. 2 si `isStageReachable('nv2', total)` ; `hint` vaut `atteint`, `actuel` ou `à N` (N = `STAGE_UNLOCK_THRESHOLDS[stage]`).
  - `progressLabel(done: number, total: number): string` : `Aucune quête` si `total = 0`, sinon `1 quête sur 4`, `3 quêtes sur 12` (pluriel dès `done > 1`).
  - `projectLabel(card: Card): string | null` : `origin_title` trimé ; `null` s'il est vide ou égal à `name_base`.

- [ ] **Step 1: Write the failing tests** dans `lib/reserve.test.ts`, avec une fabrique `makeCard(id, overrides)` :
  - `categoryTabs` : trois cartes (Jardinage, Bricolage, `null`) donnent les clés `['all', 'cat:Bricolage', 'cat:Jardinage', 'none']` ; sans carte orpheline, `none` est absent.
  - Catégories `'   '` et `''` : comptées comme sans catégorie ; une catégorie nommée « Sans catégorie » reçoit la clé `cat:Sans catégorie`, distincte de `none`.
  - `resolveFilter('cat:Jardinage', [])` vaut `'all'` ; une clé existante est conservée.
  - `buildFolders` : chemises de 2, 1 et 1 cartes (Maison, Jardinage, Tech) dans l'ordre Maison, Jardinage, Tech (effectif décroissant, puis alphabet) ; « Sans catégorie » en dernier même si elle est la plus garnie ; tri `rarity` donne SR, SSR, UR, LR dans une chemise ; tri `created_asc` inverse `created_desc`.
  - `stageRows(3, 12)` : Base `actuel`, Nv. 1 `locked` avec `à 4`, Nv. 2 `locked` avec `à 10` ; `stageRows(5, 12)` : Base `atteint`, Nv. 1 `actuel` ; `stageRows(0, 0)` : Base seul.
  - `progressLabel(0, 0)` vaut `Aucune quête`, `(1, 4)` vaut `1 quête sur 4`, `(0, 4)` vaut `0 quête sur 4`, `(3, 12)` vaut `3 quêtes sur 12`.
  - `progressOf` d'une carte sans quête vaut `{ done: 0, total: 0, percent: 0 }`.
  - `projectLabel` rend `null` pour `origin_title: '  '` et pour un titre égal au nom, et le titre trimé sinon.
- [ ] **Step 2: Run** `npx vitest run lib/reserve.test.ts`. Expected: FAIL (module absent).
- [ ] **Step 3: Implement** `lib/reserve.ts`. Réutiliser `getStage`, `isStageReachable`, `STAGE_UNLOCK_THRESHOLDS`, `getProgressPercent` (`lib/card-evolution.ts`, seule source des stades) et `VALID_RARITIES` (`lib/rarity.ts`). Ne rien recalculer en dur.
- [ ] **Step 4: Run** `npx vitest run lib/reserve.test.ts` puis `npx tsc --noEmit`. Expected: PASS (`ReserveCard` vient de `@/types`, le client de 0c compile déjà).
- [ ] **Step 5: Commit**
```bash
git add lib/reserve.ts lib/reserve.test.ts
git commit -m "feat: logique pure de la Réserve (chemises, stades, filtres)"
```

### Task 2: Vérifier les données de la page (livrées par 0c)

**Files:** aucun (vérification seule ; `app/reserve/page.tsx` et `page.test.tsx` appartiennent à 0c, décision du propriétaire 2026-10-21).

**Interfaces:**
- Consumes: la page de 0c rend `<ReserveClient initialCards={ReserveCard[]} expositionFull={boolean} photoCountById={Record<string, number>} />`, chaque carte portant `quests` (sous-étapes à plat dans `steps`) et `materials`.

- [ ] **Step 1: Lire** `app/reserve/page.tsx` et `app/reserve/page.test.tsx` fusionnés : la page charge quêtes avec sous-étapes, matériel et photos (`Promise.all`), chaque erreur lève, et ne calcule plus elle-même `questsTotal` / `questsCompleted` (ou, si 0c les a gardés, `progressOf` les ignore : ne pas modifier la page pour autant).
- [ ] **Step 2: Run** `npx vitest run app/reserve/page.test.tsx`. Expected: PASS. Un écart (données manquantes, type différent) : **arrêt et signalement au lead**, ne pas modifier la page dans cette PR.
- Pas de commit.

### Task 3: Pochette de papier cristal et bande de stades

**Files:**
- Create: `components/salle/reserve/StageStrip.tsx`, `Sleeve.tsx`, `Sleeve.module.css`
- Modify: `lib/__tests__/design-contrast.test.ts`
- Test: `components/salle/reserve/StageStrip.test.tsx`, `Sleeve.test.tsx`

**Interfaces:**
- Consumes: `stageRows`, `progressOf`, `progressLabel`, `projectLabel` (tâche 1) ; `ReserveCard` (`@/types`, 0c) ; `PendingCardArt` (`@/components/card/PendingCardArt`) ; `getStage` (`@/lib/card-evolution`) ; `TYPE_COLOR_VAR` (`@/components/card/CardBase`).
- Produces:
  - `StageStrip({ done, total }: { done: number; total: number })` : `<ul aria-label="Stades">` **sans attribut `role="list"`** (piège du sélecteur e2e). Un `<li>` par `StageRow` avec libellé et `hint`, un cadenas décoratif (`aria-hidden`) sur un stade `locked`, `aria-current="step"` sur le stade actuel.
  - `Sleeve({ card, onOpen }: { card: ReserveCard; onOpen: (id: string) => void })` : un `<li>` contenant, dans cet ordre, le bouton d'ouverture, la pochette (`PendingCardArt` avec `questsCompleted`, `questsTotal`, `stage`, jamais de `onClick`), puis le bloc d'infos (projet si `projectLabel`, barre `aria-hidden`, `progressLabel`, `StageStrip`, texte « Lire la fiche » visible seulement sous `lg`).
  - Le bouton est `<button type="button" aria-label={`Consulter ${card.name_base}`} aria-describedby={infoId}>` (nom fixé par 0c, contrat e2e, décision du propriétaire 2026-10-21), `infoId` tiré de `useId()`, étiré sur tout le `<li>` par `::after` ; il remplace le bouton qui enveloppait la carte dans le `ReserveClient` de 0c, avec le même nom. Pas de `Button` : c'est une surface de carte, hors périmètre des primitives (le dire dans le commentaire d'en-tête, comme pour `PhotoViewer`).

- [ ] **Step 1: Write the failing tests.**
  - `StageStrip.test.tsx` : `(3, 12)` rend trois éléments, le premier porte `aria-current="step"` et le texte `actuel`, les autres `à 4` et `à 10` ; `(0, 0)` en rend un seul ; aucun descendant n'a l'attribut `role="list"`.
  - `Sleeve.test.tsx` (mocker `@/components/card/useCardImagePoll` en `{ ready: true, card: null, skip: vi.fn() }`) :
    - le bouton se nomme `Consulter Alpha`, `onOpen` reçoit l'id au clic ;
    - `screen.queryByRole('button', { name: /^Alpha — / })` est nul (l'article du recto n'est pas un bouton) ;
    - la description du bouton contient le projet et `3 quêtes sur 12` ;
    - un projet de 200 caractères est entier dans le DOM ;
    - une carte sans quête affiche `Aucune quête` et une barre de largeur `0%` ;
    - hors `StageStrip`, aucun élément `[role="list"]` dans la pochette.
- [ ] **Step 2: Run** `npx vitest run components/salle/reserve`. Expected: FAIL.
- [ ] **Step 3: Implement** les deux composants et `Sleeve.module.css`.
  - `.sleeve` : `flex: 0 0 14.375rem` (230 px), `scroll-snap-align: start`, `position: relative`.
  - `.pocket` : `padding: 5px`, `::after` en papier cristal (voile `--color-mat-tissue`, bord `--color-mat-tissue-edge`, pli `--color-mat-tissue-fold`, rayon 3 px, `pointer-events: none`). Statique : ni `filter`, ni `backdrop-filter`, ni animation.
  - Ombre portée de la carte en `--color-mat-shadow-deep`.
  - Barre de progression en `--color-mat-rule-strong` ; son remplissage lit la variable `--sleeve-type` posée en style inline sur le `<li>` à partir de `TYPE_COLOR_VAR[card.type]` (le jeton `--card-type-color` n'existe que sur l'`article`, pas sur le `<li>`).
  - Projet en `line-clamp: 2` et `overflow-wrap: anywhere`.
  - `.open:focus-visible` dessine un anneau `--color-primary`.
  - Survol : `.open:hover ~ .pocket { translate: 0 -2px; transition: translate 0.2s }`, désactivé sous `prefers-reduced-motion`.
  - Textes `ink` et `muted` sur `--color-mat-folder` ; mise en page en Tailwind quand c'est possible.
- [ ] **Step 4: Ajouter à `design-contrast.test.ts`** un tableau `RESERVE_TEXT_PAIRS` joué dans les deux thèmes : `['ink', 'mat-folder']`, `['muted', 'mat-folder']`, `['ink', 'mat-folder-edge']`. Si 0a les a déjà ajoutées, ne rien dupliquer. Si une paire échoue, changer l'usage (par exemple `ink` au lieu de `muted`) ; ne jamais baisser un seuil, ne toucher une valeur de jeton nuit que si le plan 0a l'autorise.
- [ ] **Step 5: Run** `npx vitest run components/salle/reserve lib/__tests__/design-contrast.test.ts`. Expected: PASS.
- [ ] **Step 6: Commit**
```bash
git add components/salle/reserve lib/__tests__/design-contrast.test.ts
git commit -m "feat: pochette de papier cristal et bande de stades de la Réserve"
```

### Task 4: Chemise, message unique et état vide

**Files:**
- Create: `components/salle/reserve/Folder.tsx`, `Folder.module.css`, `FullNotice.tsx`, `ReserveEmpty.tsx`
- Test: `Folder.test.tsx`, `FullNotice.test.tsx`, `ReserveEmpty.test.tsx` (même dossier)

**Interfaces:**
- Consumes: `ReserveFolder` (tâche 1), `Sleeve` (tâche 3), `Grain` (0a, `kind="paper"`).
- Produces:
  - `Folder({ folder, onOpen }: { folder: ReserveFolder; onOpen: (id: string) => void })` : `<section aria-labelledby={headingId}>`. Onglet : `<h2 id={headingId}>` du libellé et effectif en chiffre `aria-hidden` (jamais le texte « n cartes » : `getByText('3 cartes')` du sous-titre de salle doit rester unique). Corps de papier fort : `<Grain id={folder.key} kind="paper" />` et `<ul role="list">` des `Sleeve`. `headingId` vient de `useId()`, jamais du nom de catégorie.
  - `FullNotice()` : `<p role="status">Exposition pleine — libère une place. <Link href="/exposition">Voir l’Exposition</Link></p>` dans un cadre de papier, avec un cadenas décoratif.
  - `ReserveEmpty()` : `h2` « Ta réserve est vide. », texte « Les cartes que tu remises depuis l’Exposition viendront s’y ranger, par catégorie. », lien `buttonClasses()` « Invoque une carte » vers `/atelier`.

- [ ] **Step 1: Write the failing tests.**
  - `Folder` : un `h2` du libellé ; l'`aria-labelledby` de la section pointe sur ce `h2` ; deux `Folder` montés avec le libellé `Mon projet & co "x"` ont des ids différents ; la liste a autant de `<li>` que de cartes ; l'onglet ne contient pas le mot « carte ».
  - `FullNotice` : texte exact, lien `href="/exposition"`, `role="status"`.
  - `ReserveEmpty` : texte et lien `/atelier` (reprend le test « état empty » de l'ancien `ReserveClient.test`).
- [ ] **Step 2: Run** `npx vitest run components/salle/reserve`. Expected: FAIL.
- [ ] **Step 3: Implement** et `Folder.module.css`.
  - Onglet `--color-mat-folder` en saillie au-dessus du corps (`top: -1.9rem`). Corps `--color-mat-folder` bordé `--color-mat-folder-edge`, feuille décalée dessous par un `box-shadow` à deux niveaux (comme le prototype).
  - `.sleeves` : `display: flex; gap: 14px; overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain; scrollbar-width: none`.
  - Dès `64rem` : `overflow: visible; gap: 20px` ; c'est `ReserveClient` qui passe le conteneur des chemises en `flex-wrap`.
  - Aucune animation dans ce module (une chemise est statique).
- [ ] **Step 4: Run** `npx vitest run components/salle/reserve`. Expected: PASS.
- [ ] **Step 5: Commit**
```bash
git add components/salle/reserve
git commit -m "feat: chemises par catégorie, message d'Exposition pleine unique, état vide"
```

### Task 5: Filtres compacts (onglets de catégorie et menu de tri)

**Files:**
- Create: `components/salle/reserve/ReserveFilters.tsx`, `ReserveFilters.module.css`, `SortMenu.tsx`
- Test: `ReserveFilters.test.tsx`, `SortMenu.test.tsx` (même dossier)

**Interfaces:**
- Consumes: `CategoryTab`, `RESERVE_SORTS`, `ReserveSortKey` (tâche 1).
- Produces:
  - `ReserveFilters({ tabs, value, onValueChange, sort, onSortChange }: { tabs: CategoryTab[]; value: string; onValueChange: (key: string) => void; sort: ReserveSortKey; onSortChange: (key: ReserveSortKey) => void })`. Une seule rangée flex, `role="group"` nommé « Filtres ».
    - À gauche, `<div role="radiogroup" aria-label="Filtrer par catégorie">` qui défile à l'horizontale (masque de fondu à droite sous `48rem`).
    - À droite, `SortMenu`, qui ne défile pas.
    - Chaque onglet : `<button type="button" role="radio" aria-checked tabIndex={checked ? 0 : -1}>`, 44 px minimum (48 px pour l'onglet choisi, filet `--color-primary` de 3 px en haut), effectif en chiffre `aria-hidden`.
    - Flèches, Début et Fin déplacent la sélection et le focus (boucle). L'onglet choisi est ramené dans la vue par `scrollIntoView({ inline: 'nearest', block: 'nearest' })`, gardé par `typeof el.scrollIntoView === 'function'` (jsdom ne l'a pas).
  - `SortMenu({ value, onChange }: { value: ReserveSortKey; onChange: (key: ReserveSortKey) => void })`.
    - Bouton 44 px `aria-haspopup="menu"`, `aria-expanded`, `aria-label={`Trier par : ${label}`}` ; icône seule sous `48rem`, icône et libellé au-dessus.
    - Menu `role="menu" aria-label="Ordre de tri"` de `role="menuitemradio"` (`aria-checked`, 44 px).
    - Ouverture au clic ou à ArrowDown, focus sur l'entrée cochée, flèches et Début/Fin en boucle, Entrée ou Espace choisit, ferme et rend le focus au bouton.
    - **Échap ferme, appelle `event.preventDefault()` et rend le focus au bouton** ; Tab ferme ; `pointerdown` hors du menu ferme.

- [ ] **Step 1: Write the failing tests.**
  - `ReserveFilters` : `aria-checked` correct et un seul `tabIndex={0}` ; ArrowRight sur « Toutes » appelle `onValueChange('cat:Bricolage')` ; End sélectionne le dernier ; après `rerender` avec la nouvelle valeur, `document.activeElement` est l'onglet choisi ; ni `select` ni case à cocher dans le rendu ; `getByLabelText('Trier par')` et `getByLabelText('Filtrer')` (sous-chaîne, contrat de `touch-targets.spec.ts`) trouvent chacun exactement un élément.
  - `SortMenu` : clic ouvre et l'entrée cochée porte le focus ; ArrowDown déplace ; Entrée appelle `onChange('rarity')`, ferme, rend le focus au bouton ; Échap ferme avec un événement `defaultPrevented` (un écouteur Échap posé sur `window`, qui simule un dialogue au-dessus, l'ignore) ; Tab ferme.
- [ ] **Step 2: Run** `npx vitest run components/salle/reserve/ReserveFilters.test.tsx components/salle/reserve/SortMenu.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** Menu en position absolue sous le bouton, aligné à droite, `z-index: var(--z-dropdown)`. Onglets non choisis sur `--color-mat-folder-edge`, onglet choisi sur `--color-mat-folder`, texte `ink` (paires contrôlées en tâche 3). Matières et masque dans le CSS Module, mise en page en Tailwind. La rangée entière tient sous 110 px de haut.
- [ ] **Step 4: Run** les mêmes commandes. Expected: PASS.
- [ ] **Step 5: Commit**
```bash
git add components/salle/reserve
git commit -m "feat: filtres compacts de la Réserve, une seule rangée"
```

### Task 6: Zone d'air, chargement et erreur de la salle

**Files:**
- Create: `components/salle/reserve/reserve-air.ts`, `ReserveSkeleton.tsx`, `ReserveError.tsx`
- Modify: `app/reserve/loading.tsx`, `app/reserve/error.tsx`
- Test: `reserve-air.test.ts`, `ReserveSkeleton.test.tsx`, `ReserveError.test.tsx`

**Interfaces:**
- Consumes: `AirZone` (`components/salle/Air.tsx`), `RoomShell`, `RoomHead`, `Button`.
- Produces: `RESERVE_AIR: AirZone[]` ; `ReserveSkeleton()` (serveur, sans hook) ; `ReserveError({ error, reset }: { error: Error & { digest?: string }; reset: () => void })` (`'use client'`).

- [ ] **Step 1: Write the failing tests.**
  - `reserve-air.test.ts` :
    - toute zone `sun` ou `leaves` a `mobile: null` (téléphone de jour retiré, spec §8.3) ;
    - les zones visibles sur téléphone sont des `lamp` ou `motes`, au plus 3 ; au plus 6 sur bureau ;
    - aucune valeur `x`, `y`, `w`, `h` (ni celles de `mobile`) ne contient `px` ;
    - `lo < hi` et `period > 0` pour chaque zone.
  - `ReserveSkeleton.test.tsx` : un `role="status"` « Chargement de la Réserve… » (réservé aux lecteurs d'écran), `aria-busy="true"` sur la zone des chemises, deux chemises squelettes, un `h1` « Réserve ».
  - `ReserveError.test.tsx` : `role="alert"`, titre « La Réserve n’a pas pu s’ouvrir », « Réessayer » appelle `reset`, l'erreur est loggée (`console.error` espionné, jamais d'effet vide).
- [ ] **Step 2: Run** `npx vitest run components/salle/reserve`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `RESERVE_AIR`, valeurs de départ en `rem`, ancrées sur le bord droit du conteneur `RoomShell`, à ajuster sur captures en tâche 10 :
    - deux `sun` (`soleil-tilleul` et son relais, même boîte : `x: 'calc(100% - 32.5rem)'`, `y: '5rem'`, `w: '25rem'`, `h: '18rem'`, périodes 7,3 s et 6,7 s déphasées par `delay`, `mobile: null`) ;
    - une `lamp` de nuit (`wash`, `x: 'calc(100% - 41rem)'`, `y: '5.5rem'`, `w: '38.5rem'`, `h: '12.5rem'`, `hi: 1`, `mobile` : boîte étroite de 22 rem en haut à droite) ;
    - une `motes` (poussière, `mobile` conservée).
    - Les images viennent de `public/salles/lumiere/` (0a), jamais d'un autre fichier.
  - `ReserveSkeleton` : `RoomShell` + `RoomHead` + deux chemises squelettes ; pulsation en `opacity` seule, avec un bloc `@media (prefers-reduced-motion: reduce)` dans son CSS Module si on anime.
  - `ReserveError` : `RoomShell` + `RoomHead title="Réserve"` + cadre de papier, `h2`, texte « Les chemises ne se sont pas chargées. Vérifie ta connexion, puis réessaie. », `Button`.
  - `loading.tsx` rend `ReserveSkeleton`, `error.tsx` rend `ReserveError` ; `RouteLoading` et `RouteError` restent pour les autres salles.
- [ ] **Step 4: Run** `npx vitest run components/salle/reserve lib/__tests__/idle-budget.test.ts`. Expected: PASS (garde d'idle de 0a : tout `@keyframes` du dossier n'anime que `opacity`, `translate`, `rotate`, `scale`).
- [ ] **Step 5: Commit**
```bash
git add components/salle/reserve app/reserve
git commit -m "feat: zone d'air, chargement et erreur de la Réserve"
```

### Task 7: Assemblage de `ReserveClient` et branchement de l'inspecteur

**Files:**
- Modify: `components/card/ReserveClient.tsx` (réécriture), `components/card/ReserveClient.test.tsx`
- Create: `components/salle/reserve/reserve-css.test.ts`

**Interfaces:**
- Consumes: tout ce qui précède ; `ReserveCard` (`@/types`, 0c) ; `CardInspector` (props `card`, `quests`, `materials`, `photoCount`, `onClose`, `expositionFull`, livrées par 0c) ; le patron `selectedId` du `ReserveClient` de 0c (repris, pas réinventé).
- Produces: `ReserveClient({ initialCards, expositionFull, photoCountById = {} }: { initialCards: ReserveCard[]; expositionFull: boolean; photoCountById?: Record<string, number> })`, props inchangées depuis 0c.

- [ ] **Step 1: Réécrire `ReserveClient.test.tsx`** (part du test de 0c ; mocks actuels plus ceux de Global Constraints ; `makeCard` produit des `ReserveCard` avec `quests` ; envelopper dans `ToastProvider`).
  - Conservés : US-03 (message et lien `/exposition`, un seul élément portant ce texte, y compris avec un filtre actif) ; état vide (texte, lien `/atelier` « Invoque une carte ») ; sous-titre « 3 cartes » et « 1 carte », uniques ; tests d'ouverture de 0c (`Consulter Gelée` ouvre `Inspecteur : Gelée`, `Exposer Gelée · complet` en `aria-disabled="true"` avec `expositionFull`, suppression par `Actions de la carte` → « Supprimer… », `rerender` sans la carte).
  - Adaptés : tri par rareté (lire les noms des `h2` **dans** `main [role="list"] > li`, pas tous les `h2`, puisque les chemises en ont aussi) ; filtre par catégorie (`getByRole('radio', { name: 'Bricolage' })`, la chemise « Jardinage » disparaît, puis « Sans catégorie »).
  - Retirés : le test de groupement par case à cocher (« Grouper par catégorie » n'existe plus, décision du propriétaire 2026-10-21) et le tri par catégorie. Les boutons Exposer et Supprimer de grille, les toasts de `pickCard` et la confirmation ont **déjà** quitté ce test en 0c (couverts par `CardInspector.test.tsx`).
  - Nouveaux : regroupement (trois chemises, un `h2` chacune, la plus garnie d'abord, « Sans catégorie » en dernier) ; `queryByLabelText('Grouper par catégorie')` nul et aucun `select` ; `queryByRole('button', { name: /^(Exposer|Supprimer) / })` nul inspecteur fermé ; **filtre périmé** (filtré sur « Jardinage », un `rerender` sans carte Jardinage revient sur « Toutes », onglet `aria-checked`, autres chemises visibles) ; clic sur `Consulter Alpha` (bouton étiré de la pochette) ouvre `getByRole('dialog', { name: 'Inspecteur : Alpha' })` ; un `rerender` sans la carte ferme l'inspecteur sans erreur ; un `rerender` qui bascule `expositionFull` atteint l'inspecteur ouvert (`Exposer Alpha · complet`).
- [ ] **Step 2: Écrire `reserve-css.test.ts`.** Il lit tous les `*.module.css` de `components/salle/reserve/` (commentaires retirés) et échoue sur : `oklch(`, une couleur hexadécimale, `rgb(`, `white` ou `black` (avec `(?!-)`), `!important`, `data-theme`, `prefers-color-scheme`, `radial-gradient(` contenant `cqi`, toute `animation` ou `@keyframes` qui touche autre chose que `opacity`, `translate`, `rotate`, `scale`. Un module qui anime doit contenir `prefers-reduced-motion`.
- [ ] **Step 3: Run** `npx vitest run components/card/ReserveClient.test.tsx components/salle/reserve/reserve-css.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement `ReserveClient`.**
  - État : `filter`, `sort` (défaut `created_desc`), `selectedId`. Le filtre effectif est `resolveFilter(filter, initialCards)` calculé pendant le rendu, jamais dans un effet (pattern `trackedStage`).
  - Vide : `RoomShell` + `RoomHead title="Réserve"` + `ReserveEmpty`.
  - Nominal : `RoomShell salle="reserve" air={RESERVE_AIR}` contenant
    - `RoomHead title="Réserve" meta={n === 1 ? '1 carte' : `${n} cartes`}` avec en enfant la phrase « Les cartes remisées reposent à plat, par catégorie. Ouvre une fiche pour la relire ou l’exposer. » ;
    - `FullNotice` si `expositionFull` ;
    - `ReserveFilters` ;
    - un conteneur de chemises (`div` en colonne, `lg:flex lg:flex-wrap lg:items-start`, espacement 46 px sur mobile, 58 px × 28 px sur bureau) avec un `Folder` par `buildFolders(...)`.
  - Inspecteur : **repris tel quel de 0c** : `selected = initialCards.find(c => c.id === selectedId) ?? null` ; si `selected`, `<CardInspector key={selected.id} card={selected} quests={selected.quests} materials={selected.materials} photoCount={photoCountById[selected.id]} expositionFull={expositionFull} onClose={() => setSelectedId(null)} />`.
  - Toujours aucun import de `pickCard`, `deleteCard`, `ConfirmDialog`, `useToast`, `deleteCardDescription` (retirés par 0c).
  - Le halo statique `.room-light` du prototype n'est pas porté : la lumière de salle vient de `Wall` et `Air`.
- [ ] **Step 5: Run** `npx vitest run components lib app`, `npx tsc --noEmit`, `npm run lint`. Expected: PASS. Vérifier que `Grep "pickCard|deleteCard" components/card/ReserveClient.tsx` ne renvoie rien.
- [ ] **Step 6: Commit**
```bash
git add components app lib
git commit -m "feat: Réserve en chemises par catégorie, inspecteur depuis la pochette (#191)"
```

### Task 8: Tests e2e adaptés et nouveau parcours

**Files:**
- Create: `e2e/helpers/reserve.ts`, `e2e/reserve.spec.ts`
- Modify: `e2e/responsive.spec.ts`, `e2e/touch-targets.spec.ts`, `e2e/card-lifecycle.spec.ts`, `e2e/core-loop.spec.ts`, `e2e/dormant-cards.spec.ts`

**Interfaces:**
- Produces, dans `e2e/helpers/reserve.ts` :
  - `INSPECTOR_NAMES`, objet unique des noms accessibles de 0c : `open(name)` = `Consulter ${name}`, `expose(name)` = `Exposer ${name}`, `exposeFull(name)` = `Exposer ${name} · complet`, `menu` = `Actions de la carte`, `deleteEntry` = `Supprimer…` (`menuitem`), `deleteConfirm` = `Supprimer définitivement`.
  - `openReserveCard(page: Page, name: string): Promise<Locator>` : clique `Consulter {name}` et renvoie le `dialog` nommé `Inspecteur : {name}`.
  - `exposeFromReserve(page: Page, name: string): Promise<void>` et `deleteFromReserve(page: Page, name: string): Promise<void>` (menu `Actions de la carte` → `menuitem` « Supprimer… » → `alertdialog` « Supprimer définitivement »).

- [ ] **Step 1: Écrire `e2e/helpers/reserve.ts`**, puis adapter les specs une par une. 0c a déjà fait passer ces specs par la fiche (mêmes noms) : ici on factorise par les helpers, sans changer ce qu'elles vérifient.
  - `card-lifecycle.spec.ts`, **E-06** : le bandeau « Exposition pleine — libère une place. » reste visible, un seul ; dans la fiche, `getByRole('button', { name: INSPECTOR_NAMES.exposeFull('En attente') })` a `aria-disabled="true"` et la raison est visible.
  - **E-08** : `getByRole('button', { name: /^Gelée — / })` à 0 occurrence **est conservée telle quelle** (le recto reste non interactif, le bouton d'ouverture se nomme `Consulter Gelée`), de même que `main [role="list"] > li` sans `checkbox`. Après ouverture, chaque `checkbox` de l'inspecteur est `toBeDisabled()` (assertion de 0c, gardée).
  - **E-07** et **E-09a** : passer par `exposeFromReserve` et `deleteFromReserve` ; ensuite `getByText(name)` compte 0, ce qui exige que l'inspecteur se soit fermé.
  - `core-loop.spec.ts` (étape 1) et `dormant-cards.spec.ts` : remplacer l'ouverture `Consulter …` + clic `Exposer …` de 0c par `exposeFromReserve` (le `serverAction(page, '/reserve')` de `dormant-cards` est conservé).
  - `touch-targets.spec.ts` : le test « actions de la fiche (Réserve) ≥44px » de 0c est gardé (au besoin réécrit avec `openReserveCard`). « filtres de la Réserve » garde `getByLabel('Trier par')` et `getByLabel('Filtrer')` (≥ 44 px) et remplace la case « Grouper par catégorie » (supprimée) par : chaque `radio` de catégorie et chaque pochette `Consulter …` ≥ 44 px.
  - `responsive.spec.ts` : le `beforeAll` sème six cartes DECK dans trois catégories (`Jardinage`, `Maison`, `Tech`, deux chacune).
    - **375 px** : « grille 2 colonnes » devient « une rangée par chemise ». Les pochettes 0 et 1 (même chemise) ont le même `y` à 5 px près ; la pochette 2 (chemise suivante) est plus bas de plus de 10 px ; la pochette 1 touche ou dépasse le bord droit de la fenêtre (carte suivante qui dépasse) ; l'`article` de la première carte fait au moins 190 px de large ; `main [role="list"] > li` compte 6 éléments. La dernière pochette reste au-dessus de la barre d'onglets (assertion et garde `scrollHeight` conservées).
    - **1920 px** : « au moins 4 colonnes » est conservée telle quelle (trois chemises de deux pochettes en `flex-wrap` mettent six pochettes sur une ligne) ; `main .max-w-page` ≤ 1820 conservé.
    - **Redimensionnement** : ajouter 320 à `[375, 480, 768, 1024, 1280, 1920]`.
- [ ] **Step 2: Écrire `e2e/reserve.spec.ts`** (compte A ; `seedCard` avec `category`, et un champ optionnel `origin_title` ajouté à `e2e/helpers/admin.ts` s'il manque).
  - Une chemise par catégorie, avec son `h2`, la plus garnie en premier.
  - Nom du projet et « 1 quête sur 2 » lisibles dans la chemise sans ouvrir l'inspecteur.
  - Aucun bouton `Exposer …` ni `Supprimer …` dans `main`, fiche fermée.
  - Filtre : l'onglet d'une catégorie masque les autres chemises, « Toutes » les rend.
  - 375 px : le bouton de tri et le premier onglet ont le même `y` à 5 px près, et la première pochette commence moins de 150 px sous le bas de cette rangée.
  - Exposition pleine : un seul message, quel que soit le filtre.
  - Aucun scroll horizontal de la page à 320 px avec un projet de 200 caractères.
- [ ] **Step 3: Run** `npx tsc --noEmit`, puis `npx playwright test e2e/reserve.spec.ts e2e/responsive.spec.ts e2e/touch-targets.spec.ts e2e/card-lifecycle.spec.ts e2e/core-loop.spec.ts e2e/dormant-cards.spec.ts e2e/isolation.spec.ts` si les identifiants e2e (`E2E_USER_*`, `SUPABASE_SECRET_KEY`) sont présents localement. Sinon, laisser la CI jouer ces specs et le dire dans le compte rendu. `isolation.spec.ts` (un seul heading « Réserve ») ne change pas.
- [ ] **Step 4: Commit**
```bash
git add e2e
git commit -m "test: e2e de la Réserve en chemises, actions migrées dans l'inspecteur"
```

### Task 9: Documentation et fiche fonctionnelle

**Files:**
- Modify: `CLAUDE.md`, `components/card/CLAUDE.md`, `SPECS_FONCTIONNELLES.md`, `docs/INVENTAIRE_FONCTIONNEL.md`
- Create: `docs/features/reserve-chemises.md`

- [ ] **Step 1: `CLAUDE.md` (racine).** Ajouter, avant « Règles métier critiques », un paragraphe « **Réserve = chemises par catégorie, pochettes et bouton d'ouverture étiré (issue #191)** » qui dit :
  - `lib/reserve.ts` (clés `cat:${nom}`, `all`, `none`, `resolveFilter`, `stageRows`) et `components/salle/reserve/` ; `ReserveClient` garde son chemin dans `components/card/`.
  - La carte DECK n'a jamais de `onClick` (E-08 : zéro `button` nommé `{nom} — …`) ; l'ouverture passe par un bouton `Consulter {nom}` (nom fixé par 0c) étiré sur la pochette.
  - Données et inspecteur : `app/reserve/page.tsx`, `ReserveCard` (`types/index.ts`) et l'ouverture de `CardInspector` appartiennent à 0c ; cette PR ne fait que la mise en page.
  - `StageStrip` n'a pas d'attribut `role="list"` : `main [role="list"] > li` ne doit compter que les pochettes.
  - « Grouper par catégorie » et le tri par catégorie n'existent plus (toujours rangé par catégorie) ; message d'Exposition pleine unique ; « Exposer » et « Supprimer » sont dans l'inspecteur (PR 0c) ; zone d'air `RESERVE_AIR`, aucune sur téléphone de jour.
- [ ] **Step 2: `components/card/CLAUDE.md`.** L'entrée « Fiche en lecture seule depuis la Réserve et le Panthéon (issue #192) » vient de 0c : n'y ajouter que l'ouverture par le bouton étiré de la pochette (même nom `Consulter {nom}`) ; l'entrée « Cartes assoupies » : la phrase sur la Réserve pleine renvoie au message unique `FullNotice`.
- [ ] **Step 3: `SPECS_FONCTIONNELLES.md`.** US-02, US-03 et RG-03 ont été réécrites par 0c (ouverture de la fiche, « Exposer · complet » avec sa raison, lecture seule) : les relire, ne pas les réécrire autrement ; n'ajouter que le rangement : la Réserve est toujours rangée par catégorie en chemises (de la plus garnie à la moins garnie), trois tris (récent, ancien, rareté), plus de « Grouper par catégorie ».
  - `docs/INVENTAIRE_FONCTIONNEL.md` §1.6 : ligne « Trier / filtrer / grouper » mise à jour (chemises, onglets de catégorie, trois tris) ; les lignes « Exposer », « Supprimer », « Ouvrir une carte » sont celles de 0c, détail renvoyé à la fiche.
- [ ] **Step 4: `docs/features/reserve-chemises.md`**, sur le modèle de `docs/features/journal-photo.md` : parcours (consulter, filtrer, trier, ouvrir, exposer, supprimer), textes exacts, états (nominal, vide, Exposition pleine, filtres mobile, chargement, erreur), critères d'acceptation de #191 et #192, zone d'air.
- [ ] **Step 5: Commit**
```bash
git add CLAUDE.md components/card/CLAUDE.md SPECS_FONCTIONNELLES.md docs
git commit -m "docs: Réserve en chemises (CLAUDE.md, specs, fiche fonctionnelle)"
```

### Task 10: Vérification manuelle et réglage de l'air

**Files:**
- Modify (si le réglage l'exige) : `components/salle/reserve/reserve-air.ts`

- [ ] **Step 1: Build et seed.** `npm run build` (webpack) puis `npm run start`. Compte e2e avec le seed d'audit (`scripts/dev-mock/seed-audit-cards.mjs`, nettoyage par `cleanup-audit-cards.mjs`), assez garni pour trois catégories.
- [ ] **Step 2: Captures** (hors dépôt, dans le scratchpad) : jour et nuit à 375 et 1280 ; 768, 1024 et 1920 en jour ; états nominal, filtre appliqué (mobile), Exposition pleine, vide, chargement (réseau bridé), erreur. À contrôler :
  - aucune zone d'air sur un recto, un onglet ou le surtitre ; téléphone de jour sans aucune zone ;
  - soleil du tilleul de bureau entouré de son carreau visible ; lampe de nuit sans ovale à bord net ;
  - vitrine lisible : le papier cristal ne masque pas la carte, attaques lisibles à 220 px ;
  - une seule rangée de filtres avant la première carte à 375 px.
  Ajuster `RESERVE_AIR` (rem) jusqu'à ce que tout passe, et refaire passer `reserve-air.test.ts`.
- [ ] **Step 3: Idle.** `node scripts/salles/measure-idle.mjs` sur `/reserve` (syntaxe dans `scripts/salles/README.md`) : bureau jour, bureau nuit, téléphone nuit, CPU 4×. Attendu :
  - images/s égales à celles du témoin figé de la même passe (60 sur téléphone de nuit et bureau de jour) ;
  - couches animées ≤ 3 sur téléphone, ≤ 6 sur bureau ;
  - écart d'images relevé et consigné (bureau de jour de la boucle 11 : 0,84 / 0,53, ne pas régresser) ; charge machine notée.
  Budget dépassé : retirer une couche, jamais en ajouter.
- [ ] **Step 4: Run** `npx vitest run`, `npx tsc --noEmit`, `npm run lint`. Expected: tout vert. Consigner mesures et captures citées dans la description de PR (sans pousser).
- [ ] **Step 5: Commit** (seulement si `reserve-air.ts` a changé)
```bash
git commit -am "fix: réglage de l'air de la Réserve sur captures"
```

---

## Self-Review

- **Couverture de la spec §7 :** fichiers listés (File Structure) ; contrats e2e et unitaires préservés ou adaptés (tâches 7 et 8, avec ce qui change et pourquoi) ; mock du prototype abandonné (données de démo, `common.js`, barre « régie », halo `.room-light`, toast de tri) ; états nominal, vide, Exposition pleine, filtres mobile, chargement, erreur (tâches 4, 6, 7) ; zone d'air (tâche 6) ; vérification manuelle (tâche 10) ; `CLAUDE.md` (tâche 9).
- **Défauts du verdict évités :** pas de pixels absolus (test de la tâche 6) ; un relais d'opacité entre deux soleils au lieu de deux `leaves.webp` superposées ; aucune classe globale `.cats` `.chip` `.actions` `.tabs` (CSS Modules) ; aucun `!important` (garde de la tâche 7).
- **Cohérence des types :** `ReserveCard` vient de `@/types` (0c) ; `ReserveFolder`, `CategoryTab`, `StageRow`, `ReserveSortKey`, `FILTER_ALL` et `FILTER_NONE` définis en tâche 1 et consommés tels quels ; `onOpen(id: string)` identique dans `Sleeve` et `Folder` ; `ReserveClient` garde les props de la page.
- **Contrats e2e :** E-08 conservé tel quel ; responsive 375 px adapté (rangées par chemise) ; 1920 px inchangé ; case « Grouper par catégorie » supprimée avec son assertion de `touch-targets`.
- **Décisions du propriétaire (2026-10-21), tranchées :**
  1. La Réserve est toujours rangée par catégorie : la case « Grouper par catégorie » et le tri par catégorie disparaissent.
  2. Chemises triées de la plus garnie à la moins garnie (prototype), au lieu de l'ordre alphabétique d'avant.
  3. Le tri propose Récent, Ancien, Rareté (pas le « Plus avancé d'abord » du prototype, absent du produit).
  4. Données de la page, `ReserveCard`, `expositionFull` et ouverture de l'inspecteur appartiennent à 0c ; bouton d'ouverture `Consulter {name_base}` ; texte d'Exposition pleine dans la fiche = celui de 0c.
- **Choix du plan :**
  5. L'ouverture passe par un bouton étiré et non par le `onClick` de `CardBase`, ce qui garde E-08 intact.
  6. Le nom du projet n'est affiché que si `origin_title` existe et diffère du nom (sinon `getByText(nom)` serait double en e2e).
  7. `ReserveClient.tsx` ne change pas de dossier.
