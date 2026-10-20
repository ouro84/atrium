# Salles 0c : inspecteur, actions en lecture seule — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** la Réserve ouvre `CardInspector` en lecture seule (RG-03 : aucune coche possible), « Exposer » (action principale) et « Supprimer » (menu « ⋯ », confirmation RG-06) quittent la grille pour la fiche, et le Panthéon range « Supprimer » dans le même menu ; aucun restyle de fond (#195 = PR 6).

**Architecture:** les actions de la fiche se déduisent du seul `card.status` (règle pure `inspectorRules` dans `lib/`), jamais d'une prop « salle » qui pourrait contredire le statut. `CardInspector` appelle lui-même `pickCard` et `deleteCard` (il appelle déjà `deleteCard`) ; le parent ne passe que `expositionFull`. La Réserve adopte le patron du Panthéon : `selectedId` + carte redérivée de `initialCards`, donc l'inspecteur se démonte tout seul quand la carte quitte la liste après revalidation. Le menu de carte réutilise la coquille `QuestActionsMenu`.

**Tech Stack:** Next.js 16 (App Router, Server Actions), React 19, TypeScript strict, Tailwind v4, Vitest 4 + Testing Library (jsdom), Playwright.

**Spec:** `docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md` (§5 ligne « 0c », §8 point 6). Issues : `gh issue view 192` (périmètre), `191` et `193` (puces « Exposer et Supprimer quittent la grille », « Supprimer déplacé dans un menu »). Prototype de l'état « Exposition pleine », non suivi par git, à lire par chemin absolu : `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/concours-salles-2/d/boucle-11/inspecteur.html` (fonction qui rend `C.ro === 'reserve'`, l. 375-381 ; état `reserve-pleine`). Ne rien en copier d'autre que les textes cités ici.

## Global Constraints

- Sous-agent en worktree isolé, branche `feat/salles-0c-inspecteur-lecture-seule` créée depuis `main` à jour **après la fusion de 0b** (`git log --oneline main | grep -i "0b\|cadre"` ; absent : s'arrêter et le signaler). Ordre de fusion (spec §5) : 0a, 0b, **0c**, puis 1, 4 et 5, puis 2 et 3, puis 6 ; la PR 1 dépend de l'interface de `QuestActionsMenu` livrée ici, la PR 3 du menu « Supprimer » de la fiche (seul chemin de suppression au Panthéon), la PR 2 de la page et du client de la Réserve livrés ici, la PR 6 des trois. Jamais de commit sur `main`, **pas de push**. `npm ci` si `node_modules` manque ; ne jamais copier `.env.local`. Ce plan n'est pas commité.
- Interdits : écriture en base, appel payant (LLM, images), Playwright exécuté en local (les e2e se vérifient par `npx tsc --noEmit` et `npx playwright test --list`, la CI les joue).
- TDD : test rouge, code, vert, commit. Commits en anglais, `type: description` (ex. `feat: reserve opens the read-only inspector (#192)`), terminés par la ligne `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Aucun changement visuel de fond** : pas de nouvelle couleur, pas de nouveau CSS Module, classes Tailwind existantes et jetons uniquement (`bg-surface`, `text-ink`, `text-muted`, `text-danger`), pas de `dark:`, pas de hex. Le restyle de la fiche est la PR 6.
- **Bouton indisponible = celui de 0b.** Avant la Tâche 5, lire `components/ui/Button.tsx` : la spec §6 dit que 0b dessine l'état indisponible (filet en tirets, cadenas) et que `aria-disabled` reste `aria-disabled`. Ce plan pose `aria-disabled="true"` sur « Exposer · complet ». Si le `Button` de 0b ne dessine pas `aria-disabled="true"` (seulement `disabled`, ou une prop nommée autrement) : utiliser **sa** prop, et si aucune ne convient, s'arrêter et le signaler. Ne jamais redessiner l'état dans `CardInspector`.
- Ne jamais renommer `pickCard` / `deleteCard` / `pauseCard` (`lib/actions.ts`, RG-01/02/03/06/07). `MAX_HAND` (`lib/hand.ts`) est la seule source de « 5 ».
- Tout modal passe par `Dialog` (la confirmation reste `ConfirmDialog`) ; tout bouton par `Button` (un `Link` stylé utilise `buttonClasses()`) ; cibles ≥ 44 px ; tout Échap imbriqué appelle `event.preventDefault()` (déjà fait par `QuestActionsMenu`).
- `CardBase` ne change pas : une carte `DECK` reste non cliquable (`isClickable = isHand || isArchived`), donc `getByRole('button', { name: /^Gelée — / })` reste à 0 (E-08). Le bouton d'ouverture de la Réserve est un `<button>` qui **enveloppe** la carte, nommé `Consulter {name_base}`.
- Contrats de noms accessibles (unitaires et e2e) fixés par ce plan, que les PR 1, 2, 3 et 6 gardent :
  - `Consulter {name_base}` : bouton d'ouverture depuis la Réserve ;
  - `Exposer {name_base}` : fiche, Exposition non pleine ;
  - `Exposer {name_base} · complet` : fiche, Exposition pleine, `aria-disabled="true"`, `aria-describedby` vers la raison ;
  - `Actions de la carte` : déclencheur « ⋯ » de la fiche et son `role="menu"` ; `menuitem` « Supprimer… » ;
  - inchangés : `alertdialog` titré `Supprimer {name_base} ?` avec « Supprimer définitivement », dialogue `Inspecteur : {name_base}`.
  - « Supprimer » d'une carte `DECK` ou `ARCHIVED` n'existe **que** dans ce menu de la fiche (la plaque du Panthéon, PR 3, ne propose que « Ouvrir la fiche ») : E-09c et `journal.spec.ts` passent par ce chemin.
- Interface de `QuestActionsMenu` livrée par ce plan (Tâche 2) et consommée telle quelle par les PR 1 et 6 : `ariaLabel?`, `triggerClassName?` sur le menu ; `tone?`, `ariaLabel?` sur `QuestMenuItem`. Aucune autre PR ne modifie `QuestActionsMenu.tsx`.
- Textes exacts (apostrophe typographique ’) :
  - note de gel : `En Réserve, ses quêtes sont gelées. Expose-la pour reprendre là où tu l’as laissée ({done} sur {total}).` ;
  - raison : `L’Exposition est pleine ({MAX_HAND} sur {MAX_HAND}) : remise d’abord une carte pour exposer celle-ci.` ;
  - libellés visibles `Exposer`, `Exposer · complet`, `Exposition en cours…` ; lien `Voir l’Exposition` ;
  - toasts `Carte exposée en Exposition` (succès de `pickCard`, texte actuel de la Réserve) et `Carte supprimée` (texte actuel de l'inspecteur) ;
  - bandeau de grille `Exposition pleine — libère une place.` inchangé : seul message de la grille (#191).
- Tout test qui rend `CardInspector` mocke `@/lib/journal-actions`, `@/lib/photo-compress`, `@/lib/supabase/client`, `@/lib/dodojo-send-actions`, `@/lib/quest-edit-actions` (avec `splitQuest`), `@/lib/quest-split-client`, et son mock de `@/lib/actions` expose `pickCard` (bloc de référence : `components/card/PantheonClient.test.tsx`, en-tête).
- Le DOM de l'inspecteur est dans un portal sur `body` : chercher par `screen` ou `within(screen.getByRole('dialog', { name: /Inspecteur/ }))`, jamais dans `container`.
- Vérification finale : `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npx playwright test --list` verts.

## Review Focus

1. **Exposition devenue pleine entre le chargement et le clic** (autre onglet, `expositionFull` périmé) : `pickCard` refuse avec `Exposition pleine — libère un emplacement avant d'exposer.` ; on attend ce texte en `role="alert"` dans la fiche, la fiche reste ouverte, aucun toast de succès. Test : Tâche 5.
2. **Double clic sur « Exposer » pendant l'envoi** : un seul appel `pickCard` (un second aurait renvoyé « Carte introuvable ou déjà exposée. »). Test : Tâche 5.
3. **Échap dans le menu « ⋯ » de la carte** : seul le menu se ferme, `onClose` de l'inspecteur n'est pas appelé, le focus revient au déclencheur. Test : Tâche 4.
4. **Carte qui quitte la liste inspecteur ouvert** (exposée, supprimée, supprimée dans un autre onglet) : l'inspecteur se démonte sans erreur et ne montre jamais une carte fantôme. Test : Tâche 6 (`rerender` sans la carte).
5. **Carte `DECK` sans aucune coche et avec `origin_title`** : « Régénérer toute la carte » n'apparaît pas (la condition actuelle ne regarde pas le statut et l'afficherait), alors que « Générer l'illustration » reste proposé pour un stade débloqué sans image (seul chemin de relance RG-13 pour une carte née en Réserve, RG-01a). Test : Tâche 3.

---

### Task 1: Règle pure des actions de fiche

**Files:**
- Create: `lib/inspector-rules.ts` (module ordinaire, jamais `'use server'`)
- Test: `lib/inspector-rules.test.ts`

**Interfaces:**
- Consumes: `CardStatus` (`@/types`), `MAX_HAND` (`@/lib/hand`).
- Produces:
  - `interface InspectorRules { canExpose: boolean; canDelete: boolean }`
  - `inspectorRules(status: CardStatus): InspectorRules` — `DECK` → `{ canExpose: true, canDelete: true }` ; `ARCHIVED` → `{ canExpose: false, canDelete: true }` ; `HAND` → les deux `false` (RG-06 : jamais de suppression en Exposition).
  - `INSPECTOR_MESSAGES` (objet `as const`) : `menuLabel: 'Actions de la carte'`, `deleteItem: 'Supprimer…'`, `expose: 'Exposer'`, `exposeFull: 'Exposer · complet'`, `exposePending: 'Exposition en cours…'`, `exposed: 'Carte exposée en Exposition'`, `deleted: 'Carte supprimée'`, `seeExposition: 'Voir l’Exposition'`, `fullReason: string` (texte de la raison avec `MAX_HAND`), `frozenNote(done: number, total: number): string`, `exposeLabel(name: string): string` (`Exposer ${name}`), `exposeFullLabel(name: string): string` (`Exposer ${name} · complet`).

- [ ] **Step 1: Écrire les tests** `inspectorRules` : les trois statuts (`toEqual` exact) ; `INSPECTOR_MESSAGES.fullReason` égale `'L’Exposition est pleine (5 sur 5) : remise d’abord une carte pour exposer celle-ci.'` et contient `String(MAX_HAND)` ; `frozenNote(2, 7)` égale `'En Réserve, ses quêtes sont gelées. Expose-la pour reprendre là où tu l’as laissée (2 sur 7).'` ; `exposeLabel('Gelée')` = `'Exposer Gelée'`, `exposeFullLabel('Gelée')` = `'Exposer Gelée · complet'`.
- [ ] **Step 2: Lancer** `npx vitest run lib/inspector-rules.test.ts` — attendu : FAIL (module absent).
- [ ] **Step 3: Implémenter** `lib/inspector-rules.ts` selon l'Interface (`fullReason` construit avec `MAX_HAND`, jamais `5` en dur).
- [ ] **Step 4: Relancer** — attendu : PASS.
- [ ] **Step 5: Commit** `feat: inspector rules derived from card status (#192)`.

### Task 2: `QuestActionsMenu` : nom complet, déclencheur stylable, entrées nommées et de ton danger

**Ce plan est le seul auteur des ajouts à `QuestActionsMenu`** (décision du propriétaire 2026-10-21) : les PR 1 (Exposition, menu du cartel) et 6 (inspecteur) les consomment sans retoucher le composant. La PR 3 (Panthéon) n'a plus de menu ⋯ de plaque.

**Files:**
- Modify: `components/card/QuestActionsMenu.tsx`
- Test: `components/card/QuestActionsMenu.test.tsx`

**Interfaces:**
- Produces (rétrocompatible, appels existants inchangés) :
  - `QuestActionsMenuProps` gagne `ariaLabel?: string` : s'il est fourni, il remplace `Actions : ${label}` comme nom du bouton **et** du `role="menu"`.
  - `QuestActionsMenuProps` gagne `triggerClassName?: string` : déclencheur lisible sur un fond sombre ou matière (en-tête de la fiche, PR 6). Absent : le bouton garde exactement ses classes actuelles (`text-muted hover:bg-surface hover:text-ink`). Présent : il **remplace** ces trois classes de couleur ; taille `h-11 w-11`, arrondi, focus et `disabled:` inchangés. Les classes de la liste déroulante (`bg-surface`, `text-ink`) ne changent pas.
  - `QuestMenuItem` gagne `tone?: 'neutral' | 'danger'` (défaut `neutral`).
  - `QuestMenuItem` gagne `ariaLabel?: string` : rendu en `aria-label` du `menuitem`, le texte visible reste `label` (besoin de la PR 1 : `menuitem` visible « Remiser », nommé `Remiser {nom}`).

- [ ] **Step 1: Écrire les tests** : (a) rendu avec `label="x"` et `ariaLabel="Actions de la carte"` → `getByRole('button', { name: 'Actions de la carte' })` existe, et après clic `getByRole('menu', { name: 'Actions de la carte' })` ; aucun élément nommé `Actions : x` ; (b) une entrée `{ id: 'delete', label: 'Supprimer…', tone: 'danger', onSelect }` → le `menuitem` porte la classe `text-danger` ; une entrée sans `tone` garde `text-ink` ; (c) sans `triggerClassName`, le déclencheur garde `text-muted` ; avec `triggerClassName="text-mat-plate-ink"`, il porte cette classe et plus `text-muted` ni `hover:text-ink` ; `h-11 w-11` et le nom accessible restent dans les deux cas ; (d) une entrée `{ id: 'remiser', label: 'Remiser', ariaLabel: 'Remiser Alpha', onSelect }` donne un `menuitem` de nom `Remiser Alpha` dont le texte visible est `Remiser` ; sans `ariaLabel`, le nom reste le texte ; (e) les tests existants restent verts sans modification.
- [ ] **Step 2: Lancer** `npx vitest run components/card/QuestActionsMenu.test.tsx` — attendu : FAIL sur (a) à (d).
- [ ] **Step 3: Implémenter** : `const name = ariaLabel ?? \`Actions : ${label}\`` pour les deux `aria-label` ; classe de couleur du déclencheur = `triggerClassName ?? 'text-muted hover:bg-surface hover:text-ink'` ; classe du `menuitem` : `text-danger` si `tone === 'danger'`, sinon `text-ink` (le reste de la classe inchangé) ; `aria-label={item.ariaLabel}` sur le `menuitem` (absent si non fourni). Mettre à jour le commentaire d'en-tête (« coquille partagée par les actions de quête et, depuis #192, par le menu de carte de l'inspecteur et le menu du cartel de l'Exposition »).
- [ ] **Step 4: Relancer** `npx vitest run components/card/QuestActionsMenu.test.tsx components/card/DodojoSendMenu.test.tsx components/card/CardInspector.test.tsx` — attendu : PASS.
- [ ] **Step 5: Commit** `feat: actions menu accepts a full name, a trigger class and named or danger items (#192)`.

### Task 3: Fiche d'une carte `DECK` gelée (RG-03)

**Files:**
- Modify: `components/card/CardInspector.tsx` (cases à cocher, bouton « Régénérer toute la carte »)
- Test: `components/card/CardInspector.test.tsx` (nouveau `describe('Réserve — fiche gelée (RG-03, #192)')`)

**Interfaces:**
- Consumes: rien de nouveau.
- Produces: comportement. `canEdit` (`card.status === 'HAND' && !readOnly`) devient la seule condition « coches possibles ». `readOnly` garde son sens actuel (`ARCHIVED` ou 100 % coché) et ne pilote plus que `visibleStages` : une carte `DECK` garde donc ses onglets de stade atteignables mais verrouillés, visibles et désactivés (elle progressera de nouveau une fois exposée).

- [ ] **Step 1: Écrire les tests** avec `const DECK_CARD: Card = { ...CARD, status: 'DECK', name_base: 'Gelée' }` :
  - quêtes `q1` (sans sous-étape) et `q2` (deux sous-étapes) → **toutes** les `checkbox` de la fiche `toBeDisabled()` (`within(dialog).getAllByRole('checkbox')`, au moins 4) ; un clic sur la case de `q1` n'appelle pas `toggleQuest`, un clic sur une sous-étape n'appelle pas `toggleQuestStep` ;
  - aucun bouton « Modifier les quêtes », aucun bouton nommé `/^Actions : /` (ni Dodojo ni découpage) ;
  - `origin_title: 'Projet'` et 0 coche → `queryByRole('button', { name: 'Régénérer toute la carte' })` absent (Review Focus 5) ; la même carte en `HAND` le montre toujours (non-régression) ;
  - `image_url_base` absent → bouton « Générer l'illustration (Base) » présent (Review Focus 5) ;
  - 10 quêtes, 0 cochée → `getByRole('tablist', { name: 'Stade affiché' })` contient 3 onglets, Nv. 1 et Nv. 2 `toBeDisabled()` ;
  - onglet « Journal (0) » présent ; après clic, `listCardPhotos` est appelé et « Ajouter des photos » est absent (`CardJournal` reçoit `canEdit={false}`, RG-23).
- [ ] **Step 2: Lancer** `npx vitest run components/card/CardInspector.test.tsx -t "fiche gelée"` — attendu : FAIL (cases actives, « Régénérer » visible).
- [ ] **Step 3: Implémenter** : dans les deux `<input type="checkbox">` (quête et sous-étape), remplacer `readOnly` par `!canEdit` dans `disabled` ; ajouter `canEdit &&` à la condition de « Régénérer toute la carte ». Commentaire d'une ligne au-dessus de `canEdit` : « RG-03 / RG-06 : seules les cartes HAND non complétées se cochent ou s'éditent ». Rien d'autre ne change (`journalEditable`, `missingStages`, `dodojoMenu` sont déjà gardés par le statut).
- [ ] **Step 4: Relancer** tout `CardInspector.test.tsx` — attendu : PASS, y compris « lecture seule pour une carte archivée » et « stage switcher ».
- [ ] **Step 5: Commit** `fix: freeze quests in the inspector for reserve cards (RG-03, #192)`.

### Task 4: Menu « ⋯ » de carte avec « Supprimer… » (Réserve et Panthéon)

**Files:**
- Modify: `components/card/CardInspector.tsx` (en-tête ; retrait du bouton « Supprimer » `ARCHIVED`)
- Test: `components/card/CardInspector.test.tsx` (describe « suppression (RG-06 assoupli, Panthéon) » réécrit, test « #187 : confirmation de suppression ouverte + Échap » adapté, nouveau test Échap du menu)

**Interfaces:**
- Consumes: `inspectorRules`, `INSPECTOR_MESSAGES` (Tâche 1) ; `QuestActionsMenu` avec `ariaLabel` et `tone` (Tâche 2).
- Produces: dans la barre d'en-tête, entre le libellé « Inspecteur » et « Fermer l'inspecteur » (regroupés dans un `div flex items-center gap-1`), un `QuestActionsMenu` `label={card.name_base}` `ariaLabel={INSPECTOR_MESSAGES.menuLabel}` `items={rules.canDelete ? [{ id: 'delete', label: INSPECTOR_MESSAGES.deleteItem, tone: 'danger', onSelect: () => setConfirmingDelete(true) }] : []}` `disabled={deletePending}` (rien n'est rendu sans entrée : aucune trace en `HAND`). Le `Button` « Supprimer » des cartes `ARCHIVED` disparaît ; `handleDelete`, `deleteError` (alerte en ligne), le toast `INSPECTOR_MESSAGES.deleted` et le `ConfirmDialog` restent tels quels.

- [ ] **Step 1: Réécrire / écrire les tests** :
  - `HAND` → aucun bouton `Actions de la carte`, aucun bouton ni `menuitem` « Supprimer… » ;
  - `ARCHIVED` puis `DECK` (deux `it`) → clic `Actions de la carte`, clic `menuitem` « Supprimer… » → `alertdialog` titré `Supprimer {name_base} ?` ; `deleteCard` non appelé avant « Supprimer définitivement », appelé avec `'card-1'` après ; toast `Carte supprimée` ;
  - annuler la confirmation → `deleteCard` non appelé, le focus revient sur `Actions de la carte` ;
  - `deleteCard` → `{ error: 'Erreur base de données' }` → `role="alert"` avec ce texte, inspecteur toujours ouvert ;
  - test « #187 : confirmation de suppression ouverte + Échap » : passer par le menu au lieu du bouton, assertions inchangées ;
  - Échap avec le menu ouvert (`fireEvent.keyDown(document.activeElement, { key: 'Escape' })`) → `menu` absent, `onClose` non appelé, `document.activeElement` = déclencheur `Actions de la carte` (Review Focus 3) ;
  - `photoCount={2}` → la description de l'`alertdialog` contient `ses 2 photos du journal`.
- [ ] **Step 2: Lancer** `npx vitest run components/card/CardInspector.test.tsx` — attendu : FAIL sur ces tests.
- [ ] **Step 3: Implémenter** selon l'Interface (`const rules = inspectorRules(card.status)` près de `canEdit`).
- [ ] **Step 4: Relancer** — attendu : PASS.
- [ ] **Step 5: Commit** `feat: card actions menu with delete in the inspector (RG-06, #192 #193)`.

### Task 5: « Exposer » action principale de la fiche `DECK`

**Files:**
- Modify: `components/card/CardInspector.tsx` (prop, état, bloc d'action), tous les `vi.mock('@/lib/actions', …)` de tests qui rendent `CardInspector` (`git grep -l "vi.mock('@/lib/actions'" -- components app` : ajouter `pickCard: vi.fn()`)
- Test: `components/card/CardInspector.test.tsx` (nouveau `describe('Réserve — Exposer depuis la fiche (RG-01, RG-02, #192)')`)

**Interfaces:**
- Consumes: `pickCard(cardId: string): Promise<{ error?: string }>` (`@/lib/actions`) ; `inspectorRules`, `INSPECTOR_MESSAGES` ; `Button`, `buttonClasses` (`@/components/ui/Button`, version 0b) ; `Link` (`next/link`, déjà importé).
- Produces — **interface publique consommée par les PR 2, 3 et 6** :
  ```ts
  interface CardInspectorProps {
    // … props existantes inchangées (card, quests, materials, onClose, onCompleted,
    //    archivedNotice, dormantDays, onRemiser, photoCount, dodojo)
    /** RG-01 : l'Exposition compte déjà MAX_HAND cartes. Lu seulement pour une carte DECK ; défaut false. */
    expositionFull?: boolean;
  }
  ```
  Aucune autre prop : pas de `context`, pas de `onExpose` / `onDelete`. Les actions se déduisent de `card.status` ; le parent ferme l'inspecteur en redérivant la carte de sa liste.
- Bloc d'action, rendu si `rules.canExpose`, placé juste après la ligne de progression (`{questsCompleted}/{questsTotal} quêtes · {progress}%`), dans un `div` `flex flex-col gap-2 rounded-md bg-surface px-3 py-3` :
  - Exposition non pleine : `<p className="text-sm text-muted">{frozenNote(questsCompleted, questsTotal)}</p>` puis `Button` (primaire par défaut) `aria-label={exposeLabel(card.name_base)}`, texte `expose`, ou `exposePending` pendant l'envoi.
  - Exposition pleine : `<p id={fullReasonId} className="text-sm text-ink">{fullReason}</p>` (`useId`), puis `Button` `aria-label={exposeFullLabel(card.name_base)}` `aria-disabled="true"` `aria-describedby={fullReasonId}`, texte `exposeFull` (cadenas et filet dessinés par 0b), et `Link href="/exposition"` `className={buttonClasses({ variant: 'secondary' })}` texte `seeExposition`.
  - `handleExpose()` : ignoré si `expositionFull` ou envoi en cours ; sinon `setExposeError(null)` puis `startExposeTransition(async () => …)` : `pickCard(card.id)` dans un `try/catch` (rejet → `console.error('[CardInspector] pickCard failed', error)` et message `'Erreur base de données'`) ; erreur → `exposeError` affiché en `<p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">` sous le bouton ; succès → `showToast(INSPECTOR_MESSAGES.exposed)`. Pendant l'envoi : **pas** de `disabled` ni d'`aria-disabled` (ils dessineraient l'état « indisponible » de 0b) ; garde dans le gestionnaire.

- [ ] **Step 1: Lire `components/ui/Button.tsx`** (version 0b) et confirmer le moyen de dessiner l'état indisponible (voir Global Constraints). Noter la réponse dans le message de commit.
- [ ] **Step 2: Écrire les tests** (`DECK_CARD` de la Tâche 3, `(pickCard as Mock).mockResolvedValue({})` dans `beforeEach`) :
  - non pleine → `getByRole('button', { name: 'Exposer Gelée' })` sans `aria-disabled` ; texte de gel avec `0 sur 2` ; clic → `pickCard` appelé avec `'card-1'` ; toast `Carte exposée en Exposition` ;
  - `pickCard` → `{ error: "Exposition pleine — libère un emplacement avant d'exposer." }` → `role="alert"` avec ce texte, aucun toast `Carte exposée en Exposition`, dialogue toujours présent (Review Focus 1) ;
  - `pickCard` rejette → `role="alert"` « Erreur base de données » ;
  - `pickCard` en attente (promesse non résolue) : deux `fireEvent.click` → `pickCard` appelé **une** fois, libellé visible `Exposition en cours…` (Review Focus 2) ;
  - `expositionFull` → `getByRole('button', { name: 'Exposer Gelée · complet' })` a `aria-disabled="true"`, `toHaveAccessibleDescription('L’Exposition est pleine (5 sur 5) : remise d’abord une carte pour exposer celle-ci.')` ; clic → `pickCard` non appelé ; lien `Voir l’Exposition` vers `/exposition` ; aucun texte de gel ;
  - `ARCHIVED` et `HAND` → aucun bouton `/^Exposer/` ; `HAND` sans `expositionFull` → aucun texte de gel.
- [ ] **Step 3: Lancer** `npx vitest run components/card/CardInspector.test.tsx -t "Exposer depuis la fiche"` — attendu : FAIL.
- [ ] **Step 4: Implémenter** selon l'Interface ; ajouter `pickCard: vi.fn()` aux mocks `@/lib/actions` trouvés par le `git grep`.
- [ ] **Step 5: Relancer** `npx vitest run components app` — attendu : PASS.
- [ ] **Step 6: Commit** `feat: expose from the read-only inspector (RG-01, RG-02, #192)`.

### Task 6: La Réserve ouvre la fiche, la grille perd ses boutons

**Ce plan est le seul propriétaire de `app/reserve/page.tsx` (+ `page.test.tsx`), du type `ReserveCard`, du chargement des quêtes avec sous-étapes, du matériel et des photos, de `expositionFull` et de l'ouverture de `CardInspector` depuis `ReserveClient`** (décision du propriétaire 2026-10-21). La PR 2 ne fait que la mise en page par chemises sur cette base.

**Files:**
- Modify: `types/index.ts` (type `ReserveCard`), `app/reserve/page.tsx` (données complètes), `components/card/ReserveClient.tsx`
- Test: `app/reserve/page.test.tsx`, `components/card/ReserveClient.test.tsx`

**Interfaces:**
- Consumes: `CardInspector` avec `expositionFull` (Tâche 5).
- Produces:
  - `types/index.ts` : `export type ReserveCard = Card & { quests: Quest[]; materials: Material[] }`, déclaré **une seule fois** ici (pas de copie locale dans la page ni dans le client), importé par `app/reserve/page.tsx`, `ReserveClient` et, en PR 2, `lib/reserve.ts`.
  - `app/reserve/page.tsx` : rend des `ReserveCard` ; après les deux requêtes actuelles (cartes `DECK`, compte `HAND`), un `Promise.all` dans l'ordre **quêtes** (`select('*, quest_steps(*)')`, `.order('sequence_order')`, `.order('sequence_order', { foreignTable: 'quest_steps' })`), **matériel**, **photos** (patron de `app/pantheon/page.tsx`, sous-étapes à plat dans `steps`) ; chaque erreur **lève** (D4, inchangé). Props : `ReserveClient initialCards={ReserveCard[]} expositionFull photoCountById`.
  - `ReserveClient({ initialCards: ReserveCard[]; expositionFull: boolean; photoCountById?: Record<string, number> })` :
    - `selectedId` + `const selected = initialCards.find(c => c.id === selectedId) ?? null` (patron `PantheonClient`) ;
    - `questsCompleted` / `questsTotal` calculés depuis `card.quests` dans `renderCard` ;
    - chaque `li` contient `<button type="button" aria-label={\`Consulter ${card.name_base}\`} onClick={() => setSelectedId(card.id)} className="block w-full rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">` qui enveloppe `PendingCardArt` (sans `onClick`) ;
    - `{selected && <CardInspector key={selected.id} card={selected} quests={selected.quests} materials={selected.materials} photoCount={photoCountById[selected.id]} expositionFull={expositionFull} onClose={() => setSelectedId(null)} />}` après la page ;
    - retirés : boutons « Exposer » / « Supprimer », `ConfirmDialog`, `handleExpose`, `handleConfirmDelete`, `confirmingCard`, imports de `pickCard`, `deleteCard`, `useToast`, `useTransition`, `deleteCardDescription` ;
    - inchangés : bandeau `Exposition pleine — libère une place.` + lien, tri, filtre, groupement, état vide, mise en page héritée de 0b (`RoomShell` / `RoomHead` si 0b les a posés). La PR 2 remplacera la grille par les chemises, retirera « Grouper par catégorie » et le tri par catégorie, et gardera le nom `Consulter {name_base}` sur son bouton d'ouverture.

- [ ] **Step 1: Mettre à jour `app/reserve/page.test.tsx`** : files de réponses avec matériel (cartes, compte, quêtes, matériel, photos) ; nouvel `it` « erreur sur le matériel → lève » ; « compte les photos » attend aussi `initialCards[0].quests[0].steps` égal aux sous-étapes renvoyées et `materials` filtrés par carte ; le cas vide reste `{ initialCards: [], expositionFull: false, photoCountById: {} }`.
- [ ] **Step 2: Réécrire `components/card/ReserveClient.test.tsx`** : mocks de l'inspecteur (Global Constraints) ; `makeCard` produit un `ReserveCard` (`quests: [quest à 1 entrée]`, `materials: []`) ; supprimer les tests des boutons de grille et de la confirmation ; garder US-03, vide, frise, tri, filtre, groupement ; ajouter :
  - aucun bouton `/^Exposer/` ni `/^Supprimer/` dans la page tant que la fiche est fermée ;
  - `getByRole('button', { name: 'Consulter Gelée' })` existe et `queryByRole('button', { name: /^Gelée — / })` est absent (contrat E-08) ;
  - clic `Consulter Gelée` → `getByRole('dialog', { name: 'Inspecteur : Gelée' })` ; « Fermer l'inspecteur » → dialogue absent ;
  - `expositionFull` + fiche ouverte → bouton `Exposer Gelée · complet` en `aria-disabled="true"`, et `getAllByText('Exposition pleine — libère une place.')` de longueur 1 ;
  - `photoCountById={{ c1: 2 }}` → menu `Actions de la carte` → « Supprimer… » → la confirmation annonce `ses 2 photos du journal` ;
  - fiche ouverte puis `rerender` avec `initialCards` sans la carte → plus de dialogue, aucune erreur (Review Focus 4).
- [ ] **Step 3: Lancer** `npx vitest run app/reserve components/card/ReserveClient.test.tsx` — attendu : FAIL.
- [ ] **Step 4: Implémenter** `app/reserve/page.tsx` puis `ReserveClient.tsx` selon l'Interface.
- [ ] **Step 5: Relancer** `npx vitest run` et `npx tsc --noEmit` — attendu : PASS.
- [ ] **Step 6: Commit** `feat: reserve opens the read-only inspector, grid buttons removed (#191, #192)` (`git add types/index.ts app/reserve components/card/ReserveClient.*`).

### Task 7: Parcours e2e

**Files:**
- Modify: `e2e/card-lifecycle.spec.ts`, `e2e/core-loop.spec.ts`, `e2e/dormant-cards.spec.ts`, `e2e/touch-targets.spec.ts`, `e2e/journal.spec.ts`

**Interfaces:**
- Consumes: les noms accessibles des Global Constraints. Ouverture depuis la Réserve : `page.getByRole('button', { name: 'Consulter {nom}' }).click()` puis `const inspector = page.getByRole('dialog', { name: 'Inspecteur : {nom}' })`. Suppression : `inspector.getByRole('button', { name: 'Actions de la carte' }).click()` puis `page.getByRole('menuitem', { name: 'Supprimer…' }).click()` puis `page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer définitivement' })`.

- [ ] **Step 1: `card-lifecycle.spec.ts`** :
  - E-06 : garder l'assertion du bandeau ; ouvrir `Consulter En attente` ; `inspector.getByRole('button', { name: 'Exposer En attente · complet' })` `toBeDisabled()` **et** `toHaveAttribute('aria-disabled', 'true')` ; texte de la raison visible.
  - E-08 : garder les deux assertions actuelles (aucun bouton `/^Gelée — /`, aucune case dans `main [role="list"] > li`) ; puis ouvrir `Consulter Gelée` : `inspector.getByRole('checkbox')` a au moins 1 élément et chacun `toBeDisabled()` (boucle sur `count()`) ; `inspector.getByRole('button', { name: 'Modifier les quêtes' })` à 0.
  - E-09a : parcours par la fiche et le menu, puis `expect(page.getByText('À supprimer')).toHaveCount(0)`.
  - E-07 : à la Réserve, ouvrir `Consulter Bascule`, cliquer `inspector.getByRole('button', { name: 'Exposer Bascule' })`, attendre `page.getByText('Bascule')` à 0 (la fiche se démonte avec la carte).
  - E-09c : remplacer `inspector.getByRole('button', { name: 'Supprimer' })` (deux fois) par le chemin du menu ; le reste inchangé.
- [ ] **Step 2: `core-loop.spec.ts`** : ouvrir `Consulter Carte à finir` avant `Exposer Carte à finir` (cliqué dans la fiche). **`dormant-cards.spec.ts`** : ouvrir `Consulter Projet ressorti` avant le `Promise.all`, dont le clic devient `page.getByRole('dialog', { name: /Inspecteur/ }).getByRole('button', { name: 'Exposer Projet ressorti' })`.
- [ ] **Step 3: `touch-targets.spec.ts`**, test « boutons Exposer et Supprimer (Réserve) » renommé « actions de la fiche (Réserve) ≥44px » : ouvrir `Consulter Cible tactile DECK` ; hauteur ≥ 44 pour `Exposer Cible tactile DECK` ; largeur et hauteur ≥ 44 pour `Actions de la carte` ; après ouverture du menu, hauteur ≥ 44 pour le `menuitem` « Supprimer… ». Mettre à jour le commentaire d'en-tête.
- [ ] **Step 4: `journal.spec.ts`**, test « Panthéon : ajout autorisé… » : remplacer `page.getByRole('button', { name: 'Supprimer', exact: true })` par le chemin du menu ; le reste inchangé.
- [ ] **Step 5: Vérifier** `npx tsc --noEmit` et `npx playwright test --list` — attendu : compilation sans erreur, les specs modifiées listées. `git grep -n "name: 'Supprimer', exact: true\|name: 'Supprimer' })" e2e` ne renvoie plus que les suppressions de quête, de sous-étape et de photo.
- [ ] **Step 6: Commit** `test: e2e journeys through the read-only inspector (#192)`.

### Task 8: Documentation et vérification finale

**Files:**
- Modify: `SPECS_FONCTIONNELLES.md`, `docs/INVENTAIRE_FONCTIONNEL.md`, `docs/features/journal-photo.md`, `components/card/CLAUDE.md`

**Interfaces:** aucune.

- [ ] **Step 1: `SPECS_FONCTIONNELLES.md`** : US-02 « When » → « il ouvre une carte en `DECK` (fiche en lecture seule) et clique sur « Exposer » » ; US-03 « Then » → « dans la fiche, « Exposer » est indisponible et dessiné (« Exposer · complet », cadenas) avec sa raison écrite au-dessus et un lien vers l'Exposition → la grille n'affiche qu'un message « Exposition pleine — libère une place » avec un lien… » (suite inchangée) ; RG-03 : ajouter « La fiche d'une carte `DECK` s'ouvre depuis la Réserve en lecture seule : cases désactivées, ni édition, ni découpage, ni régénération complète ; seules « Exposer » et « Supprimer » y agissent (#192). » ; RG-06 : ajouter « La suppression se lance depuis le menu « ⋯ » de la fiche (Réserve, Panthéon), puis confirmation. » ; RG-23 : « Onglet « Journal » de l'inspecteur (Exposition et Panthéon ; consultable sans écriture depuis la Réserve) ».
- [ ] **Step 2: `docs/INVENTAIRE_FONCTIONNEL.md`** §1.6 : « Exposer » et « Supprimer » → « depuis la fiche (#192) », « Ouvrir une carte » → « Fiche en lecture seule (RG-03) », statut ✅ ; dans le tableau de l'inspecteur, ligne « Panthéon | « Supprimer » » → « menu « ⋯ » de la fiche (Réserve et Panthéon), avec `ConfirmDialog` », et ligne « Panthéon | Lecture seule » → « Réserve / Panthéon » (garde client `canEdit`).
- [ ] **Step 3: `docs/features/journal-photo.md`**, puce « Statut » : ajouter « en `DECK`, le journal se consulte depuis la fiche de la Réserve (lecture non gardée par statut, `listCardPhotos`), sans ajout, légende ni suppression ».
- [ ] **Step 4: `components/card/CLAUDE.md`** :
  - entrée « `CardInspector` ouvert pour une carte `ARCHIVED` (Panthéon) » : remplacer « il ne l'était jamais pour `DECK` (Réserve n'a pas de bouton d'ouverture) » par un renvoi à la nouvelle entrée ;
  - nouvelle entrée **« Fiche en lecture seule depuis la Réserve et le Panthéon (issue #192) »**, qui dit :
    - actions déduites de `card.status` par `inspectorRules` (`lib/inspector-rules.ts`) ; seule prop ajoutée `expositionFull` ; ni `context` ni callbacks ;
    - `canEdit` est la seule condition des coches ; `readOnly` ne pilote plus que les onglets de stade (en `DECK`, les stades verrouillés restent visibles et désactivés) ;
    - « Régénérer toute la carte » gardé par `canEdit` ; « Générer l'illustration » permis en `DECK` (RG-13) ; journal consultable, jamais modifiable ;
    - noms accessibles : `Consulter {nom}`, `Exposer {nom}`, `Exposer {nom} · complet` (`aria-disabled` + `aria-describedby`), `Actions de la carte`, `Supprimer…` ;
    - `QuestActionsMenu` : `ariaLabel` (nom du bouton et du menu), `triggerClassName` (couleur du déclencheur sur fond sombre), entrées `tone: 'danger'` et `ariaLabel` (nom du `menuitem`, texte visible = `label`) ; ce plan en est le seul auteur ;
    - `ReserveCard` déclaré une seule fois dans `types/index.ts` ; la page de la Réserve charge quêtes (avec sous-étapes), matériel et photos ;
    - pas de `disabled` ni d'`aria-disabled` pendant l'envoi d'« Exposer » (0b dessinerait l'état indisponible) ;
    - la Réserve redérive la carte de `initialCards` (patron Panthéon) : l'inspecteur se démonte quand elle part ; le focus retombe alors sur `body` (limite laissée à la PR 2) ;
    - tests : `inspector-rules.test.ts`, describes « fiche gelée », « Exposer depuis la fiche » et suppression de `CardInspector.test.tsx`, `ReserveClient.test.tsx`, e2e E-06 à E-09c ;
  - entrée « Cartes assoupies » : à « Réserve pleine (US-03) », ajouter « la fiche dessine « Exposer · complet » avec sa raison » ;
  - entrée Dodojo : garder « Pantheon et Réserve ne passent pas `dodojo` ».
- [ ] **Step 5: Vérifier** `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npx playwright test --list` — tous verts.
- [ ] **Step 6: Commit** `docs: read-only inspector from the reserve and the pantheon (#192)`.

---

## Choix du plan (à relire)

1. **Pas de prop `context`, pas de callbacks `onExpose` / `onDelete`.** RG-03 et RG-06 sont des règles de statut ; une prop de salle pourrait les contredire (une `DECK` ouverte avec `context="exposition"`). `CardInspector` appelle déjà `deleteCard` : y ajouter `pickCard` garde ensemble confirmation, attente, erreur et toast. Les parents ferment l'inspecteur en redérivant la carte de leur liste (patron Panthéon, #110). Seule prop ajoutée : `expositionFull?: boolean`.
2. **Ouverture depuis la Réserve par un bouton qui enveloppe la carte**, nommé `Consulter {name_base}`, plutôt que rendre `CardBase` cliquable en `DECK` : le contrat E-08 (aucun bouton `/^Gelée — /`) tient, et `CardBase` ne change pas avant #195.
3. **Menu « ⋯ » de carte = coquille `QuestActionsMenu`** (nom complet par `ariaLabel`, entrée `tone: 'danger'` ; `triggerClassName` et `ariaLabel` d'entrée livrés en même temps pour les PR 1 et 6), placé dans l'en-tête comme dans le prototype. Rien n'est rendu en `HAND`. Une carte complétée pendant que la fiche est ouverte à l'Exposition (snapshot `ARCHIVED`, `archivedNotice`) garde la suppression, comme aujourd'hui avec le bouton.
4. **Journal photo d'une carte `DECK` : consultable, jamais modifiable.** RG-23 interdit l'écriture en `DECK` ; la lecture n'est pas gardée par statut côté serveur (`listCardPhotos` : « lire n'est pas une interaction (RG-03) ») et `CardInspector` passe déjà `canEdit={false}` à `CardJournal` en `DECK`. Pas une question de produit nouvelle ; la spec est précisée (RG-23, fiche journal).
5. **En `DECK`, « Générer l'illustration » reste proposé, « Régénérer toute la carte » disparaît.** L'illustration est une relance best-effort (RG-13) qui ne touche ni quêtes ni matériel, et une carte née en Réserve (RG-01a) n'a pas d'autre chemin de relance. La régénération complète réécrit les quêtes : gelée.
6. **Textes du prototype repris** (note de gel, raison, « Exposer · complet », « Voir l’Exposition ») ; le sceau et la phrase « Lecture seule » du Panthéon restent à la PR 6.
7. **Limite connue laissée à la PR 2** : après « Exposer » ou une suppression, la carte et son bouton d'ouverture quittent la grille ; `Dialog` ne rend le focus qu'à un élément encore dans le document, donc le focus clavier retombe sur `body`.
