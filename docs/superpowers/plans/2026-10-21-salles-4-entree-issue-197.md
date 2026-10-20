# Salles, PR 4 « Entrée » (#197) — plan d'implémentation

> **Pour les agents :** sous-skill requis : superpowers:subagent-driven-development (recommandé) ou superpowers:executing-plans, tâche par tâche. Les étapes utilisent des cases `- [ ]` pour le suivi.

**Objectif :** login, reset du mot de passe et `/offline` deviennent l'Entrée du Cabinet des feuilles : un vestibule (une feuille accrochée dans sa lumière, le mot ATRIUM, la devise) et un billet d'entrée perforé qui porte le formulaire, à portée du pouce sur téléphone ; `/offline` dit « Le musée est fermé » (feuille éteinte, tampon FERMÉ, bouton Réessayer) et son HTML précaché ne dépend que d'une liste blanche de fichiers de ≤ 150 Ko.

**Architecture :** composants propres sous `components/salle/entree/` (CSS Modules pour matière et lumière, Tailwind pour la mise en page, jetons `--color-mat-*`) : `Billet` (talon + perforation + corps), `Stamp`, `Vestibule` (+ `HungSheet`, feuille accrochée rendue par le vrai `CardBack`), `EntreeShell` (`RoomShell` + `Air` + vestibule + emplacement du billet). Les pages `login` et `reset-password` deviennent des composants **serveur** minces qui montent un composant **client** (`LoginBillet`, `ResetBillet`) : la logique Supabase, les états et les textes de contrat sont repris tels quels. L'état du billet (libellé, numéro, mention au crayon, tampon, talon déchiré) est une fonction pure (`billetStub`). Le précache de `/offline` passe par `lib/offline-precache.ts` : liste blanche, budget en octets, révision dérivée des empreintes.

**Tech stack :** Next.js 16 App Router (PWA Serwist, build webpack), React 19.2, TypeScript strict, Tailwind v4, CSS Modules, Vitest 4 + Testing Library (jsdom), Playwright (CI seulement).

**Spec :** `docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md` (§3, §4, §6, §7, §8.5) ; issue #197 (`gh issue view 197`). **Prototype, non suivi par git : lire par chemin absolu, ne rien copier** — `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/concours-salles-2/d/boucle-11/entree.html` (DOM `.door > .vestibule + .ticket-wrap > .ticket [.stub + .perf + .t-body]`, 8 états) ; matières, `.stamp`, `.lamp`, `.mat`, `.bevel` dans `salles.css` du même dossier ; `NOTES.md` (budget d'idle de l'Entrée).

## Global Constraints

- Sous-agent Sonnet en worktree isolé, branche `feat/salles-4-entree` depuis `main` à jour **après le merge de 0c** (0a, 0b et 0c fusionnées ; ordre de fusion de la spec §5 : 0a, 0b, 0c, puis 1, 4 et 5 en parallèle ; la PR ne dépend techniquement que de 0a/0b ; sinon s'arrêter et le signaler). `npm ci` si `node_modules` manque ; ne jamais copier `.env.local`. **Jamais de commit sur `main`, PAS de push**, aucune écriture en base, aucun appel payant, **pas de Playwright en local** (les specs e2e tournent en CI).
- TDD : test rouge, code, vert, commit. Commits en anglais, `type: description`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Contrat de la brique commune (spec §6) : on **consomme** `RoomShell`, `Air`/`AirZone`, `Grain`, `grainPlacement`, `fnv1a`, `Button` restylé, les jetons `--color-mat-*`, le masque `--mat-ink` (0a) et la variable `--mat-crown-img` (0b) tels que 0a/0b les ont livrés ; **aucun autre nom n'est inventé** et **cette PR n'écrit rien dans `app/globals.css`** (voir « Variable consommée » en Tâche 3). Ne pas toucher à la condition de montage de `Wall`/`IdlePause` dans `app/layout.tsx` (fait en 0b).
- Tout est jeton : pas de hex, `oklch()` littéral, `bg-white`, `dark:` dans un composant ; aucun composant ne lit `data-theme` ni `prefers-color-scheme` ; les deux blocs nuit de `app/globals.css` restent textuellement identiques et hors `@layer`. Ne jamais surcharger en nuit `scrim`, `on-scrim`, `card-*`, `type-*`. `body` garde `background-color: var(--color-void)`.
- Tout nouveau bouton passe par `Button`, tout champ par `Field`/`Input` ; **le bouton de soumission garde `type="submit"` explicite** (`Button` vaut `"button"` par défaut ; `e2e/auth.setup.ts`, donc toute la CI e2e, en dépend). Cibles ≥ 44 px. Trois états UI (loading, error, empty) quand ils existent. Les classes Tailwind d'une primitive ne se surchargent que par le suffixe important (`px-0!`).
- **Idle** : animer uniquement `opacity`, `translate`, `rotate`, `scale` ; jamais `filter`, `backdrop-filter`, `mix-blend-mode` sur une règle qui porte une `animation` ; **keyframes écrits en littéral, sans `var()` ni `scale` superflu** (Entrée au téléphone de nuit à 60 images/s sous CPU 4× : `entree.html` boucle 11) ; chaque module CSS qui anime porte un bloc `@media (prefers-reduced-motion: reduce)` qui fige la lumière à un bel instant (≈ 85 % de la crête) et laisse tampon et talon dans leur **état final** ; `html[data-idle="paused"]` est géré par la règle globale de 0b. Jamais de couche animée sur du texte ni sur un recto de carte.
- **Zone d'air de l'Entrée : ≤ 3 couches animées sur téléphone, 6 sur bureau** (Tâche 3 la déclare et la teste).
- Ne pas reproduire du prototype : les `!important` de `.vestibule .hours`, les positions d'air en pixels absolus par largeur, la date `19 octobre 2026`, le deuxième champ « Confirmer le mot de passe » et son message « La confirmation ne correspond pas. » (le reset réel a un seul champ, contrat existant), `D.shell`, la barre « régie », le sélecteur d'état.
- Contrats à préserver (voir Tâches 4 à 6) : `getByLabel('Email')`, `getByLabel('Mot de passe')`, bouton « Se connecter », états `Patiente…`, `role="alert"` « Identifiants invalides. », `role="status"` du lien envoyé, bascule « Mot de passe oublié ? », redirection `router.push('/exposition')` puis `router.refresh()`, reset `minLength={8}` et « Le lien a peut-être expiré. », `metadata` des layouts de `login` et `reset-password` et de `offline` (`app/metadata.test.ts`), `/login` sans navigation « Onglets » (`e2e/responsive.spec.ts`).
- **Piège Serwist** : dès que `additionalPrecacheEntries` est défini (c'est le cas : `/offline`), `globPublicPatterns` est ignoré (`@serwist/next/dist/index.mjs`) : ne jamais y revenir, la liste blanche est explicite.
- Vérification finale : `npm run lint`, `npx tsc --noEmit`, `npx vitest run` verts ; `npm run build` passe et `grep -oE "'url':'[^']*'" public/sw.js` ne liste, parmi `public/`, que la liste de la Tâche 1.

## Review Focus

1. **`/offline` précaché référence des fichiers non précachés** (textures du mur, `stone.png`/`brushed.png` de `CardBack`, lumières) : offline, le texte doit rester lisible sur `surface` sans aucune image. Test : Tâche 2 (`.stub` et `.tBody` posent `background-color` par jeton, jamais une image seule) + capture hors ligne à cache vidé (Tâche 7).
2. **Révision de précache non changée → l'ancienne page offline reste servie.** Test : Tâche 1 (`offlineRevision` change quand un fichier ou la liste change, commence par `offline-v2`, `next.config.ts` n'écrit plus `offline-v1`).
3. **Erreur et focus** : une seule `role="alert"` par écran, `aria-invalid` + `aria-describedby` sur les champs fautifs, focus déplacé sur le `h1` du nouveau billet quand la vue change (le bouton qui avait le focus disparaît). Tests : Tâches 4 et 5.
4. **Clavier virtuel et zoom** : `min-height` jamais `height` sur la porte, aucun `overflow: hidden` sur un ancêtre du formulaire (on écrête l'air par `overflow: clip` sur sa couche), champ focalisé toujours atteignable ; à 320 px de large le tampon passe à la ligne sans rogner le numéro. Tests textuels Tâche 3, vérification manuelle Tâche 7.
5. **Mouvement réduit et hors-onglet** : le tampon et le talon déchiré restent dans leur état final (c'est `.torn`, pas le keyframe, qui porte la pose), la couronne de la feuille est figée allumée, `/offline` ne garde que la feuille éteinte. Tests textuels : Tâches 2 et 3.

---

## Structure des fichiers

| Fichier | Rôle | Tâche |
|---|---|---|
| `lib/offline-precache.ts` (créé) | Liste blanche offline, budget, empreintes, révision, ids de grain du billet | 1 |
| `lib/offline-precache.test.ts` (créé) | Existence, budget, révision, garde textuelle de `next.config.ts` | 1 |
| `next.config.ts` | Consomme le module ; plus de `offline-v1` ; plus d'`atrium/*.webp` | 1 |
| `components/salle/entree/billet.ts` (créé) | `billetStub(kind)` pur : textes et tampon de chaque état | 2 |
| `components/salle/entree/Stamp.tsx` + `Stamp.module.css` (créés) | Tampon à l'encre (masque `--mat-ink`), apparition | 2 |
| `components/salle/entree/Billet.tsx` + `Billet.module.css` (créés) | Talon, perforation, corps ; talon déchiré | 2 |
| `components/salle/entree/entree-air.ts` (créé) | `entreeAir(closed)` : zones d'air et budget de couches | 3 |
| `components/salle/entree/HungSheet.tsx` + `.module.css` (créés) | Feuille accrochée : passe-partout, `CardBack`, couronne | 3 |
| `components/salle/entree/Vestibule.tsx` (créé) | Logo, ATRIUM, devise, horaires (bureau), feuille | 3 |
| `components/salle/entree/EntreeShell.tsx` + `.module.css` (créés) | `RoomShell` + porte (vestibule + emplacement du billet) | 3 |
| `components/salle/entree/LoginBillet.tsx` (créé) | Client : connexion, oubli, lien envoyé | 4 |
| `app/login/page.tsx` | Serveur mince ; `layout.tsx` inchangé | 4 |
| `components/salle/entree/ResetBillet.tsx` (créé), `app/reset-password/page.tsx` | Client reset ; serveur mince | 5 |
| `components/salle/entree/ClosedPanel.tsx` (créé), `app/offline/page.tsx` | « Le musée est fermé » | 6 |
| `e2e/entree.spec.ts` (créé), `e2e/pwa.spec.ts` | Entrée sans session ; texte offline adapté | 6 |
| `CLAUDE.md`, `DESIGN.md` | Auth, PWA, précache, décor | 7 |

Tests existants à adapter (Tâches 4 à 6) : `app/login/login.test.tsx`, `app/login/login.a11y.test.tsx`, `app/reset-password/reset-password.test.tsx` (inchangés dans leurs assertions de contrat, ils servent de filet).

---

### Task 1: Précache offline — liste blanche, budget, révision

**Files:**
- Create: `lib/offline-precache.ts`, `lib/offline-precache.test.ts`
- Modify: `next.config.ts` (lignes 7-35 : liste, entrées, révision)

**Interfaces:**
- Consumes: `grainPlacement(id: string, kind: GrainKind): GrainPlacement` de `lib/salle-grain.ts` (0a) ; seulement des imports **relatifs** (le fichier est chargé par le transpileur de config de Next).
- Produces:
  - `export const BILLET_GRAIN_IDS = { stub: 'entree-talon', body: 'entree-billet' } as const` (Tâche 2 les passe à `<Grain id=… kind="paper">`).
  - `export const OFFLINE_REVISION_BASE = 'offline-v2'` ; `export const OFFLINE_PRECACHE_BUDGET_BYTES = 150 * 1024`.
  - `export function offlinePublicFiles(): string[]` : chemins relatifs à `public/`, sans `/` initial.
  - `export function fileHash(root: string, file: string): string` (md5 hex de `join(root, 'public', file)`).
  - `export function offlineRevision(root: string, files: readonly string[]): string` : `` `${OFFLINE_REVISION_BASE}-${12 premiers hex de md5 de les lignes "<file>:<hash>" triées, jointes par \n}` ``.
  - `export function publicPrecacheEntries(root: string, files: readonly string[]): { url: string; revision: string }[]` (`url: '/' + file`, `revision: fileHash`).

**Liste retenue (choix du plan, à ne pas élargir)** : exactement deux fichiers.
- `grainPlacement(BILLET_GRAIN_IDS.stub, 'paper').src`, sans `/` initial : le papier du billet, **une seule variante pour le talon et le corps**.
- `salles/lumiere/lamp.webp` : la lampe du vestibule, seule lumière qui reste allumée quand le musée est fermé.

Écartés, avec la raison :
- enduit et badigeon du `Wall` (plus de 140 Ko chacun, hors budget) : hors ligne le mur retombe sur `void` + vignette CSS, ce qui dit déjà « l'atrium dans l'ombre » ;
- `crown`, `scallop`, `leaves`, `motes` : feuille éteinte, couches de jour absentes hors ligne ;
- `public/textures/` (`stone.png` 207 Ko, `brushed.png` 77 Ko) : `CardBack` se rend en aplat sans eux ;
- `atrium/day.webp` et `atrium/night.webp` : plus précachés après 0b (spec §6) ; s'ils figurent encore dans `next.config.ts`, les retirer.

Le reste de `public/salles/` est servi hors précache ; le SW le met en cache à l'usage (règle image de `defaultCache`), la liste blanche est le plancher garanti dès l'installation.

- [ ] **Step 1: Écrire le test rouge `lib/offline-precache.test.ts`** (environnement node, `mkdtempSync` pour les cas de révision) :
  - (a) chaque fichier de `offlinePublicFiles()` existe sous `public/`
  - (b) somme des tailles ≤ `OFFLINE_PRECACHE_BUDGET_BYTES`
  - (c) aucun doublon, aucun chemin commençant par `/`, aucun fichier hors `salles/`
  - (d) `offlinePublicFiles()` contient `grainPlacement(BILLET_GRAIN_IDS.stub,'paper').src` **et** `grainPlacement(BILLET_GRAIN_IDS.body,'paper').src` est le même fichier (un seul papier précaché)
  - (e) dans un dossier temporaire, `offlineRevision` change quand le contenu d'un fichier change, change quand on ajoute un fichier à la liste, ne change pas quand on permute la liste, et commence par `offline-v2-`
  - (f) `readFileSync('next.config.ts')` : contient `offline-precache`, ne contient pas `offline-v1`, ne contient pas `globPublicPatterns:` (hors commentaires, retirer `/\/\/.*$/gm`), ne contient plus `atrium/day.webp`.
- [ ] **Step 2: Lancer** `npx vitest run lib/offline-precache.test.ts` — attendu : FAIL (module absent).
- [ ] **Step 3: Implémenter `lib/offline-precache.ts`** selon les signatures ci-dessus (`node:crypto`, `node:fs`, `node:path` ; `offlinePublicFiles` déduplique et trie). Si (d) échoue, **incrémenter le suffixe des deux ids** (`entree-talon-2`, `entree-billet-2`, …) jusqu'à ce que les deux ids tombent sur la même variante (6 variantes : quelques essais) ; ne jamais modifier `grainPlacement`.
- [ ] **Step 4: Câbler `next.config.ts`** (import relatif `import { … } from "./lib/offline-precache"`) :
  - `const PRECACHED_PUBLIC_FILES = offlinePublicFiles()` (le nom est celui que `CLAUDE.md` cite) et `publicPrecacheEntries(process.cwd(), PRECACHED_PUBLIC_FILES)`
  - l'entrée `/offline` devient `{ url: "/offline", revision: offlineRevision(process.cwd(), PRECACHED_PUBLIC_FILES) }`
  - réécrire le commentaire de tête : liste blanche explicite, budget 150 Ko, piège `globPublicPatterns`, « bumper `OFFLINE_REVISION_BASE` si `app/offline/page.tsx` ou ses composants changent »
  - si `next build` refuse l'import TypeScript depuis la config, déplacer le module en `lib/offline-precache.mjs` + `lib/offline-precache.d.mts` (même API) et l'importer de la même façon
- [ ] **Step 5: Lancer** `npx vitest run lib/offline-precache.test.ts` — attendu : PASS. Si (b) échoue (fichiers plus gros que dans le prototype : `paper-N` ≈ 90 Ko, `lamp` ≈ 50 Ko), retirer `lamp.webp` de la liste (le papier seul reste) et le noter dans la PR ; ne jamais relever le budget.
- [ ] **Step 6: Commit** — `git add lib/offline-precache.ts lib/offline-precache.test.ts next.config.ts && git commit -m "feat: offline precache allow-list, budget and derived revision (#197)"`.

---

### Task 2: Billet, tampon, état du billet

**Files:**
- Create: `components/salle/entree/billet.ts`, `Stamp.tsx`, `Stamp.module.css`, `Billet.tsx`, `Billet.module.css`, et les tests `billet.test.ts`, `Billet.test.tsx`, `Billet.module.css.test.ts`

**Interfaces:**
- Consumes: `Grain({ id, kind, className? })` (0a), `BILLET_GRAIN_IDS` (Tâche 1), `fnv1a` (`lib/texture-placement.ts`, exporté par 0a).
- Produces:
  - `export type BilletKind = 'login' | 'login-loading' | 'forgot' | 'sent' | 'reset' | 'offline'`.
  - `export interface BilletStub { label: string; number: string; note: string; stamp: string | null; torn: boolean }`.
  - `export function billetStub(kind: BilletKind): BilletStub`.
  - `Stamp({ children }: { children: string })` : `<span aria-hidden="true">`, encre `--color-mat-stamp`, rotation −4°, masque `--mat-ink` décalé par `fnv1a(children)` (`--ink-x`, `--ink-y`), apparition `pop` une fois.
  - `Billet({ kind, children }: { kind: BilletKind; children: ReactNode })` : rend `div.ticket` (classe `torn` ⇔ `stub.torn`) > `div.stub` (`aria-hidden="true"`, texte du talon + `Stamp` si `stamp`) + `div.tBody` (`<div className=perf aria-hidden>` + `children`). `<Grain>` papier dans le talon (`BILLET_GRAIN_IDS.stub`) et le corps (`.body`).

Textes exacts de `billetStub` (le numéro est décoratif et **constant**, aucune date : la page offline est précachée et le HTML serveur ne doit jamais contenir une valeur du jour) :

| kind | label | number | note | stamp | torn |
|---|---|---|---|---|---|
| `login` | `Billet d’entrée` | `N° 000417` | `Valable de jour comme de nuit` | `null` | non |
| `login-loading` | `Billet d’entrée` | `N° 000417` | `Talon détaché, à conserver` | `COMPOSTÉ` | oui |
| `forgot` | `Demande de duplicata` | `N° 000417-D` | `Pour un billet égaré` | `null` | non |
| `sent` | `Demande de duplicata` | `N° 000417-D` | `Envoyé par email` | `ENVOYÉ` | non |
| `reset` | `Duplicata` | `N° 000417-D` | `Remplace le billet égaré` | `DUPLICATA` | non |
| `offline` | `Billet d’entrée` | `N° 000417` | `Valable à la réouverture` | `FERMÉ` | non |

- [ ] **Step 1: Tests rouges.**
  - `billet.test.ts` : `billetStub` renvoie exactement les six lignes du tableau (`toEqual`)
  - `Billet.test.tsx` (jsdom) :
    - `kind="login"` : pas de tampon, `.stub` en `aria-hidden="true"`
    - `kind="login-loading"` : `COMPOSTÉ` est dans le DOM, dans un élément `aria-hidden`, et `div[class*="_ticket_"]` porte `[class*="_torn_"]`
    - `children` est rendu dans le corps et **pas** dans un `aria-hidden` ; deux `[data-grain="paper"]`
  - `Billet.module.css.test.ts` (CSS sans commentaires) :
    - `.stub` et `.tBody` déclarent `background-color` avec `var(--color-surface)` (Review Focus 1)
    - aucun `oklch(`, hex, `rgb(`, `white`/`black`
    - les `@keyframes` de `Billet.module.css` et `Stamp.module.css` ne contiennent que `opacity`, `translate`, `rotate`, `scale` et **aucun `var(`**
    - `.torn` déclare `translate` et `rotate` (la pose finale ne vit pas que dans le keyframe)
    - un bloc `@media (prefers-reduced-motion: reduce)` existe dans chaque module qui porte une `animation`
- [ ] **Step 2: Lancer** `npx vitest run components/salle/entree` — attendu : FAIL.
- [ ] **Step 3: Implémenter** `billet.ts` (table ci-dessus), `Stamp` et `Billet` (composants serveur, sans `'use client'`). Matière tirée de `entree.html` :
  - talon `min-h-[72px]`, arrondi haut ; corps arrondi bas ; ombre de papier par jetons `--color-mat-rule-strong`, `--color-mat-shadow`, `--color-mat-shadow-deep`
  - perforation `border-top: 2px dashed` + deux demi-disques (`background: var(--color-void)`, `clip-path`)
  - `.torn` : `translate: 10px -18px; rotate: -4deg` + masque de demi-trous statique (radial en **%** de l'élément, jamais en `cqi`) ; `.ticket.torn .tBody` : masque de demi-trous du haut, perforation transparente
  - keyframes en littéral : `tear` (0 → 35 % `translate: 0 -4px; rotate: -0.8deg` → fin `translate: 10px -18px; rotate: -4deg`, 0,8 s `cubic-bezier(.3,.7,.2,1)`, `both`) appliqué à `.torn` ; `stamp-in` (`opacity: 0; scale: 1.6` → `1; 1`, 0,5 s `cubic-bezier(.16,1,.3,1)`, `both`)
  - le talon laisse passer à la ligne texte et tampon (`flex-wrap`, `min-w-0`) pour tenir à 320 px
  - mouvement réduit : `animation: none` (la pose finale reste)
- [ ] **Step 4: Lancer** `npx vitest run components/salle/entree` — attendu : PASS (+ `lib/__tests__/idle-budget.test.ts` de 0a, qui scanne `components/salle/**`).
- [ ] **Step 5: Commit** — `feat: entry ticket, stamp and ticket states (#197)`.

---

### Task 3: Vestibule, feuille accrochée, air, coque de l'Entrée

**Files:**
- Create: `entree-air.ts`, `HungSheet.tsx`, `HungSheet.module.css`, `Vestibule.tsx`, `EntreeShell.tsx`, `EntreeShell.module.css` (tous sous `components/salle/entree/`), `entree-air.test.ts`, `EntreeShell.test.tsx`, `EntreeShell.module.css.test.ts`, `HungSheet.module.css.test.ts`
- Ne modifie **pas** `app/globals.css` (`--mat-crown-img` est livrée par 0b).

**Interfaces:**
- Consumes: `RoomShell({ salle, air, children })`, `AirZone`, `Air` (0b), `CardBack` (`components/card/CardBack.tsx`, prop `card: Pick<Card,'id'|'rarity'|'lore_base'|'lore_nv1'|'lore_nv2'>`, `questsCompleted`, `questsTotal`), `Logo` (`components/ui/Logo.tsx`), `Billet` (Tâche 2).
- Produces:
  - `export function entreeAir(closed: boolean): AirZone[]` : trois zones `leaves`, `lamp`, `motes` dans les marges du mur (côté vestibule, jamais sur la colonne du billet ni sur le tiers bas du téléphone), longueurs en `%`/`min()` relatives au conteneur `RoomShell`. Valeurs de crête du prototype : `lamp.hi` = `0.6` bureau, `0.3` téléphone (`mobile: { hi: 0.3 }`) ; **fermé : `lamp.hi` = `0.4` sur bureau** (contraste de « réouverture » ; téléphone `0.3`) ; `leaves.hi` = `0.55` ; `motes.mobile = null` (retirée sous 768 px). Périodes littérales : `leaves` 7.1, `lamp` 6.7, `motes` 8.3 s, délais négatifs. Le reste des nombres est laissé au constructeur tant que les captures et la mesure d'idle les valident (spec §9).
  - `EntreeShell({ closed = false, children }: { closed?: boolean; children: ReactNode })` : `<RoomShell salle="entree" air={entreeAir(closed)}>` > `div.door` (colonne sur téléphone, deux colonnes dès `md` : vestibule `flex: 1.25`, billet centré à droite) > `<Vestibule closed />` + `div.ticketWrap` (`children`, billet posé en bas de la porte sur téléphone).
  - `HungSheet({ closed }: { closed: boolean })` : passe-partout (`--color-mat-board`, `--color-mat-board-core-lit|shade`, `--color-mat-board-backing` ; fermé : `--color-mat-board-off`, sans couronne ni ombre nette) autour d'un `CardBack` rarité `LR` (`aria-hidden`, `card.id = 'entree-vestibule'`, `lore_base = 'Le cabinet de tes projets, ouvert à toi seul.'`, `lore_nv1/lore_nv2 = null`, `questsCompleted = 0`, `questsTotal = 3`) ; largeur 136 px sur téléphone, 260 px dès `md`.
  - `Vestibule({ closed }: { closed: boolean })` : `Logo` (une seule instance, `decorative`), `<p>` ATRIUM (Cinzel, `tracking` positif, jamais négatif), devise (`Le cabinet de tes projets, ouvert à toi seul.` ; fermé : `Le cabinet est fermé pour l’instant.`), `dl` des horaires `hidden md:block` (Exposition : cinq projets à l’honneur ; Réserve : les cartes au repos ; Panthéon : les projets achevés ; Horaires : `de jour comme de nuit` ; fermé : `réouverture avec le réseau`), textes en `text-ink` directement (pas de surcharge `!important`).

**Variable consommée pour la couronne** (décision du propriétaire 2026-10-21) :
- la couronne de la feuille change d'image selon le thème (jour : carreau de soleil `salles/lumiere/verriere-tilleul.webp` ; nuit : `salles/lumiere/crown.webp`) ; aucun composant ne lit le thème : l'image vient de la variable **non couleur** `--mat-crown-img`, **livrée par 0b** (jour dans `:root`, nuit dans les deux blocs nuit textuellement identiques, testée par 0b) ; `HungSheet.module.css` l'emploie en `background-image: var(--mat-crown-img)`
- vérifier par `Grep` qu'elle est dans `app/globals.css` ; **si elle manque, s'arrêter et le signaler au lead** (0b incomplète) : ne jamais l'ajouter dans cette PR
- la couronne est **une seule couche** animée en `opacity` seule : 0 → 0,85, 9 s, `ease-in-out`, `infinite alternate`, jour comme nuit, sans dérive (c'est la dérive qui coûte des images/s la nuit) ; absente quand `closed`

- [ ] **Step 1: Tests rouges.** `entree-air.test.ts` :
  - (a) couches animées sur téléphone = zones dont `mobile !== null` + 1 (la couronne) **≤ 3** pour `entreeAir(false)` ; sur bureau = zones + 1 ≤ 6
  - (b) fermé : même budget, `lamp.hi` bureau = `0.4`, ouvert = `0.6`, `lamp.mobile.hi` = `0.3`
  - (c) `motes.mobile === null`
  - (d) chaque `period` est un nombre positif, aucun `delay` positif
  - `EntreeShell.test.tsx` (jsdom, `EntreeShell` avec un enfant factice) :
    - un seul `getByTestId('logo')`, et le conteneur de la feuille est `aria-hidden`
    - `closed` change la devise en `Le cabinet est fermé pour l’instant.` et retire la couronne (`[class*="_crown_"]` absent) ; `closed={false}` la rend
  - `EntreeShell.module.css.test.ts` : `.door` utilise `min-height` et **aucune** déclaration `height:` en `dvh`/`vh`, aucun `overflow: hidden` (seul `overflow: clip` est admis) ; aucun hex/`oklch(`/`rgb(` ; aucun `data-theme` ni `prefers-color-scheme`
  - `HungSheet.module.css.test.ts` : l'image de la couronne est `var(--mat-crown-img)` (aucun `url(` de lumière en dur dans le module, aucun sélecteur de thème) ; `@keyframes` de la couronne littéral (aucun `var(`), propriété animée = `opacity` seule ; bloc `prefers-reduced-motion` avec `opacity` figée entre `0.7` et `0.85` ; aucun `filter`/`mix-blend-mode` sur une règle qui porte une `animation`
- [ ] **Step 2: Lancer** `npx vitest run components/salle/entree` — attendu : FAIL.
- [ ] **Step 3: Implémenter** les six fichiers. Dégradé de la porte : calque statique `.door::before` (`z-index: -2`) en dégradé vertical de `--color-mat-cimaise` à alpha croissante (22 → 34 → 46 %) sur le `Wall`, **sans** jeton absent de la table de 0a (le prototype mélange `--mat-wall-top`, qui n'a pas d'équivalent). Les calques d'air sont des enfants de `RoomShell`, jamais de `.door`. Le talon de `Billet` n'est pas touché ici.
- [ ] **Step 4: Lancer** `npx vitest run components/salle/entree lib/__tests__` — attendu : PASS.
- [ ] **Step 5: Commit** — `feat: entry vestibule, hung sheet and air zones (#197)`.

---

### Task 4: Connexion sur le billet

**Files:**
- Create: `components/salle/entree/LoginBillet.tsx`, `LoginBillet.test.tsx`
- Modify: `app/login/page.tsx` (serveur mince), `app/login/login.test.tsx`, `app/login/login.a11y.test.tsx` (ajouts seulement)

**Interfaces:**
- Consumes: `EntreeShell` (Tâche 3), `Billet`/`BilletKind` (Tâche 2), `createClient` de `@/lib/supabase/client`, `Button`, `Field`, `Input`.
- Produces: `export function LoginBillet(): JSX.Element` (`'use client'`) ; `export default function LoginPage()` (serveur, sans état) : `<EntreeShell><LoginBillet /></EntreeShell>`. `app/login/layout.tsx` ne change pas (`metadata.title = 'Connexion'`).

Comportement à reprendre **à l'identique** de l'ancienne page : `handleLogin` (`signInWithPassword`, erreur `Identifiants invalides.`, `router.push('/exposition')` puis `router.refresh()`), `handleForgot` (`resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/confirm?next=/reset-password` })`, erreur `Impossible d'envoyer l'email de réinitialisation.`), libellés `Email` / `Mot de passe`, `autoComplete`, `Patiente…`.

Changements voulus :
- (1) vue `login | forgot | sent` et `BilletKind` dérivé (`login`/`login-loading`/`forgot`/`sent`)
- (2) `h1` du corps : `Se connecter`, `Retrouver l’accès` (+ lede `Indique ton email : un lien pour choisir un nouveau mot de passe t’y attendra.`), `Lien envoyé`
- (3) vue `sent` : `<p role="status">` portant le texte exact `Si un compte existe, un email de réinitialisation a été envoyé.` + `Pense à regarder dans les indésirables.` et un `Button variant="secondary"` « Retour à la connexion »
- (4) **au succès de la connexion `loading` reste vrai** (le talon reste composté jusqu'à la navigation, pas de retour en arrière visuel)
- (5) les champs en erreur reçoivent `aria-invalid` et `aria-describedby` vers l'id du `<p role="alert">` (le `role="alert"` reste **unique**, on ne passe pas `error` à `Field`, qui en rendrait un second)
- (6) à chaque changement de vue le focus va sur le `h1` (`tabIndex={-1}`, effet qui saute le premier rendu)
- (7) le bouton de soumission : `Button type="submit" fullWidth aria-busy={loading}` ; la bascule « Mot de passe oublié ? » / « ← Retour à la connexion » reste un `Button variant="quiet"` de type `button`.

- [ ] **Step 1: Tests rouges** dans `LoginBillet.test.tsx` (mêmes mocks `next/navigation` et `@/lib/supabase/client` que `login.test.tsx`) :
  - (a) pendant `signInWithPassword` en attente (promesse non résolue), le bouton est désactivé, nomme `Patiente…`, a `aria-busy="true"` et le billet est déchiré (`[class*="_torn_"]`, `COMPOSTÉ` dans le DOM)
  - (b) après un succès, `push('/exposition')` **et** `refresh()` sont appelés et le bouton reste désactivé
  - (c) après une erreur, un seul `role="alert"` `Identifiants invalides.`, `aria-invalid="true"` sur `Email` et `Mot de passe`, `aria-describedby` pointe l'alerte, le talon n'est plus déchiré
  - (d) clic « Mot de passe oublié ? » : `document.activeElement` est le `heading` `Retrouver l’accès`, plus de champ `Mot de passe`, bouton `Envoyer le lien` de type `submit`
  - (e) envoi réussi : vue `sent`, `findByRole('status')` contient le texte exact, `ENVOYÉ` dans le DOM, bouton « Retour à la connexion » qui ramène à `Se connecter`
  - (f) envoi en erreur : un seul `role="alert"`
  - (g) le bouton « Se connecter » a `type="submit"`.
- [ ] **Step 2: Lancer** `npx vitest run components/salle/entree/LoginBillet.test.tsx` — attendu : FAIL.
- [ ] **Step 3: Implémenter `LoginBillet` et `app/login/page.tsx`.** Les trois fichiers de test existants de `app/login/` doivent passer **sans modifier leurs assertions** ; seul ajout permis : dans `login.test.tsx`, le test « logo » vérifie toujours un seul `getByTestId('logo')`.
- [ ] **Step 4: Lancer** `npx vitest run app/login components/salle/entree app/metadata.test.ts` — attendu : PASS.
- [ ] **Step 5: Commit** — `feat: login on the entry ticket (#197)`.

---

### Task 5: Reset du mot de passe sur le billet

**Files:**
- Create: `components/salle/entree/ResetBillet.tsx`, `ResetBillet.test.tsx`
- Modify: `app/reset-password/page.tsx` (serveur mince) ; `reset-password.test.tsx` inchangé ; `layout.tsx` inchangé (`Nouveau mot de passe`)

**Interfaces:**
- Consumes: `EntreeShell`, `Billet` (`kind="reset"`), `createClient`, `Button`/`buttonClasses`, `Field`, `Input`, `next/link`.
- Produces: `export function ResetBillet(): JSX.Element` (`'use client'`) ; `export default function ResetPasswordPage()` (serveur) : `<EntreeShell><ResetBillet /></EntreeShell>`.

Contrat repris : un seul champ, label `Mot de passe` (le test et `getByLabel` en dépendent : ne pas écrire « Nouveau mot de passe »), `name="password"`, `type="password"`, `required`, `minLength={8}`, `autoComplete="new-password"`, `updateUser({ password })`, erreur `Impossible de mettre à jour le mot de passe. Le lien a peut-être expiré.` en `role="alert"` unique, bouton `type="submit"` `Définir le mot de passe` / `Enregistrement…`, succès `push('/exposition')` + `refresh()` (`loading` reste vrai). Ajouts voulus (#197) : `h1` `Nouveau mot de passe`, `hint` du champ `8 caractères minimum.`, **lien de retour** `<Link href="/login" className={buttonClasses({ variant: 'quiet' })}>← Retour à la connexion</Link>` (cible ≥ 44 px), le logo vient du vestibule (un seul `logo` dans la page).

- [ ] **Step 1: Tests rouges** dans `ResetBillet.test.tsx` :
  - (a) `getByTestId('logo')` unique
  - (b) le lien « Retour à la connexion » existe avec `href="/login"`
  - (c) le champ a `minlength="8"`, `type="password"`, `autocomplete="new-password"` et un `aria-describedby` vers le hint `8 caractères minimum.`
  - (d) le bouton a `type="submit"`
  - (e) erreur Supabase : un seul `role="alert"`, champ `aria-invalid="true"`, pas de redirection, le tampon `DUPLICATA` reste
  - (f) `h1` `Nouveau mot de passe`, tampon `DUPLICATA` dans le DOM.
- [ ] **Step 2: Lancer** `npx vitest run components/salle/entree/ResetBillet.test.tsx` — attendu : FAIL.
- [ ] **Step 3: Implémenter** `ResetBillet` et la page serveur.
- [ ] **Step 4: Lancer** `npx vitest run app/reset-password components/salle/entree app/metadata.test.ts` — attendu : PASS.
- [ ] **Step 5: Commit** — `feat: password reset on the entry ticket (#197)`.

---

### Task 6: `/offline` « Le musée est fermé », e2e

**Files:**
- Create: `components/salle/entree/ClosedPanel.tsx`, `ClosedPanel.test.tsx`, `app/offline/offline.test.tsx`, `e2e/entree.spec.ts`
- Modify: `app/offline/page.tsx`, `e2e/pwa.spec.ts`

**Interfaces:**
- Consumes: `EntreeShell` (`closed`), `Billet` (`kind="offline"`), `Button`.
- Produces: `export function ClosedPanel(): JSX.Element` (`'use client'`, un seul `Button` primaire `Réessayer`, `onClick` = `window.location.reload()`) ; `app/offline/page.tsx` garde `export const metadata = { title: 'Hors ligne' }` (`app/metadata.test.ts`) et rend `<EntreeShell closed><Billet kind="offline"><ClosedPanel /></Billet></EntreeShell>`. Corps : `h1` **`Le musée est fermé`** ; lede `Pas de connexion pour l’instant. Les salles rouvriront dès que le réseau reviendra ; rien de ce que tu as fait n’est perdu.`

- [ ] **Step 1: Tests rouges.**
  - `ClosedPanel.test.tsx` : `heading` `Le musée est fermé` ; bouton `Réessayer` ; clic → `window.location.reload` appelé (remplacer `window.location` par un objet espion, restaurer en `afterEach`)
  - `offline.test.tsx` : rendre `OfflinePage` ; `heading` unique `Le musée est fermé` ; tampon `FERMÉ` dans un élément `aria-hidden` ; devise `Le cabinet est fermé pour l’instant.` ; aucune couronne ; `metadata.title === 'Hors ligne'`
  - `e2e/entree.spec.ts` (contexte sans session, `storageState` vide comme `e2e/auth.spec.ts`) :
    - (a) mobile `390×844` sur `/login` : le bouton « Se connecter » a son centre dans les 40 % bas du viewport et le champ `Email` est visible
    - (b) bureau `1440×900` : le billet est à droite du vestibule (`boundingBox` du `h1` `Se connecter` à droite de celui du premier `ATRIUM` de la page)
    - (c) `/reset-password` sans session : `getByRole('link', { name: 'Retour à la connexion' })` mène à `/login`
    - (d) `/offline` : `heading` `Le musée est fermé` et bouton `Réessayer` visibles, aucune navigation « Onglets »
    - (e) aucune erreur console sur ces trois pages
- [ ] **Step 2: Adapter `e2e/pwa.spec.ts`** : remplacer `getByText('Pas de connexion')` par `getByRole('heading', { name: 'Le musée est fermé' })` ; le reste (SW actif, deuxième navigation contrôlée, `setOffline`) est inchangé.
- [ ] **Step 3: Lancer** `npx vitest run components/salle/entree app/offline app/metadata.test.ts` — attendu : FAIL avant l'implémentation, puis PASS.
- [ ] **Step 4: Implémenter** `ClosedPanel` et `app/offline/page.tsx`. Les chunks JS de `ClosedPanel` sont précachés par Serwist depuis le manifeste du build : rien à ajouter à la liste blanche pour que `Réessayer` s'hydrate.
- [ ] **Step 5: Vérifier le build** : `npm run build` ; `grep -oE "'url':'[^']*'" public/sw.js` doit contenir `/offline`, `/salles/tex/paper-N.webp` (et `/salles/lumiere/lamp.webp`) et **aucun autre** fichier de `public/salles/` ni de `public/textures/` ; noter la révision de `/offline` (`offline-v2-…`).
- [ ] **Step 6: Commit** — `feat: offline page, the museum is closed (#197)`.

---

### Task 7: Docs, vérification manuelle, PWA installée

**Files:**
- Modify: `CLAUDE.md` (sections Auth = middleware, PWA = Serwist, Cache PWA, Décor de l'atrium), `DESIGN.md` (§2 précache et §5 : Entrée, billet, tampons) ; **aucun fichier produit**.

- [ ] **Step 1: `CLAUDE.md` et `DESIGN.md`.**
  - section **Auth** : `/login`, `/reset-password` et `/offline` sont des pages serveur minces qui montent `LoginBillet` / `ResetBillet` / `ClosedPanel` ; elles sont publiques et vues par le `Wall` de `app/layout.tsx` (plus d'aplat `void` « jusqu'à #197 ») ; contrat `type="submit"` rappelé
  - section **PWA / précache** :
    - la liste blanche vit dans `lib/offline-precache.ts` (la constante garde le nom `PRECACHED_PUBLIC_FILES` dans `next.config.ts`) ; liste exacte : papier du billet + `salles/lumiere/lamp.webp` ; budget 150 Ko gardé par `lib/offline-precache.test.ts`
    - **révision de `/offline` = `offline-v2-<empreinte>`** : bumper `OFFLINE_REVISION_BASE` quand `app/offline/page.tsx` ou `components/salle/entree/` change
    - hors ligne le mur retombe sur `void` + vignette (enduit, badigeon, `stone.png`, `brushed.png` non précachés) ; `globPublicPatterns` reste ignoré dès que `additionalPrecacheEntries` existe
    - limite connue, **documentée seulement** (décision du propriétaire 2026-10-21, pas de PR dédiée) : le HTML précaché de `/offline` est celui du **layout au moment de l'installation du SW** (thème explicite du cookie, et `AppNav` si l'utilisateur était connecté)
  - section **Décor** : zone d'air de l'Entrée (≤ 3 couches sur téléphone, 6 sur bureau, `entreeAir`) et couronne unique en `opacity` seule ; retirer l'ancienne mention des écrans sans décor
  - `DESIGN.md` : un paragraphe Entrée (billet perforé, tampon qui change avec l'état, feuille éteinte hors ligne, tampons décoratifs `aria-hidden`)
- [ ] **Step 2: Tests, lint, types, build** : `npm run test:run`, `npm run lint`, `npx tsc --noEmit`, `npm run build` — tout vert.
- [ ] **Step 3: Mesure d'idle** : serveur de prod (`npm run build && npm run start`), puis `node scripts/salles/measure-idle.mjs` sur `/login` : **téléphone de nuit à 60 images/s sous CPU 4× (témoin figé dans la même passe)**, ≤ 3 couches ; bureau de jour et de nuit : ≤ 6. Coller la sortie dans la description de la PR. Si l'Entrée de nuit au téléphone tombe sous 58 images/s : retirer la zone `leaves` sur téléphone (`mobile: null`) plutôt que d'ajouter du mouvement.
- [ ] **Step 4: Captures** (jour/nuit × téléphone 390 px/bureau 1440 px) : `/login`, état erreur, état chargement (talon déchiré), oubli, lien envoyé, `/reset-password`, `/offline` ; à 320 px de large (tampon qui passe à la ligne), à 200 % de zoom, clavier virtuel ouvert (émulation d'un viewport de 390×420 : le bouton reste atteignable par défilement).
- [ ] **Step 5: Procédure hors ligne en PWA installée (critère d'acceptation de #197).** Reporter cases cochées et captures dans la description de la PR.
  1. `npm run build && npm run start`, ouvrir `http://localhost:3000/login` dans Chrome, **installer** l'application (icône d'installation de la barre d'adresse).
  2. DevTools → Application → Service Workers : état *activated* ; Cache Storage : l'entrée `/offline` et les deux fichiers de la liste.
  3. Ouvrir l'application installée, se connecter, naviguer.
  4. DevTools → Network → *Offline* (ou mode avion), recharger une route inconnue (`/route-inexistante`) : « Le musée est fermé » s'affiche, la feuille est éteinte, le mur est sombre, le tampon FERMÉ est lisible, `Réessayer` est visible.
  5. **À cache vidé** (Application → Clear storage, puis ré-installer le SW en ligne et couper le réseau avant toute autre navigation) : la page reste lisible avec le seul papier du billet et la lampe.
  6. Rétablir le réseau, cliquer `Réessayer` : la page recharge la route d'origine.
  7. Refaire 4 en nuit explicite (`/profil` → Apparence → Nuit), puis en Auto sous un système sombre.
  8. Refaire 4 une fois **déconnecté** et une fois **connecté à l'installation du SW** ; noter dans la description de la PR si la barre de navigation apparaît dans le HTML offline. Décision du propriétaire 2026-10-21 : cette limite est **documentée seulement** (`CLAUDE.md`, étape 1, « limite connue ») ; aucune correction dans cette PR ni PR dédiée.
- [ ] **Step 6: Commit** — `docs: entry room, offline precache and revision rules (#197)`. Ne pas pousser.

---

## Auto-revue

- **Couverture de la spec/issue :** login et reset sur le décor, billet à portée du pouce (T3, T6a), reset avec logo et lien de retour (T3 vestibule, T5), `/offline` « Le musée est fermé » avec Réessayer (T6), révision du précache (T1), liste blanche ≤ 150 Ko (T1), zone d'air ≤ 3/6 (T3, T7), hors ligne en PWA installée (T7), `CLAUDE.md` (T7), tampon qui change avec l'état (T2). Non couvert volontairement : retouche de `Wall`/`IdlePause` (0b), photo d'atrium (remplacée par le `Wall`).
- **Cohérence des noms :** `BILLET_GRAIN_IDS` (T1) consommé en T2 ; `BilletKind`/`billetStub` (T2) consommés en T4 à T6 ; `entreeAir(closed)` et `EntreeShell({ closed, children })` (T3) consommés en T4 à T6 ; `LoginBillet`, `ResetBillet`, `ClosedPanel` nommés pareil dans les structures, tâches et pages.
- **Pas de corps de fonction écrit** hors table de textes exacts et valeurs de crête fixées par le prototype.
