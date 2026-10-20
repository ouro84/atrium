# Salles, PR 5 « Profil » : le carnet du membre (#196, forme seulement) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Habiller `/profil` en « carnet » du Cabinet des feuilles (toile, six feuillets de papier numérotés, sommaire collant sur bureau, lumière dans les marges) sans changer une seule fonction de la page.

**Architecture:** On restyle en place les composants de `components/profil/` (mêmes fichiers, mêmes exports, mêmes tests) et on ajoute à côté les seules pièces propres au carnet : une table de données des six sections (`profil-sections.ts`), le sommaire, la zone d'air (`profil-air.ts`), un CSS Module de matières (`Carnet.module.css`), les états chargement et erreur. Le cadre vient de la PR 0b (`RoomShell`, `RoomHead`, `Air`, `Wall`) et les matières de la PR 0a (`Grain`, jetons `--color-mat-*`) : cette PR n'invente aucun nom de brique commune.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4 (mise en page), CSS Modules (matières, lumière), Vitest 4 + jsdom, Playwright.

**Spec:** `docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md` (§3 anti-buts, §4 contraintes, §5 PR 5, §6 contrat 0a/0b, §7 contenu d'un plan de salle, §8 choix 3). Prototype (non suivi par git, chemins absolus) : `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/concours-salles-2/d/boucle-11/profil.html` et `salles.css` (`--mat-cover`, `--mat-cover-ink`) ; gain de la boucle 12 (soleil du tilleul, bureau de jour) dans `…/d/boucle-12/NOTES.md`. Verdict : `…/jury/boucle-11/verdict-d.md`.

## Global Constraints

- Branche `feat/salles-5-profil` depuis `main` à jour **après la fusion de 0c** (0a, 0b et 0c fusionnées ; ordre de fusion de la spec §5 : 0a, 0b, 0c, puis 1, 4 et 5 en parallèle ; la PR ne dépend techniquement que de 0a/0b), dans un worktree isolé ; jamais de commit sur `main` ; **ne pas pousser**. Commits `type: description courte`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. `npm ci` si `node_modules` est absent.
- Tout est jeton (`@theme static`, pas de hex ni d'`oklch()` en littéral dans un composant, pas de `dark:`) ; les deux blocs nuit de `app/globals.css` restent textuellement identiques et hors `@layer` (cette PR n'y touche pas) ; ne jamais surcharger en nuit `scrim`, `on-scrim`, `card-*`, `type-*`.
- Tout nouveau bouton passe par `Button`, tout champ par `Field` ; cibles ≥ 44 px ; trois états UI (loading, error, empty) ; **un seul `Button` primaire par section du Profil** (`ProfilLayout.test.tsx` le garde, via `isPrimary` de `test-helpers.ts` : classe `bg-primary` seule).
- Sélecteurs de comptage scopés à `main [role="list"] > li` (jamais `[role="list"] > li` seul : la nav porte des `ul role="list"`).
- Les noms de régions sont des noms d'e2e : `Statistiques`, `Apparence`, `Dodojo`, `Catégories`, `Identité`, `Session` ; noms de groupes et listes : `Thème`, `Cartes archivées par rareté`, `Cartes archivées par catégorie`, `Catégories`. Textes : « cartes archivées », « h investies », « Connecter Dodojo », « Ouvrir Dodojo », « Se déconnecter ». Le `h1` reste exactement `Profil`, unique.
- Animer uniquement `opacity`, `translate`, `rotate`, `scale` ; jamais `filter`, `backdrop-filter` ni `mix-blend-mode` sur une règle qui porte une `animation` ; chaque module qui anime porte un bloc `prefers-reduced-motion`.
- **Anti-buts §3** : pas de fausse lumière (la lumière est une image pré-rendue de 0a, jamais un polygone ni un dégradé linéaire) ; aucune ombre de feuillage sans source de lumière dans son voisinage ; aucune couche animée sur du texte ni sur un champ ; au plus 3 couches d'air sur téléphone, 6 sur bureau ; pas de position d'air en pixels absolus calés sur la largeur d'une page du prototype.
- Le thème reste le cookie `atrium-theme` via la Server Action `setTheme` : **ne pas porter** le `localStorage 'd-theme'`, `D.setTheme`, la barre « régie », le sélecteur d'état ni les données de démo du prototype (Arnaud Solente, quatre chiffres « exposées / en réserve », date de dernière synchronisation Dodojo : aucune de ces données n'existe côté application).
- Aucun changement fonctionnel : mêmes Server Actions, mêmes props, mêmes `aria-*`, même logique de `ThemeSetting`, `DodojoClient`, `ReferentielsClient`.
- Tailwind v4 : un modificateur important se met en suffixe (`px-0!`) ; ne pas surcharger une classe d'un même groupe par l'ordre dans `className`.

## Review Focus

1. **Très long mot sans espace** (email de 60 caractères, nom de catégorie collé, message d'erreur Dodojo) à 320 px : aucun défilement horizontal, le texte passe à la ligne, le carnet ne déborde pas (Task 5 pour la liste, Task 7 e2e).
2. **Compte sans aucune catégorie** : la section Catégories dit qu'elle est vide et garde le formulaire d'ajout utilisable, au lieu d'une liste vide « 0 actives sur 0 » (Task 5).
3. **Statistiques toutes à zéro ou barres sans maximum** : aucune largeur `NaN%` ni division par zéro, la valeur reste écrite en texte (Task 4).
4. **Échec de chargement du profil** (`Non authentifié` ou erreur Supabase) : un message qui dit quoi faire, un bouton « Réessayer » unique, aucune lumière qui passe sur le message ; et un chargement qui n'est pas un écran blanc (Task 6).
5. **Mouvement réduit, onglet masqué, thème Auto qui change en direct** : la lumière est figée à un bel instant (0b), la pause d'idle s'applique, et le CSS Module du carnet n'écrit ni couleur littérale, ni `data-theme`, ni `prefers-color-scheme` (Task 2, garde de CSS).

## Choix du plan (à relire)

- **Restyle en place dans `components/profil/`, pas de dossier `components/salle/profil/`.** Treize fichiers de `components/profil/` ont des tests qui les importent par chemin relatif et des `vi.mock` ; déplacer ferait 13 renommages et autant de diffs de tests sans rien gagner. `components/salle/**` reste réservé aux briques communes de 0a/0b. Écart assumé avec la suggestion de §9.
- **Un feuillet = `ProfilSection` conservé** (même export, même `id`/`title`, deux props optionnelles `numeral` et `intro`) : `SessionSection` et les tests existants continuent de l'utiliser tels quels.
- **Halo de fenêtre du prototype non porté** (`.window .halo`) : le mur de 0b porte déjà la verrière statique du jour, et le contrat 0a n'a pas de jeton d'opacité nuit propre au Profil. Question 1 au propriétaire.
- **Zone d'air** : 4 entrées, jamais plus de 2 visibles à la fois par thème. Le jour sur téléphone n'a **aucune** zone (on retire, on n'ajoute pas de mouvement, §8 choix 3).
- **Mot de passe** : `details` fermé par défaut ; ouvert d'emblée sur bureau seulement, via `matchMedia` lu par `useSyncExternalStore` (rendu serveur fermé, pas d'écart d'hydratation, jsdom sans `matchMedia` reste fermé comme avant).

## Questions réservées au propriétaire

1. **Halo de fenêtre** (`.window .halo` du prototype) : le porter avec un jeton d'opacité nuit propre au Profil (à ajouter à 0a), ou s'en passer ? Le plan s'en passe (le mur de 0b porte déjà la verrière).
2. **Quatre chiffres du prototype** (« exposées », « en réserve ») et **date de dernière synchronisation Dodojo** : absents de l'application, donc non portés (aucun changement fonctionnel). Les ajouter serait une autre issue.
3. **Libellés de rareté** : le prototype écrit « Super Rares (SR) » ; l'application affiche `SR`, `SSR`, `UR`, `LR` et les e2e cherchent `UR`/`SR`. Le plan garde les sigles.

## Prérequis à vérifier avant tout (Task 1, étape 1)

0a, 0b et 0c doivent être fusionnées (ordre de fusion). Noms attendus, tels que le contrat §6 les fixe : `RoomShell({ salle: 'profil', air, children })`, `RoomHead({ title, meta?, children? })`, `Air` et `type AirZone` dans `components/salle/Air.tsx`, `Grain({ id, kind, className? })` dans `components/salle/Grain.tsx`, `fnv1a` exporté de `lib/texture-placement.ts`, jetons `--color-mat-cover`, `--color-mat-cover-ink`, `--color-mat-sheet-1` à `-4`, `--color-mat-rule`, `--color-mat-rule-strong`, `--color-mat-shadow-deep`. **Si un nom diffère ou manque, s'arrêter et le signaler : ne pas l'inventer ici.**

## Structure des fichiers

| Fichier | Rôle |
|---|---|
| Create `components/profil/profil-sections.ts` | Données pures des six feuillets (titre, id de titre, numéro romain, phrase d'intro), ancre, papier tiré par hash |
| Create `components/profil/profil-air.ts` | `PROFIL_AIR: AirZone[]`, la zone d'air du Profil |
| Create `components/profil/ProfilToc.tsx` | Sommaire (`nav` « Sommaire du carnet »), collant sur bureau, caché sous 768 px |
| Create `components/profil/Carnet.module.css` | Matières : toile, papier, anneau, ombre, sommaire, squelette, bloc d'aide |
| Create `components/profil/profil-icons.tsx` | `TrashIcon`, `ChevronDownIcon`, `LinkIcon` (SVG au trait, `aria-hidden`) |
| Create `components/profil/useIsDesktop.ts` | `useIsDesktop(): boolean` (≥ 48 rem) |
| Create `components/profil/ProfilSkeleton.tsx`, `ProfilError.tsx` | États chargement et erreur, câblés dans `app/profil/loading.tsx` et `error.tsx` |
| Create `e2e/profil-carnet.spec.ts` | Sommaire, mot de passe, débordement, cibles tactiles (sans seed) |
| Modify `ProfilLayout.tsx`, `ProfilSection.tsx`, `SessionSection.tsx`, `IdentiteClient.tsx`, `StatsClient.tsx`, `StatBars.tsx`, `ThemeSetting.tsx`, `ReferentielsClient.tsx`, `DodojoClient.tsx` (tous `components/profil/`) et leurs tests | Habillage |
| Modify `lib/__tests__/design-contrast.test.ts`, `CLAUDE.md`, `DESIGN.md` | Paires de contraste des feuillets ; documentation |

---

### Task 1: Données du carnet, zone d'air, paires de contraste

**Files:**
- Create: `components/profil/profil-sections.ts`, `components/profil/profil-air.ts`
- Test: `components/profil/profil-sections.test.ts`, `components/profil/profil-air.test.ts`
- Modify: `lib/__tests__/design-contrast.test.ts`

**Interfaces:**
- Consumes: `fnv1a(input: string): number` (`@/lib/texture-placement`), `type AirZone` (`@/components/salle/Air`).
- Produces:
  - `type ProfilSectionKey = 'identite' | 'stats' | 'apparence' | 'categories' | 'dodojo' | 'session'`
  - `interface ProfilSectionDef { key: ProfilSectionKey; headingId: string; title: string; numeral: string; intro: string }`
  - `const PROFIL_SECTIONS: readonly ProfilSectionDef[]` (ordre fixe)
  - `getProfilSection(key: ProfilSectionKey): ProfilSectionDef`
  - `feuilletAnchor(headingId: string): string` : `'profil-stats'` donne `'feuillet-stats'`
  - `sheetVariant(headingId: string): 1 | 2 | 3 | 4` : `1 + (fnv1a('feuillet-' + headingId) % 4)`
  - `const PROFIL_AIR: AirZone[]`

- [ ] **Step 1: Vérifier les prérequis.** `ls components/salle` doit lister `Air.tsx`, `Grain.tsx`, `RoomShell.tsx`, `RoomHead.tsx` ; `grep -n "export function fnv1a" lib/texture-placement.ts` ; `grep -c "color-mat-sheet\|color-mat-cover\|color-mat-rule" app/globals.css`. Lire `Air.tsx` et son test : **confirmer comment une couche est rendue selon le thème** (`sun` et `leaves` le jour, `lamp` et `motes` la nuit, par la couche et non par la page) et comment est compté « visible sur téléphone ». Si la visibilité par thème n'est pas portée par `layer`, s'arrêter et le signaler.
- [ ] **Step 2: Écrire `profil-sections.test.ts`.** Assertions :
  - les `title` valent `['Identité', 'Statistiques', 'Apparence', 'Catégories', 'Dodojo', 'Session']` ;
  - les `headingId` valent `['profil-identite', 'profil-stats', 'profil-apparence', 'profil-categories', 'profil-dodojo', 'profil-session']` ;
  - les `numeral` valent `['I', 'II', 'III', 'IV', 'V', 'VI']` ;
  - chaque `intro` est non vide et sans point d'exclamation ;
  - `feuilletAnchor('profil-stats') === 'feuillet-stats'` et les six ancres sont distinctes ;
  - `sheetVariant` est stable pour un même identifiant, reste dans `1..4`, et atteint les quatre valeurs sur 200 identifiants synthétiques `x-${i}` (même garde que le test de `grainPlacement`) ;
  - `getProfilSection('session').title === 'Session'`.
- [ ] **Step 3: Écrire `profil-air.test.ts`.** Assertions :
  - `PROFIL_AIR.filter(z => z.mobile !== null).length <= 3` (téléphone) et `PROFIL_AIR.length <= 6` (bureau) ;
  - toute zone `layer: 'sun'` ou `'leaves'` a `mobile: null` (le jour sur téléphone n'a aucune zone) ;
  - aucune zone `layer: 'leaves'` (le jour sur bureau c'est le soleil, pas une ombre sans source) ;
  - pour chaque zone `0 <= lo < hi <= 1` et `period > 0` ;
  - la zone `lamp` a `hi <= 0.75` ;
  - les zones `sun` ont des `delay` différents (deux tirages désynchronisés).
- [ ] **Step 4: Lancer les deux tests.** `npx vitest run components/profil/profil-sections.test.ts components/profil/profil-air.test.ts` : FAIL (modules absents).
- [ ] **Step 5: Implémenter `profil-sections.ts`.** Intros, en français, reprises du prototype : Identité « Ton nom tel qu'il apparaît dans le musée. » ; Statistiques « Ce que le musée a vu passer. » ; Apparence « Le musée de jour ou de nuit. Auto suit l'appareil ; le choix est gardé sur cet appareil seulement. » ; Catégories « Chaque catégorie donne son élément à la carte. Une catégorie désactivée n'est plus proposée à l'Atelier. » (exact : `app/atelier/page.tsx` filtre `is_active`) ; Dodojo « Envoie tes quêtes dans Dodojo et rapatrie leurs coches. » ; Session « Tu restes connecté sur cet appareil jusqu'à ce que tu partes. ».
- [ ] **Step 6: Implémenter `profil-air.ts`.** Quatre zones. Longueurs relatives au conteneur `RoomShell` et ancrées sur le centre du carnet (`calc(50% ± …)` : le carnet fait 1080 px de large au plus, ce n'est donc pas la largeur de la page). Toutes dans les marges ou derrière le bord du carnet : l'air est sous le contenu, le carnet opaque cache ce qui le recouvre, l'ombre n'existe que dans la lumière.
  - `sun` droite : `x: 'calc(50% + 400px)'`, `y: '160px'`, `w: '560px'`, `h: '420px'`, `lo: 0.02`, `hi: 1`, `period: 9`, `mobile: null`.
  - `sun` gauche : `x: 'calc(50% - 960px)'`, `y: '140px'`, `w: '420px'`, `h: '420px'`, `lo: 0.02`, `hi: 1`, `period: 11`, `delay: -4`, `mobile: null`.
  - `lamp` : `x: 'calc(50% + 330px)'`, `y: '40px'`, `w: '560px'`, `h: '600px'`, `lo: 0.07`, `hi: 0.72`, `period: 9`, `mobile: { x: 'calc(50% - 150px)', y: '-110px', w: '300px', h: '300px', lo: 0.28, hi: 0.66 }`.
  - `motes` : `x: 'calc(50% + 480px)'`, `y: '160px'`, `w: '340px'`, `h: '230px'`, `lo: 0.4`, `hi: 0.95`, `period: 9.3`, `mobile: { x: 'calc(50% - 110px)', y: '20px', w: '220px', h: '150px' }`.
  - Ce sont des points de départ réglés par la mesure de la Task 7 : une valeur peut bouger tant que les tests de l'étape 3 restent verts.
- [ ] **Step 7: Paires de contraste.** Dans `lib/__tests__/design-contrast.test.ts`, ajouter à `THEME_TEXT_PAIRS` celles qui manquent (grep avant) : `ink` et `muted` sur `mat-sheet-1` à `mat-sheet-4` ; à `THEME_NON_TEXT_PAIRS` : `border-input` sur `mat-sheet-1` à `mat-sheet-4` (les champs et leurs bordures sont posés sur le papier). Lancer `npx vitest run lib/__tests__/design-contrast.test.ts`. **Si une paire échoue, ne pas toucher un jeton de 0a : le signaler au propriétaire avec le ratio mesuré.**
- [ ] **Step 8: Tests verts, puis commit.** `npx vitest run components/profil lib/__tests__/design-contrast.test.ts` : PASS. `git add components/profil lib/__tests__/design-contrast.test.ts && git commit -m "feat: profil, données du carnet et zone d'air (#196)"`.

### Task 2: Le carnet (cadre, feuillets, sommaire)

**Files:**
- Create: `components/profil/ProfilToc.tsx`, `components/profil/Carnet.module.css`, `components/profil/Carnet.module.css.test.ts`, `components/profil/ProfilToc.test.tsx`
- Modify: `components/profil/ProfilLayout.tsx`, `ProfilSection.tsx`, `SessionSection.tsx` et `ProfilLayout.test.tsx`, `ProfilSection.test.tsx`, `SessionSection.test.tsx`

**Interfaces:**
- Consumes: Task 1 (`PROFIL_SECTIONS`, `getProfilSection`, `feuilletAnchor`, `sheetVariant`, `PROFIL_AIR`), `RoomShell`, `RoomHead`, `Grain`.
- Produces:
  - `ProfilSection({ id, title, numeral?, intro?, children })` : `id` reste l'id du `h2` ; la `section` porte `id={feuilletAnchor(id)}`, `aria-labelledby={id}`, `style={{ '--sheet': 'var(--color-mat-sheet-N)' }}` avec `N = sheetVariant(id)`, et un `<Grain id={'feuillet-' + id} kind="paper" />`. Le numéro romain est un `span aria-hidden` **hors** du `h2` (le nom accessible reste exactement le titre) ; l'intro est un `p` hors du `h2`.
  - `ProfilToc(): JSX.Element` : `<nav aria-label="Sommaire du carnet">` avec un `ol role="list"` de six liens `href="#feuillet-…"` dont le nom accessible est le titre seul (numéro `aria-hidden`).
  - `ProfilLayout` garde ses props (`identite`, `stats`, `apparence`, `categories`, `dodojo`) ; rend `RoomShell salle="profil" air={PROFIL_AIR}` > `RoomHead title="Profil" meta="Le carnet du membre"` > carnet (`Grain kind="cloth" id="carnet"`) > `ProfilToc` + six feuillets.

- [ ] **Step 1: Adapter les tests.**
  - `ProfilSection.test.tsx` : garder les deux premiers tests. Remplacer « filet gravé » par : la région contient un `[data-grain="paper"]` ; le style porte `--sheet: var(--color-mat-sheet-${sheetVariant('profil-dodojo')})` ; avec `numeral="IV"` et `intro="x"`, le `h2` a pour texte exact le titre, le numéro est `aria-hidden="true"` et hors du `h2`, l'intro est un `p` dans la région ; la `section` a l'id `feuillet-dodojo`.
  - `ProfilLayout.test.tsx` : garder les trois tests existants intacts (ordre des `h2`, `h1` unique, un seul primaire par section pour les trois états Dodojo). Ajouter : exactement un `[data-grain="cloth"]` et six `[data-grain="paper"]` ; `getByRole('navigation', { name: 'Sommaire du carnet' })` contient six liens dont les `href` valent `#feuillet-identite`, `#feuillet-stats`, `#feuillet-apparence`, `#feuillet-categories`, `#feuillet-dodojo`, `#feuillet-session`, chacun pointant un élément existant ; le meta « Le carnet du membre » est présent.
  - `SessionSection.test.tsx` : inchangé, doit rester vert.
  - `ProfilToc.test.tsx` : le nom accessible de chaque lien est le titre seul (le numéro romain est `aria-hidden`), l'ordre est celui de `PROFIL_SECTIONS`.
- [ ] **Step 2: Écrire `Carnet.module.css.test.ts`.** Lit le fichier avec `fs` : aucune occurrence de `#[0-9a-f]{3,8}\b`, `oklch(`, `rgb(`, `hsl(` ; aucune occurrence de `data-theme` ni `prefers-color-scheme` ; aucune règle qui porte `animation` et en même temps `filter`, `backdrop-filter` ou `mix-blend-mode` ; chaque corps de `@keyframes` ne contient que `opacity`, `translate`, `rotate`, `scale` ; si le fichier contient `@keyframes`, il contient `prefers-reduced-motion`.
- [ ] **Step 3: Lancer.** `npx vitest run components/profil` : FAIL sur les nouveaux tests.
- [ ] **Step 4: `Carnet.module.css`.** Classes et règles :
  - `book` : fond `var(--color-mat-cover)`, rayon 6 px, `position: relative; isolation: isolate`, filet intérieur et ombre `var(--color-mat-shadow-deep)`, `overflow-x: clip` (pas `hidden`, qui casserait le `sticky` du sommaire).
  - `sheet` : fond `var(--sheet)`, `position: relative; isolation: isolate`, anneau `var(--color-mat-rule)`, ombre douce ; `scroll-margin-top` = hauteur du sommaire collant + 1 rem (≈ 5 rem ; la barre du haut n'est plus collante depuis 0b, elle ne compte pas). Lire `Grain.module.css` et s'y conformer si `Grain` ne remplit pas déjà son parent.
  - `toc` (bureau seulement) : `position: sticky`, fond `var(--color-mat-cover)`, texte `var(--color-mat-cover-ink)`, `top: 1rem` (la barre du haut de 0b n'est ni collante ni floutée, décision du propriétaire 2026-10-21 : elle défile avec la page, le sommaire colle au bord haut du viewport), `z-index` pris dans l'échelle `--z-*`, jamais littéral.
  - `tocLink` : survol par `color-mix` sur `var(--color-mat-cover-ink)`.
  - Aucune couleur littérale, aucun `data-theme`, aucun `prefers-color-scheme` : le thème est dans les valeurs des jetons.
- [ ] **Step 5: `ProfilSection`, `ProfilToc`, `ProfilLayout`, `SessionSection`.** Mise en page en Tailwind :
  - Sous 768 px : le carnet remplit la largeur (marge 8 px), feuillets `px-4 py-5`, numéro romain en folio dans l'angle haut droit, sommaire caché (`hidden md:flex`).
  - Dès `md` : carnet `max-w-[1080px]` centré, feuillets `px-8 py-7`, numéro à gauche du titre, double filet sous le titre (`border-b-[3px] border-double border-mat-rule-strong`), corps sans colonne vide à droite.
  - Le `RoomHead` est aligné sur la largeur du carnet ; `ProfilLayout` boucle sur `PROFIL_SECTIONS` pour les cinq premiers feuillets (contenu issu des props, ordre issu de la table) puis monte `SessionSection`, qui lit titre et intro dans `getProfilSection('session')`.
  - Liens du sommaire : cible `min-h-11`.
- [ ] **Step 6: Tests verts.** `npx vitest run components/profil` : PASS. `npx tsc --noEmit` : aucune erreur.
- [ ] **Step 7: Commit.** `git add components/profil && git commit -m "feat: profil, carnet à six feuillets et sommaire (#196)"`.

### Task 3: Identité

**Files:**
- Create: `components/profil/useIsDesktop.ts`, `components/profil/profil-icons.tsx`
- Modify: `components/profil/IdentiteClient.tsx`, `IdentiteClient.test.tsx`

**Interfaces:**
- Produces: `useIsDesktop(): boolean` (`useSyncExternalStore` ; snapshot serveur `false` ; sans `window.matchMedia` retourne `false`) ; `ChevronDownIcon`, `TrashIcon`, `LinkIcon` (props `{ className?: string }`).

- [ ] **Step 1: Écrire les tests** dans `IdentiteClient.test.tsx`. Garder tous les existants, en particulier `details` fermé par défaut (ligne 96) et bouton « Mettre à jour le mot de passe » sans `bg-primary` (ligne 99). Ajouter :
  - avec `window.matchMedia` stubbé sur `matches: true`, le `details` du mot de passe a l'attribut `open` d'emblée ;
  - stubbé sur `false`, il est fermé ;
  - après un clic sur le `summary`, le choix de l'utilisateur prime sur la requête média ;
  - un email de 60 caractères sans espace est rendu dans un élément qui porte `break-words` (ou `[overflow-wrap:anywhere]`) et `min-w-0`.
- [ ] **Step 2: Lancer.** `npx vitest run components/profil/IdentiteClient.test.tsx` : FAIL sur les ajouts.
- [ ] **Step 3: Implémenter.** `useIsDesktop` abonné à `matchMedia('(min-width: 48rem)')` (événement `change`). `IdentiteClient` : état `userOpen: boolean | null` initial `null`, `open = userOpen ?? isDesktop`, `<details open={open} onToggle={e => setUserOpen(e.currentTarget.open)}>`. Disposition : avatar et identité, puis grille `md:grid md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-9` (colonne gauche : prénom, nom, « Enregistrer » primaire ; colonne droite : mot de passe avec filet vertical `border-mat-rule` à gauche). Le `summary` garde « Changer le mot de passe », `min-h-11`, et un `ChevronDownIcon` qui tourne à l'ouverture (transition de `rotate` seulement, coupée sous `prefers-reduced-motion` dans le CSS Module). Les champs gardent `Field`/`Input`. `AVATAR_CLASSES` inchangé.
- [ ] **Step 4: Vérifier.** `npx vitest run components/profil` : PASS (dont les trois états Dodojo de `ProfilLayout.test.tsx` : toujours un seul primaire par section).
- [ ] **Step 5: Commit.** `git add components/profil && git commit -m "feat: profil, feuillet Identité en deux colonnes (#196)"`.

### Task 4: Statistiques et Apparence

**Files:**
- Modify: `components/profil/StatsClient.tsx`, `StatBars.tsx`, `ThemeSetting.tsx`, `StatsClient.test.tsx`, `ThemeSetting.test.tsx`

**Interfaces:**
- Consumes: `StatBarItem { key: string; label: string; value: number }` (inchangé), `CardStats`, `VALID_RARITIES`.
- Produces: `StatBars({ label, items })` et `StatsClient({ stats })` aux signatures inchangées ; `ThemeSetting({ initialTheme })` inchangé.

- [ ] **Step 1: Écrire les tests.**
  - `StatsClient.test.tsx` : garder les existants (vue unique sans `tab`, trois chiffres clés, quatre barres SR→LR avec valeur en texte, « Sans catégorie », état vide). Ajouter : avec `byRarity` tout à zéro mais `totalArchived: 1`, aucune `li` n'a un style de largeur contenant `NaN` et chaque `0` est écrit en texte ; avec une valeur de `1 000 000`, la plus grande barre est à `100%` et la plus petite non nulle à au moins `2%`.
  - `ThemeSetting.test.tsx` : garder tout (trois boutons, `min-h-11`, `aria-pressed`, un seul `svg` pour l'état actif, retour au thème précédent et `role="alert"` à l'échec). Ajouter : le bouton actif ne porte pas `bg-primary` (le thème n'est pas une action primaire) et porte `border-ink`.
- [ ] **Step 2: Lancer.** `npx vitest run components/profil/StatsClient.test.tsx components/profil/ThemeSetting.test.tsx` : FAIL sur les ajouts.
- [ ] **Step 3: `StatBars` et `StatsClient`.** Chaque `li` : nom à gauche, valeur à droite (`font-mono`), piste pleine largeur sur sa propre ligne (grille `1fr auto` + piste `col-span-2`) : lisible à 320 px sans largeur de libellé fixe. Piste décorative (`aria-hidden`) en `bg-mat-rule`, remplissage en `bg-ink`, hauteur 6 px, largeur minimale 2 % si la valeur est non nulle, 0 sinon ; garder le calcul actuel (`max` à 0 donne 0 %). Les chiffres clés : trois cases (`cartes créées`, `cartes archivées`, `h investies`, textes exacts) sur fond `bg-surface` avec filet `ring-mat-rule` ; en deux colonnes sur bureau (chiffres à gauche, barres à droite, `md:grid-cols-[220px_minmax(0,1fr)]`). Les libellés de rareté restent `SR`, `SSR`, `UR`, `LR` et les `aria-label` de listes ne changent pas.
- [ ] **Step 4: `ThemeSetting`.** Retirer le paragraphe d'aide (l'intro du feuillet le porte). Le groupe `role="group" aria-label="Thème"` devient une grille de trois colonnes ; bouton actif `border-ink bg-surface text-ink` + coche (déjà présente), inactif `border-border-input text-muted hover:border-ink` ; toutes les couleurs sont des jetons de thème. Le reste (état, `useTransition`, rollback, message d'erreur) est conservé tel quel.
- [ ] **Step 5: Vérifier et commit.** `npx vitest run components/profil` : PASS. `git add components/profil && git commit -m "feat: profil, statistiques en barres fines et réglage de thème (#196)"`.

### Task 5: Catégories et Dodojo

**Files:**
- Modify: `components/profil/ReferentielsClient.tsx`, `DodojoClient.tsx`, `ReferentielsClient.test.tsx`, `DodojoClient.test.tsx`

**Interfaces:**
- Consumes: `TrashIcon`, `LinkIcon` (Task 3), `Button`, `Field`.
- Produces: signatures de `ReferentielsClient` et `DodojoClient` inchangées.

- [ ] **Step 1: Écrire les tests.**
  - `ReferentielsClient.test.tsx` : garder les existants (puce `bg-type-earth`/`text-type-earth-ink`, nom inactif en `text-muted`, intro « N actives sur M », suppression par le nom `Supprimer Bricolage` puis confirmation). Ajouter : avec `initialCategories={[]}`, « Aucune catégorie pour l'instant. » est visible, il n'y a pas de `list` nommée `Catégories` et le formulaire d'ajout reste présent ; un nom de 60 caractères sans espace est dans un élément `min-w-0 break-words` ; le bouton de suppression garde le nom accessible `Supprimer <nom>` (icône `aria-hidden`) et une cible `min-h-11 min-w-11`.
  - `DodojoClient.test.tsx` : garder tout. Ajouter : état `connected`, le texte exact « Connecté à Dodojo. » et aucun autre bouton `bg-primary` que « Synchroniser maintenant ».
- [ ] **Step 2: Lancer.** `npx vitest run components/profil/ReferentielsClient.test.tsx components/profil/DodojoClient.test.tsx` : FAIL sur les ajouts.
- [ ] **Step 3: `ReferentielsClient`.** Liste lisible sur mobile : ligne `flex items-center gap-2` avec nom (`min-w-0 flex-1 break-words font-bold`, `text-muted font-medium` si inactive), puce de type, interrupteur (composant `ActiveSwitch` conservé : `role="switch"`, cible 44 × 44, aria-label `<nom> active` ; piste `bg-surface-raised` et `border-border-input`, actif `bg-primary`, pastille `bg-muted` puis `bg-on-primary`), et un `Button variant="quiet" tone="danger"` à icône `TrashIcon` seule (`px-0! min-w-11`). Filet entre lignes `border-mat-rule`. Formulaire d'ajout après la liste : un champ, un `Select`, « Ajouter » primaire, empilé sous 768 px, `md:grid-cols-[1fr_180px_auto]`. Catégories vides : phrase d'état vide à la place du compteur et de la liste. L'intro « N actives sur M » reste dans le feuillet (texte inchangé).
- [ ] **Step 4: `DodojoClient`.** Retirer la phrase d'aide de l'état `absent` (l'intro du feuillet la porte). État connecté : `LinkIcon` + « Connecté à Dodojo. » en gras, « Synchroniser maintenant » primaire, « Déconnecter » en `variant="quiet" tone="danger"`. `loginHint` devient un bloc `bg-surface` avec `ring-1 ring-mat-rule` (le lien « Ouvrir Dodojo » garde son texte, son `href` et `target="_blank"`). Aucune autre logique ne bouge.
- [ ] **Step 5: Vérifier et commit.** `npx vitest run components/profil` : PASS. `git add components/profil && git commit -m "feat: profil, catégories lisibles et feuillet Dodojo (#196)"`.

### Task 6: États chargement et erreur

**Files:**
- Create: `components/profil/ProfilSkeleton.tsx`, `ProfilError.tsx`, `ProfilSkeleton.test.tsx`, `ProfilError.test.tsx`
- Modify: `app/profil/loading.tsx`, `app/profil/error.tsx`, `components/profil/Carnet.module.css`

**Interfaces:**
- Consumes: `RoomShell`, `RoomHead`, `Grain`, `Button`.
- Produces: `ProfilSkeleton(): JSX.Element` ; `ProfilError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }): JSX.Element` (`'use client'`).

- [ ] **Step 1: Écrire les tests.**
  - `ProfilSkeleton` : un `role="status"` de texte « Chargement du profil… », le `h1` « Profil », le carnet porte `aria-busy="true"`, aucune zone d'air (`[data-air]` absent), aucun bouton.
  - `ProfilError` : `role="alert"` avec le titre « Le carnet n'a pas pu s'ouvrir » et le texte « Ton profil ne s'est pas chargé. Vérifie ta connexion, puis réessaie. » ; un seul bouton « Réessayer » qui appelle `reset` au clic ; `console.error` appelé avec `'[ProfilError]'` et l'erreur ; aucune zone d'air.
- [ ] **Step 2: Lancer.** `npx vitest run components/profil/ProfilSkeleton.test.tsx components/profil/ProfilError.test.tsx` : FAIL.
- [ ] **Step 3: Implémenter.** Squelette : `RoomShell salle="profil"` sans `air`, `RoomHead`, carnet à toile, quatre feuillets vides à blocs `skel` (classe du module : fond `var(--color-surface-raised)`, `@keyframes` ne portant que `opacity`, bloc `prefers-reduced-motion` qui fige). Erreur : même cadre, un avis `role="alert"` sur papier (`Grain kind="paper"`), `h2` en `text-danger`, bouton `Button` primaire ; si `RoomShell` n'est pas importable depuis un composant client (async ou API serveur), n'y mettre que `RoomHead` et un conteneur de même gabarit, et le noter dans le commit. `loading.tsx` rend `<ProfilSkeleton />` ; `error.tsx` (`'use client'`) rend `<ProfilError {...props} />`. `RouteLoading`/`RouteError` ne sont plus utilisés par le Profil mais restent pour les autres salles.
- [ ] **Step 4: Vérifier.** `npx vitest run components/profil components/ui/RouteError.test.tsx app/metadata.test.ts` : PASS ; relancer `Carnet.module.css.test.ts` (les nouveaux `@keyframes` respectent la garde).
- [ ] **Step 5: Commit.** `git add components/profil app/profil && git commit -m "feat: profil, états chargement et erreur du carnet (#196)"`.

### Task 7: E2E, documentation, mesure et captures

**Files:**
- Create: `e2e/profil-carnet.spec.ts`
- Modify: `CLAUDE.md`, `DESIGN.md`

- [ ] **Step 1: Écrire `e2e/profil-carnet.spec.ts`** (sans seed, compte du `storageState`) :
  - Bureau 1280 × 800 : `getByRole('navigation', { name: 'Sommaire du carnet' })` visible avec six liens ; un clic sur « Catégories » amène la région `Catégories` dans le viewport ; après défilement jusqu'en bas, le sommaire reste visible (collant) ; le `details` du mot de passe a l'attribut `open`.
  - Téléphone 390 × 844 : sommaire caché ; `details` fermé ; six `h2` dans l'ordre ; dans la région `Catégories`, chaque `button` visible mesure au moins 44 px de haut.
  - Pas de défilement horizontal à 320, 390, 768 et 1280 (`scrollWidth <= clientWidth`).
  - Débordement : créer par l'interface une catégorie de 60 caractères sans espace, vérifier à 320 px l'absence de défilement horizontal, puis la supprimer (confirmation) dans un `try/finally`.
  - Tout sélecteur de liste est scopé `main [role="list"] > li`.
  - Lancer `npx playwright test e2e/profil-carnet.spec.ts e2e/theme.spec.ts e2e/profil-stats.spec.ts e2e/dodojo.spec.ts e2e/auth.spec.ts e2e/touch-targets.spec.ts e2e/responsive.spec.ts` si les `E2E_*` sont disponibles ; sinon les laisser à la CI et le dire dans le compte rendu.
- [ ] **Step 2: Mesure d'idle** avec `scripts/salles/measure-idle.mjs` (0a ; lire son en-tête pour ses arguments) sur `/profil`, CPU 4×, quatre combinaisons : bureau jour, bureau nuit, téléphone jour, téléphone nuit. Attendus :
  - 60 images/s partout, avec témoin figé dans la même passe.
  - Couches animées : bureau jour 2, bureau nuit 2, téléphone nuit 2, **téléphone jour 0**. L'écart d'images y est proche de 0 : c'est voulu (§8 choix 3), le consigner sans le corriger.
  - Écart sur 255 entre 0-5 s et 5-10 s au moins égal aux chiffres de la boucle 12 pour le bureau de jour (1,05 / 1,37) ; comparer les autres cas à `verdict-d.md` ligne 52.
  - Si le bureau de jour tombe plus bas : régler `hi`, `lo`, `period` de `PROFIL_AIR` (tests de la Task 1 verts), jamais ajouter de couche.
- [ ] **Step 3: Captures** (`npm run dev`, compte e2e, Playwright, jetables hors dépôt) :
  - Nominal : bureau jour, bureau nuit, téléphone jour, téléphone nuit. Dodojo `absent`, `connected`, `reconnect`. Chargement. Erreur (rendre `ProfilError` seul si le forçage est impossible). Catégories vide.
  - À contrôler à l'œil : l'ombre du tilleul n'apparaît **jamais** sur le papier d'un feuillet (défaut 3 de la boucle 11) ; chaque tache d'ombre a sa lumière à côté (soleil du tilleul) ; ni sommaire vide ni colonne de papier vide ; texte d'en-tête lisible sous la lumière de nuit sur téléphone ; le sommaire ne passe pas sous la barre du haut.
  - Joindre les chemins des captures au compte rendu.
- [ ] **Step 4: Documentation.** `CLAUDE.md` : dans « Primitives `Button` / `Field` », remplacer la phrase sur `/profil` (six `ProfilSection`…) par : carnet à six feuillets (`ProfilSection` = feuillet, papier tiré par hash de l'id, `ProfilToc`, `PROFIL_SECTIONS` source unique de l'ordre, des titres et des ancres), toujours un seul `Button` primaire par section, zone d'air `PROFIL_AIR` (jour téléphone sans zone), `details` du mot de passe ouvert d'emblée sur bureau seulement, `ThemeSetting` en jetons de thème (`border-ink`), plus de `border-engrave` au Profil. `DESIGN.md` §« Profil » : même contenu (structure, feuillets, sommaire, lumière, états). Si 0b a déjà réécrit ces passages, les compléter sans les dupliquer.
- [ ] **Step 5: Vérification finale.** `npx vitest run`, `npx tsc --noEmit`, `npm run lint`, `npm run build` : tout vert (le build est en webpack). Puis `git add e2e CLAUDE.md DESIGN.md && git commit -m "docs: profil, carnet du membre, e2e et mesure d'idle (#196)"`. Ne pas pousser.

---

## Auto-revue

- **Couverture du spec §7** : fichiers et responsabilités (tableau), contrats e2e/unitaires (Global Constraints, tests de chaque tâche), mock abandonné (Global Constraints), états nominal / vide (Task 5, Task 4) / chargement et erreur (Task 6) / Dodojo absent, connecté, à reconnecter (Task 5, `ProfilLayout.test`), zone d'air (Task 1, ≤ 3 téléphone, 6 bureau), vérification manuelle (Task 7), `CLAUDE.md` (Task 7).
- **Prototype** : sommaire collant bureau (Task 2), colonne de sommaire vide évitée (rangée d'onglets, pas de colonne), ombre sur le papier évitée (air sous le contenu + captures), idle faible au téléphone de jour traité par retrait de la zone (Task 1, 7).
- **Cohérence de noms** : `PROFIL_SECTIONS`, `getProfilSection`, `feuilletAnchor`, `sheetVariant`, `PROFIL_AIR`, `ProfilToc`, `useIsDesktop`, `ProfilSkeleton`, `ProfilError` sont définis en Task 1 à 6 et utilisés avec les mêmes graphies.
- **Review Focus** : 1 (Tasks 3, 5, 7), 2 (Task 5), 3 (Task 4), 4 (Task 6), 5 (Task 2 garde CSS, Task 7 mesure).
