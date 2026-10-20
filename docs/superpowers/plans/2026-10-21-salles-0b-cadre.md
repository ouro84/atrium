# Salles 0b « Cadre » Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Poser le cadre commun des salles du « Cabinet des feuilles » : le mur fixe (`Wall`) à la place de la photo d'atrium pour toutes les pages, l'air des salles (`Air`), l'enveloppe de salle (`RoomShell`, `RoomHead`), et le restyle de la nav, du titre de salle, de `Button` (état indisponible dessiné) et des toasts.

**Architecture:** `Wall` est un composant serveur fixe (`z-index: -1`) monté par `app/layout.tsx` pour tous les visiteurs ; il lit les jetons et les grains de la PR 0a. `Air` rend des couches de lumière animées (opacité et transformations séparées seulement) dans un `RoomShell` isolé, sous le contenu ; sa logique (style des zones, garde de budget) vit dans `lib/salle-air.ts`. Les restyles gardent les exports, les noms accessibles, `isActive` et le contrat `--app-bottom-inset`.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS v4 (CSS-first), CSS Modules, Vitest 4 + jsdom + Testing Library, Playwright, Serwist.

**Spec:** `docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md` (§3 anti-buts, §4 contraintes, §6 contrat, §8 choix 1, 2, 3 et 4). À lire en entier avant la tâche 1, avec `CLAUDE.md`, `components/card/CLAUDE.md` et `lib/CLAUDE.md`.

**Prototype (lecture seule, par chemin absolu, jamais copié ni commité) :** `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/concours-salles-2/d/boucle-11/` : `salles.css` §3 mur `body::before` (lignes 309-352, jetons du mur 75-116 et 179-233), §5 bis air (392-435), §7 nav (465-525), §8 primitives et `.btn` indisponible (528-569), §9 `.room-head` (572-583), toasts (796-816), mouvement réduit et pause (844-856) ; `common.js` (`maskAir` 129-151, zone de toasts 160-168). Boucle 12 : soleil du tilleul, `…/d/boucle-12/salles.css:430-441`.

**Exécution :** sous-agent dans un worktree git isolé, branche `feat/salles-0b-cadre` créée depuis `main` à jour **après la fusion de 0a**. Jamais de commit sur `main`. **Pas de push** : le lead pousse, ouvre la PR et fusionne quand la CI est verte. Copier `.env.local` de la racine du dépôt principal dans le worktree (fichier ignoré par git) pour le build et les e2e ; ne jamais le commiter.

## Global Constraints

- Tout est jeton : aucun hex, `oklch()`, `rgb()`, `white`/`black`, `bg-white`, `text-white` ni `dark:` dans un composant ou un CSS Module ; une couleur passe par `var(--color-…)` ou une classe Tailwind de jeton.
- Les deux blocs nuit de `app/globals.css` (`:root[data-theme="dark"]` et `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }`) restent **textuellement identiques** et **hors `@layer`**.
- Ne jamais surcharger en nuit `scrim`, `on-scrim`, `card-*`, `type-*`.
- `body` garde `background-color: var(--color-void)` (`e2e/theme.spec.ts`, `lib/theme.test.ts` : `themeColor` = `--color-void`).
- Aucun composant ne lit `data-theme` ni `prefers-color-scheme` : le thème passe par des variables posées dans les blocs de `globals.css`.
- Animation : seules `opacity`, `translate`, `rotate`, `scale` s'animent ; aucun `filter`, `backdrop-filter` ni `mix-blend-mode` sur une règle animée ; un bloc `@media (prefers-reduced-motion: reduce)` dans chaque module qui anime (garde `lib/__tests__/idle-budget.test.ts` de 0a).
- Au plus 3 couches d'air visibles sur téléphone (< 768 px), 6 sur bureau, par thème.
- Cibles interactives ≥ 44 px ; `Button` reste `type="button"` par défaut ; `aria-disabled` reste `aria-disabled`.
- Noms à préserver : landmarks « Navigation principale » et « Onglets », zone `role="status"` « Notifications » toujours présente, région « Mise à jour », `h1` au texte exact du titre de salle (un seul par page), classe `max-w-page` sur le conteneur de salle (`e2e/responsive.spec.ts:127` lit `main .max-w-page`).
- Contrat `--app-bottom-inset` inchangé : `h-16` de `TabBar`, `data-nav="tabbar"` posé par `app/layout.tsx` seulement si connecté, toasts à `bottom: calc(var(--app-bottom-inset, 0px) + 1rem)`.
- `public/` hors précache sauf liste blanche `PRECACHED_PUBLIC_FILES` de `next.config.ts`.
- Noms du contrat 0a consommés, jamais redéfinis : jetons `--color-mat-*` et variables `--mat-*`, `lib/salle-grain.ts`, `components/salle/Grain.tsx`, `public/salles/**`.
- Commits `type: description` (description en français), un par tâche. Code, noms et identifiants en anglais.

## Review Focus

1. **Visiteur non connecté** (`/login`, `/reset-password`, `/offline`) : le mur est là, la nav et `data-nav` ne le sont pas ; aucune réserve d'espace en bas. Test : tâche 2, e2e sans session.
2. **Mouvement réduit** : la lumière est figée à 85 % de sa crête, pas éteinte, et rien ne bouge. Test : tâche 4, lecture du CSS.
3. **Nuit (choix explicite et Auto)** : feuillage et soleil disparaissent, lampe et poussière apparaissent, sans qu'aucun composant lise le thème ; les blocs nuit restent identiques. Test : tâche 4 (variables `--air-day`/`--air-night`) et tâche 1 (identité des blocs).
4. **Bouton `aria-disabled="true"` sans `disabled`** (patron « double tap » de l'Exposition) : il est dessiné indisponible comme un `disabled`, alors qu'un bouton `aria-busy="true"` garde son aspect. Test : tâche 7.
5. **Fichier de la liste blanche de précache absent** : `readFileSync` casserait `next build`. Test : tâche 2, chaque entrée de `PRECACHED_PUBLIC_FILES` existe dans `public/`.
6. **Zone retirée sur bureau** (`desktop: null`, symétrique de `mobile: null`) : invisible dès 768 px et non comptée dans le budget bureau, toujours visible et comptée sur téléphone ; une zone aux deux `null` n'est jamais visible. Test : tâche 3 (`isZoneVisible`, `countVisibleZones`) et tâche 4 (`data-desktop="off"`).
7. **`--mat-crown-img` oubliée dans un bloc nuit** (la couronne de l'Entrée garderait le carreau de soleil la nuit) : jour `url('/salles/lumiere/verriere-tilleul.webp')`, nuit `url('/salles/lumiere/crown.webp')` dans les deux blocs nuit, textuellement identiques. Test : tâche 4 (`salle-materials.test.ts` de 0a étendu, identité des blocs de `Wall.test.tsx`).
8. **Air posé sous un contenu opaque = idle mort** : 0b ne déclare aucune zone, donc rien ne le prouve ici. La PR 1 (Exposition, première salle mesurée) porte une **étape de mesure bloquante** (`scripts/salles/measure-idle.mjs` : écart ≥ 1,5 sur 255 entre 0–5 s et 5–10 s ; 60 images/s sous CPU 4× au bureau de jour) ; en cas d'échec, son exécutant s'arrête et le signale au lead, qui seul décide d'un repli (air au-dessus avec masque `clip-path` sur téléphone, comme la boucle 11). Ne rien anticiper de ce repli en 0b.

## Choix du plan (non tranchés par la spec)

1. **Air sous le contenu, sans masque** : la spec (§6) dit « posés sous le contenu ». Le `RoomShell` est `isolate` et l'air y prend `z-index: var(--z-air)` (−1) : il passe sous tout le contenu en flux, au-dessus du mur. `maskAir` (découpe `clip-path` du prototype, mobile) n'est **pas** porté (décision du propriétaire 2026-10-21 : air sous le contenu ; le repli « air au-dessus + `clip-path` » n'est codé que sur ordre du lead après la mesure bloquante de la PR 1).
2. **Image et thème par couche** : `leaves` et `sun` vivent de jour, `lamp` et `motes` de nuit. `sun` montre `soleil-tilleul.webp` (puis `-2` pour la deuxième zone `sun`) sur bureau et `leaves.webp` sur téléphone, comme le créneau `air-a` du prototype (boucle 11 au téléphone, boucle 12 sur bureau). Le thème atteint le CSS par deux variables non colorées posées dans `globals.css` : `--air-day` (`block` le jour, `none` la nuit) et `--air-night` (l'inverse).
3. **Unités de `AirZone`** : `period` en secondes = durée du mouvement principal ; les durées secondaires en dérivent (fondu × 0,86, pulsation × 1,18) ; `delay` en secondes, rendu en `animation-delay` **négatif** (la couche démarre en milieu de course). Les clés `layer`, `mobile` et `desktop` d'un `mobile` partiel sont ignorées. `desktop` n'accepte que `null` (retrait dès 768 px) : la géométrie de bureau est celle de la zone elle-même.
4. **Logique d'air dans `lib/salle-air.ts`** (règle « `lib/` pour la logique ») ; `components/salle/Air.tsx` réexporte `AirLayer` et `AirZone` pour tenir le contrat §6.
5. **Pas de zone d'air déclarée dans cette PR** : `RoomShell` accepte `air` mais aucune salle ne le passe ; chaque PR de salle déclare ses zones et prouve le budget avec `measure-idle.mjs`. L'idle des pages ne change donc pas en 0b (le décor photo animé disparaît).
6. **`RoomHead` prend aussi `className?`** (les appelants gardent leur `mb-8`). Le sous-titre de `RoomTitle` passe **avant** le `h1` (la ligne `.room-num` du prototype) et reste un `<p>`.
7. **Jetons retirés** : `--color-veil` (seul `AtriumBackdrop` le lisait) et `--color-stone-hi|mid|lo` (seul `RoomTitle` les lisait). `--color-engrave` reste (bordures du Profil) ; sa paire de contraste passe sur `void`.
8. **`Button` : état indisponible dans `components/ui/Button.module.css`** (CSS non superposé, il l'emporte sur les utilitaires de `@layer utilities` sans dépendre de l'ordre des variantes) ; cadenas par une prop optionnelle `locked?: boolean` (ajout non cassant, `buttonClasses()` inchangé dans sa signature).
9. **`AppNav` n'est plus collant ni flouté** (prototype : barre posée sur le mur ; un `backdrop-filter` au-dessus de couches animées recompose chaque image). `TabBar` devient opaque (`bg-surface`), sans flou.
10. **Toast** : tuile inversée `bg-ink text-void`, action soulignée en `text-void` (le pourpre est illisible sur l'encre), entrée `toast-in` (opacité + translation) dans `ToastProvider.module.css`. `UpdateToast` n'est pas restylé ici.
11. **`PRECACHED_PUBLIC_FILES` devient une liste vide typée `string[]`** : le mécanisme reste pour la PR 4 (offline).
12. Le wrapper de `components/dev/CardLabClient.tsx:292` (page de dev, huitième copie) n'est pas remplacé.

## Passages de documentation à réécrire (dans la tâche qui les rend faux)

- `CLAUDE.md` : « Décor de l'atrium (issue #186) » (ligne 113, entièrement : `AtriumBackdrop`, condition « seulement si connecté », `--atrium-*`, jetons `veil`/`stone-*`, `RoomTitle` « frise de pierre gravée », précache de `atrium/day.webp` et `night.webp`, `lib/__tests__/atrium-decor.test.ts`) ; « Nav mobile = barre d'onglets en bas (issue #189) » (ligne 117 : aspect de la barre du haut et de la barre d'onglets) ; « Primitives `Button` / `Field` (issue #187) » (ligne 121 : état indisponible, `locked`) ; « Dialogues modaux » (ligne 119 : phrase sur les toasts, aspect) ; « Détourage et décors (issue #188) » (ligne 160 : la phrase sur le précache reste vraie, la vérifier).
- `DESIGN.md` : en-tête de jetons (lignes 19-24 : `veil`, `stone-*`, `engrave`) ; §2 « The atrium decor » (206-216) ; §5 « Buttons » (260, `disabled` = `opacity-50`) ; §5 « Room title (RoomTitle) » (338-341) ; §5 « Navigation » (343-350) ; §5 « Toasts and state pages » (352-354) ; §5 « Profil » (360, « content sits straight on the atrium veil ») ; §6 « Do » (369, décor photo et `void` des pages d'entrée).

---

### Task 1: Le mur (`Wall`) remplace `AtriumBackdrop`

**Files:**
- Create: `components/salle/Wall.tsx`, `components/salle/Wall.module.css`, `components/salle/Wall.test.tsx`
- Delete: `components/ui/AtriumBackdrop.tsx`, `components/ui/AtriumBackdrop.module.css`, `components/ui/AtriumBackdrop.test.tsx` (exigeait 5 enfants), `lib/__tests__/atrium-decor.test.ts`
- Modify: `app/globals.css:140-156` (bloc `:root` des `--atrium-*`), `:188-197` et `:215-224` (deux blocs nuit), `app/globals.css:36` (`--color-veil`), `lib/__tests__/design-contrast.test.ts:49-50` (paires `ink`/`muted` sur `veil`)
- Temporary: `app/layout.tsx` (import `AtriumBackdrop` → `Wall`, toujours sous la condition `user` jusqu'à la tâche 2)

**Interfaces:**
- Consumes (0a) : `Grain({ id, kind, className? })` de `components/salle/Grain.tsx` ; `--mat-sky`, `--mat-plaster-opacity`, `--mat-badigeon-opacity` ; `--color-mat-wall-edge`, `--color-mat-wall-floor`.
- Produces : `export function Wall(): JSX.Element` (composant serveur, sans directive) ; racine `<div data-testid="salle-wall" aria-hidden="true">`.

- [ ] **Step 1: Préflight 0a**

Run: `ls lib/salle-grain.ts components/salle/Grain.tsx components/salle/Grain.module.css lib/__tests__/idle-budget.test.ts public/salles/lumiere/leaves.webp public/salles/lumiere/lamp.webp public/salles/lumiere/motes.webp public/salles/lumiere/soleil-tilleul.webp public/salles/lumiere/soleil-tilleul-2.webp && grep -cE -- "--mat-sky:|--mat-plaster-opacity:|--mat-badigeon-opacity:|--color-mat-wall-edge:|--color-mat-wall-floor:|--color-mat-rule:|--color-mat-rule-strong:|--color-mat-shadow-deep:" app/globals.css`
Expected: tous les fichiers listés, compteur ≥ 8. Sinon : arrêter et signaler au lead que 0a n'est pas fusionnée ou a changé un nom du contrat. Lire `components/salle/Grain.module.css` : noter si la règle de `[data-grain]` applique déjà `--mat-<kind>-opacity` (décide de l'étape 3).

- [ ] **Step 2: Écrire le test qui échoue**

`components/salle/Wall.test.tsx` (`// @vitest-environment jsdom`), deux `describe` :

```tsx
describe('Wall', () => {
  it('est masqué aux technologies d’assistance', () => {
    render(<Wall />);
    expect(screen.getByTestId('salle-wall')).toHaveAttribute('aria-hidden', 'true');
  });
  it('pose le badigeon puis l’enduit', () => {
    render(<Wall />);
    const kinds = [...screen.getByTestId('salle-wall').querySelectorAll('[data-grain]')].map(e => e.getAttribute('data-grain'));
    expect(kinds).toEqual(['badigeon', 'plaster']);
  });
});
```

Plus « ne contient ni texte ni élément focusable » (repris d'`AtriumBackdrop.test.tsx`) et « est stable d'un rendu à l'autre » (deux rendus, même `innerHTML`).

Second `describe('mur : globals.css')`, qui reprend les gardes d'`atrium-decor.test.ts` :
- « les deux blocs nuit sont textuellement identiques » : `normalize(nightAuto) === normalize(nightExplicit)` ;
- « body garde le fond void » : `normalize(blockBody(css, '  body {'))` contient `background-color: var(--color-void);` ;
- « aucune variable --atrium-* ni jeton veil » : `css` ne correspond ni à `/--atrium-/` ni à `/--color-veil\b/` ;
- « les variables lues par le mur ont une valeur de nuit » : `--mat-sky`, `--mat-plaster-opacity`, `--mat-badigeon-opacity` sont déclarées (`${name}:`) dans `nightExplicit` et dans `nightAuto` ;
- « Wall.module.css statique et en jetons » : le fichier sans commentaires ne correspond pas à `/data-theme|prefers-color-scheme|animation|@keyframes|#[0-9a-f]{3,8}\b|oklch\(|rgb\(|\bwhite\b|\bblack\b/i`.

Compléter `lib/__tests__/css-blocks.ts` (**créé par 0a**, Task 5 : `stripComments`, `blockBody`, `normalize`, même algorithme qu'`atrium-decor.test.ts`) avec `nightBlocks(css): { day: string; nightExplicit: string; nightAuto: string }` (mêmes ouvreurs que l'ancien test) ; ne pas le recréer. Les tâches 4, 7 et 9 l'importent.

- [ ] **Step 3: Lancer le test, vérifier qu'il échoue**

Run: `npx vitest run components/salle/Wall.test.tsx`
Expected: FAIL (`Cannot find module './Wall'`).

- [ ] **Step 4: Implémenter `Wall` et `Wall.module.css`**

Structure : `div.wall` (`data-testid="salle-wall"`, `aria-hidden`) contenant `<Grain id="wall" kind="badigeon" className={styles.badigeon} />` puis `<Grain id="wall" kind="plaster" className={styles.plaster} />`. CSS : `.wall { position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }` ; `.badigeon, .plaster { position: absolute; inset: 0; }` (et `opacity: var(--mat-badigeon-opacity)` / `var(--mat-plaster-opacity)` **seulement si** `Grain.module.css` ne l'applique pas déjà, voir étape 1) ; `.wall::after` porte, dans cet ordre, `var(--mat-sky, none)`, la vignette radiale et le sol du prototype (`salles.css:328-330`) avec `--color-mat-wall-edge` et `--color-mat-wall-floor`. Aucune animation. Commentaire d'en-tête : source (spec §6, prototype §3), règle « statique ».

- [ ] **Step 5: Retirer l'ancien décor**

Supprimer les trois fichiers `AtriumBackdrop*` et `lib/__tests__/atrium-decor.test.ts` ; retirer de `app/globals.css` les lignes `--atrium-*` du bloc `:root` jour (et leur commentaire ; le bloc reste, il porte les `--mat-*` de 0a et reste le **premier** `:root {` du fichier) et les cinq lignes `--atrium-*` de chaque bloc nuit ; retirer `--color-veil` du jour et des deux blocs nuit (et sa mention dans le commentaire du groupe « thème ») ; retirer les paires `['ink', 'veil']` et `['muted', 'veil']` de `design-contrast.test.ts`. Dans `app/layout.tsx`, remplacer l'import et l'usage d'`AtriumBackdrop` par `Wall` (`@/components/salle/Wall`), sans changer la condition (tâche 2).

- [ ] **Step 6: Lancer les tests**

Run: `npx vitest run components/salle lib/__tests__/design-contrast.test.ts lib/theme.test.ts lib/__tests__/app-bottom-inset.test.ts && npx tsc --noEmit`
Expected: PASS, aucune erreur de type.

- [ ] **Step 7: Commit**

```bash
git add -A components/salle components/ui app/globals.css app/layout.tsx lib/__tests__
git commit -m "feat: salles, le mur commun (Wall) remplace le décor photo de l'atrium (0b)"
```

---

### Task 2: Le mur pour tous, précache vidé, `public/atrium/` supprimé

**Files:**
- Modify: `app/layout.tsx:72-83` (montage), `next.config.ts:7-20` (liste blanche), `components/ui/IdlePause.tsx:5-11` (commentaire : `AtriumBackdrop.module.css` → couches d'`Air`)
- Delete: `public/atrium/day.webp`, `public/atrium/night.webp`
- Create: `lib/__tests__/precache-list.test.ts`
- Modify: `e2e/theme.spec.ts` (un `describe` sans session)
- Docs: `CLAUDE.md` ligne 113, `DESIGN.md` §2 « The atrium decor », §6 « Do » (ligne 369), en-tête lignes 19-20 (`veil`)

**Interfaces:**
- Consumes : `Wall` (tâche 1), `IdlePause` (inchangé).
- Produces : `const PRECACHED_PUBLIC_FILES: string[] = []` dans `next.config.ts` (la PR 4 y ajoutera ses textures).

- [ ] **Step 1: Écrire les tests qui échouent**

`lib/__tests__/precache-list.test.ts` (environnement node) : lit `next.config.ts` en texte, extrait le littéral de `PRECACHED_PUBLIC_FILES` par regex (`/PRECACHED_PUBLIC_FILES[^=]*=\s*\[([\s\S]*?)\]/`), puis :

```ts
it('aucun fond d’atrium dans la liste blanche', () => { expect(entries.some(f => f.startsWith('atrium/'))).toBe(false); });
it('chaque fichier listé existe dans public/ (sinon readFileSync casse next build)', () => {
  for (const f of entries) expect(existsSync(join(process.cwd(), 'public', f)), f).toBe(true);
});
it('public/atrium/ n’existe plus', () => { expect(existsSync(join(process.cwd(), 'public', 'atrium'))).toBe(false); });
```

`e2e/theme.spec.ts`, nouveau `test.describe('sans session', …)` avec `test.use({ storageState: { cookies: [], origins: [] } })` : sur `/login`, `page.getByTestId('salle-wall')` est attaché (`toBeAttached()`), `page.getByRole('navigation', { name: 'Onglets' })` a un compte de 0, `body` n'a pas d'attribut `data-nav`, et le fond calculé de `body` égale `--color-void` (réutiliser `backgrounds(page)`).

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run lib/__tests__/precache-list.test.ts`
Expected: FAIL sur « aucun fond d'atrium » et « public/atrium/ n'existe plus ».

- [ ] **Step 3: Implémenter**

`app/layout.tsx` : dans `ToastProvider`, monter `<Wall />` et `<IdlePause />` **hors** de la condition, puis `{user && <AppNav … />}` ; `data-nav={user ? 'tabbar' : undefined}` inchangé ; mettre à jour le commentaire. `next.config.ts` : `const PRECACHED_PUBLIC_FILES: string[] = [];` et commentaire réécrit (plus de fonds d'atrium ; la liste reste le seul moyen de précacher un fichier de `public/` ; piège Serwist conservé mot pour mot). `git rm public/atrium/day.webp public/atrium/night.webp`. Commentaire d'`IdlePause` : il met en pause les couches d'`Air` (`components/salle/Air.module.css`).

- [ ] **Step 4: Vérifier**

Run: `npx vitest run lib/__tests__/precache-list.test.ts components/ui/IdlePause.test.tsx && npm run build && grep -oE "'url':'[^']*'" public/sw.js | grep -c atrium`
Expected: tests PASS, build réussi, compteur `0`. Puis, si `.env.local` est présent : `node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/theme.spec.ts` → PASS (sinon, noter « e2e laissé à la CI »).

- [ ] **Step 5: Documentation**

Réécrire `CLAUDE.md` « Décor de l'atrium (issue #186) » en « Mur et air des salles (issue #186, puis salles 0b) » : `Wall` monté pour **tous** les visiteurs (connectés ou non) avec `IdlePause` ; `AppNav` seulement si connecté ; `body` garde `void` ; plus de `--atrium-*` ni de `veil` ; liste blanche de précache vide, piège Serwist et commande de vérification conservés ; textures `public/textures/*` (toujours générées par `scripts/gen-textures.mjs`) inchangées ; renvoi vers `lib/salle-air.ts` et `components/salle/Air.tsx` (complété en tâche 4) et vers `RoomTitle` (tâche 5). `DESIGN.md` §2 : remplacer « The atrium decor » par « The wall » (couches, jetons consommés, pas d'animation) ; §6 « Do » : le mur est sur toutes les pages, `void` reste le fond de `body` ; retirer `veil` de l'en-tête.

- [ ] **Step 6: Commit**

```bash
git add -A app/layout.tsx next.config.ts public/atrium components/ui/IdlePause.tsx lib/__tests__/precache-list.test.ts e2e/theme.spec.ts CLAUDE.md DESIGN.md
git commit -m "feat: salles, le mur pour tous les visiteurs et fin du précache de l'atrium (0b)"
```

---

### Task 3: Logique de l'air (`lib/salle-air.ts`)

**Files:**
- Create: `lib/salle-air.ts`, `lib/salle-air.test.ts`

**Interfaces:**
- Produces :
  - `type AirLayer = 'leaves' | 'lamp' | 'motes' | 'sun'`
  - `interface AirZone { layer: AirLayer; x: string; y: string; w: string; h: string; lo: number; hi: number; period: number; delay?: number; mobile?: Partial<AirZone> | null; desktop?: null }` (`mobile: null` retire la zone sous 768 px ; `desktop: null`, symétrique, la retire dès 768 px — décision du propriétaire 2026-10-21, consommée par la PR 1)
  - `type AirViewport = 'phone' | 'desktop'` ; `type AirTheme = 'day' | 'night'`
  - `const AIR_LIMITS: Readonly<Record<AirViewport, number>>` = `{ phone: 3, desktop: 6 }`
  - `function airLayerTheme(layer: AirLayer): AirTheme` (`leaves`, `sun` → `day` ; `lamp`, `motes` → `night`)
  - `function isZoneVisible(zone: AirZone, viewport: AirViewport, theme: AirTheme): boolean` (thème de la couche ; sur `phone`, faux si `mobile === null` ; sur `desktop`, faux si `desktop === null`)
  - `function countVisibleZones(zones: readonly AirZone[], viewport: AirViewport, theme: AirTheme): number` (compte par `isZoneVisible` : une zone `desktop: null` ne pèse que sur le budget téléphone)
  - `function airBudgetWarnings(zones: readonly AirZone[]): string[]` (une chaîne par couple viewport × thème au-dessus de `AIR_LIMITS`)
  - `function airZoneStyle(zone: AirZone): Record<string, string>`

- [ ] **Step 1: Écrire le test qui échoue**

```ts
const leaves: AirZone = { layer: 'leaves', x: 'calc(100% - 640px)', y: '70px', w: '600px', h: '432px', lo: 0.05, hi: 0.34, period: 7.1, delay: 1.8,
  mobile: { x: 'calc(100% - 330px)', y: '60px', w: '340px', h: '245px' } };

it('airZoneStyle : géométrie, bornes, durée en s, délai négatif', () => {
  expect(airZoneStyle(leaves)).toEqual({
    '--air-x': 'calc(100% - 640px)', '--air-y': '70px', '--air-w': '600px', '--air-h': '432px',
    '--air-lo': '0.05', '--air-hi': '0.34', '--air-period': '7.1s', '--air-delay': '-1.8s',
    '--air-x-m': 'calc(100% - 330px)', '--air-y-m': '60px', '--air-w-m': '340px', '--air-h-m': '245px',
  });
});
it('airZoneStyle : délai absent = 0 s ; mobile null ou absent = aucune variable -m', () => {
  const { delay, ...rest } = leaves; void delay;
  expect(airZoneStyle({ ...rest, mobile: null })['--air-delay']).toBe('-0s');
  expect(Object.keys(airZoneStyle({ ...rest, mobile: undefined })).some(k => k.endsWith('-m'))).toBe(false);
});
it('airZoneStyle : un mobile partiel peut régler lo, hi, period, delay ; layer et mobile y sont ignorés', () => {
  const s = airZoneStyle({ ...leaves, mobile: { hi: 0.2, period: 9, delay: 2, layer: 'lamp', mobile: null } });
  expect(s['--air-hi-m']).toBe('0.2'); expect(s['--air-period-m']).toBe('9s'); expect(s['--air-delay-m']).toBe('-2s');
  expect(Object.keys(s).filter(k => k.endsWith('-m'))).toEqual(['--air-hi-m', '--air-period-m', '--air-delay-m']);
});
it('isZoneVisible : thème de la couche, et mobile null retire la zone sur téléphone seulement', () => {
  const off = { ...leaves, mobile: null };
  expect([isZoneVisible(leaves, 'phone', 'day'), isZoneVisible(leaves, 'phone', 'night'), isZoneVisible(off, 'phone', 'day'),
    isZoneVisible(off, 'desktop', 'day'), isZoneVisible({ ...leaves, layer: 'lamp' }, 'desktop', 'night')]).toEqual([true, false, false, true, true]);
});
it('isZoneVisible : desktop null retire la zone sur bureau seulement ; les deux null = jamais visible', () => {
  const phoneOnly = { ...leaves, desktop: null };
  const never = { ...leaves, mobile: null, desktop: null };
  expect([isZoneVisible(phoneOnly, 'phone', 'day'), isZoneVisible(phoneOnly, 'desktop', 'day'),
    isZoneVisible(never, 'phone', 'day'), isZoneVisible(never, 'desktop', 'day')]).toEqual([true, false, false, false]);
});
it('countVisibleZones : une zone desktop null ne compte que sur téléphone', () => {
  const phoneOnly = { ...leaves, desktop: null };
  expect([countVisibleZones([phoneOnly, leaves], 'phone', 'day'), countVisibleZones([phoneOnly, leaves], 'desktop', 'day')]).toEqual([2, 1]);
});
it('airZoneStyle : desktop n’écrit aucune variable', () => {
  expect(airZoneStyle({ ...leaves, desktop: null })).toEqual(airZoneStyle(leaves));
});
it('airBudgetWarnings : 3 zones de jour → rien ; 4 → avertissement téléphone ; 7 lampes hors téléphone → avertissement bureau', () => {
  expect(airBudgetWarnings([leaves, leaves, leaves])).toEqual([]);
  expect(airBudgetWarnings([leaves, leaves, leaves, { ...leaves, layer: 'sun' }])).toEqual([expect.stringMatching(/téléphone.*jour.*4.*3/)]);
  expect(airBudgetWarnings(Array(7).fill({ ...leaves, layer: 'lamp', mobile: null }))).toEqual([expect.stringMatching(/bureau.*nuit.*7.*6/)]);
});
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run lib/salle-air.test.ts`
Expected: FAIL (module introuvable).

- [ ] **Step 3: Implémenter `lib/salle-air.ts`**

Fonctions pures, sans dépendance. Ordre des clés de `airZoneStyle` : celui du test (géométrie, `lo`, `hi`, `period`, `delay`, puis variables `-m` dans le même ordre, seulement pour les clés présentes dans `mobile`). Les nombres sont écrits par `String(n)`. Message d'avertissement : `` `[Air] ${n} zones visibles sur ${viewport === 'phone' ? 'téléphone' : 'bureau'} de ${theme === 'day' ? 'jour' : 'nuit'} (max ${AIR_LIMITS[viewport]})` ``.

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run lib/salle-air.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/salle-air.ts lib/salle-air.test.ts
git commit -m "feat: salles, logique des zones d'air et garde de budget (0b)"
```

---

### Task 4: Les couches d'air (`Air`)

**Files:**
- Create: `components/salle/Air.tsx`, `components/salle/Air.module.css`, `components/salle/Air.test.tsx`
- Modify: `app/globals.css` (échelle z : `--z-air: -1;` ; bloc `:root` jour : `--air-day: block; --air-night: none;` et `--mat-crown-img: url('/salles/lumiere/verriere-tilleul.webp');` ; les deux blocs nuit : `--air-day: none; --air-night: block;` et `--mat-crown-img: url('/salles/lumiere/crown.webp');`), `lib/__tests__/salle-materials.test.ts` (0a : `crown-img` ajouté à `VARYING`)
- Docs: `CLAUDE.md` (paragraphe réécrit en tâche 2 : section Air)

**Interfaces:**
- Consumes : tout `lib/salle-air.ts` (tâche 3) ; images `public/salles/lumiere/{leaves,lamp,motes,soleil-tilleul,soleil-tilleul-2,verriere-tilleul,crown}.webp` (0a) ; `lib/__tests__/salle-materials.test.ts` et `css-blocks.ts` (0a).
- Produces : `export type { AirLayer, AirZone } from '@/lib/salle-air'` ; `export function Air({ zones }: { zones: readonly AirZone[] }): JSX.Element | null` (rien si `zones` est vide) ; racine `div[data-testid="salle-air"][aria-hidden="true"]`, une `span[data-air=<layer>]` par zone avec `style={airZoneStyle(zone)}`, `data-mobile="off"` si `mobile === null`, `data-desktop="off"` si `desktop === null`, `data-variant="1" | "2"` sur les zones `sun` (alternance dans l'ordre des zones `sun`).
- Produces (`app/globals.css`) : `--mat-crown-img` (décision du propriétaire 2026-10-21, consommée par la PR 4 pour la couronne de la feuille accrochée) : jour `url('/salles/lumiere/verriere-tilleul.webp')` (carreau de soleil) dans le `:root` jour avec les autres `--mat-*` de 0a ; nuit `url('/salles/lumiere/crown.webp')` dans **les deux** blocs nuit, texte identique. Les deux fichiers sont livrés par 0a (`gen-lumieres.mjs`).

- [ ] **Step 1: Écrire le test qui échoue**

`components/salle/Air.test.tsx` (`jsdom`), fixtures `leaves` (copiée de `lib/salle-air.test.ts`) et `lamp = { ...leaves, layer: 'lamp' }` :

```tsx
it('ne rend rien sans zone', () => { const { container } = render(<Air zones={[]} />); expect(container).toBeEmptyDOMElement(); });
it('une span aria-hidden par zone, avec sa couche et ses variables', () => {
  render(<Air zones={[leaves, lamp]} />);
  const root = screen.getByTestId('salle-air');
  expect(root).toHaveAttribute('aria-hidden', 'true');
  const spans = root.querySelectorAll('span[data-air]');
  expect([...spans].map(s => s.getAttribute('data-air'))).toEqual(['leaves', 'lamp']);
  expect((spans[0] as HTMLElement).style.getPropertyValue('--air-period')).toBe('7.1s');
});
// + « mobile: null pose data-mobile="off" » ; « desktop: null pose data-desktop="off" (et pas data-mobile) » ;
// + « trois zones sun → data-variant ['1','2','1'] » ;
// + « avertit en dev au-delà du budget » : spy console.warn, 4 × leaves → appelé avec /téléphone/.

describe('Air.module.css', () => {
  // css = fichier sans commentaires
  it('pause hors onglet', () => {
    expect(css).toMatch(/:global\(html\[data-idle=['"]paused['"]\]\)[^{]*\{[^}]*animation-play-state:\s*paused/);
  });
  it('mouvement réduit : figé à 85 % de la crête, sans animation', () => {
    const reduced = blockBody(css, '@media (prefers-reduced-motion: reduce)');
    expect(reduced).toMatch(/animation:\s*none/);
    expect(reduced).toContain('calc(var(--lo) + (var(--hi) - var(--lo)) * 0.85)');
  });
  it('le thème arrive par --air-day / --air-night, jamais par data-theme', () => {
    expect(css).toMatch(/display:\s*var\(--air-day/); expect(css).toMatch(/display:\s*var\(--air-night/);
    expect(css).not.toMatch(/data-theme|prefers-color-scheme/);
  });
  it('sous le contenu : z-index de l’échelle', () => { expect(css).toContain('z-index: var(--z-air)'); });
  it('aucun filter, backdrop-filter ni mix-blend-mode', () => { expect(css).not.toMatch(/filter|mix-blend-mode/); });
});
describe('globals.css', () => {
  it('--air-day et --air-night basculent dans les deux blocs nuit', () => { /* jour : block/none ; nightExplicit et nightAuto : none/block */ });
});
// Air.module.css : « desktop off » → /@media \(width >= 48rem\)[^{]*\{[^}]*\[data-desktop=['"]off['"]\][^{]*\{[^}]*display:\s*none/
```

Et, dans `lib/__tests__/salle-materials.test.ts` (créé par 0a) : ajouter `'crown-img'` à `VARYING` (déclarée le jour, surchargée la nuit avec une autre valeur, donc présente dans les deux blocs) et deux assertions exactes : `decl(day, '--mat-crown-img')` = `url('/salles/lumiere/verriere-tilleul.webp')`, `decl(nightExplicit, '--mat-crown-img')` = `url('/salles/lumiere/crown.webp')`. Le test « aucune autre variable --mat-* » et « chaque url() existe dans public/ » de 0a couvrent le reste ; l'identité textuelle des deux blocs nuit est déjà gardée par `Wall.test.tsx` (tâche 1).

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run components/salle/Air.test.tsx`
Expected: FAIL (module introuvable).

- [ ] **Step 3: Implémenter `Air.tsx`**

Sans directive (utilisable depuis un composant serveur ou client). Avertissement : `if (process.env.NODE_ENV !== 'production') airBudgetWarnings(zones).forEach(w => console.warn(w));` au rendu.

- [ ] **Step 4: Implémenter `Air.module.css` et les variables de `globals.css`**

- `.air { position: absolute; inset: 0; z-index: var(--z-air); overflow: hidden; pointer-events: none; }`
- `.air > span` : `position: absolute; left/top/width/height` depuis `--air-x|y|w|h` ; `--lo: var(--air-lo); --hi: var(--air-hi); opacity: var(--lo);` ; `background: center / 100% 100% no-repeat`.
- Par couche (`[data-air='…']`) : `leaves` et `sun` → `display: var(--air-day, block)` ; `lamp` et `motes` → `display: var(--air-night, none)`. Images : `leaves` → `/salles/lumiere/leaves.webp` ; `lamp` → `lamp.webp` ; `motes` → `motes.webp` ; `sun` → `leaves.webp`, puis `soleil-tilleul.webp` (`data-variant='1'`) et `soleil-tilleul-2.webp` (`'2'`) dans `@media (width >= 48rem)`.
- Animations (keyframes du prototype `salles.css:430-435`, valeurs exactes) : `leaves` et `sun` = `air-sway var(--air-period)` + `air-fade calc(var(--air-period) * 0.86)` ; `lamp` = `air-fade calc(var(--air-period) * 0.87)` + `air-pulse calc(var(--air-period) * 1.18)` + `air-drift var(--air-period)` ; `motes` = `air-motes var(--air-period)` ; toutes `ease-in-out var(--air-delay) infinite alternate`.
- `@media (width < 48rem)` : géométrie, `--lo`, `--hi`, durée et délai relus depuis les variables `-m` avec repli sur la valeur bureau (`left: var(--air-x-m, var(--air-x))`…) ; `[data-mobile='off'] { display: none; }`.
- `@media (width >= 48rem)` : `[data-desktop='off'] { display: none; }` (un `display: none` coupe aussi l'animation).
- Pause et mouvement réduit selon les tests (le bloc `prefers-reduced-motion` vient **après** les règles qu'il surcharge).
- `globals.css` : `--z-air: -1;` dans l'échelle z de `@theme static` ; `--air-day`/`--air-night` et `--mat-crown-img` dans le bloc `:root` jour (hors `@layer`, le même que les `--mat-*` de 0a, à l'endroit des anciennes lignes `--atrium-*`, avec commentaire ; ne pas ouvrir un second `:root {` avant lui : les tests lisent le premier) ; trois lignes identiques ajoutées à **chaque** bloc nuit (`--air-day: none; --air-night: block;` et `--mat-crown-img: url('/salles/lumiere/crown.webp');`).

- [ ] **Step 5: Lancer les tests, dont la garde d'idle de 0a**

Run: `npx vitest run components/salle lib/__tests__/idle-budget.test.ts lib/__tests__/design-contrast.test.ts lib/__tests__/salle-materials.test.ts lib/salle-air.test.ts`
Expected: PASS ; `idle-budget.test.ts` doit lister `components/salle/Air.module.css` parmi les fichiers lus (sinon, signaler au lead : la garde de 0a ne couvre pas `components/salle/**`).

- [ ] **Step 6: Documentation**

Compléter le paragraphe « Mur et air des salles » de `CLAUDE.md` : contrat `AirZone` (renvoi à `lib/salle-air.ts` ; `mobile: null` retire une zone sous 768 px, `desktop: null` dès 768 px), `--mat-crown-img` (jour carreau de soleil, nuit `crown.webp`, deux blocs nuit identiques), air **sous** le contenu dans un `RoomShell` isolé (`--z-air`), thème par `--air-day`/`--air-night` (dans les deux blocs nuit), couches et images, `sun` = soleil du tilleul sur bureau et feuillage sur téléphone, budget 3/6 avec avertissement en dev, pause `html[data-idle="paused"]`, figé à 85 % sous mouvement réduit, aucune zone déclarée en 0b (les salles les ajoutent et passent `measure-idle.mjs`).

- [ ] **Step 7: Commit**

```bash
git add components/salle app/globals.css lib/__tests__/salle-materials.test.ts CLAUDE.md
git commit -m "feat: salles, couches d'air sous le contenu avec pause et mouvement réduit (0b)"
```

---

### Task 5: `RoomTitle` en texte mural et `RoomHead`

**Files:**
- Modify: `components/ui/RoomTitle.tsx`, `components/ui/RoomTitle.module.css` (réécrit), `components/ui/RoomTitle.test.tsx`
- Create: `components/salle/RoomHead.tsx`, `components/salle/RoomHead.module.css`, `components/salle/RoomHead.test.tsx`
- Modify: `app/globals.css:37-39` et blocs nuit (`--color-stone-hi|mid|lo` retirés, commentaire du groupe « thème » mis à jour), `lib/__tests__/design-contrast.test.ts:43-44`
- Docs: `DESIGN.md` §5 « Room title » (338-341), en-tête lignes 21-24 ; `CLAUDE.md` (mention de `RoomTitle` dans le paragraphe du mur)

**Interfaces:**
- Consumes : `--color-mat-rule-strong` (0a).
- Produces : `RoomTitle({ title, subtitle?, className? })` inchangé dans sa signature ; `export function RoomHead({ title, meta, children, className }: { title: string; meta?: ReactNode; children?: ReactNode; className?: string }): JSX.Element` (rend `<header>` : `RoomTitle title={title} subtitle={meta}`, puis `children` dans un `div` latéral s'ils existent).

- [ ] **Step 1: Adapter et écrire les tests qui échouent**

`RoomTitle.test.tsx` : garder « rend le titre en h1 avec le texte exact », « rend le sous-titre quand il est fourni », « n'ajoute aucun sous-titre sinon », « transmet className au conteneur ». **Supprimer** « place la texture différemment d'un titre à l'autre » (justification : plus de plaque ni de texture, le titre est un texte mural, spec §6 et prototype §9). Ajouter :

```tsx
it('le sous-titre précède le titre (ligne de salle du prototype)', () => {
  const { container } = render(<RoomTitle title="Exposition" subtitle="2/5 cartes actives" />);
  expect([...container.firstElementChild!.children].map(e => e.tagName)).toEqual(['P', 'H1']);
});
it('aucun style inline ni texture', () => {
  const { container } = render(<RoomTitle title="Réserve" />);
  expect((container.firstElementChild as HTMLElement).getAttribute('style')).toBeNull();
});
```

`RoomHead.test.tsx` : un seul `heading` de niveau 1 au nom exact `title` ; `meta` rendu ; `children` rendu dans le `header` ; sans `children`, le `header` n'a qu'un enfant ; `className` sur le `header` ; le `header` dans un `<main>` n'est pas un landmark `banner` (`render(<main><RoomHead title="Réserve" /></main>)` puis `queryByRole('banner')` nul).

Lecture du CSS de `RoomTitle.module.css` : aucune référence à `stone`, `engrave`, `textures/`, `mix-blend-mode`.

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run components/ui/RoomTitle.test.tsx components/salle/RoomHead.test.tsx`
Expected: FAIL (ordre P/H1, style inline présent, module `RoomHead` introuvable).

- [ ] **Step 3: Implémenter**

`RoomTitle` : retire `texturePlacementStyle` ; rend `div` (className) → `p.subtitle` éventuel → `h1.title`. CSS d'après `salles.css:572-583` : `.title` Cinzel 600, `letter-spacing: 0.08em`, `line-height: 1.05`, `1.75rem` puis `3.25rem` dès `48rem`, couleur `--color-ink`, `margin: 0` ; `.subtitle` italique, `--color-ink`, `0.8125rem` puis `0.9375rem`, `line-height: 1.3`, `max-width: none`. `RoomHead` : colonne sous `48rem` ; dès `48rem`, rangée alignée en bas, `gap: 2.5rem`, bloc latéral `flex: 1` avec filet gauche `1px solid var(--color-mat-rule-strong)` et `padding-left: 1.5rem` (`.room-intro`). Retirer `--color-stone-hi|mid|lo` (jour et deux blocs nuit) ; dans `design-contrast.test.ts`, remplacer les paires `['engrave', 'stone-hi']`, `['engrave', 'stone-mid']` par `['engrave', 'void']`.

- [ ] **Step 4: Lancer les tests**

Run: `npx vitest run components/ui/RoomTitle.test.tsx components/salle lib/__tests__/design-contrast.test.ts components/profil components/card/ReserveClient.test.tsx components/card/PantheonClient.test.tsx components/card/ExpositionClient.test.tsx`
Expected: PASS.

- [ ] **Step 5: Documentation**

`DESIGN.md` §5 : « Room title » devient « Room head (RoomHead, RoomTitle) » : texte mural, ligne de salle au-dessus du titre, intro à filet sur bureau, h1 au texte exact ; en-tête : retirer `stone-*`, garder `engrave` (bordures du Profil). `CLAUDE.md` : remplacer « frise de pierre gravée » par la nouvelle description et le contrat `RoomHead`.

- [ ] **Step 6: Commit**

```bash
git add components/ui/RoomTitle.* components/salle/RoomHead.* app/globals.css lib/__tests__/design-contrast.test.ts DESIGN.md CLAUDE.md
git commit -m "feat: salles, titre de salle en texte mural et en-tête RoomHead (0b)"
```

---

### Task 6: `RoomShell` et les sept wrappers

**Files:**
- Create: `components/salle/RoomShell.tsx`, `components/salle/RoomShell.test.tsx`
- Modify: `components/card/ExpositionClient.tsx:120-121,130-135`, `components/card/ReserveClient.tsx:139-140,153-160`, `components/card/PantheonClient.tsx:114-119`, `app/pantheon/page.tsx:66-67,75-76`

**Interfaces:**
- Consumes : `Air` (tâche 4), `RoomHead` (tâche 5).
- Produces : `export type Salle = 'exposition' | 'reserve' | 'pantheon' | 'entree' | 'profil' | 'inspecteur'` ; `export const ROOM_SHELL_CLASSES = 'relative isolate mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10'` ; `export function RoomShell({ salle, air, children }: { salle: Salle; air?: readonly AirZone[]; children: ReactNode }): JSX.Element` (rend `div[data-salle]` avec `ROOM_SHELL_CLASSES`, `<Air zones={air} />` en premier enfant si `air` n'est pas vide, puis `children` sans wrapper intermédiaire).

- [ ] **Step 1: Écrire le test qui échoue**

```tsx
it('garde max-w-page (e2e/responsive.spec.ts:127 lit main .max-w-page) et pose data-salle', () => {
  const { container } = render(<RoomShell salle="reserve"><p>x</p></RoomShell>);
  const root = container.firstElementChild as HTMLElement;
  expect(root).toHaveClass('max-w-page', 'mx-auto', 'isolate', 'relative');
  expect(root).toHaveAttribute('data-salle', 'reserve');
});
// + « sans air : les enfants sont les enfants directs » (root.children = [p]) ;
// + « avec air : la couche d’air précède le contenu » (fixture leaves de la tâche 3 : root.firstElementChild = getByTestId('salle-air')).
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run components/salle/RoomShell.test.tsx`
Expected: FAIL (module introuvable).

- [ ] **Step 3: Implémenter `RoomShell`**, puis remplacer les sept copies

Chaque `<div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">` devient `<RoomShell salle="…">` (sans `air`). Chaque `<RoomTitle className="mb-8" title=… subtitle=… />` devient `<RoomHead className="mb-8" title=… meta=… />` avec les textes **inchangés** (`${n}/${MAX_HAND} cartes actives`, `1 carte` / `n cartes`, `n carte(s) terminée(s)`). Réserve non vide : le `div.mb-6 flex flex-col items-center gap-3` disparaît ; `RoomHead className="mb-6"` reçoit le `<p role="status">` « Exposition pleine… » en `children`. Panthéon client : `RoomHead` reste dans `styles.hero`, à la place de `RoomTitle`. Retirer les imports devenus inutiles de `RoomTitle`.

- [ ] **Step 4: Lancer les tests des salles**

Run: `npx vitest run components/salle components/card/ExpositionClient components/card/ReserveClient.test.tsx components/card/PantheonClient.test.tsx app/pantheon app/reserve && npx tsc --noEmit && grep -rn "mx-auto max-w-page px-4 py-8" components app --include=*.tsx`
Expected: PASS ; le grep ne renvoie que `components/salle/RoomShell.tsx` et `components/dev/CardLabClient.tsx` (choix 12).

- [ ] **Step 5: Commit**

```bash
git add components/salle/RoomShell.* components/card/ExpositionClient.tsx components/card/ReserveClient.tsx components/card/PantheonClient.tsx app/pantheon/page.tsx
git commit -m "refactor: salles, RoomShell et RoomHead remplacent les wrappers copiés (0b)"
```

---

### Task 7: `Button`, l'état indisponible dessiné

**Files:**
- Create: `components/ui/Button.module.css`
- Modify: `components/ui/Button.tsx`, `components/ui/Button.test.tsx:86-97`
- Docs: `CLAUDE.md` ligne 121, `DESIGN.md` §5 « Buttons » (ligne 260)

**Interfaces:**
- Produces : `buttonClasses(options)` (même signature) ajoute la classe de module `styles.button` et ne contient plus `disabled:opacity-50` ni `disabled:cursor-not-allowed` ; `ButtonProps` gagne `locked?: boolean` : rend `<svg aria-hidden="true" focusable="false">` (cadenas au trait, `stroke="currentColor"`, 16 px) avant `children` et pose `data-locked=""`. `type="button"` par défaut inchangé ; `locked` ne désactive rien (l'appelant garde `disabled` ou `aria-disabled` + garde).

- [ ] **Step 1: Adapter et écrire les tests qui échouent**

Remplacer, dans « disabled : clic sans effet, apparence désactivée », les deux assertions de classes Tailwind par `expect(button.className).toMatch(/_button_/)` (justification : l'état indisponible n'est plus une opacité, spec §6 « jamais l'opacité seule », il vit dans le CSS Module). Ajouter :

```tsx
it('aria-disabled reste aria-disabled (pas de disabled ajouté)', () => {
  render(<Button aria-disabled="true">Exposer</Button>);
  const b = screen.getByRole('button', { name: 'Exposer' });
  expect(b).toHaveAttribute('aria-disabled', 'true'); expect(b).not.toBeDisabled();
});
it('locked : cadenas décoratif, nom accessible inchangé', () => {
  render(<Button locked aria-disabled="true">Exposer</Button>);
  const b = screen.getByRole('button', { name: 'Exposer' });
  expect(b).toHaveAttribute('data-locked'); expect(b.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
});
// + « sans locked : ni cadenas ni data-locked ».
describe('Button.module.css', () => {
  it('indisponible dessiné : disabled hors aria-busy ET aria-disabled, filet en tirets, opacité pleine', () => {
    expect(css).toMatch(/:disabled:not\(\[aria-busy=['"]true['"]\]\)/);
    expect(css).toMatch(/\[aria-disabled=['"]true['"]\]/);
    expect(css).toContain('border: 1px dashed var(--color-border-input)');
    expect(css).toMatch(/opacity:\s*1\b/);
    expect(css).not.toMatch(/opacity:\s*0?\.\d/);
  });
  // + « aria-busy garde un curseur de progression » : /\[aria-busy=['"]true['"]\][^{]*\{[^}]*cursor:\s*progress/ ;
  // + « jetons seulement » : pas de /#[0-9a-f]{3,8}\b|oklch\(|rgb\(|\bwhite\b|\bblack\b/i.
});
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run components/ui/Button.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implémenter**

`Button.module.css` d'après `salles.css:549-556` : sélecteur `.button:disabled:not([aria-busy='true']), .button[aria-disabled='true']` → `background-color: var(--color-surface); color: var(--color-muted); border: 1px dashed var(--color-border-input); cursor: not-allowed; opacity: 1;` (le survol n'y change rien : répéter le bloc pour `:hover`) ; `.button[aria-busy='true'] { cursor: progress; }`. Retirer `disabled:cursor-not-allowed disabled:opacity-50` de `BASE`. Le texte `muted` sur `surface` est déjà garanti (paire `['muted', 'surface']`, `design-contrast.test.ts:33`).

- [ ] **Step 4: Lancer les tests touchés**

Run: `npx vitest run components/ui components/card components/profil components/atelier`
Expected: PASS (aucun autre test ne lit `disabled:opacity-50`, vérifié par `grep -rn "opacity-50" --include=*.test.* components app lib`).

- [ ] **Step 5: Documentation**

`CLAUDE.md` « Primitives » : l'état indisponible est dessiné (`Button.module.css`, filet en tirets, `muted` sur `surface`, jamais une opacité), il s'applique à `disabled` hors `aria-busy` et à `aria-disabled="true"` ; `locked` ajoute le cadenas (Exposer quand l'Exposition est pleine, PR de salle) ; un `Link` stylé par `buttonClasses()` n'a pas d'état indisponible. `DESIGN.md` §5 « Buttons » : même règle.

- [ ] **Step 6: Commit**

```bash
git add components/ui/Button.* CLAUDE.md DESIGN.md
git commit -m "feat: salles, état indisponible dessiné et cadenas sur Button (0b)"
```

---

### Task 8: `AppNav` et `TabBar` restylés

**Files:**
- Modify: `components/ui/AppNav.tsx`, `components/ui/TabBar.tsx`, `components/ui/AppNav.test.tsx`, `components/ui/TabBar.test.tsx`
- Docs: `CLAUDE.md` ligne 117, `DESIGN.md` §5 « Navigation » (343-350)

**Interfaces:**
- Consumes : `ROOM_ITEMS`, `TAB_ITEMS`, `isActive` (inchangés), `--color-mat-rule`, `--color-mat-rule-strong`, `--color-mat-shadow-deep` (0a).
- Produces : exports `AppNav`, `TabBar` inchangés ; landmarks « Navigation principale » et « Onglets » ; `TabBar` garde `h-16` et `pb-[env(safe-area-inset-bottom,0px)]`.

- [ ] **Step 1: Ajouter les tests qui échouent**

`AppNav.test.tsx` : `it('la barre du haut n’est ni collante ni floutée', …)` → le `header` n'a ni `sticky` ni `backdrop-blur-sm` dans `className` ; `it('lien de salle actif : souligné en primary, sans fond', …)` → le lien actif a `after:bg-primary` et pas `bg-surface`. `TabBar.test.tsx` : `it('barre opaque, filet de matière, sans flou', …)` → la `nav` a `bg-surface` et `border-mat-rule-strong`, pas `backdrop-blur-sm` ; `it('garde h-16 (contrat --app-bottom-inset)', …)` → la liste a `h-16`. Les tests existants (`aria-current`, noms, ordre, logo, initiales) restent inchangés.

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run components/ui/AppNav.test.tsx components/ui/TabBar.test.tsx components/ui/nav-items.test.ts`
Expected: FAIL sur les nouveaux tests seulement.

- [ ] **Step 3: Implémenter (classes Tailwind de jetons, d'après `salles.css:465-525`)**

`AppNav` : `header` = `hidden border-b border-mat-rule md:block` ; `nav` garde `mx-auto max-w-page`, hauteur `h-16`, `px-8`, `gap-7` ; marque : logo 26 px `text-primary`, « Atrium » `font-display font-bold tracking-[0.22em]` en `text-ink` ; liens : `font-display text-sm font-semibold tracking-[0.08em] text-muted hover:text-ink`, actif `text-ink` + soulignement `after:absolute after:inset-x-3.5 after:bottom-1.5 after:h-0.5 after:bg-primary` (lien en `relative`) ; Atelier inchangé (`buttonClasses({ variant: 'primary' })` + `ACTIVE_RING`) ; avatar inchangé (`AVATAR_CLASSES`, `ACTIVE_RING`). `TabBar` : `nav` = `fixed inset-x-0 bottom-0 z-[var(--z-sticky)] border-t border-mat-rule-strong bg-surface pb-[env(safe-area-inset-bottom,0px)] md:hidden` ; liens `text-[0.8125rem] font-bold tracking-[0.02em]`, inactif `text-muted`, actif `text-ink` avec l'icône en `text-primary` ; Atelier : disque `h-[54px] w-[54px] -mt-[22px] bg-primary text-on-primary`, anneau `shadow-[0_0_0_4px_var(--color-surface),0_8px_18px_-8px_var(--color-mat-shadow-deep)]`, libellé `text-primary font-semibold` inchangé. Vérifier dans la doc Tailwind v4 toute classe arbitraire douteuse.

- [ ] **Step 4: Lancer les tests**

Run: `npx vitest run components/ui lib/__tests__/app-bottom-inset.test.ts`
Expected: PASS.

- [ ] **Step 5: Documentation**

`CLAUDE.md` « Nav mobile » : barre du haut posée sur le mur (plus collante ni floutée), lien actif souligné en `primary` ; barre d'onglets opaque `bg-surface` à filet `mat-rule-strong` ; contrat `h-16` / `--app-bottom-inset` et pièges e2e inchangés. `DESIGN.md` §5 « Navigation » : états actifs réécrits (le pourpre reste réservé au CTA, au soulignement actif, à l'icône de l'onglet actif et au focus).

- [ ] **Step 6: Commit**

```bash
git add components/ui/AppNav.* components/ui/TabBar.* CLAUDE.md DESIGN.md
git commit -m "feat: salles, nav du haut posée sur le mur et barre d'onglets opaque (0b)"
```

---

### Task 9: `ToastProvider` restylé

**Files:**
- Create: `components/ui/ToastProvider.module.css`
- Modify: `components/ui/ToastProvider.tsx` (classes de la tuile et de l'action), `components/ui/ToastProvider.test.tsx`
- Docs: `CLAUDE.md` ligne 119 (phrase sur les toasts), `DESIGN.md` §5 « Toasts and state pages » (352-354)

**Interfaces:**
- Produces : `ToastProvider`, `useToast`, `ToastAction`, `ToastOptions` inchangés ; zone `data-dialog-exempt` portée sur `body`, style `bottom: calc(var(--app-bottom-inset, 0px) + 1rem)` inchangé ; régions `status` « Notifications » et « Mise à jour » inchangées.

- [ ] **Step 1: Ajouter les tests qui échouent**

```tsx
it('tuile inversée : encre et void, texte à gauche', () => {
  render(<ToastProvider><Trigger message="Coché" /></ToastProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Déclencher' }));
  const tile = within(region()).getByText('Coché').parentElement!;
  expect(tile).toHaveClass('bg-ink', 'text-void');
  expect(tile.className).toMatch(/_toast_/);
});
it('l’action reste un Button souligné en void, 44 px', () => { /* classes contiennent 'text-void!' et 'underline' et 'min-h-11' */ });
describe('ToastProvider.module.css', () => {
  it('entrée en opacité et translation, coupée sous mouvement réduit', () => {
    expect(css).toMatch(/@keyframes toast-in[^}]*\{[\s\S]*opacity[\s\S]*translate/);
    expect(blockBody(css, '@media (prefers-reduced-motion: reduce)')).toMatch(/animation:\s*none/);
    expect(css).not.toMatch(/filter|mix-blend-mode/);
  });
});
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run components/ui/ToastProvider.test.tsx`
Expected: FAIL sur les nouveaux tests.

- [ ] **Step 3: Implémenter (d'après `salles.css:796-816`)**

Tuile : `pointer-events-auto flex min-h-[52px] w-full items-center gap-3 rounded-md bg-ink py-1 pr-1.5 pl-4 text-sm text-void shadow-[0_16px_30px_-14px_var(--color-mat-shadow-deep)]` + `styles.toast` ; message `flex-1 text-left leading-snug`. Le séparateur `·` disparaît. Action : `Button variant="quiet"` avec `className="text-void! underline underline-offset-[3px] hover:bg-void/10! hover:text-void! focus-visible:outline-void!"`. `ToastProvider.module.css` : `.toast { animation: toast-in 0.3s ease-out; }`, keyframes de `0 { opacity: 0; translate: 0 10px }` à `100 { opacity: 1; translate: 0 0 }`, bloc mouvement réduit `animation: none`. Le contraste `void` sur `ink` est déjà garanti par la paire `ink`/`void` (symétrique), jour et nuit.

- [ ] **Step 4: Lancer les tests**

Run: `npx vitest run components/ui components/card/ExpositionClient.nextQuests.test.tsx`
Expected: PASS (dont « la live region existe avant tout toast, vide » et « la zone est posée sur --app-bottom-inset avec repli à 0 »).

- [ ] **Step 5: Documentation**

`CLAUDE.md` « Dialogues modaux » : la zone et sa position ne changent pas, la tuile est inversée (`bg-ink text-void`, action soulignée). `DESIGN.md` §5 « Toasts » : même chose.

- [ ] **Step 6: Commit**

```bash
git add components/ui/ToastProvider.* CLAUDE.md DESIGN.md
git commit -m "feat: salles, toast en tuile d'encre (0b)"
```

---

### Task 10: Vérification de la branche

**Files:**
- Modify (si le contrôle l'exige) : `CLAUDE.md`, `DESIGN.md`

- [ ] **Step 1: Références périmées**

Run: `grep -rnE "AtriumBackdrop|atrium-backdrop|--atrium-|atrium/(day|night)|--color-veil|stone-(hi|mid|lo)\b|atrium-decor" --include=*.ts --include=*.tsx --include=*.css --include=*.mjs --include=*.md . | grep -v node_modules | grep -v "docs/superpowers" | grep -v "card-stone"`
Expected: aucune ligne. Sinon, corriger (code) ou réécrire (documentation) et l'ajouter au commit de l'étape 5. Relire `DESIGN.md` §5 « Profil » (ligne 360) : remplacer « atrium veil » par « the wall ».

- [ ] **Step 2: Suite complète**

Run: `npx tsc --noEmit && npm run lint && npx vitest run`
Expected: aucune erreur, tous les tests PASS.

- [ ] **Step 3: Build et service worker**

Run: `npm run build && grep -oE "'url':'[^']*'" public/sw.js`
Expected: build réussi ; la liste contient `/offline` et aucune entrée `atrium` ni `salles`.

- [ ] **Step 4: e2e et captures (si `.env.local` est présent)**

Run: `node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/theme.spec.ts e2e/responsive.spec.ts e2e/touch-targets.spec.ts e2e/auth.setup.ts e2e/isolation.spec.ts`
Expected: PASS. Puis `npm run start` et captures jour et nuit, bureau (1440 px) et téléphone (390 px) de `/login`, `/exposition`, `/reserve`, `/pantheon`, `/profil`, `/atelier`, enregistrées dans le dossier scratchpad (jamais commitées) : mur visible, verrière de jour seulement, titres lisibles, barre d'onglets opaque, aucune ombre animée (aucune zone d'air en 0b). Sans `.env.local` : écrire « e2e et captures laissés à la CI et au lead » dans le rapport.

- [ ] **Step 5: Commit éventuel, puis rapport**

S'il reste des corrections de l'étape 1 (`git status --short`) : `git commit -am "docs: salles, références au décor photo retirées (0b)"`. Rapport au lead : liste des commits, résultat de chaque commande ci-dessus, captures (chemins absolus), écarts au plan. **Ne pas pousser.**
