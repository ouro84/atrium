# L'Atelier en établi du graveur (#194, PR c) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer le formulaire de `/atelier` par l'établi du graveur « la plaque témoin » (prototype e3, tour 8), raccordé sans coupure au reveal de la PR b, avec l'indice de cartel dès la soumission.

**Architecture:** Logique pure dans `lib/atelier/etabli.ts` ; le mur du cabinet extrait de `RevealScene` en `CabinetWall` partagé ; `RevealOverlay`/`RevealScene` reçoivent `hint` (cartel) et `entrance` (option `continuous` du moteur) ; l'établi (`components/atelier/etabli/`) remplace `AtelierForm`, avec une passation FLIP de la plaque vers la place exacte de la plaque du graveur.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript strict, CSS Modules + Tailwind v4, Vitest + jsdom + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-10-20-atelier-etabli-issue-194c-design.md`. Source visuelle qui fait foi : `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/194-etabli-plaque-temoin/artists/e3/index.html` (lire en entier avant toute tâche d'UI ; planches `planches/r8/`).

## Global Constraints

- Branche `feat/atelier-etabli-194c` (depuis `main`), commits `type: description` en anglais, messages et docs en français.
- TypeScript strict, aucun `any`, aucun `try/catch` vide.
- Couleurs : jetons uniquement (`--color-reveal-*`, `card-*`, `type-*`, `scrim`, `on-scrim`, `primary`, `on-primary`) ; aucun hex, `oklch()`, `rgb()`, `white`/`black`, `dark:` dans un composant ou un module CSS ; les `reveal-*` sont fixes jour et nuit, jamais surchargés en nuit.
- Animer seulement `transform`/`opacity` (et `translate`/`scale`/`rotate`) ; aucune animation `infinite` ; `prefers-reduced-motion` respecté partout.
- Textes exacts : « Atelier » ; « Décris ton projet : le graveur en tirera ta carte. » ; « Bon de gravure » ; « Titre du projet » ; « Catégorie » ; « Consignes au graveur » ; « Facultatif : rareté, durée, créature » ; « Rareté » ; « Durée » ; « Durée exacte, en heures » ; « Créature » ; « Registre » ; « Un mot au graveur » ; « Graver la carte » ; « Requis : » / « Il manque : » + « le titre », « la catégorie » ; « Donne un titre au projet. » ; « Choisis une catégorie : elle donne son type à la carte. » ; « Changer » ; « L’Atelier compose ta carte… » ; « L’illustration de {nom} est peinte… » ; « Aucune catégorie active. Active-en une dans ton Profil. ».
- Libellés de rareté : `RARITY_LABELS` de `lib/rarity.ts` (« SR — Facile », « SSR — Technique », « UR — Expert », « LR — Maîtrise rare ») ; types : `TYPE_LABELS` de `components/card/CardBase.tsx`.
- Accessibilité : contrôles natifs nommés, cibles ≥ 44 px, champs ≥ 16 px sous 768 px, contraste ≥ 4,5:1, focus visible, clavier complet.
- Corps de `POST /api/generate` identique à celui d'`AtelierForm` (mêmes clés, champs vides omis) ; redirections `HAND` → `/exposition`, `DECK` → `/reserve`.
- `CLAUDE.md` mis à jour dans le commit qui change la convention concernée.

## Review Focus

1. **Échec de génération** : `/api/generate` en erreur ou réseau coupé → l'établi revient avec toute la saisie (titre, catégorie, consignes) et le message en `role="alert"` ; aucun reste du calque de passation. Test : Task 6.
2. **Double soumission** : Entrée dans le titre ou double clic pendant la passation → un seul `fetch`. Test : Task 6.
3. **Durée hors bornes ou virgule** : « 0 », « 250 », « 6,5 », champ vidé → PV « — PV » et pas de `durationHours` envoyé hors (0 ; 200] ; « 6,5 » accepté (65 PV). Test : Task 1.
4. **Aucune catégorie active / plus de 10** : message et lien `/profil` ; avec 14 catégories la liste reste utilisable et le bon défile. Test : Task 5.
5. **Mouvement réduit** : aucune translation, passation en fondu, overlay monté aussitôt ; raccord sans flash de la plaque. Test : Task 7.

---

### Task 1: Logique pure de l'établi

**Files:**
- Create: `lib/atelier/etabli.ts`
- Test: `lib/atelier/etabli.test.ts`
- Modify: `lib/reveal.ts` (export du type `RevealHint`)

**Interfaces:**
- Produces:
  - `export type RevealHint = { typeLabel: string; rarity?: CardRarity }` (dans `lib/reveal.ts`).
  - `export const ETABLI_FAMILIES: readonly { value: 'animal-reel' | 'animal-fantastique' | 'objet-mecanique' | 'mineral-elemental'; short: string; full: string }[]` (Bête/Animal réel, Chimère/Animal fantastique, Automate/Objet ou machine animé, Élément/Minéral ou élémental).
  - `export const ETABLI_REGISTERS: readonly { value: 'mignon' | 'brut' | 'noble'; label: string }[]` (Attachant, Grossier, Impassible).
  - `export function parseHours(raw: string): number | null` (accepte la virgule ; `null` si vide, non fini, ≤ 0 ou > 200).
  - `export function pvForHours(hours: number | null): number | null` (`Math.round(h * 10)`).
  - `export type MissingField = 'title' | 'category'` ; `export function missingFields(title: string, category: string | null): MissingField[]` ; `export function needText(missing: MissingField[], alert: boolean): string` (« Requis : le titre, la catégorie » / « Il manque : la catégorie » ; `''` si rien).
  - `export interface EtabliFields { title: string; category: string; rarity: CardRarity | ''; hoursRaw: string; comment: string; family: string; register: string }` ; `export function buildGeneratePayload(f: EtabliFields): { title: string; category: string; rarity?: string; durationHours?: number; comment?: string; creatureFamily?: string; creatureRegister?: string }` (trim du titre et du commentaire ; champs vides omis ; `durationHours` = `parseHours`).
  - `export function etabliHint(category: Pick<Category, 'element'> | null, rarity: CardRarity | ''): RevealHint | null`.

- [ ] **Step 1: Write the failing tests** — `parseHours('6')` 6, `('6,5')` 6.5, `('')` null, `('0')` null, `('250')` null, `('abc')` null ; `pvForHours(6.5)` 65, `(null)` null ; `missingFields('', null)` `['title','category']`, `(' x ', 'Tech')` `[]` ; `needText(['title','category'], false)` « Requis : le titre, la catégorie », `(['category'], true)` « Il manque : la catégorie », `([], true)` `''` ; `buildGeneratePayload` minimal → `{ title, category }` exactement (aucune autre clé), complet → toutes les clés, `hoursRaw: '0'` → pas de `durationHours` ; `etabliHint({ element: 'FIRE' }, 'LR')` → `{ typeLabel: 'Feu', rarity: 'LR' }`, `('', …)` sans `rarity`, `(null, 'LR')` → `null`.
- [ ] **Step 2: Run** `npx vitest run lib/atelier/etabli.test.ts` → FAIL (module absent).
- [ ] **Step 3: Implement** `lib/atelier/etabli.ts` (import `TYPE_LABELS` : s'il ne peut pas venir de `components/card/CardBase.tsx` sans tirer un composant client dans `lib/`, déplacer `TYPE_LABELS` dans `lib/card-types.ts` et le réexporter de `CardBase.tsx`, sans changer ses imports existants).
- [ ] **Step 4: Run** `npx vitest run lib/atelier/etabli.test.ts` → PASS ; `npx tsc --noEmit` → 0 erreur.
- [ ] **Step 5: Commit** `feat: etabli pure logic (payload, hours, hint) (#194)`.

### Task 2: `CabinetWall` partagé

**Files:**
- Create: `components/atelier/CabinetWall.tsx`, `components/atelier/CabinetWall.module.css`, `components/atelier/CabinetWall.test.tsx`
- Modify: `components/atelier/RevealScene.tsx`, `components/atelier/RevealScene.module.css`, `components/atelier/RevealScene.module.css.test.ts`

**Interfaces:**
- Produces: `export function CabinetWall({ className }: { className?: string }): JSX.Element` — rend `<div aria-hidden="true">` avec enduit bas, enduit haut, atelier (respiration finie), vignette, à l'identique du mur actuel de `RevealScene`.

- [ ] **Step 1: Write the failing test** — `CabinetWall` rend un élément `aria-hidden="true"` contenant 4 calques ; `RevealScene.module.css.test.ts` : les garde-fous (jetons seuls, keyframes transform/opacity, aucune `infinite`, respirations coupées en mouvement réduit et à l'état final) s'appliquent aussi à `CabinetWall.module.css`.
- [ ] **Step 2: Run** `npx vitest run components/atelier` → FAIL.
- [ ] **Step 3: Implement** — déplacer `.wall`, `.plasterLo`, `.plasterHi`, `.room` (+ `::after`, keyframes, règles de pause à l'état final `[data-step='final']` et `prefers-reduced-motion`), `.vignette` vers `CabinetWall.module.css` ; la pause « état final » du `.room` est pilotée par un sélecteur sur un ancêtre (`:global([data-step='final']) .room`) pour rester vraie dans la scène ; `RevealScene` rend `<CabinetWall className={styles.wall} />`.
- [ ] **Step 4: Run** `npx vitest run components/atelier` → PASS (tous les tests de la scène inchangés). Capture `/dev/reveal-lab` avant/après au même instant (bureau, 390 px) : identiques à l'œil.
- [ ] **Step 5: Commit** `refactor: extract the cabinet wall from RevealScene (#194)`.

### Task 3: Reveal — indice de cartel, statut nommé, entrée continue

**Files:**
- Modify: `lib/engraving/timeline.ts` (+ test), `components/atelier/RevealScene.tsx`, `components/atelier/RevealScene.module.css`, `components/atelier/RevealOverlay.tsx`, `components/atelier/engraving/engine.ts` (+ `engine.test.ts`), `components/dev/RevealLabClient.tsx` (+ test), tests `RevealScene.test.tsx`, `RevealOverlay.test.tsx`

**Interfaces:**
- Consumes: `RevealHint` (Task 1).
- Produces:
  - `STATUS_COPY = { composing: 'L’Atelier compose ta carte…' }` et `export function paintingStatus(name: string): string` → `L’illustration de ${name} est peinte…`.
  - `RevealSceneProps` + `hint?: RevealHint` + `entrance?: 'fade' | 'continuous'` ; `RevealOverlayProps` + `hint?: RevealHint` + `entrance?: 'fade' | 'continuous'` (transmis à la scène).
  - `new EngravingEngine(refs, { reduced: boolean; continuous?: boolean })`.

- [ ] **Step 1: Write the failing tests**
  - `timeline.test.ts` : `paintingStatus('Gelée')` = « L’illustration de Gelée est peinte… ».
  - `RevealScene.test.tsx` : `card={null}` + `hint={{ typeLabel: 'Feu', rarity: 'LR' }}` → le cartel contient « LR — Maîtrise rare · Feu » ; `hint={{ typeLabel: 'Feu' }}` → « Feu » ; sans `hint` → cartel vide (comportement PR b) ; carte connue → le texte de la carte (`cartelText(card.rarity, …)`) est présent et le statut vaut `paintingStatus(card.name_base)` ; aucun « PV » dans le statut.
  - `engine.test.ts` : `continuous: true` → après `waiting('composing')`, aucune animation d'entrée n'est demandée sur `crop`, `shadow`, `feston`, `iGuide` (espionner `Element.prototype.animate` du banc jsdom existant), et ces éléments sont visibles (`opacity` non nulle, `iGuide` sans `scaleX(0)`) ; `continuous` absent → comportement actuel.
  - `RevealOverlay.test.tsx` : `hint` et `entrance` sont transmis à la scène.
- [ ] **Step 2: Run** `npx vitest run components/atelier lib/engraving components/dev` → FAIL.
- [ ] **Step 3: Implement**
  - Scène : un élément `iHint` dans `.iRow`, frère de `iText`, rendu seulement si `hint` ; texte `hint.rarity ? cartelText(hint.rarity, hint.typeLabel) : hint.typeLabel`, encre `on-scrim` (`--color-reveal-status`) ; CSS : sous `.scene[data-step='painting']`, `iHint` passe à `opacity: 0` (transition 500 ms, délai 400 ms) pendant que le moteur fait entrer `iText` (délai 700 ms) ; `iText` et `iHint` superposés (même grille, `grid-area: 1/1`). Aucun changement du moteur pour l'indice (Q14).
  - Statut : `card === null ? STATUS_COPY.composing : paintingStatus(card.name_base)`.
  - Moteur : option `continuous` lue au constructeur ; dans `waiting('composing')`, si `continuous`, poser `opacity: 1` (et `transform: none` sur `iGuide`) au lieu des quatre `animate` d'entrée.
  - `RevealLabClient` : deux contrôles, « Indice » (aucun, type, type + rareté) et « Entrée » (fondu, continue), passés à la scène.
- [ ] **Step 4: Run** `npx vitest run components/atelier lib/engraving components/dev` → PASS ; `npx tsc --noEmit`.
- [ ] **Step 5: Commit** `feat: reveal cartel hint, named status and continuous entrance (#194)`.

### Task 4: Jetons de l'écritoire

**Files:**
- Modify: `app/globals.css` (bloc `@theme static`, à côté des `--color-reveal-*`), `lib/__tests__/design-contrast.test.ts`

**Interfaces:**
- Produces: `--color-reveal-desk` (fond du bon), `--color-reveal-desk-2` (survol), `--color-reveal-desk-field` (fond de champ), `--color-reveal-desk-rule` (filet), `--color-reveal-desk-muted` (texte secondaire), `--color-reveal-mark` et `--color-reveal-mark-hi` (losange et filet d'or), valeurs en `color-mix` des jetons existants, reprises du bloc « Tour 5 » du prototype (`--e-paper*`, `--e-field`, `--e-rule`, `--e-muted`, `--e-mark*`).

- [ ] **Step 1: Write the failing tests** — `design-contrast.test.ts` : jetons déclarés ; jamais surchargés en nuit (le test existant `reveal-` les couvre) ; paires ≥ 4,5:1 : `on-scrim` sur `reveal-desk`, `on-scrim` sur `reveal-desk-field`, `reveal-desk-muted` sur `reveal-desk`, `reveal-mark-hi` sur `reveal-desk` ; `card-ink` sur `card-paper` (billet) existe déjà ou est ajoutée.
- [ ] **Step 2: Run** `npx vitest run lib/__tests__/design-contrast.test.ts` → FAIL.
- [ ] **Step 3: Implement** les jetons ; si une paire échoue, foncer le fond ou éclaircir l'encre jusqu'au seuil (pas d'exception au test).
- [ ] **Step 4: Run** le test → PASS.
- [ ] **Step 5: Commit** `feat: writing-desk tokens for the etabli (#194)`.

### Task 5: Plaque témoin et bon de gravure

**Files:**
- Create: `components/atelier/etabli/EtabliPlate.tsx`, `components/atelier/etabli/EtabliSheet.tsx`, `components/atelier/etabli/glyphs.tsx`, `components/atelier/etabli/Etabli.module.css`, tests `EtabliPlate.test.tsx`, `EtabliSheet.test.tsx`, `Etabli.module.css.test.ts`

**Interfaces:**
- Consumes: Task 1 (options, `pvForHours`, `needText`), Task 4 (jetons).
- Produces (props contrôlées, aucun réseau) :
  - `EtabliPlate({ title, onTitleChange, titleError, typeLabel, typeKey, rarity, pv, family, register, compact, onExpand, titleRef }: { title: string; onTitleChange: (v: string) => void; titleError: string | null; typeLabel: string | null; typeKey: CardType | null; rarity: CardRarity | ''; pv: number | null; family: string; register: string; compact: boolean; onExpand: () => void; titleRef: Ref<HTMLTextAreaElement> })`.
  - `EtabliSheet({ categories, values, onChange, optionsOpen, onToggleOptions, need, needAlert, categoryError, submitError, onSubmit, busy })` avec `values: EtabliFields` (Task 1) et `onChange: (patch: Partial<EtabliFields>) => void` ; rend le `<form>` (le `textarea` du titre est dans la plaque mais rattaché au formulaire par `form="etabli-form"`).
  - `glyphs.tsx` : `PunchGlyph({ glyph }: { glyph: string })` (SVG du prototype, `aria-hidden`).

- [ ] **Step 1: Write the failing tests**
  - Plaque : sans type → « type à venir » ; `typeLabel='Feu'` → pastille « Feu » ; `pv=60` → « 60 PV », `null` → « — PV » ; `rarity='LR'` → `data-rar="LR"` et « LR » dans la fenêtre ; `family`/`register` → deux glyphes ; le titre est un `textarea` nommé « Titre du projet », `maxLength` 80, `required` ; `titleError` affiché en `role="alert"` ; `compact` → bouton « Agrandir la plaque pour modifier le titre » qui appelle `onExpand`.
  - Bon : groupe « Catégorie » avec un radio par catégorie ; choisir « Cuisine » appelle `onChange({ category: 'Cuisine' })` ; avec `values.category` et `optionsOpen`, une seule rangée visible et un bouton « Changer » ; bouton « Consignes au graveur » `aria-expanded` ; groupes « Rareté » (Libre, SR, SSR, UR, LR), « Créature » (5), « Registre » (4) ; `range` « Durée » avec `aria-valuetext` « libre, l’Atelier décide » puis « 6 heures, 60 PV » ; `number` « Durée exacte, en heures » ; `textarea` « Un mot au graveur » `maxLength` 500 et compteur « 0 / 500 » ; ligne `need` ; `submitError` en `role="alert"` ; bouton `type="submit"` « Graver la carte » ; `categories=[]` → « Aucune catégorie active. Active-en une dans ton Profil. » et lien vers `/profil` ; 14 catégories → 14 radios.
  - CSS : `Etabli.module.css` sans couleur littérale, keyframes transform/opacity seuls, aucune `infinite`, un bloc `prefers-reduced-motion`.
- [ ] **Step 2: Run** `npx vitest run components/atelier/etabli` → FAIL.
- [ ] **Step 3: Implement** — porter la mise en page et les états du prototype (tour 8 : règles « r7 » et « r8 » comprises), mobile d'abord (`md:` / `@media (min-width: 768px)` pour le bureau), sans les éléments retirés par le prototype (colonne « Sur la plaque », `.how`). Positionnement par grille et flex dans le flux de la page (pas les `top` en pixels absolus du prototype) ; la vignette mobile est un état (`compact`) du même élément plaque. Pas d'image de plaque d'attente (`plaque-attente.png` n'existe que pour le banc) : la plaque est le cuivre verni en CSS, comme la plaque de la scène avant son canvas.
- [ ] **Step 4: Run** `npx vitest run components/atelier/etabli` → PASS ; `npx tsc --noEmit`.
- [ ] **Step 5: Commit** `feat: etabli plate and engraving order sheet (#194)`.

### Task 6: Le conteneur `Etabli` et la page

**Files:**
- Create: `components/atelier/etabli/Etabli.tsx`, `components/atelier/etabli/Etabli.test.tsx`
- Modify: `app/atelier/page.tsx`
- Delete: `components/atelier/AtelierForm.tsx`, `components/atelier/AtelierForm.test.tsx` (leurs cas utiles passent dans `Etabli.test.tsx`)

**Interfaces:**
- Consumes: Tasks 1, 3, 5 ; `RevealOverlay` (`request`, `onComplete`, `onError`, `onSkip`, `hint`, `entrance`).
- Produces: `export function Etabli({ categories }: { categories: Category[] }): JSX.Element` ; `EtabliHandoff` est un appel interne défini en Task 7 (ici, montage direct de l'overlay).

- [ ] **Step 1: Write the failing tests** (`fetch` simulé, `RevealOverlay` réel ou doublé comme dans l'ancien test d'`AtelierForm`)
  - Soumission vide → aucun `fetch`, « Il manque : le titre, la catégorie », focus sur « Titre du projet » ; titre seul → focus sur le premier radio de catégorie.
  - Soumission valide minimale → un `fetch` `POST /api/generate` au corps `{ title, category }` exact ; avec LR, 6 h, Chimère, Impassible, commentaire → corps complet.
  - Double soumission (Entrée dans le titre puis clic) → un seul `fetch`.
  - `RevealOverlay` reçoit `hint={{ typeLabel: 'Feu', rarity: 'LR' }}` et `entrance="continuous"`.
  - Réponse `{ error }` ou rejet réseau → overlay démonté, bon visible, saisie intacte, message en `role="alert"` (« Impossible de contacter le serveur. Vérifie ta connexion. » pour le réseau).
  - Fin (`onComplete`/`onSkip`) → `router.push('/exposition')` pour `HAND`, `'/reserve'` pour `DECK`.
  - Choisir une catégorie annonce le type (`aria-live`) ; mobile : focus dans le bon → plaque `compact` ; « Agrandir la plaque… » → plaque grande et focus sur le titre.
- [ ] **Step 2: Run** `npx vitest run components/atelier` → FAIL.
- [ ] **Step 3: Implement** `Etabli` (état contrôlé, `buildGeneratePayload`, mêmes `fetch` et messages qu'`AtelierForm`, garde `busy`, bon monté et masqué sous l'overlay) et `app/atelier/page.tsx` → `<Etabli categories={…} />`. Le cabinet (`CabinetWall`) est rendu en calque fixe de la page, sous le contenu ; le contenu respecte `--app-bottom-inset`.
- [ ] **Step 4: Run** `npx vitest run components/atelier app` → PASS ; `npx tsc --noEmit` ; `npm run lint`.
- [ ] **Step 5: Commit** `feat: Atelier page becomes the engraver's workbench (#194)`.

### Task 7: La passation

**Files:**
- Create: `components/atelier/etabli/EtabliHandoff.tsx`, `components/atelier/etabli/EtabliHandoff.module.css`, `components/atelier/etabli/EtabliHandoff.test.tsx`
- Modify: `components/atelier/etabli/Etabli.tsx`, `components/atelier/RevealScene.module.css.test.ts` (comparer la géométrie du fantôme)

**Interfaces:**
- Consumes: `CabinetWall` (Task 2), `EtabliPlate` (Task 5), géométrie `--reveal-*` de `RevealScene.module.css`.
- Produces: `EtabliHandoff({ from, plate, hint, reducedMotion, onArrived }: { from: DOMRect; plate: ReactNode; hint: RevealHint | null; reducedMotion: boolean; onArrived: () => void })` — calque fixe plein écran (`z-index: var(--z-modal)`, `aria-hidden`), mur, fantôme de géométrie (même bloc `--reveal-cw|scale|gap|insc-h|col-h|top` et mêmes paliers `@media` que `.scene`), plaque animée en FLIP de `from` vers le rectangle du fantôme (`transform` seul ; 920 ms sous 768 px, 950 ms au-dessus, `cubic-bezier(.4, 0, .2, 1)`), cartel de l'indice et statut à la place de ceux de la scène ; `onArrived` à la fin (immédiat en mouvement réduit, fondu 200 ms).

- [ ] **Step 1: Write the failing tests** — jsdom sans `Element.animate` : `onArrived` est appelé (au plus tard au tick suivant) ; avec un `animate` simulé, une seule animation `transform` sur la plaque et `onArrived` à sa fin ; `reducedMotion` → aucune animation `transform` ; le calque est `aria-hidden` ; `RevealScene.module.css.test.ts` : le bloc de géométrie et ses `@media` d'`EtabliHandoff.module.css` sont identiques à ceux de `.scene`.
- [ ] **Step 2: Run** `npx vitest run components/atelier` → FAIL.
- [ ] **Step 3: Implement** ; dans `Etabli`, à la soumission valide : mesurer la plaque, monter `EtabliHandoff`, effacer le reste ; à `onArrived`, monter `RevealOverlay` puis retirer le calque au rendu suivant. Les marques de la plaque témoin ne sont pas portées par la scène : elles disparaissent quand la plaque du moteur apparaît (fondu de 360 ms du canvas), décision (a).
- [ ] **Step 4: Run** `npx vitest run components/atelier` → PASS. Vérification visuelle sur GPU réel (Chromium `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`, `deviceScaleFactor: 2`, `GENERATE_MOCK_MODE=true`) : captures à 0,3 / 0,9 / 1,8 / 3 s après la soumission, 390 × 844 et 1440 × 900 ; aucun saut de position ni de taille de la plaque au montage de l'overlay, aucun flash du mur, nav et onglets effacés.
- [ ] **Step 5: Commit** `feat: seamless handoff from the workbench plate to the engraver (#194)`.

### Task 8: e2e

**Files:**
- Modify: `e2e/smoke.spec.ts`, `e2e/reveal-overlay.spec.ts`
- Create: `e2e/atelier-etabli.spec.ts` (sans LLM : aucune soumission valide)

**Interfaces:**
- Consumes: noms accessibles des Tasks 5 et 6 (spec §6).

- [ ] **Step 1:** Remplacer les sélecteurs (spec §6) : `getByRole('group', { name: 'Catégorie' }).getByRole('radio', { name: 'Tech' }).check()` ; `getByRole('button', { name: 'Graver la carte' })` ; `getByRole('button', { name: /Consignes au graveur/ })` ; `getByRole('group', { name: 'Rareté' }).getByRole('radio', { name: 'UR' }).check()` ; `getByLabel('Durée exacte, en heures').fill('5')`. Dans `reveal-overlay.spec.ts`, la première catégorie : `getByRole('group', { name: 'Catégorie' }).getByRole('radio').first().check()`.
- [ ] **Step 2:** `atelier-etabli.spec.ts` (390 × 844 et 1440 × 900) : titre de salle `heading` « Atelier » ; soumission vide → « Il manque : le titre, la catégorie » et aucun dialogue ; choisir une catégorie → pastille du type visible sur la plaque ; consignes ouvertes avec LR → `data-rar="LR"` sur la plaque ; toutes les cibles interactives ≥ 44 px (même mesure que `touch-targets.spec.ts`) ; aucun défilement horizontal.
- [ ] **Step 3: Run** `npx playwright test e2e/atelier-etabli.spec.ts` → PASS (serveur de dev ; `reveal-overlay.spec.ts` avec `GENERATE_MOCK_MODE=true`, port 3000, une relance une fois le serveur chaud).
- [ ] **Step 4: Commit** `test: e2e for the etabli and updated Atelier selectors (#194)`.

### Task 9: Documentation et recette

**Files:**
- Modify: `CLAUDE.md` (paragraphe « Reveal de l'Atelier » : l'établi, `hint`, `entrance`, `paintingStatus`, `CabinetWall`, passation, contrôles hors primitives `Field`, mention de `RoomTitle` « pas l'Atelier » maintenue avec sa raison), `DESIGN.md` (section Atelier), `components/atelier` : commentaires d'en-tête, `docs/INVENTAIRE_FONCTIONNEL.md` (écran Atelier) si une ligne le décrit, issue #194 (cocher la case « forge et indices », lien vers la PR).

- [ ] **Step 1:** Mettre à jour les documents ci-dessus (pièges découverts pendant l'exécution compris).
- [ ] **Step 2: Run** `npx vitest run` (suite complète), `npx tsc --noEmit`, `npm run lint`, `npm run build` → tout vert.
- [ ] **Step 3: Commit** `docs: Atelier workbench, reveal hint and handoff (#194)`.
- [ ] **Step 4:** Push, PR « feat: Atelier, établi du graveur (#194, PR c) » qui ferme #194 ; CI verte ; recette du propriétaire sur la preview avec le vrai LLM (une carte en SR forcée, une en LR forcée), captures jointes ; merge en squash après accord de recette.
