# Décor de l'atrium : fond, lumière et idle jour/nuit (issue #186) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Poser l'atrium romain (jour/nuit) en fond de toutes les pages connectées, avec une vie lente en CSS, des textures procédurales pierre et bois à graine fixe, et une frise gravée (`RoomTitle`) pour les titres des salles.

**Architecture:** Un calque `AtriumBackdrop` (markup statique, `aria-hidden`) monté dans `app/layout.tsx` pour les pages connectées, `position: fixed` derrière le contenu ; ses images et intensités d'animation viennent de variables CSS basculées par les **deux blocs nuit existants** de `app/globals.css`. Un petit composant client `IdlePause` met les animations en pause hors onglet. `scripts/gen-textures.mjs` produit `public/textures/stone.png` et `wood.png` ; `lib/texture-placement.ts` (pur) tire position, échelle et rotation d'un identifiant. `components/ui/RoomTitle.tsx` rend le `h1` dans une plaque de pierre veinée.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS v4 (`@theme static`), sharp (déjà en dépendance), Vitest, Serwist (`@serwist/next`).

**Spec:** issue #186 · `CLAUDE.md` (« Couleurs : tout est jeton… », « Thème jour/nuit… ») · `DESIGN.md` §2 et §6 · maquette « Maquettes des salles » de l'artefact https://claude.ai/artifact/P7mG5KoRtaJEvk4TKgkRt9 (`ecrans.html` : `.scene::before/::after`, `.leaves`, `.sunbeam`, `.ripple`, `@keyframes`, `.frieze`). Copie locale de la maquette et des images : `C:\Users\Arnaud\AppData\Local\Temp\claude\C--Users-Arnaud-Documents-Claude-Projects-Atrium\ac03f2d1-200b-451f-b9e4-0dbfff404730\scratchpad\artifact-files\b31aca0d-fe9a-423c-816d-6035c33d895e\` (`ecrans.html`, `bg/atrium-day.webp`, `bg/atrium-night.webp`). Script source des textures : commentaire n°1 de l'issue #153 (`gh issue view 153 --json comments -q '.comments[0].body'`, bloc `gen-textures.mjs`).

**Décisions prises avant le plan (grilling validé par l'utilisateur le 2026-10-16) :**
- **Images de fond reprises telles quelles** depuis l'artefact (1344×768, ~45 Ko), aucun appel Cloudflare. `cover`, `background-position: center 40%`, flou 1,5 px.
- **Pages connectées uniquement** (même condition `user` que `AppNav`). Login, reset et `/offline` gardent l'aplat (#197 les refera). La règle `DESIGN.md` §6 « `void` comme fond unique » est **réécrite**. Les panneaux (`bg-surface`) restent opaques.
- **Idle en CSS pur** sur `transform`/`opacity` : jour = ombres de feuillage qui dérivent + rai de lumière qui oscille ; nuit = spots qui respirent + reflets d'eau. Plusieurs animations de **durées premières entre elles** (7 s, 11 s, 13 s, 17 s, 23 s) pour que l'œil ne voie pas de boucle. **Aucun JS d'animation** : un composant client ne fait que poser `data-idle="paused"` sur `visibilitychange`. Tout coupé sous `prefers-reduced-motion`.
- **Textures : pierre et bois seulement** (`gen-textures.mjs` réduit à ces deux blocs). Les textures holo (paillettes, gravure, hachures, étoiles) restent à #153 ; `generate-holo-textures.mjs` n'est **pas** supprimé. Aucune texture sur les panneaux d'interface. Seule la frise utilise la pierre ici ; le bois servira à #191.
- **Frise `RoomTitle`** sur Exposition, Réserve, Panthéon, Profil. **Atelier non touché** (#194). Panthéon : seul le titre change, le hero en dégradé reste (#193).
- **Sous-titres : textes actuels conservés** (des tests unitaires et e2e les vérifient) : Exposition `{n}/{MAX_HAND} cartes actives` (état plein), Panthéon `{n} carte(s) terminée(s)`, Réserve **nouveau** `{n} carte` / `{n} cartes` ; le paragraphe « Exposition pleine — libère une place. » reste un `<p role="status">` séparé, inchangé. Profil sans sous-titre. États vides et erreur : frise sans sous-titre.
- **Coût mobile** : contrôle DevTools en preview (CPU ×4) noté dans la PR par le coordinateur ; la vraie mesure reste à #154.
- **Précache PWA** : Serwist précache tout `public/**` par défaut. Les textures (PNG 1024²) et les futurs décors de cartes (`public/decors/`, #188) ne doivent **pas** entrer dans le précache ; les deux fonds d'atrium oui (shell hors ligne).

## Global Constraints

- Branche `feat/decor-atrium-186` depuis `main` à jour ; jamais de commit sur `main`. **Ne pas pousser.**
- Copier ce plan dans le worktree (`docs/superpowers/plans/2026-10-16-decor-atrium-issue-186.md`) et le commiter avec la Task 1. `npm ci` si `node_modules` est absent.
- Commits `type: description courte`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- TypeScript strict, jamais `any`, jamais de `try/catch` vide.
- **Couleurs : jetons uniquement.** Tout nouveau jeton de couleur s'écrit en `oklch(L C H)` ou `oklch(L C H / a)` sans zéro superflu (`lib/contrast.ts` ne parse que ce format ; pas de `color-mix()` dans un jeton). Les surcharges nuit vont **à l'identique** dans les deux blocs nuit de `globals.css` (`:root[data-theme="dark"]` et `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }`), hors `@layer`.
- **Ne pas changer** `body { background-color: var(--color-void) }` (`e2e/theme.spec.ts` le vérifie) ni la valeur de `--color-void` (`lib/theme.test.ts`).
- **Ne jamais surcharger** `scrim`, `on-scrim`, `card-*`, `type-*` (le test l'interdit).
- `h1` des salles : le texte du titre reste exactement `Exposition`, `Réserve`, `Panthéon`, `Profil` (`e2e/auth.setup.ts:17`, `e2e/isolation.spec.ts:21,24` cherchent `getByRole('heading', { name })`).
- **Ne pas toucher** : `AppNav.tsx`/nav (#189), toasts et dialogues (#187), `CardBase` (#188/#153), l'Atelier (#194), login/reset/offline (#197).
- **Aucun appel Cloudflare.**
- Vérifications locales : `npx vitest run <fichier>`, `npm run test:run`, `npm run lint`, `npx tsc --noEmit`. **Pas de Playwright en local.** Lancer aussi le build une fois en fin de Task 4 (vérifie la config Serwist), avec des variables factices puisque `.env.local` n'existe pas dans le worktree : `NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=dummy npm run build`. **Ne jamais copier les secrets dans le worktree.** Si le build échoue pour une autre variable, le noter dans le rapport sans contourner.

## Review Focus

- **Texte posé directement sur le fond** (« Ton exposition est vide. », filtres, sous-titres en `text-muted`) devenu illisible sur une zone claire ou chargée de l'image : le voile doit garantir la lecture → jeton `--color-veil` assez opaque, et paires de contraste calculées sur la couleur du voile (Task 2). Le contrôle visuel final se fait en preview (coordinateur).
- **Thème explicite contraire au système** (Jour forcé sur un téléphone en mode sombre, et l'inverse) : le fond suit le réglage, pas le système → variables du décor dans les deux blocs nuit, test d'identité des blocs (Task 2).
- **Onglet en arrière-plan puis retour** : les animations reprennent sans saut ni accumulation → `IdlePause` retire l'attribut au retour, test (Task 3).
- **Défilement long** (Réserve pleine, Profil) : le fond reste fixe, ne se répète pas, ne crée pas de scroll horizontal → `position: fixed; inset: 0`, calques débordants `overflow: hidden` (e2e existant `responsive.spec.ts` « pas de scroll horizontal »).
- **Installation PWA** : les textures et décors ne gonflent pas le précache → liste blanche `globPublicPatterns` (Task 4, vérifiée au build).

---

### Task 1: Textures pierre et bois, placement par identifiant

**Files:**
- Create: `scripts/gen-textures.mjs`
- Create: `public/textures/stone.png`, `public/textures/wood.png` (générés par le script, commités)
- Create: `lib/texture-placement.ts`
- Test: `lib/texture-placement.test.ts`

**Interfaces:**
- Produces:
  - `interface TexturePlacement { x: number; y: number; scale: number; rotate: number }` — `x`, `y` en % dans `[0, 100)`, `scale` en % dans `[180, 260]`, `rotate` en degrés dans `[0, 360)`.
  - `texturePlacement(id: string): TexturePlacement` — déterministe (hash FNV-1a 32 bits de `id`, puis PRNG `mulberry32` amorcé par ce hash ; 4 tirages successifs).
  - `texturePlacementStyle(id: string): Record<'--tex-x' | '--tex-y' | '--tex-scale' | '--tex-rotate', string>` — valeurs `"37.5%"`, `"212%"`, `"41deg"` pour un `style` React.
  - CLI : `node scripts/gen-textures.mjs [outDir]` (défaut `public/textures`), écrit `stone.png` et `wood.png`.

- [ ] **Step 1: Write the failing test** `lib/texture-placement.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import { texturePlacement, texturePlacementStyle } from './texture-placement';

describe('texturePlacement', () => {
  it('est déterministe', () => {
    expect(texturePlacement('Exposition')).toEqual(texturePlacement('Exposition'));
  });
  it('varie d’un identifiant à l’autre', () => {
    expect(texturePlacement('Exposition')).not.toEqual(texturePlacement('Réserve'));
  });
  it.each(['Exposition', 'Réserve', 'Panthéon', 'Profil', 'c0ffee00-0000-4000-8000-000000000000', ''])(
    'reste dans les bornes pour %j', id => {
      const p = texturePlacement(id);
      expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThan(100);
      expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThan(100);
      expect(p.scale).toBeGreaterThanOrEqual(180); expect(p.scale).toBeLessThanOrEqual(260);
      expect(p.rotate).toBeGreaterThanOrEqual(0); expect(p.rotate).toBeLessThan(360);
    });
  it('formate les variables CSS', () => {
    const s = texturePlacementStyle('Profil');
    expect(s['--tex-x']).toMatch(/^\d+(\.\d+)?%$/);
    expect(s['--tex-scale']).toMatch(/^\d+(\.\d+)?%$/);
    expect(s['--tex-rotate']).toMatch(/^\d+(\.\d+)?deg$/);
  });
});
```

- [ ] **Step 2: Run** `npx vitest run lib/texture-placement.test.ts` — Expected: FAIL (module absent).
- [ ] **Step 3: Implement** `lib/texture-placement.ts` (pur, aucun import serveur ; arrondir à 1 décimale).
- [ ] **Step 4: Run** le test — Expected: PASS.
- [ ] **Step 5: Implement** `scripts/gen-textures.mjs` à partir du script du commentaire de #153 : garder `mulberry32`, `makeNoise`, `fbm`, `save` et **uniquement** les blocs `stone.png` et `wood.png`, paramètres inchangés (pierre : `fbm(101,4,6)`, `fbm(202,2,4)`, `fbm(303,2,4)`, `fbm(404,3,5)`, valeur `0.62 + (n-0.5)*0.28 - veins*0.22` ; bois : `fbm(505,2,4)`, `makeNoise(606,512)`, `fbm(707,2,3)`, valeur `0.42 + rings*0.16 + (fibers-0.5)*0.18 + (low-0.5)*0.12`). Remplacer le `createRequire('C:/…')` par `import sharp from 'sharp'`, en-tête de commentaire au format de `scripts/dev-mock/seed-mock-cards.mjs` (chemin, but, usage). PNG gris 1 canal, 1024², `compressionLevel: 9`.
- [ ] **Step 6: Run** `node scripts/gen-textures.mjs` — Expected: `public/textures/stone.png` et `wood.png` créés (1024×1024, `channels: 1` via `sharp(f).metadata()`), relancer donne des fichiers identiques (comparer les sha256).
- [ ] **Step 7: Commit** — `feat: procedural stone and wood textures with per-id placement (#186)` (avec le plan copié).

---

### Task 2: Jetons du décor et de la pierre, blocs nuit

**Files:**
- Modify: `app/globals.css` (`@theme static` et les deux blocs nuit)
- Modify: `lib/__tests__/design-contrast.test.ts` (paires)
- Test: `lib/__tests__/atrium-decor.test.ts`

**Interfaces:**
- Produces (jetons de couleur, groupe « thème », surchargés en nuit) :
  - `--color-veil` — voile sur l'image. Jour de départ `oklch(0.93 0.02 78 / 0.62)`, nuit `oklch(0.13 0.012 60 / 0.55)` (valeurs de la maquette ; à remonter si les paires échouent).
  - `--color-stone-hi`, `--color-stone-mid`, `--color-stone-lo` — plaque de la frise. Départ jour `0.95 0.015 80` / `0.86 0.02 76` / `0.7 0.025 70` ; nuit `0.55 0.015 65` / `0.4 0.014 62` / `0.24 0.012 60`.
  - `--color-engrave` — texte gravé de la frise (titre et sous-titre). Valeur **choisie pour passer 4,5:1 sur `stone-hi` et `stone-mid` dans les deux thèmes** (en nuit, une gravure claire sur pierre sombre est acceptable).
- Produces (variables non couleur, dans les deux blocs nuit et dans un bloc jour `:root` hors `@theme`) : `--atrium-image: url('/atrium/day.webp' | '/atrium/night.webp')`, `--atrium-leaf` (jour `0.34`, nuit `0`), `--atrium-sun` (jour `oklch(1 0.05 85 / 0.5)`, nuit `oklch(1 0 0 / 0)`), `--atrium-moon` (jour `oklch(0.85 0.04 240 / 0)`, nuit `oklch(0.85 0.04 240 / 0.09)`), `--atrium-spot` (jour `0`, nuit `1`). Ces variables non couleur peuvent contenir des littéraux `oklch()` : elles ne sont lues que par le CSS du décor (Task 3), jamais par un composant.

- [ ] **Step 1: Write the failing tests.**
  - Dans `design-contrast.test.ts` : ajouter à `THEME_TEXT_PAIRS` `['engrave', 'stone-hi']`, `['engrave', 'stone-mid']`, `['ink', 'veil']`, `['muted', 'veil']` (le parseur ignore l'alpha : la paire mesure la couleur opaque du voile, **plancher** seulement, à écrire en commentaire ; la lisibilité réelle du texte posé sur image + voile, notamment « Ton exposition est vide. » en `muted`, est contrôlée sur capture en preview par le coordinateur).
  - `lib/__tests__/atrium-decor.test.ts` (node, lit `app/globals.css` en texte) : (1) les deux blocs nuit sont **textuellement identiques** une fois commentaires et espaces normalisés (ils contiennent maintenant aussi des variables non couleur, que `extractColorTokens` ne compare pas) ; (2) le bloc `:root[data-theme="dark"]` contient `--atrium-image: url('/atrium/night.webp')` ; (3) le bloc jour contient `--atrium-image: url('/atrium/day.webp')` ; (4) `body` garde `background-color: var(--color-void)`.
- [ ] **Step 2: Run** `npx vitest run lib/__tests__/design-contrast.test.ts lib/__tests__/atrium-decor.test.ts` — Expected: FAIL (jetons absents).
- [ ] **Step 3: Implement** les jetons et variables (commentaire de section « Décor de l'atrium (issue #186) » qui renvoie à `DESIGN.md`). Ajuster `--color-engrave` et, si besoin, `--color-veil` jusqu'à ce que les paires passent.
- [ ] **Step 4: Run** les deux tests puis `npx vitest run lib/theme.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat: atrium decor and stone tokens for day and night (#186)`.

---

### Task 3: Calque de fond, idle et pause hors onglet

**Files:**
- Create: `public/atrium/day.webp`, `public/atrium/night.webp` (copiés depuis le dossier de l'artefact cité en Spec, octets inchangés)
- Create: `components/ui/AtriumBackdrop.tsx`, `components/ui/AtriumBackdrop.module.css`
- Create: `components/ui/IdlePause.tsx`
- Modify: `app/layout.tsx`
- Test: `components/ui/IdlePause.test.tsx`, `components/ui/AtriumBackdrop.test.tsx`

**Interfaces:**
- Consumes: variables `--atrium-*` et `--color-veil` (Task 2).
- Produces:
  - `AtriumBackdrop(): JSX.Element` — composant **serveur** (pas de `'use client'`), rend `<div className={styles.backdrop} aria-hidden="true" data-testid="atrium-backdrop">` avec quatre enfants vides : `.image`, `.leaves`, `.sunbeam`, `.water` (reflets) et `.spots`.
  - `IdlePause(): null` — client ; `useEffect` qui écoute `visibilitychange` et pose `document.documentElement.dataset.idle = 'paused'` quand `document.hidden`, retire l'attribut sinon ; nettoie l'écouteur et l'attribut au démontage.
- `app/layout.tsx` : `{user && <><AtriumBackdrop /><IdlePause /></>}` juste avant `AppNav`.

**CSS attendu (`AtriumBackdrop.module.css`)** — reprendre la maquette `ecrans.html` lignes 76-93 en l'adaptant :
- `.backdrop { position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }` (le fond `void` du `body` reste visible pendant le chargement de l'image).
- `.image` : `background: var(--atrium-image) center 40% / cover; filter: blur(1.5px) saturate(0.9); inset: -2%;` puis un `::after` voile `linear-gradient(180deg, var(--color-veil), …, var(--color-veil))`.
- **Aucun `mix-blend-mode` ni `filter` sur un calque animé** (un blend plein écran recompose chaque image sur un GPU faible). Les flous sont cuits dans les dégradés ou dans le SVG ; la maquette utilise `multiply` et `soft-light`, on les remplace par des couleurs semi-transparentes et `opacity`.
- `.leaves` (opacité `var(--atrium-leaf)`, SVG d'ellipses floutées de la maquette en `data:` URI, ellipses en encre chaude semi-transparente) : **deux** animations superposées, `17s` et `23s`, `ease-in-out infinite alternate`, sur `transform` seulement.
- `.sunbeam` (`--atrium-sun`) : `13s`, rotation 12°→18° et opacité.
- `.water` (`--atrium-moon`) : `7s` ; **animer `transform: scale()`, pas `background-size`** (la maquette anime `background-size`, ce qui repeint à chaque image).
- `.spots` : 2 ou 3 halos `radial-gradient` en haut de scène, opacité de base `var(--atrium-spot)` × respiration `11s` (`opacity` uniquement).
- `:global([data-idle='paused']) .backdrop * { animation-play-state: paused; }`
- `@media (prefers-reduced-motion: reduce) { .backdrop * { animation: none !important; } }`

- [ ] **Step 1: Write the failing tests.**
  - `IdlePause.test.tsx` (jsdom) : simuler `Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })` puis `document.dispatchEvent(new Event('visibilitychange'))` → `document.documentElement.dataset.idle === 'paused'` ; repasser `hidden` à `false` + événement → attribut absent ; `unmount()` → attribut absent.
  - `AtriumBackdrop.test.tsx` : le calque a `aria-hidden="true"` et ne contient aucun élément focusable ni texte.
- [ ] **Step 2: Run** `npx vitest run components/ui/IdlePause.test.tsx components/ui/AtriumBackdrop.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** les deux composants, le CSS et le montage dans `app/layout.tsx`. Copier les deux images.
- [ ] **Step 4: Run** les tests — Expected: PASS ; `npm run test:run`, `npm run lint`, `npx tsc --noEmit` — Expected: vert.
- [ ] **Step 5: Commit** — `feat: atrium background with slow day/night idle (#186)`.

---

### Task 4: Frise gravée des salles, précache et documentation

**Files:**
- Create: `components/ui/RoomTitle.tsx`, `components/ui/RoomTitle.module.css`
- Modify: `components/card/ExpositionClient.tsx:119,133-134`, `components/card/ReserveClient.tsx:141,159`, `components/card/PantheonClient.tsx:115-118`, `app/pantheon/page.tsx:63,72`, `app/profil/page.tsx:53`
- Modify: `next.config.ts` (`withSerwistInit`), `e2e/responsive.spec.ts:73-76`
- Modify: `DESIGN.md` (§2 nouvelle sous-section « The atrium decor », §6 l.311), `CLAUDE.md` (nouvelle entrée)
- Test: `components/ui/RoomTitle.test.tsx`, tests existants `ExpositionClient.test.tsx`, `ReserveClient.test.tsx`, `PantheonClient.test.tsx`

**Interfaces:**
- Consumes: `texturePlacementStyle(id)` (Task 1), jetons `stone-*` et `engrave` (Task 2), `public/textures/stone.png`.
- Produces: `RoomTitle({ title, subtitle, className }: { title: string; subtitle?: ReactNode; className?: string }): JSX.Element` — composant serveur-compatible (pas d'état), rend `<div className={…frieze}>` avec `<h1>` (texte = `title`, `font-display`, capitales espacées `letter-spacing: 0.3em`, couleur `var(--color-engrave)`) et, si fourni, `<p>` sous-titre. La texture pierre vient d'un `::before` (`background: url('/textures/stone.png') var(--tex-x) var(--tex-y) / var(--tex-scale)`, `mix-blend-mode: multiply`, opacité ~0.3, `rotate: var(--tex-rotate)` avec un `inset` négatif suffisant pour couvrir après rotation), placée par `texturePlacementStyle(title)`. Largeur `fit-content`, centrée, `max-width: 100%`, texte qui passe à la ligne sans débordement à 320 px.

**Sous-titres par écran :**
- Exposition état plein : remplacer **tout** le conteneur `div.mb-8.flex.justify-between` (`ExpositionClient.tsx:132-135`, qui contient le `h1` et le `<span>` compteur) par `<RoomTitle className="mb-8" title="Exposition" subtitle={`${initialCards.length}/${MAX_HAND} cartes actives`} />` (texte du compteur conservé à l'identique) ; état vide : sans sous-titre.
- Réserve état plein : `subtitle={n === 1 ? '1 carte' : `${n} cartes`}` avec `n = initialCards.length` ; le `<p role="status">` « Exposition pleine — libère une place. » **reste en dessous, inchangé** ; état vide : sans sous-titre.
- Panthéon (`PantheonClient.tsx:115`) : `RoomTitle` à la place du `h1`, sous-titre = le texte actuel l.116-118 (`2 cartes terminées` / `1 carte terminée`), **dans** le `styles.hero` existant (le hero reste) ; `app/pantheon/page.tsx` états erreur et vide : `RoomTitle title="Panthéon"` sans sous-titre.
- Profil : `RoomTitle title="Profil"`, sans sous-titre.

- [ ] **Step 1: Write the failing test** `RoomTitle.test.tsx` : `getByRole('heading', { level: 1, name: 'Réserve' })` ; le sous-titre est rendu quand fourni, absent sinon ; deux titres différents donnent deux `style` `--tex-x` différents.
- [ ] **Step 2: Run** `npx vitest run components/ui/RoomTitle.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** `RoomTitle` puis remplacer les `h1` listés. Vérifier que les tests existants qui assertent `'2/5 cartes actives'`, `'2 cartes terminées'`, `/Exposition pleine — libère une place/`, `/Ton exposition est vide/`, `/Ta réserve est vide/` passent sans modification ; ajouter un test « 3 cartes » dans `ReserveClient.test.tsx`.
- [ ] **Step 4: Précache.** Dans `next.config.ts`, restreindre le précache des fichiers de `public/` à une liste blanche : `brand/**`, `icons/**`, `atrium/**` (les deux fonds d'atrium). Les textures (`textures/**`, holo compris) et `decors/**` (#188) restent servis normalement mais hors précache. Option `globPublicPatterns?: string[]` (`node_modules/@serwist/next/dist/index.d.mts:93`, défaut `['**/*']`) : c'est une **liste blanche** de globs relatifs à `public/`, sans négation `!`. Valeur : `['brand/**/*', 'icons/**/*', 'atrium/**/*']`, avec un commentaire qui explique pourquoi. Puis adapter `e2e/responsive.spec.ts:73-76` : le test mesure `h1.closest('div')`, qui sera la frise en `fit-content` et passerait toujours ; cibler le conteneur de page (`main .max-w-page`, premier trouvé) à la place.
- [ ] **Step 5: Documentation.**
  - `DESIGN.md` : remplacer le Do l.311 par la règle du décor (fond d'atrium jour/nuit sous voile pour les pages connectées, aplat `void` pour les pages d'entrée jusqu'à #197, panneaux opaques, aucune texture sur l'interface) ; nouvelle sous-section §2 « The atrium decor » : calques, durées premières, pause, `prefers-reduced-motion`, jetons `veil`/`stone-*`/`engrave`, variables `--atrium-*` dans les deux blocs nuit ; frise `RoomTitle` sous §5.
  - `CLAUDE.md` : entrée « Décor de l'atrium (issue #186) » : `AtriumBackdrop` + `IdlePause` montés si connecté, `body` garde `void` (test e2e), variables `--atrium-*` dans les **deux** blocs nuit (test d'identité textuelle `atrium-decor.test.ts`), animer `transform`/`opacity` seulement, textures générées par `scripts/gen-textures.mjs` (ne pas éditer les PNG à la main), `texturePlacement(id)`, `RoomTitle` sur 4 salles, liste blanche de précache (tout nouveau dossier lourd de `public/` reste hors précache).
- [ ] **Step 6: Run** `npm run test:run`, `npm run lint`, `npx tsc --noEmit`, puis `npm run build` — Expected: vert ; dans la sortie du build ou dans `public/sw.js`, les entrées `textures/` absentes et `atrium/day.webp` présente.
- [ ] **Step 7: Commit** — `feat: engraved room titles and precache allowlist (#186)` puis `docs: document the atrium decor (#186)`.
