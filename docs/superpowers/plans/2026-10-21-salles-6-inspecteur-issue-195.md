# Salles, PR 6 : l'Inspecteur en fiche de conservation (#195) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** rhabiller `CardInspector` en « fiche de conservation » du Cabinet des feuilles (en-tête lapidaire, carte agrandie, stades qui disent ce qui change, une action principale par état, quêtes ouvertes d'abord, journal et visionneuse au voile opaque, plein écran à hauteur d'écran), sans changer sa structure ni aucune règle métier.

**Architecture:** l'orchestration (états, Server Actions, optimisme, célébrations, focus du découpage) reste dans `CardInspector.tsx` ; le rendu est découpé en sous-composants présentationnels sous `components/card/inspector/` (tâche 2, refactor pur, tests verts). Les textes et règles d'affichage nouveaux (note de stade, case verrouillée, partition des quêtes, ligne d'achèvement) vivent dans un module pur `lib/inspector-sheet.ts`, testé sans navigateur. La mise en page est une grille CSS Module (zones nommées, bureau et téléphone), le reste en Tailwind sur jetons ; la lumière passe par `<Air>` de la PR 0b, derrière la carte, jamais dans l'en-tête.

**Tech Stack:** Next.js 16 App Router, React 19 (`useOptimistic`, `useTransition`), TypeScript strict, Tailwind CSS v4 (jetons `@theme static`), CSS Modules, Vitest 4 + Testing Library (jsdom), Playwright.

**Spec:** `docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md` (§3 anti-buts, §4 contraintes, §6 contrat 0a/0b, §7, ligne « 6 Inspecteur » du §5). Issue #195 (`gh issue view 195 --comments` : les trois commentaires du propriétaire font foi). Prototype non suivi par git, à lire par chemin absolu, jamais à copier : `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/concours-salles-2/d/boucle-11/inspecteur.html` (+ `salles.css`, `NOTES.md`), boucle 12 pour le soleil du tilleul (`…/d/boucle-12/salles.css:430-441`), verdict `…/concours-salles-2/jury/boucle-11/verdict-d.md` (défauts 4 et 8). Plans amont dont ce plan consomme les noms : `docs/superpowers/plans/2026-10-21-salles-0c-inspecteur-lecture-seule.md` (prop `expositionFull`, `lib/inspector-rules.ts`, menu `Actions de la carte`, bloc « Exposer »), `…-salles-0b-cadre.md` (`Air`, `lib/salle-air.ts`, `Button locked`), `…-salles-3-pantheon-issue-193.md` (`lib/pantheon-plaque.ts`, `Cachet`).

## Global Constraints

- Exécution : sous-agent Opus en worktree isolé, branche `feat/salles-6-inspecteur` créée depuis `main` à jour **après la fusion de 0a, 0b, 0c, 2 et 3** (donc aussi de 1, 4 et 5 : ordre de fusion de la spec §5 : 0a, 0b, 0c, puis 1/4/5, puis 2 et 3, puis 6 ; cette PR est la dernière). Jamais de commit sur `main`, **pas de push**, aucune écriture en base, aucun appel LLM ou image payant.
- Langue : prose et textes affichés en français ; code, noms, commits en anglais (`type: description`, ex. `feat: inspector conservation sheet header (#195)`), chaque commit terminé par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- TDD : test rouge, code, test vert, commit. Tests de clic avec minuteurs simulés : `fireEvent`, jamais `userEvent` (il se bloque avec `vi.useFakeTimers` dans ce projet).
- Aucune règle métier ne change : RG-03 (DECK gelée), RG-04 (Base 0 à 3 quêtes cochées, Nv. 1 dès 4, Nv. 2 dès 10, `STAGE_UNLOCK_THRESHOLDS`), RG-05 (PV et attaques fixes), RG-06, RG-07 (case de quête dérivée de ses sous-étapes), RG-19 à RG-26. Pas de 4e stade.
- Tout est jeton : ni hex, ni `oklch()`, ni `bg-white`/`text-white`, ni `dark:`, ni lecture de `data-theme`/`prefers-color-scheme` dans un composant. Matières : `--color-mat-*` (classes `bg-mat-*`, `border-mat-rule`, `border-mat-rule-strong`…) livrées par 0a ; voiles : `scrim`/`on-scrim` (jamais surchargés en nuit).
- Tout modal par `Dialog`, tout bouton par `Button` (variantes de #187 et état indisponible dessiné de 0b), tout champ par `Field` ; cibles ≥ 44 × 44 px partout ; `Button` est `type="button"` par défaut.
- Échap : tout écouteur imbriqué qui consomme la touche appelle `event.preventDefault()` ; `PhotoViewer` garde son écouteur en capture et son verrou `lockScroll`/`unlockScroll`.
- Invariants de l'inspecteur à ne pas casser : `celebrationClass` sur `.flipScene`, jamais sur `.flipCard` ; `aria-pressed` du bouton « Retourner la carte » ; cases en `aria-disabled` (jamais `disabled`) pendant un envoi ; `viewStage` resynchronisé pendant le rendu (pattern `trackedStage`) ; `CardJournal` monté à la première ouverture puis masqué par `hidden` ; `<li id="inspector-quest-{id}" tabIndex={-1}>` ; DOM du dialogue dans un portal (`document.body`, `within(dialog)`).
- Recto de carte : toujours le vrai `CardBase` (`holo="demo-repeat"`, `holoPaused={flipped || fullscreen}`) ; verso : `CardBack`. Aucune couche animée sur la carte ni sur du texte ; au plus 3 couches animées sur téléphone, 6 sur bureau ; on n'anime que `opacity`, `translate`, `rotate`, `scale` ; aucun `filter`/`backdrop-filter`/`mix-blend-mode` sur une couche animée.
- Ne PAS porter du prototype : `.behind` (cartes fantômes et mur derrière le tiroir), l'état `plein-ecran-hauteur`, le numéro d'inventaire « n° 2026-014 », les données de démo (Coupefer, Ronceval, photos générées), la barre « régie », le sélecteur d'état, `idle.html`, `tools/`, les positions d'air en pixels absolus.
- Textes exacts fixés par ce plan (copie verbatim, aucun synonyme) :
  - invariant de stade : `Les PV (${hp}) et les attaques ne changent à aucun stade.`
  - Réserve : `Gelées tant que la carte est en Réserve.` ; Panthéon : `Projet achevé : toutes les quêtes sont cochées, en lecture seule.`
  - action principale HAND : `Cocher la prochaine quête` ; Réserve : textes et noms de `INSPECTOR_MESSAGES` (0c), jamais réécrits ici.
  - sur-titre de l'en-tête : `Fiche de conservation`.
- Commandes : `npx vitest run <fichier>` ; avant chaque commit de tâche `npx tsc --noEmit` et `npm run lint` ; e2e en CI (la tâche 10 ajoute un spec, à lancer localement seulement si les variables `E2E_*` sont présentes dans l'environnement du worktree, sinon le signaler).
- Mettre à jour `CLAUDE.md` et `components/card/CLAUDE.md` dans le dernier commit (tâche 10), `DESIGN.md` si une règle de §2/§5 change.

## Review Focus

1. **Une quête cochée change de liste et perd le focus.** Avec « ouvertes d'abord, terminées repliées », cocher une quête la ferait sauter dans le repli : React démonte la case focalisée, le focus tombe sur `<body>`. Attendu : la partition est figée à l'ouverture (une quête cochée pendant la visite reste à sa place, cochée et barrée) ; test dans la tâche 7.
2. **Nom de carte très long dans l'en-tête lapidaire (téléphone 390 px).** Un nom de 40 caractères en Cinzel à 1,5 rem pousserait « ⋯ » et « × » hors de l'écran. Attendu : le titre passe à la ligne (`overflow-wrap: anywhere`), les deux boutons restent à droite à 44 × 44 px ; test e2e dans la tâche 10, test unitaire de structure dans la tâche 4.
3. **Stade atteint mais jamais généré (ancienne carte, RG-20).** `name_nv1` vaut `null` alors que 4 quêtes sont cochées : la note ne doit ni inventer un nom ni afficher « Nouveau nom (null) ». Attendu : `Pas encore généré : « Générer le stade (Nv. 1) » le crée.` ; test dans la tâche 3.
4. **Carte ancienne sans `archived_at`, `created_at` ou `origin_title`.** Attendu : ni « Le , en NaN jours » ni ligne vide sous le titre ; la ligne d'achèvement et la ligne du projet sont omises ; tests dans les tâches 3 et 4.
5. **Double tap ou refus serveur sur « Cocher la prochaine quête ».** Attendu : un seul appel pendant l'envoi (`aria-disabled` + garde, le bouton garde le focus) ; en cas de refus, l'alerte existante (`toggleError`, `role="alert"`) s'affiche et le bouton revient sur la même quête ; tests dans la tâche 6.

---

## Contrats à préserver (référence pour toutes les tâches)

**E2E.**
- `e2e/quest-edit.spec.ts` : boutons `Modifier les quêtes`, `+ Ajouter une quête`, `Ajouter une sous-étape à la quête 1`, `Supprimer la quête « Étape 2 »`, `Supprimer la sous-étape « … »`, `Terminé` (exact) ; champs `Nouvelle quête`, `Titre de la quête N`, `Nouvelle sous-étape`, `Sous-étape 1 de la quête 1` (exact) ; texte `Une carte garde au moins une quête` ; après rechargement, cases `Étape renommée` / `Étape 3` (exact) visibles. `QuestEditor` n'est pas restylé au-delà de son conteneur.
- `e2e/journal.spec.ts` : `getByRole('heading', { name: 'Carte journal' }).click()` vise le `h2` de la carte **dans la grille, avant ouverture** (le nom reste un heading cliquable en grille ; l'en-tête de la fiche est un `h1` qui n'existe qu'après ouverture) ; onglet `Journal (0)` ; `getByLabel('Ajouter des photos')` (input fichier) ; `Ouvrir la photo 1` ; dialogue `Photo 1 sur 1` ; `Légende`, `Enregistrer`, `Supprimer la photo` ; ligne 87 (Supprimer au Panthéon) telle que 0c l'a laissée.
- `e2e/card-fullscreen.spec.ts` : **un seul** bouton `/^Agrandir/` dans la page ; dialogues `/Vue plein écran/` et `/Inspecteur/` ; `article` du plein écran en `holoInteractive`, celui de l'inspecteur non ; `Fermer la vue plein écran` ; `Retourner la carte` (`aria-pressed="false"` à l'ouverture du plein écran) ; en mouvement réduit `--lit-turn` = `-30deg` et `--lr-e` = `0` sur l'`article` du plein écran.
- `e2e/touch-targets.spec.ts` : `Fermer l'inspecteur` ≥ 44 × 44 ; onglets de la tablist `Stade affiché` ≥ 44 × 44 (Panthéon, 390 × 844) ; libellé (`<label>` ancêtre) de la case `Sous-étape 1` ≥ 44 de haut.
- `e2e/card-rarity-visuals.spec.ts` : dans l'inspecteur, exactement 1 `lrStatueShade` et 1 `lrStatueLit` (une seule LR vivante dans la fiche : la carte agrandie).
- `e2e/core-loop.spec.ts`, `e2e/quest-steps.spec.ts` : cases `Unique étape`, `Étape composée` (désactivée, non cochée puis cochée), `Sous-étape 1`, `Sous-étape 2`. `e2e/card-lifecycle.spec.ts` E-09c : `alertdialog`, `Supprimer définitivement` (selon 0c). `e2e/pantheon-stages.spec.ts` : onglets `Base`, `Nv. 1`, `Nv. 2` dans la fiche.

**Unitaires.** `CardInspector.test.tsx` (mocks : `@/lib/journal-actions`, `@/lib/photo-compress`, `@/lib/supabase/client`, `@/lib/actions`, `@/lib/dodojo-send-actions`, `@/lib/quest-edit-actions` avec `splitQuest`, `@/lib/quest-split-client`, `useDodojoSend`), `CardFullscreen.test.tsx`, `CardBack.test.tsx` (lit `CardBack.module.css` : ne pas y toucher), `CardJournal.test.tsx` (classes `has-[:focus-visible]:ring-2 ring-primary ring-offset-2` sur le libellé d'ajout), `PhotoViewer.test.tsx`, `QuestEditor.test.tsx`, `QuestActionsMenu.test.tsx`, `DodojoSendMenu.test.tsx`, `QuestSplitPanel.test.tsx`, `a11y.test.tsx`, `ExpositionClient*.test.tsx`, `PantheonClient.test.tsx`, `ReserveClient.test.tsx`. Noms stables : tablists `Stade affiché` et `Contenu de la carte` ; onglets `Quêtes` et `Journal (n)` (textContent exact) ; régions `Quêtes` et `Matériaux` ; `Fermer l'inspecteur` (focus initial) ; `Retourner la carte` avec texte visible `Retourner` (test #91) ; `Remiser la carte` et la phrase `Aucune activité depuis {n} jours. La remiser libère une place dans l’Exposition.` ; `Générer l'illustration (X)`, `Générer le stade (X)`, `Régénérer toute la carte`. `getByRole('dialog')` sans nom est ambigu dès que l'inspecteur est ouvert : toujours nommer.

**Tests adaptés volontairement (et seulement eux).** `CardInspector.test.tsx` ligne 167 (`heading 'Base'` → `level: 2` pour le nom du recto, plus un test `level: 1` pour l'en-tête), lignes 441, 445, 473, 476 (même ajout `level: 2`), ligne 446 (`'5/5 quêtes · 100%'` → texte de la progression nouvelle, voir tâche 5). Tout autre test qui rougit signale une régression, pas un test à réécrire.

---

### Task 1: Prérequis et relevé des interfaces livrées par 0a, 0b, 0c, 2 et 3

**Files:**
- Aucun fichier modifié (relevé seulement).

**Interfaces:**
- Consumes: `main` après fusion de 0a, 0b, 0c, 2 et 3.
- Produces: confirmation que `main` expose les noms ci-dessous (ceux des plans amont) ; tout écart est recopié en tête du message du commit de la tâche 2 et c'est le nom de `main` qui fait foi. Un nom absent se demande au propriétaire, il ne s'invente pas.
  - 0c : `CardInspectorProps.expositionFull?: boolean` ; `inspectorRules(status)` → `{ canExpose, canDelete }` et `INSPECTOR_MESSAGES` (`menuLabel`, `deleteItem`, `expose`, `exposeFull`, `exposePending`, `seeExposition`, `fullReason`, `frozenNote(done, total)`, `exposeLabel(name)`, `exposeFullLabel(name)`) dans `lib/inspector-rules.ts` ; menu d'en-tête `QuestActionsMenu ariaLabel="Actions de la carte"` (DECK et ARCHIVED seulement, rien en HAND) ; interface de `QuestActionsMenu` livrée par 0c, seul auteur du composant (`ariaLabel?`, `triggerClassName?` pour un déclencheur lisible sur l'en-tête de la fiche ; entrées `tone?`, `ariaLabel?`) : cette PR ne modifie pas `QuestActionsMenu.tsx` ; « Supprimer… » n'existe que dans ce menu (le Panthéon de la PR 3 n'a pas de menu de plaque) ; `canEdit` seule condition des coches (DECK gelée), `readOnly` ne pilote plus que `visibleStages` (DECK : onglets atteignables visibles et désactivés) ; `handleExpose`, `exposeError`, `pickCard`.
  - 0b : `Air`, `AirZone`, `AirLayer` (`components/salle/Air.tsx`, logique `lib/salle-air.ts` : `isZoneVisible`, `countVisibleZones(zones, viewport, theme)`, `airBudgetWarnings`) ; `sun`/`leaves` de jour, `lamp`/`motes` de nuit (variables `--air-day`/`--air-night`) ; `Air` rend `div[data-testid="salle-air"]` et une `span[data-air]` par zone ; `Button` gagne `locked?: boolean` (cadenas) et dessine `aria-disabled="true"` comme indisponible ; `RoomShell` rend `<Air>` dans `main`.
  - 0a : jetons `--color-mat-rule`, `--color-mat-rule-strong`, `--color-mat-shadow`, `--color-mat-shadow-deep`, `--color-mat-stamp`.
  - 3 : `formatAchievedDate(archivedAt)`, `projectDurationDays(createdAt, archivedAt)`, `formatDuration(days)` (`lib/pantheon-plaque.ts`) ; `Cachet({ year, ht? })` (`components/salle/pantheon/Cachet.tsx`, « ATRIUM · CATALOGUE », jamais « ACHEVÉ » : le sceau « Achevée » est déjà sur la carte) ; `achievedYear(archivedAt)`.

- [ ] **Step 1: Vérifier les fusions**

Run: `git log --oneline main | grep -E "salles-(0a|0b|0c|2|3)|#19[123]"`
Expected: un commit de fusion pour chacune des cinq PR. Sinon : s'arrêter et le signaler (ne rien commencer).

- [ ] **Step 2: Vérifier les noms**

Run: `git grep -nE "expositionFull|INSPECTOR_MESSAGES|export function (Air|Cachet|formatAchievedDate|projectDurationDays|formatDuration|countVisibleZones)|locked\?: boolean" -- components lib`
Expected: chaque nom de la liste ci-dessus trouvé une fois au moins. Relever aussi un éventuel composant de fiche « Assoupie · N j » exporté par la PR 1 (à réutiliser plutôt qu'à dupliquer).

---

### Task 2: Découper `CardInspector` en sous-composants, sans changement de comportement

**Files:**
- Create: `components/card/inspector/InspectorCard.tsx`, `components/card/inspector/StageTabs.tsx`, `components/card/inspector/QuestList.tsx`, `components/card/inspector/MaterialList.tsx`
- Modify: `components/card/CardInspector.tsx` (orchestration seule ; le JSX déplacé est copié tel quel)
- Test: `components/card/CardInspector.test.tsx`, `components/card/a11y.test.tsx` (inchangés, doivent rester verts)

**Interfaces:**
- Consumes: table de la tâche 1.
- Produces (présentationnels, aucun appel serveur) :
  - `InspectorCard({ card, questsCompleted, questsTotal, viewStage, flipped, holoPaused, celebration, onFlip, onExpand }: { card: Card; questsCompleted: number; questsTotal: number; viewStage: CardStage; flipped: boolean; holoPaused: boolean; celebration: CelebrationKind | null; onFlip: () => void; onExpand: () => void })` : scène de retournement (`.flipScene` porte `celebrationClass`), recto `CardBase`, verso `CardBack`, bouton « Retourner la carte ».
  - `StageTabs({ stages, viewStage, questsCompleted, onSelect }: { stages: CardStage[]; viewStage: CardStage; questsCompleted: number; onSelect: (s: CardStage) => void })` : la tablist `Stade affiché` (rien si `stages.length <= 1`).
  - `QuestList(props: QuestListProps)` avec `interface QuestListProps { cardId: string; cardStatus: CardStatus; quests: Quest[]; canEdit: boolean; checksDisabled: boolean; pending: boolean; dodojoMenu: { status: DodojoStatus; url: string } | null; splittingQuestId: string | null; onToggleQuest: (questId: string, current: boolean) => void; onToggleStep: (stepId: string, questId: string, current: boolean) => void; onStartSplit: (questId: string) => void; onCloseSplit: () => void; onSplitSaved: () => void }` (`checksDisabled` = `celebration === 'complete' || !canEdit`, la condition posée par 0c) : la liste `role="list"` actuelle, lignes, sous-étapes, menus ⋯, `QuestSplitPanel`.
  - `MaterialList({ materials }: { materials: Material[] })` : la section `aria-label="Matériaux"`.

- [ ] **Step 1: Lancer la suite de référence**

Run: `npx vitest run components/card`
Expected: PASS (noter le nombre de tests ; c'est la référence de la tâche).

- [ ] **Step 2: Extraire les quatre composants**

Déplacer le JSX existant dans les fichiers ci-dessus (styles importés depuis `../CardInspector.module.css`) ; `CardInspector` garde tous les états, refs, effets et gestionnaires et passe des props. Le badge Dodojo (`dodojoBadgeFor`, `badgeClass`) part dans `QuestList.tsx`.

- [ ] **Step 3: Vérifier l'absence de régression**

Run: `npx vitest run components/card && npx tsc --noEmit && npm run lint`
Expected: PASS, même nombre de tests qu'au step 1, aucun test modifié.

- [ ] **Step 4: Commit**

```bash
git add components/card/inspector components/card/CardInspector.tsx
git commit -m "refactor: split CardInspector into presentational parts (#195)"
```
Le corps du message contient la table de la tâche 1.

---

### Task 3: Module pur `lib/inspector-sheet.ts` (textes et règles de la fiche)

**Files:**
- Create: `lib/inspector-sheet.ts`, `lib/inspector-sheet.test.ts`
- Modify: `lib/journal.ts` (exporter `formatDay(iso: string): string`, que `formatAddedOn` réutilise : `Ajoutée le ${formatDay(iso)}`), `lib/journal.test.ts`

**Interfaces:**
- Consumes: `STAGE_UNLOCK_THRESHOLDS`, `getStage`, `isStageUnlocked`, `isStageReachable` (`lib/card-evolution.ts`) ; `formatAchievedDate`, `projectDurationDays`, `formatDuration` (`lib/pantheon-plaque.ts`, PR 3) ; le module redéclare `const LABEL: Record<CardStage, string> = { base: 'Base', nv1: 'Nv. 1', nv2: 'Nv. 2' }` pour rester sans React (un test vérifie l'égalité avec `STAGE_LABELS` de `CardBase`).
- Produces:
  - `type StageState = 'reached' | 'current' | 'upcoming'`
  - `interface StageNoteContext { card: Pick<Card, 'name_base' | 'name_nv1' | 'name_nv2' | 'status' | 'hp'>; questsCompleted: number; questsTotal: number; canEdit: boolean }`
  - `stageState(stage: CardStage, questsCompleted: number, questsTotal: number): StageState`
  - `stageNote(stage: CardStage, ctx: StageNoteContext): { when: string; change: string }`
  - `unreachableNote(ctx: StageNoteContext): { text: string; hint: string | null } | null` (premier stade inatteignable, nv1 avant nv2)
  - `invariantNote(hp: number): string`
  - `lockedQuestHint(steps: ReadonlyArray<{ is_completed: boolean }>): string`
  - `partitionQuests(quests: Quest[], doneAtOpen: ReadonlySet<string>): { open: Quest[]; done: Quest[] }`
  - `doneSummary(n: number): string`
  - `progressLabel(done: number, total: number): string`
  - `achievementLine(card: Pick<Card, 'created_at' | 'archived_at'>): string | null`
  - `FROZEN_MESSAGES: { deck: string; archived: string }`, `NEXT_QUEST_LABEL: string`, `READ_ONLY_NOTE: string`

- [ ] **Step 1: Écrire les tests**

```ts
const card = { name_base: 'Coupefer', name_nv1: 'Tranchefer', name_nv2: null, status: 'HAND', hp: 160 } as const;
const ctx = (done: number, total: number, over: Partial<StageNoteContext> = {}) =>
  ({ card, questsCompleted: done, questsTotal: total, canEdit: true, ...over });

it('stageNote base', () => expect(stageNote('base', ctx(0, 11))).toEqual({
  when: 'Forme de départ, de 0 à 3 quêtes.', change: 'Coupefer, sa première illustration et sa première légende.' }));
it('stageNote nv1 atteint, nom connu', () => expect(stageNote('nv1', ctx(7, 11))).toEqual({
  when: 'Atteint à 4 quêtes.', change: 'Nouveau nom (Tranchefer), nouvelle illustration, nouvelle légende.' }));
it('stageNote nv2 à venir ne dévoile pas le nom', () => expect(stageNote('nv2', ctx(7, 11))).toEqual({
  when: 'À 10 quêtes : encore 3.', change: 'Nouveau nom, nouvelle illustration, nouvelle légende.' }));
it('stageNote en Réserve', () => expect(stageNote('nv1', ctx(2, 12, { card: { ...card, status: 'DECK' }, canEdit: false })).when)
  .toBe('À 4 quêtes : encore 2, une fois exposée.'));
it('stade atteint jamais généré (RG-20)', () => expect(stageNote('nv1', ctx(4, 9, { card: { ...card, name_nv1: null } })).change)
  .toBe('Pas encore généré : « Générer le stade (Nv. 1) » le crée.'));
it('unreachableNote', () => {
  expect(unreachableNote(ctx(5, 9))).toEqual({ text: 'Pas de Nv. 2 : il faut 10 quêtes, ce projet en a 9.',
    hint: 'Ajouter 1 quête (Modifier) le rendrait atteignable.' });
  expect(unreachableNote(ctx(0, 3))).toEqual({ text: 'Pas de Nv. 1 : il faut 4 quêtes, ce projet en a 3.',
    hint: 'Ajouter 1 quête (Modifier) le rendrait atteignable.' });
  expect(unreachableNote(ctx(0, 3, { canEdit: false }))?.hint).toBeNull();
  expect(unreachableNote(ctx(3, 12))).toBeNull();
});
it('invariant', () => expect(invariantNote(160)).toBe('Les PV (160) et les attaques ne changent à aucun stade.'));
it('case verrouillée', () => {
  expect(lockedQuestHint([{ is_completed: true }, { is_completed: false }, { is_completed: false }]))
    .toBe('Case verrouillée : elle se coche toute seule quand ses 3 sous-étapes sont faites (1 sur 3).');
  expect(lockedQuestHint([{ is_completed: false }]))
    .toBe('Case verrouillée : elle se coche toute seule quand sa sous-étape est faite (0 sur 1).');
});
it('partition figée à l’ouverture', () => {
  const q = (id: string, o: number, done: boolean) => ({ id, sequence_order: o, is_completed: done }) as Quest;
  const r = partitionQuests([q('b', 2, true), q('a', 1, true), q('c', 3, false)], new Set(['a']));
  expect(r.open.map(x => x.id)).toEqual(['b', 'c']);   // b cochée pendant la visite : reste ouverte
  expect(r.done.map(x => x.id)).toEqual(['a']);
});
it('libellés', () => {
  expect(doneSummary(1)).toBe('1 quête terminée'); expect(doneSummary(4)).toBe('4 quêtes terminées');
  expect(progressLabel(5, 5)).toBe('5 / 5 quêtes cochées');
});
it('achèvement (date et durée de la PR 3, jamais recalculées ici)', () => {
  const a = '2026-09-14T09:00:00Z';
  expect(achievementLine({ created_at: '2026-08-03T09:00:00Z', archived_at: a })).toBe(`Le ${formatAchievedDate(a)}, en 42 jours.`);
  expect(achievementLine({ created_at: '2026-09-14T08:00:00Z', archived_at: a })).toBe(`Le ${formatAchievedDate(a)}, en moins d’un jour.`);
  expect(achievementLine({ created_at: undefined, archived_at: a })).toBe(`Le ${formatAchievedDate(a)}.`);
  expect(achievementLine({ created_at: '2026-08-03T09:00:00Z', archived_at: null })).toBeNull();
  expect(achievementLine({ created_at: 'n’importe quoi', archived_at: 'illisible' })).toBeNull();
});
it('messages', () => {
  expect(FROZEN_MESSAGES).toEqual({ deck: 'Gelées tant que la carte est en Réserve.',
    archived: 'Projet achevé : toutes les quêtes sont cochées, en lecture seule.' });
  expect(NEXT_QUEST_LABEL).toBe('Cocher la prochaine quête');
  expect(READ_ONLY_NOTE).toBe('Lecture seule : la fiche se consulte, rien ne se coche plus.');
});
```
Plus, dans `lib/journal.test.ts` : `formatDay('2026-10-01T10:00:00Z')` vaut `'1 octobre 2026'` et `formatAddedOn` reste inchangé.

- [ ] **Step 2: Vérifier l'échec**

Run: `npx vitest run lib/inspector-sheet.test.ts lib/journal.test.ts`
Expected: FAIL (module absent, `formatDay` absent).

- [ ] **Step 3: Implémenter**

Règles non déduites des tests : `stageState` = `'current'` si `getStage(done, total) === stage`, `'reached'` si `isStageUnlocked`, sinon `'upcoming'` ; le nom d'un stade débloqué se lit sur `name_nv1` / `name_nv2` sans repli (un `null` donne la phrase RG-20) ; `achievementLine` compose `formatAchievedDate(archived_at)` (`null` → `null`) et `formatDuration(projectDurationDays(created_at, archived_at))` (`null` → date seule) ; aucune arithmétique de date dans ce module.

- [ ] **Step 4: Vérifier le succès**

Run: `npx vitest run lib/inspector-sheet.test.ts lib/journal.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/inspector-sheet.ts lib/inspector-sheet.test.ts lib/journal.ts lib/journal.test.ts
git commit -m "feat: inspector sheet copy and quest partition (#195)"
```

---

### Task 4: Le tiroir, l'en-tête lapidaire et la carte agrandie

**Files:**
- Create: `components/card/inspector/InspectorHeader.tsx`
- Modify: `components/card/CardInspector.tsx`, `components/card/CardInspector.module.css` (grille de la fiche), `components/card/inspector/InspectorCard.tsx`, `components/card/CardBase.tsx` (exporter `getStageContent`, inchangée)
- Test: `components/card/CardInspector.test.tsx`

**Interfaces:**
- Consumes: `getStageContent(card, stage)` ; le menu ⋯ de carte de 0c (relevé tâche 1).
- Produces: `InspectorHeader({ name, project, menu, closeRef, onClose }: { name: string; project: string | null; menu: ReactNode; closeRef: RefObject<HTMLButtonElement | null>; onClose: () => void })` ; classes de grille `.sheet`, `.sheetCard`, `.sheetTools`, `.sheetSide`, `.sheetNote`, `.sheetAct`, `.sheetTabs`, `.sheetPanel` (zones nommées `card`, `tools`, `side`, `note`, `act`, `tabs`, `panel`) consommées par les tâches 5 à 7.

Décisions de mise en page (prototype `inspecteur.html:97-273`) :
- `Dialog` inchangé (`layer="modal"`, `label={`Inspecteur : ${card.name_base}`}`, `initialFocusRef={closeButtonRef}`) ; panneau : téléphone `fixed inset-0`, `md:` `inset-y-0 right-0 left-auto w-[740px] max-w-full border-l border-mat-rule-strong` et ombre portée `--color-mat-shadow-deep` ; fond `bg-void`. Voile : `bg-scrim/40`, **sans `backdrop-blur`** (un flou sur une salle animée se recalcule à chaque image).
- En-tête (`<header>`, filet bas `border-mat-rule-strong`, fond opaque) : sur-titre `Fiche de conservation` (italique, `text-muted`), `h1` = nom du **vrai** stade (`getStageContent(card, stage).name`) en `font-display` 600, `text-2xl md:text-4xl`, interlettrage `0.08em`, `[overflow-wrap:anywhere]` ; ligne du projet = `card.origin_title` (omise si absente) ; à droite le menu ⋯ de 0c (déclencheur stylé, si besoin, par sa prop `triggerClassName`, jamais en modifiant le composant) puis « Fermer l'inspecteur » (`Button variant="quiet"`, 44 × 44, icône ×). Plus de libellé « Inspecteur ».
- Carte : 206 px sur téléphone, 272 px dès `md` (colonne `card`) ; ombre de feuille posée (`--color-mat-shadow`, `--color-mat-shadow-deep`). La carte n'est plus un `<button>` : un `div` avec `onClick={onExpand}` et `cursor-zoom-in` (commodité au pointeur) ; l'accès clavier et lecteur d'écran passe par la colonne `tools`.
- Outils (colonne `tools`) : `Retourner` (`aria-label="Retourner la carte"`, `aria-pressed`, texte visible **toujours** `Retourner`, icône de retournement) et `Agrandir` (`aria-label={`Agrandir ${card.name_base}`}`, texte visible `Agrandir`, icône d'agrandissement), `Button variant="quiet"` alignés à gauche ; sur téléphone sous les onglets de stade dans la colonne de droite, sur bureau sous la carte.
- Grille : téléphone `grid-template-columns: 206px minmax(0, 1fr)`, zones `'card side' 'card tools' 'note note' 'tabs tabs' 'panel panel' 'act act'` ; bureau `272px minmax(0, 1fr)`, zones `'card side' 'card note' 'card act' 'tools act' 'tabs tabs' 'panel panel'`. Ordre du DOM : carte, outils, colonne de droite, note, action, onglets, panneaux (l'action principale reste tôt dans l'ordre du focus).

- [ ] **Step 1: Écrire les tests**

```ts
it('en-tête : nom du vrai stade en h1, sur-titre, projet', () => {
  renderWithToast(<CardInspector card={{ ...CARD, origin_title: 'Restaurer une tondeuse' }} quests={[]} materials={[]} onClose={vi.fn()} />);
  const dialog = screen.getByRole('dialog', { name: /Inspecteur/ });
  expect(within(dialog).getByRole('heading', { level: 1, name: 'Base' })).toBeInTheDocument();
  expect(within(dialog).getByText('Fiche de conservation')).toBeInTheDocument();
  expect(within(dialog).getByText('Restaurer une tondeuse')).toBeInTheDocument();
  expect(within(dialog).queryByText('Inspecteur')).toBeNull();
});
it('sans origin_title : aucune ligne de projet vide', () => {
  renderWithToast(<CardInspector card={{ ...CARD, origin_title: null }} quests={[]} materials={[]} onClose={vi.fn()} />);
  const header = screen.getByRole('heading', { level: 1 }).closest('header')!;
  expect(header.querySelectorAll('p')).toHaveLength(0);
});
it('un seul déclencheur Agrandir, et le clic sur la carte ouvre aussi le plein écran', async () => {
  renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
  expect(screen.getAllByRole('button', { name: /^Agrandir/ })).toHaveLength(1);
  fireEvent.click(within(screen.getByRole('dialog', { name: /Inspecteur/ })).getAllByRole('article', { hidden: true })[0]);
  expect(screen.getByRole('dialog', { name: /Vue plein écran/ })).toBeInTheDocument();
});
it('voile sans flou', () => {
  renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
  expect(document.body.querySelector('[data-dialog-backdrop]')!.className).not.toMatch(/backdrop-blur/);
});
```
Adapter les lignes 167, 441, 445, 473 et 476 : `getByRole('heading', { level: 2, name })` (nom du recto). Ajouter à « holo de l’aperçu » : la carte reste rendue avec `holo="demo-repeat"` (assertion existante inchangée).

- [ ] **Step 2: Vérifier l'échec**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: FAIL sur les quatre nouveaux tests (h1 absent, deux `Agrandir`… ou un seul sans clic sur la carte, flou présent).

- [ ] **Step 3: Implémenter** `InspectorHeader`, la grille `.sheet` du CSS Module (`CardInspector.module.css` garde `.flipScene/.flipCard/.face/.back` tels quels : `backface-visibility`, `perspective`, `transform-style` ne bougent pas), le panneau du `Dialog` et `InspectorCard` (carte en `div` cliquable, outils `Retourner` / `Agrandir`).

- [ ] **Step 4: Vérifier le succès**

Run: `npx vitest run components/card && npx tsc --noEmit && npm run lint`
Expected: PASS (seuls les tests listés dans « Tests adaptés volontairement » ont changé).

- [ ] **Step 5: Commit**

```bash
git add components/card
git commit -m "feat: inspector sheet header and larger card (#195)"
```

---

### Task 5: Progression, onglets de stade discrets et note « ce qui change »

**Files:**
- Create: `components/card/inspector/StageNote.tsx`
- Modify: `components/card/inspector/StageTabs.tsx`, `components/card/CardInspector.tsx`
- Test: `components/card/CardInspector.test.tsx`

**Interfaces:**
- Consumes: `stageNote`, `stageState`, `unreachableNote`, `invariantNote`, `progressLabel` (tâche 3) ; zones `side` et `note` (tâche 4).
- Produces: `StageNote({ stage, ctx, panelOf }: { stage: CardStage; ctx: StageNoteContext; panelOf: boolean })` : `panelOf` vrai → `role="tabpanel"` lié à l'onglet du stade affiché (`aria-labelledby`), sinon simple bloc (cas sans tablist, 3 quêtes ou moins).

Décisions :
- Progression (haut de la colonne `side`) : `<p id="inspector-progress">` = `progressLabel(done, total)` (nombre en `font-display`), suivie d'une rangée de traits `aria-hidden` (un par quête, allumés à la couleur de type `--card-type-color`, éteints `--color-mat-rule-strong`). Le pourcentage disparaît.
- Onglets : `role="tab"`, nom accessible **exact** `Base` / `Nv. 1` / `Nv. 2` (l'état s'écrit dans un `<small aria-hidden="true">` : `atteint`, `actuel`, `à venir` ; visible sur téléphone seulement), plus de bouton plein violet : fond `surface`, texte `muted`, sélection = texte `ink` + barre `primary` (`inset 3px 0` sur téléphone, onglets en colonne ; `inset 0 -2px` sur bureau, onglets en ligne) ; verrouillé = cadenas + `disabled` (comportement inchangé). La liste reste filtrée par `isStageReachable` (décision #89 : un stade inatteignable n'a **pas** d'onglet) ; son explication vit dans la note.
- Note (zone `note`, fond `surface`, filet `mat-rule-strong`) : `when` en gras, `change`, puis la ligne `unreachableNote` (cadenas, et l'indice si présent), puis `invariantNote(card.hp)` en italique `muted` séparée par un filet. Rendue **toujours**, même sans tablist.
- Entretien (sous la note, `Button variant="quiet"`, jamais primaire) : les boutons existants `Générer l'illustration (X)`, `Générer le stade (X)`, `Régénérer toute la carte`, leurs alertes, et `toggleError` ; logique et libellés inchangés.

- [ ] **Step 1: Écrire les tests**

```ts
it('progression sans pourcentage', () => {
  /* 5 quêtes ARCHIVED cochées */
  expect(document.getElementById('inspector-progress')).toHaveTextContent('5 / 5 quêtes cochées');
});
it('note du stade affiché + invariant PV/attaques, en panneau de la tablist', () => {
  /* HAND, 11 quêtes dont 7 cochées, name_nv1 'Tranchefer', hp 160 */
  const panel = screen.getByRole('tabpanel', { name: 'Nv. 1' });
  expect(panel).toHaveTextContent('Atteint à 4 quêtes.');
  expect(panel).toHaveTextContent('Nouveau nom (Tranchefer), nouvelle illustration, nouvelle légende.');
  expect(panel).toHaveTextContent('Les PV (160) et les attaques ne changent à aucun stade.');
  fireEvent.click(screen.getByRole('tab', { name: 'Base' }));
  expect(screen.getByRole('tabpanel', { name: 'Base' })).toHaveTextContent('Forme de départ, de 0 à 3 quêtes.');
});
it('stade inatteignable expliqué sans onglet (9 quêtes)', () => {
  expect(screen.queryByRole('tab', { name: 'Nv. 2' })).toBeNull();
  expect(screen.getByText('Pas de Nv. 2 : il faut 10 quêtes, ce projet en a 9.')).toBeInTheDocument();
  expect(screen.getByText('Ajouter 1 quête (Modifier) le rendrait atteignable.')).toBeInTheDocument();
});
it('3 quêtes : pas de tablist mais la note est là', () => {
  expect(screen.queryByRole('tablist', { name: 'Stade affiché' })).toBeNull();
  expect(screen.getByText('Pas de Nv. 1 : il faut 4 quêtes, ce projet en a 3.')).toBeInTheDocument();
});
it('onglets discrets : jamais bg-primary', () => {
  for (const tab of screen.getAllByRole('tab')) expect(tab.className).not.toMatch(/\bbg-primary\b/);
});
```
Remplacer l'assertion de la ligne 446 par `expect(document.getElementById('inspector-progress')).toHaveTextContent('5 / 5 quêtes cochées')`. Les tests « stage switcher » (#84, #89) et `e2e/pantheon-stages.spec.ts` restent inchangés.

- [ ] **Step 2: Vérifier l'échec**

Run: `npx vitest run components/card/CardInspector.test.tsx -t "progression|note|inatteignable|discrets|3 quêtes"`
Expected: FAIL.

- [ ] **Step 3: Implémenter** `StageNote`, le restyle de `StageTabs` (ids d'onglet `inspector-stage-{s}`, `aria-controls` vers le panneau), la progression et le bloc d'entretien.

- [ ] **Step 4: Vérifier le succès**

Run: `npx vitest run components/card && npx tsc --noEmit && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/card
git commit -m "feat: inspector stage tabs say what changes (#195)"
```

---

### Task 6: Une action principale par état, barre collante sur téléphone

**Files:**
- Create: `components/card/inspector/InspectorAction.tsx`
- Modify: `components/card/CardInspector.tsx`, `components/card/CardInspector.module.css`
- Test: `components/card/CardInspector.test.tsx`

**Interfaces:**
- Consumes: `getNextAction` (`lib/next-quests.ts`), `NEXT_QUEST_LABEL`, `READ_ONLY_NOTE`, `achievementLine` (tâche 3) ; `INSPECTOR_MESSAGES`, `inspectorRules`, `expositionFull`, `handleExpose`, `exposeError` (0c) ; `Button locked` (0b) ; `Cachet`, `achievedYear` (PR 3) ; zone `act` (tâche 4).
- Produces: `InspectorAction(props: InspectorActionProps)` avec `type InspectorActionProps = { kind: 'next'; next: NextAction; pending: boolean; onCheck: () => void; dormant: { days: number; onRemiser: () => void } | null } | { kind: 'expose'; cardName: string; done: number; total: number; full: boolean; pending: boolean; onExpose: () => void } | { kind: 'achieved'; line: string | null; year: string | null } | { kind: 'none' }`.

Décisions (prototype `actHTML`, `inspecteur.html:372-386`) :
- HAND, ni lecture seule ni édition, `getNextAction(optimisticQuests)` non nul → `kind: 'next'` : `Button variant="primary"` haut (`min-h-14`), première ligne `Cocher la prochaine quête` avec coche, seconde ligne (`<small>`) le libellé de l'action (`next.label` ; pour une sous-étape `${next.label} · ${next.questTitle}`). Clic → `handleToggleQuest(next.questId, false)` ou `handleToggleStep(next.stepId, next.questId, false)` (mêmes gestionnaires que les cases : célébrations, `onCompleted`, `toggleError` inchangés). Pendant `isPending` : `aria-disabled="true"` et garde dans `onClick`, jamais `disabled`.
- Assoupie (`dormantDays !== undefined && onRemiser` et HAND) : même action principale ; au-dessus, une fiche « Assoupie · {n} j » (composant de la PR 1 s'il est exporté, sinon local, jetons `mat-*`) et la phrase existante `Aucune activité depuis {n} jours. La remiser libère une place dans l’Exposition.` ; à côté, `Remiser la carte` en `Button variant="secondary"` (n'est plus primaire).
- Réserve (`inspectorRules(card.status).canExpose`) → `kind: 'expose'` : le bloc livré par 0c **déplacé** dans la zone `act` et rhabillé, sans changer un texte ni un nom : `frozenNote(done, total)`, bouton `Exposer` (`aria-label` `exposeLabel(name)`, primaire, `exposePending` pendant l'envoi, garde sans `aria-disabled`) ; Exposition pleine : `fullReason` écrit au-dessus (`useId`), bouton `locked` + `aria-disabled="true"` + `aria-describedby`, texte `Exposer · complet`, nom `exposeFullLabel(name)`, lien `Voir l’Exposition`. L'alerte `exposeError` reste rendue par `CardInspector` sous la zone.
- Panthéon (ARCHIVED) → `kind: 'achieved'` : `Cachet` de la PR 3 (`year = achievedYear(card.archived_at)`, décoratif) + `line` si non nulle + `READ_ONLY_NOTE`. Aucun bouton (« Supprimer… » reste dans le menu d'en-tête de 0c).
- Carte complétée pendant la visite (`archivedNotice`) : la notice existante `Projet terminé — la carte a rejoint le Panthéon.` + `Voir au Panthéon` remplace l'action.
- Téléphone : `.sheetAct` en dernière rangée de la grille, `position: sticky; bottom: 0`, fond `void` opaque, filet haut `mat-rule-strong`, `padding-bottom: env(safe-area-inset-bottom, 0px)` ; bureau : statique dans la zone `act`.

- [ ] **Step 1: Écrire les tests**

```ts
it('HAND : « Cocher la prochaine quête » coche la première quête ouverte', async () => {
  /* q1 cochée, q2 « Poncer » ouverte, q3 ouverte */
  const btn = screen.getByRole('button', { name: /^Cocher la prochaine quête/ });
  expect(btn).toHaveTextContent('Poncer');
  fireEvent.click(btn);
  expect(toggleQuest).toHaveBeenCalledWith('q2', 'card-1', true);
});
it('prochaine action = sous-étape', () => {
  /* q1 avec sous-étapes s1 cochée, s2 « Serrer » */
  fireEvent.click(screen.getByRole('button', { name: /^Cocher la prochaine quête/ }));
  expect(toggleQuestStep).toHaveBeenCalledWith('s2', 'q1', 'card-1', true);
});
it('double tap : un seul appel, le bouton garde le focus', async () => {
  (toggleQuest as Mock).mockImplementation(() => new Promise(() => {}));
  const btn = screen.getByRole('button', { name: /^Cocher la prochaine quête/ });
  btn.focus(); fireEvent.click(btn); fireEvent.click(btn);
  expect(toggleQuest).toHaveBeenCalledTimes(1);
  expect(btn).toHaveAttribute('aria-disabled', 'true'); expect(btn).not.toBeDisabled(); expect(btn).toHaveFocus();
});
it('refus serveur : alerte et même quête proposée', async () => {
  (toggleQuest as Mock).mockResolvedValue({ error: 'Refusé' });
  fireEvent.click(screen.getByRole('button', { name: /^Cocher la prochaine quête/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Refusé');
  expect(screen.getByRole('button', { name: /^Cocher la prochaine quête/ })).toHaveTextContent('Poncer');
});
it('assoupie : action principale + « Remiser la carte » secondaire', () => {
  expect(screen.getByRole('button', { name: /^Cocher la prochaine quête/ })).toBeInTheDocument();
  expect(screen.getByText('Assoupie · 21 j')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Remiser la carte' }).className).not.toMatch(/\bbg-primary\b/);
});
it('Panthéon : aucune action, cachet et ligne d’achèvement', () => {
  /* ARCHIVED, created_at 2026-08-03T09:00:00Z, archived_at 2026-09-14T09:00:00Z */
  expect(screen.queryByRole('button', { name: /^Cocher la prochaine quête/ })).toBeNull();
  const act = document.body.querySelector('[class*="_sheetAct_"]')!;
  expect(act.querySelector('[data-cachet]')).not.toBeNull();
  expect(within(act as HTMLElement).getByText(/, en 42 jours\.$/)).toBeInTheDocument();
});
it('Réserve pleine : le bloc de 0c est dans la zone d’action, Exposer dessiné verrouillé', () => {
  /* DECK name_base 'Gelée', expositionFull */
  const btn = screen.getByRole('button', { name: 'Exposer Gelée · complet' });
  expect(btn.closest('[class*="_sheetAct_"]')).not.toBeNull();
  expect(btn).toHaveAttribute('aria-disabled', 'true');
  expect(btn).toHaveAttribute('data-locked');
});
```
Les tests RG-22 existants (lignes 1217-1241) et les tests 0c « Réserve — Exposer depuis la fiche » restent tels quels.

- [ ] **Step 2: Vérifier l'échec**

Run: `npx vitest run components/card/CardInspector.test.tsx -t "prochaine|double tap|refus|assoupie|Panthéon : aucune|Réserve pleine"`
Expected: FAIL.

- [ ] **Step 3: Implémenter** `InspectorAction` et son branchement (choix du `kind` dans `CardInspector`, pas dans le composant).

- [ ] **Step 4: Vérifier le succès**

Run: `npx vitest run components/card && npx tsc --noEmit && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/card
git commit -m "feat: one main action per inspector state (#195)"
```

---

### Task 7: Quêtes ouvertes d'abord, terminées repliées, case verrouillée expliquée

**Files:**
- Modify: `components/card/inspector/QuestList.tsx`, `components/card/CardInspector.tsx`, `scripts/dev-mock/seed-audit-cards.mjs`
- Test: `components/card/CardInspector.test.tsx`, `components/card/a11y.test.tsx`

**Interfaces:**
- Consumes: `partitionQuests`, `doneSummary`, `lockedQuestHint`, `FROZEN_MESSAGES` (tâche 3) ; `QuestListProps` (tâche 2).
- Produces: `QuestListProps` gagne `doneAtOpen: ReadonlySet<string>` et `frozen: 'deck' | 'archived' | null`. `CardInspector` calcule `const [doneAtOpen] = useState(() => new Set(quests.filter(q => q.is_completed).map(q => q.id)))` (une fois, à l'ouverture ; le `key` posé par les salles remonte l'inspecteur au changement de carte).

Décisions :
- En-tête de section : `Quêtes ouvertes · {n}` (ou `Quêtes` s'il n'en reste aucune) en Alegreya gras `muted` ; la région garde `aria-label="Quêtes"` ; bouton `Modifier les quêtes` inchangé.
- Sous l'en-tête, si `frozen` : ligne cadenas + `FROZEN_MESSAGES[frozen]`. Cases `disabled` par `checksDisabled` (`!canEdit` de 0c : DECK et ARCHIVED).
- Liste ouverte : `<ul role="list">` des `open`, ordre `sequence_order`, filets `mat-rule`, case 22 px dessinée (jetons `border-input`, `primary`, `on-primary`) dans un `<label>` `min-h-11`. Le séparateur toutes les 5 quêtes (#42) est retiré (le repli le remplace).
- Détails : `instruction_details` affichés pour une quête ouverte seulement s'ils ne sont pas vides après `trim()` ; en entier pour la prochaine quête (`getNextAction`), `line-clamp-2` pour les autres (le texte entier reste dans le DOM).
- Quête à sous-étapes : la case reste un vrai `<input type="checkbox">` `disabled`, nommée par le titre (contrat `Étape composée`), dessinée en tirets avec cadenas, et `aria-describedby` vers `lockedQuestHint(steps)` affiché sous le titre. Sous-étapes inchangées (libellé ≥ 44 px).
- Repli : `<details>` (ouvert par défaut seulement quand `frozen === 'archived'`), `<summary>` 44 px `doneSummary(done.length)` avec chevron, contenant un `<ul role="list">` des `done` (titres barrés `line-through`, détails masqués). Rien si `done` est vide.
- Menus ⋯ (Dodojo, découpage), badges, `QuestSplitPanel`, ids `inspector-quest-{id}` : inchangés, dans la liste ouverte.
- `seed-audit-cards.mjs` : `instruction_details` vide au lieu de `Étape ${i + 1} du projet « … ».` (source de la répétition relevée par l'audit) ; aucune autre ligne ne change.

- [ ] **Step 1: Écrire les tests**

```ts
it('ouvertes d’abord, terminées repliées et comptées', () => {
  /* q1 'A' cochée, q2 'B' ouverte, q3 'C' cochée */
  const region = screen.getByRole('region', { name: 'Quêtes' });
  expect(within(region).getByText('Quêtes ouvertes · 1')).toBeInTheDocument();
  const details = region.querySelector('details')!;
  expect(details).not.toHaveAttribute('open');
  expect(within(details).getByText('2 quêtes terminées')).toBeInTheDocument();
  expect(within(details).getByRole('checkbox', { name: 'A' })).toBeChecked();
});
it('une quête cochée pendant la visite reste à sa place et garde le focus', async () => {
  /* q1 'Q1' ouverte, q2 'Q2' ouverte */
  const cb = screen.getByRole('checkbox', { name: 'Q1' });
  cb.focus(); fireEvent.click(cb);
  await act(async () => {});
  expect(screen.getByRole('checkbox', { name: 'Q1' })).toBe(cb);
  expect(cb.closest('details')).toBeNull();
  expect(cb).toHaveFocus();
});
it('case verrouillée expliquée', () => {
  /* 'Composée' avec s1 cochée, s2 non */
  const parent = screen.getByRole('checkbox', { name: 'Composée' });
  expect(parent).toBeDisabled();
  expect(parent).toHaveAccessibleDescription('Case verrouillée : elle se coche toute seule quand ses 2 sous-étapes sont faites (1 sur 2).');
});
it('Réserve : gelées ; Panthéon : repli ouvert', () => {
  /* DECK */ expect(screen.getByText('Gelées tant que la carte est en Réserve.')).toBeInTheDocument();
  /* ARCHIVED */ expect(screen.getByText('Projet achevé : toutes les quêtes sont cochées, en lecture seule.')).toBeInTheDocument();
  /* ARCHIVED */ expect(screen.getByRole('region', { name: 'Quêtes' }).querySelector('details')).toHaveAttribute('open');
});
it('détails vides masqués, détails de la prochaine quête entiers', () => {
  /* q1 details '  ', q2 details 'Grain 120' */
  expect(screen.getAllByText(/./, { selector: '[data-quest-details]' })).toHaveLength(1);
});
```
Les tests C-21, C-23a, C-26a/b, « lecture seule » (#84), « focus » (#187), Dodojo, découpage et `a11y.test.tsx` restent inchangés et verts.

- [ ] **Step 2: Vérifier l'échec**

Run: `npx vitest run components/card/CardInspector.test.tsx -t "ouvertes|reste à sa place|verrouillée|gelées|détails vides"`
Expected: FAIL.

- [ ] **Step 3: Implémenter** la partition, le repli, la case verrouillée, les détails (`data-quest-details` sur leur `<p>`), et la ligne du script de seed.

- [ ] **Step 4: Vérifier le succès**

Run: `npx vitest run components/card && npx tsc --noEmit && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/card scripts/dev-mock/seed-audit-cards.mjs
git commit -m "feat: open quests first, completed folded, locked box explained (#195)"
```

---

### Task 8: Journal en action secondaire, visionneuse au voile opaque

**Files:**
- Modify: `components/card/CardJournal.tsx`, `components/card/PhotoViewer.tsx`, `components/card/inspector/MaterialList.tsx`
- Test: `components/card/CardJournal.test.tsx`, `components/card/PhotoViewer.test.tsx`

**Interfaces:**
- Consumes: `formatDay` (tâche 3), jetons `mat-*`.
- Produces: rien de nouveau ; noms accessibles inchangés (`Ajouter des photos` sur l'input, `Ouvrir la photo N`, `Photo N sur M`, `Fermer la visionneuse`, `Photo précédente`, `Photo suivante`, `Légende`, `Enregistrer`, `Supprimer la photo`, `Réessayer`, `Réessayer l’envoi`, `Retirer la photo`).

Décisions :
- `CardJournal` : en-tête `Journal · {n} photo(s)` à gauche, `Ajouter des photos` à droite en style **secondaire** (`buttonClasses({ variant: 'secondary' })` sur le `<label>`, icône d'appareil photo ; classes `has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-void` conservées ; état indisponible : filet en tirets, jamais l'opacité seule). Vignettes en tirages : fond `surface`, marge 6 px, filet `mat-rule`, ombre `mat-shadow-deep`, date `formatDay(p.created_at)` en italique sous l'image ; grille 3 colonnes, 4 dès `md`. États chargement, erreur (`role="alert"` + `Réessayer`) et vide (`JOURNAL_MESSAGES.empty`) inchangés.
- `MaterialList` : lignes à filet en tirets `mat-rule-strong`, quantité en chiffres tabulaires ; titre visible `Matériaux` (région inchangée).
- `PhotoViewer` : voile **opaque** `bg-scrim` (fin de `/95`) ; barre haute `{i} / {n}`, `Supprimer la photo` (si `canEdit`) et `Fermer la visionneuse` ; `<figure>` : photo pleine largeur (`max-h-[calc(100dvh-300px)]`, `md:` 260 px, `object-contain`), `<figcaption>` = légende enregistrée (si présente) puis `formatAddedOn(photo.created_at)` ; formulaire de légende inchangé dessous ; flèches **sous la légende**, plus jamais sur la photo : `Photo précédente` / `Photo suivante` avec textes visibles `Précédente` / `Suivante`, filet `on-scrim` 35 % ; flèche indisponible = `disabled` + filet en tirets + texte `color-mix(on-scrim 80 %, scrim)`, jamais l'opacité. Écouteur Échap/Tab en capture, swipe, `lockScroll` : inchangés.

- [ ] **Step 1: Écrire les tests**

```ts
// PhotoViewer.test.tsx
it('voile opaque, date et légende sous la photo, flèches hors de la photo', () => {
  renderViewer(); // 2 photos, la première légendée « Avant », ajoutée le 1 octobre 2026
  const dialog = screen.getByRole('dialog', { name: 'Photo 1 sur 2' });
  expect(dialog.className).toMatch(/\bbg-scrim\b/); expect(dialog.className).not.toMatch(/bg-scrim\/\d+/);
  const figure = dialog.querySelector('figure')!;
  expect(within(figure).getByText('Ajoutée le 1 octobre 2026')).toBeInTheDocument();
  expect(figure).not.toContainElement(screen.getByRole('button', { name: 'Photo suivante' }));
  expect(screen.getByRole('button', { name: 'Photo précédente' }).className).not.toMatch(/opacity/);
});
// CardJournal.test.tsx
it('« Ajouter des photos » est secondaire, vignettes datées', async () => {
  const label = (await screen.findByLabelText('Ajouter des photos')).closest('label')!;
  expect(label.className).not.toMatch(/\bbg-primary\b/);
  expect(await screen.findByText('1 octobre 2026')).toBeInTheDocument();
});
```

- [ ] **Step 2: Vérifier l'échec**

Run: `npx vitest run components/card/PhotoViewer.test.tsx components/card/CardJournal.test.tsx`
Expected: FAIL sur les deux nouveaux tests.

- [ ] **Step 3: Implémenter** le restyle de `CardJournal`, `MaterialList` et `PhotoViewer`.

- [ ] **Step 4: Vérifier le succès**

Run: `npx vitest run components/card && npx tsc --noEmit && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/card
git commit -m "feat: journal secondary action and opaque photo viewer (#195)"
```

---

### Task 9: Plein écran de nuit, carte à hauteur d'écran, commandes hors de la carte

**Files:**
- Modify: `components/card/CardFullscreen.tsx`, `components/card/CardFullscreen.module.css`
- Test: `components/card/CardFullscreen.test.tsx`

**Interfaces:**
- Consumes: rien de nouveau.
- Produces: noms inchangés : dialogue `Vue plein écran : {name}`, `Fermer la vue plein écran` (focus initial), `Retourner la carte` (`aria-pressed`), swipe, `holo="interactive"`, `holoPaused={flipped}`.

Décisions (prototype `.viewer`, `.v-bar`, `.v-stage`, `.v-foot`, `inspecteur.html:209-223`) :
- Panneau : voile **opaque** `var(--color-scrim)`, texte `on-scrim` (jamais surchargé en nuit : c'est « en nuit » quel que soit le thème) ; plus de `backdrop-filter`. Le tiroir n'est plus visible derrière.
- Trois rangées en colonne : barre haute (56 px : nom de la carte en `font-display`, `Fermer la vue plein écran` avec `← Retour`), scène (`flex: 1; min-height: 0; container-type: size; display: grid; place-items: center`), pied (`Retourner` + l'indice de swipe). Aucune commande ne chevauche la carte.
- Carte : `.flipScene` en `width: min(100cqw, calc(100cqh * 5 / 7))`, `aspect-ratio: 5 / 7` ; `CardBase` et `CardBack` reçoivent `className="max-w-none!"` (le plafond de 320 px de `.card` disparaît ici seulement ; corrige l'écart cadre 340 / article 320 signalé sur #195).
- Clic dans le vide de la scène : ferme (comportement `.dismissArea` conservé) ; clic sur la carte : rien.

- [ ] **Step 1: Écrire les tests**

```ts
it('voile opaque sans flou, commandes hors de la scène de la carte', () => {
  render(<CardFullscreen card={CARD} questsCompleted={0} questsTotal={3} stage="base" onClose={vi.fn()} />);
  const dialog = screen.getByRole('dialog', { name: /Vue plein écran/ });
  const scene = dialog.querySelector('[class*="_flipScene_"]')!;
  expect(scene).not.toContainElement(screen.getByRole('button', { name: 'Fermer la vue plein écran' }));
  expect(scene).not.toContainElement(screen.getByRole('button', { name: 'Retourner la carte' }));
  expect(within(dialog).getAllByRole('article', { hidden: true })[0].className).toMatch(/max-w-none!/);
});
it('CSS : scrim opaque, aucun backdrop-filter, carte réglée sur la hauteur', () => {
  const css = readFileSync('components/card/CardFullscreen.module.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  expect(css).not.toMatch(/backdrop-filter/);
  expect(css).toMatch(/background:\s*var\(--color-scrim\)/);
  expect(css).toMatch(/container-type:\s*size/);
  expect(css).toMatch(/100cqh \* 5 \/ 7/);
});
```

- [ ] **Step 2: Vérifier l'échec**

Run: `npx vitest run components/card/CardFullscreen.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implémenter** la nouvelle structure et le CSS Module (jetons seulement).

- [ ] **Step 4: Vérifier le succès**

Run: `npx vitest run components/card && npx tsc --noEmit && npm run lint`
Expected: PASS (dont les tests de lore du verso et de focus existants).

- [ ] **Step 5: Commit**

```bash
git add components/card/CardFullscreen.tsx components/card/CardFullscreen.module.css components/card/CardFullscreen.test.tsx
git commit -m "feat: night fullscreen at screen height (#195)"
```

---

### Task 10: La lumière de la fiche, la salle en pause derrière, e2e, mesures et documentation

**Files:**
- Create: `components/card/inspector/inspector-air.ts`, `e2e/inspector-sheet.spec.ts`
- Modify: `components/card/CardInspector.tsx`, `components/ui/dialog-stack.ts`, `components/ui/dialog-stack.test.ts`, `app/globals.css`, `lib/__tests__/idle-budget.test.ts` (seulement si sa liste de fichiers ne couvre pas `components/card/inspector/**`), `CLAUDE.md`, `components/card/CLAUDE.md`, `DESIGN.md` (§5, si l'entrée inspecteur y décrit l'ancienne mise en page)
- Test: `components/card/CardInspector.test.tsx`, `components/ui/dialog-stack.test.ts`

**Interfaces:**
- Consumes: `Air`, `AirZone` (0b), `countVisibleZones`, `airBudgetWarnings` (`lib/salle-air.ts`, 0b) ; `pushDialog`/`removeDialog` (`dialog-stack.ts`) ; règle globale `html[data-idle="paused"]` (0b).
- Produces: `INSPECTOR_AIR: AirZone[]` ; attribut `data-modal-open` sur `<html>` tant qu'au moins un `Dialog` est empilé.

Décisions (verdict boucle 11, défauts 4 et 8 ; consigne : sur téléphone **retirer** plutôt qu'ajouter) :
- Zones, déclarées en longueurs relatives au conteneur `relative isolate` de la zone `card` + `side` de la grille (jamais à la page), posées **sous** la carte (la carte et le texte sont peints par-dessus) :
  1. `sun` (soleil du tilleul, boucle 12) derrière la colonne de la carte, bureau de jour seulement : `mobile: null`.
  2. `lamp` (lampe de la table d'étude) derrière la carte, de nuit, bureau et téléphone : sur téléphone, cadrée sur la carte (aucune portion au-dessus du haut de la fiche).
  Aucune zone dans l'en-tête : « ⋯ » et « × » ne sont jamais devant une lumière. Téléphone de jour : aucune couche. Au plus 1 couche animée par thème et par largeur. Valeurs numériques : laissées au constructeur, validées par la mesure ci-dessous.
- Le voile reste sans flou (tâche 4). `dialog-stack.ts` pose `data-modal-open` sur `document.documentElement` quand la pile devient non vide et le retire quand elle se vide ; `app/globals.css` met en pause l'air de la salle derrière : `html[data-modal-open] main [data-air] { animation-play-state: paused; }` (l'inspecteur est dans un portal hors de `main`, sa propre lumière continue). C'est le levier pour le bureau de jour (52 à 58 images/s en boucle 11).

- [ ] **Step 1: Écrire les tests**

```ts
// dialog-stack.test.ts
it('data-modal-open suit la pile', () => {
  const a = document.createElement('div'); document.body.append(a);
  pushDialog(a); expect(document.documentElement).toHaveAttribute('data-modal-open');
  removeDialog(a); expect(document.documentElement).not.toHaveAttribute('data-modal-open');
});
// CardInspector.test.tsx
it('lumière : jamais dans l’en-tête, au plus 1 couche par thème', () => {
  renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
  const header = screen.getByRole('heading', { level: 1 }).closest('header')!;
  expect(header.querySelector('[data-air]')).toBeNull();
  expect(screen.getByRole('dialog', { name: /Inspecteur/ }).querySelector('[data-testid="salle-air"]')).not.toBeNull();
  expect(countVisibleZones(INSPECTOR_AIR, 'phone', 'day')).toBe(0);
  expect(countVisibleZones(INSPECTOR_AIR, 'phone', 'night')).toBe(1);
  expect(countVisibleZones(INSPECTOR_AIR, 'desktop', 'day')).toBe(1);
  expect(countVisibleZones(INSPECTOR_AIR, 'desktop', 'night')).toBe(1);
  expect(airBudgetWarnings(INSPECTOR_AIR)).toEqual([]);
});
```
Plus un test textuel de `app/globals.css` : la règle `html[data-modal-open] main [data-air]` contient `animation-play-state: paused`.

`e2e/inspector-sheet.spec.ts` (390 × 844, `seedCard` HAND à deux quêtes, nom long `Carte au nom vraiment très long pour la fiche`) :
```ts
await page.getByText('Carte au nom vraiment très long pour la fiche').first().click();
const dialog = page.getByRole('dialog', { name: /Inspecteur/ });
const first = await dialog.getByRole('checkbox', { name: 'Étape 1', exact: true }).boundingBox();
const bar = await dialog.getByRole('button', { name: /^Cocher la prochaine quête/ }).boundingBox();
expect(first!.y + first!.height).toBeLessThanOrEqual(bar!.y);           // première quête visible au-dessus de la barre
const card = await dialog.locator('article').first().boundingBox();
expect(card!.width).toBeGreaterThanOrEqual(200);
const close = await dialog.getByRole('button', { name: "Fermer l'inspecteur" }).boundingBox();
expect(close!.width).toBeGreaterThanOrEqual(44); expect(close!.x + close!.width).toBeLessThanOrEqual(390);
expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
```
Même test sur une carte ARCHIVED au nom long ouverte depuis `/pantheon` : en plus, `Actions de la carte` (menu de 0c) ≥ 44 × 44 et entièrement dans les 390 px. Un dernier test à 1440 × 900 : `Agrandir` puis la carte du plein écran a une hauteur ≥ 700 px.

- [ ] **Step 2: Vérifier l'échec**

Run: `npx vitest run components/ui/dialog-stack.test.ts components/card/CardInspector.test.tsx -t "data-modal-open|lumière"`
Expected: FAIL.

- [ ] **Step 3: Implémenter** `inspector-air.ts`, le montage de `<Air zones={INSPECTOR_AIR} />` dans la fiche, l'attribut de pile et la règle globale.

- [ ] **Step 4: Vérifier le succès et le budget**

Run: `npx vitest run && npx tsc --noEmit && npm run lint && npm run build`
Expected: PASS (dont `idle-budget.test.ts`, `design-contrast.test.ts`, `CardBase.module.css.test.ts`, `CardBack.test.tsx`).

Run: `node scripts/salles/measure-idle.mjs` sur l'Inspecteur ouvert depuis l'Exposition (bureau 1440 × 900 et téléphone 390 × 844, jour et nuit, CPU 4×), serveur `npm run start`.
Expected : 60 images/s au bureau de jour avec témoin figé dans la même passe (trois passes à charge basse) ; couches animées ≤ 1 par combinaison ; écart d'idle relevé (nuit au téléphone : viser ≥ 1,5 sur la moyenne sans aucune couche dans l'en-tête ; sinon le noter tel quel, ne pas ajouter de couche).

Contraste de « ⋯ » et « × » au téléphone de nuit : capture figée et 8 instants sur 12,6 s, luminance min/max dans la boîte de l'icône (méthode de `…/d/boucle-11/NOTES.md:193`) ≥ 3:1.

Captures (dans le scratchpad, jamais commitées) : jour et nuit, bureau et téléphone, des états `hand`, `assoupie`, `reserve`, `reserve-pleine`, `confirmation`, `pantheon`, `plein-ecran`, `verso`, `journal`, `visionneuse` (vraie photo d'un compte de test), `chargement` (vue `RouteLoading` de la salle pendant l'ouverture), `erreur` (alerte du journal + `Réessayer`). Comparer à `inspecteur.html` du prototype, état par état.

Run (si `E2E_*` présentes) : `npx playwright test e2e/inspector-sheet.spec.ts e2e/card-fullscreen.spec.ts e2e/touch-targets.spec.ts e2e/journal.spec.ts e2e/quest-edit.spec.ts e2e/quest-steps.spec.ts e2e/core-loop.spec.ts e2e/card-rarity-visuals.spec.ts e2e/pantheon-stages.spec.ts e2e/card-lifecycle.spec.ts e2e/dormant-cards.spec.ts`
Expected: PASS. Sinon : le signaler dans le rapport (la CI les lance).

- [ ] **Step 5: Mettre à jour la documentation**

`components/card/CLAUDE.md` : réécrire l'entrée « L'inspecteur est un vrai dialogue modal (#187) » et la phrase « Aperçu de l'inspecteur (200 px) : en mode compact jusqu'à #195 » (206 px en compact sur téléphone, 272 px en standard sur bureau) ; nouvelle entrée « Fiche de conservation (#195) » : découpage `components/card/inspector/`, module `lib/inspector-sheet.ts`, partition figée à l'ouverture (piège du focus), `h1` du vrai stade (`heading` de niveau 2 = recto dans les tests), seul `Agrandir` accessible (carte cliquable au pointeur seulement), note de stade toujours rendue et stade inatteignable sans onglet (#89 conservé), action principale par état, barre collante téléphone (ordre du DOM : action avant onglets), plein écran opaque à hauteur d'écran (`max-w-none!`), lumière sous la carte jamais dans l'en-tête, `data-modal-open`. `CLAUDE.md` racine : dans « Dialogues modaux », l'attribut `data-modal-open` et la pause de l'air de salle ; dans « Décor » ou l'entrée salles, l'inspecteur sans flou de voile.

- [ ] **Step 6: Commit**

```bash
git add components app lib e2e CLAUDE.md components/card/CLAUDE.md DESIGN.md
git commit -m "feat: inspector light, room pause behind dialogs, docs (#195)"
```

---

## Auto-revue

- **Couverture de l'issue #195 et des décisions du propriétaire** : en-tête lapidaire et carte ≥ 200 px (tâche 4) ; quêtes ouvertes d'abord, terminées repliées, répétition « Étape N du projet » (données d'audit + détails vides masqués), case verrouillée expliquée (tâche 7) ; onglets discrets et note exacte PV/attaques/nom/illustration/légende, stade inatteignable expliqué (tâche 5) ; « Ajouter des photos » secondaire, visionneuse opaque avec photo, légende et date (tâche 8) ; vrai dos au verso (`CardBack`, déjà livré, conservé tâche 2) ; plein écran de nuit à hauteur d'écran sans tiroir visible, commandes hors carte (tâche 9) ; une action principale par état, assoupie au ton conservateur, Exposer indisponible dessiné, barre collante (tâche 6) ; air retiré ou limité au téléphone, lampe jamais derrière « ⋯ » et « × » (tâche 10) ; `CLAUDE.md` (tâche 10). États du prototype : hand, assoupie, reserve, reserve-pleine, pantheon (tâches 6 et 7), confirmation (0c, habillage par le `ConfirmDialog` de 0b), plein-ecran, verso (tâches 4 et 9), journal, visionneuse (tâche 8), chargement et erreur (vue de salle et alertes existantes, contrôlés en capture).
- **Pas de transcription** : aucun corps de composant ; seuls les textes fixés et les assertions sont écrits.
- **Cohérence des noms** : `QuestListProps` (tâche 2) gagne `doneAtOpen` et `frozen` (tâche 7) ; `StageNoteContext` (tâche 3) est consommé tel quel par `StageNote` (tâche 5) ; `InspectorActionProps` (tâche 6) n'utilise que des exports de la tâche 3 et de `lib/next-quests.ts` ; `INSPECTOR_AIR` (tâche 10) suit `AirZone` de 0b.
- **Décisions du propriétaire (2026-10-21), tranchées, à ne pas rouvrir** : le libellé visible reste `Retourner` (le prototype dit « Verso / Recto ») pour garder le test #91 et le nom dans le libellé ; la région garde `Matériaux` (le prototype dit « Matériel ») ; un stade inatteignable n'a toujours pas d'onglet (le prototype en dessine un en tirets), son explication est dans la note ; l'air de la salle est en pause derrière tout dialogue (`data-modal-open` posé par `dialog-stack`, tâche 10) ; aucune lumière animée sur téléphone de jour.
