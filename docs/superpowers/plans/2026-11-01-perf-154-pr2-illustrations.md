# Perf #154, PR 2 — illustrations en `next/image` — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Servir les illustrations, détourages et décors de carte via `next/image` (redimensionnés, `sizes`, lazy) avec repli sur l'URL brute si l'optimiseur échoue.

**Architecture:** Un module de configuration pur (`lib/image-config.ts`) alimente `next.config.ts` ; un composant `CardImage` enveloppe `next/image` et porte le repli ; `CardBase` n'utilise plus aucun `<img>` brut ; les écrans choisissent un preset de `sizes`.

**Tech Stack:** Next.js 16.2.9 (webpack en build), `next/image`, React 19, Vitest, Playwright (CI seulement).

**Spec:** `docs/superpowers/specs/2026-11-01-perf-154-pr2-illustrations-design.md`.

## Global Constraints

- `AGENTS.md` : cette version de Next a des changements incompatibles. **Lire `node_modules/next/dist/docs/01-app/03-api-reference/02-components/image.md` (et le guide de configuration `images` du même dossier) avant d'écrire du code** ; respecter les dépréciations (par exemple `priority` → voir la doc de 16.2).
- Communication et textes en français ; code, commits, noms en anglais ; commits `type: description courte`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`, jamais sur `main`.
- **Aucune règle CSS ne change** : `next/image` s'utilise avec `width`/`height` d'origine et **sans `fill`** (les classes `.artImage`, `.artCutout`, `.artDecor`, `.lrStatue`, `.lrStatueShade`, `.lrStatueLit`, `.artImagePrev` gardent leur rôle). Dimensions d'origine : illustrations et détourages **1024×720**, décors **720×1008**.
- `next.config.ts` n'importe de `lib/` que par chemins **relatifs** ; `lib/image-config.ts` et `lib/card-image-sizes.ts` n'importent rien d'applicatif.
- Contrats de `CardBase` à ne pas casser (voir `components/card/CLAUDE.md`) : classes `artImage|artCutout|artDecor|lrStatue*`, ordre des calques, `data-*` de l'article, repli `failedCutoutUrl` (détourage ou décor en échec → illustration brute, RG-10), fondu d'évolution (`artImagePrev`, `artImageEntering`), `lrStatue` unique en grille (copies seulement en main). Un `img[class*="lrStatue"]:not([class*="lrStatueShade"]):not([class*="lrStatueLit"])` doit rester trouvable par les e2e.
- Aucun serveur, aucun e2e, aucun build par les sous-agents : le lead mesure et la CI joue les e2e. `npm ci` est fait dans le worktree.
- CLAUDE.md est un critère de merge (lignes très longues : `Edit` ciblés, aucune réécriture voisine).
- Les URL d'illustration de test sont de trois formes : relatives locales (`/dev/card-lab/x.webp`), absolues d'un hôte de test (`https://cdn.test/base.png`) et Supabase (`…/storage/v1/object/public/card-art/<id>/base.webp?v=…`) : `CardImage` doit les accepter toutes.

## Review Focus

- Optimiseur indisponible (quota, 402, 400 « hostname not configured ») : l'image doit réapparaître par l'URL brute, jamais une carte sans art ; attendu : un seul `onError` parent après échec de l'URL brute.
- URL à paramètre de requête (`?v=<ts>`) : `next/image` encode l'URL entière, sans la couper ; attendu : deux versions d'une même illustration donnent deux `src` différents.
- `sizes` fausse (trop petite) : image floue sur écran 2x ; attendu : chaque preset couvre la largeur CSS maximale du contexte et un test le vérifie contre les constantes.
- Fondu d'évolution et copies de la statue LR : même URL pour trois `<img>` ; attendu : un seul téléchargement (même `src` optimisé) et le même `onError` pour l'ensemble.
- Cartes hors écran de l'Exposition (carrousel mobile) : `loading="lazy"` ne doit pas retarder la première carte visible ni la deuxième.

---

### Task 1: Configuration des images et presets de `sizes`

**Files:**
- Create: `lib/image-config.ts`, `lib/image-config.test.ts`, `lib/card-image-sizes.ts`, `lib/card-image-sizes.test.ts`
- Modify: `next.config.ts` (clé `images`), `CLAUDE.md` (un paragraphe court « Images de carte : `next/image` »)

**Interfaces:**
- Produces: `imageConfig(env?: Record<string, string | undefined>): NonNullable<NextConfig['images']>` ; `CARD_IMAGE_SIZES: { exposition: string; reserve: string; pantheon: string; inspector: string; fullscreen: string; reveal: string; default: string }` ; `CARD_ART_SIZE = { width: 1024, height: 720 } as const` ; `CARD_DECOR_SIZE = { width: 720, height: 1008 } as const`.

- [ ] **Step 1: Tests d'abord.** `lib/image-config.test.ts` : (a) avec `NEXT_PUBLIC_SUPABASE_URL=https://abc.supabase.co`, `remotePatterns` contient exactement `{ protocol: 'https', hostname: 'abc.supabase.co', pathname: '/storage/v1/object/public/card-art/**' }` ; (b) sans la variable ou avec une URL illisible : `remotePatterns` vide, sans exception ; (c) `formats` = `['image/webp']`, `minimumCacheTTL` = 31 536 000, `deviceSizes` et `imageSizes` triés, sans doublon, 8 valeurs au plus au total ; (d) `qualities` contient la qualité utilisée par `CardImage` (constante `CARD_IMAGE_QUALITY`, à exporter de `lib/card-image-sizes.ts`, valeur 75). `lib/card-image-sizes.test.ts` : chaque preset est une chaîne non vide de la forme `(media) largeur, …, largeur finale` valide (`px` ou `vw`, dernier élément sans media query), et la largeur CSS maximale de chaque contexte est couverte (voir Step 3).
- [ ] **Step 2: Lancer** `npx vitest run lib/image-config.test.ts lib/card-image-sizes.test.ts` ; attendu : échec (modules absents).
- [ ] **Step 3: Implémenter les deux modules.** `imageConfig` : hôte lu par `new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname` dans un `try/catch` qui renvoie un tableau vide (jamais de `catch` vide : un `console.warn` sans l'URL). Largeurs : choisir un jeu court qui couvre les largeurs réelles d'une carte (de ~150 à ~530 px CSS, au DPR 1 à 3) ; commenter le raisonnement. Presets (à dériver du CSS réel, commentés avec la largeur maximale et sa source) : `exposition` (carrousel < 768 px : emplacement à 78 % de la largeur moins le chrome du passe-partout de 44 px ; ≥ 768 px : colonnes pilotées par le conteneur, `components/salle/exposition/Hang.module.css`), `reserve` (pochette de 230 px, `components/salle/reserve/`), `pantheon` (planche 1/2/3/4 colonnes, `components/salle/pantheon/`), `inspector` (aperçu de 200 px), `fullscreen` (largeur de la carte plein écran, `CardFullscreen.module.css`), `reveal` (colonne de la scène, `--reveal-cw`), `default` (300px).
- [ ] **Step 4: Brancher** `images: imageConfig()` dans `next.config.ts` (import relatif `./lib/image-config`), sans toucher au reste ; documenter dans `CLAUDE.md` (valeurs, pourquoi pas d'AVIF, TTL d'un an et `?v=`, l'optimiseur n'est pas appelé en dev si la variable est absente).
- [ ] **Step 5: Relancer** `npx vitest run lib/image-config.test.ts lib/card-image-sizes.test.ts lib/static-cache.test.ts` ; `npx tsc --noEmit` ; `npx eslint lib next.config.ts`.
- [ ] **Step 6: Commit** `perf: configuration next/image et presets de sizes (#154)`.

---

### Task 2: `CardImage` et intégration dans `CardBase`

**Files:**
- Create: `components/card/CardImage.tsx`, `components/card/CardImage.test.tsx`
- Modify: `components/card/CardBase.tsx` (les 7 `<img>`), `components/card/CardBase.test.tsx` et tout autre test qui lit un `src` d'`<img>` de carte (`grep -rn "img" components --include=*.test.tsx`), `components/card/CLAUDE.md`

**Interfaces:**
- Consumes: Task 1 (`CARD_ART_SIZE`, `CARD_DECOR_SIZE`, `CARD_IMAGE_QUALITY`, `CARD_IMAGE_SIZES.default`).
- Produces: `CardImage` : `({ src: string; kind: 'art' | 'decor'; sizes?: string; priority?: boolean; className?: string; alt?: string; 'aria-hidden'?: true; onError?: () => void }) => JSX.Element` ; nouvelles props de `CardBase` : `imageSizes?: string` (défaut `CARD_IMAGE_SIZES.default`) et `imagePriority?: boolean` (défaut `false`).

- [ ] **Step 1: Tests d'abord** (`CardImage.test.tsx`) : (a) rend un `<img>` dont le `src` est l'URL d'optimisation de l'URL donnée (pour `https://cdn.test/a.webp?v=1` l'URL d'origine apparaît encodée en entier, `?v=1` compris), avec `sizes`, `loading="lazy"` par défaut et `class` transmise ; (b) `priority` → pas de `loading="lazy"` ; (c) un premier événement `error` : même `<img>` rendu en `unoptimized` (son `src` est exactement l'URL brute) et `onError` du parent **non** appelé ; (d) un second `error` appelle `onError` une fois, un troisième ne le rappelle pas ; (e) changer `src` remet le repli à zéro ; (f) `kind: 'decor'` fixe 720×1008 et rend toujours l'URL brute (jamais d'URL d'optimisation, pas de `srcset`), `kind: 'art'` fixe 1024×720 (attributs `width` et `height`). `CardBase.test.tsx` : adapter les assertions de `src` (les URL passent par l'optimiseur : écrire un helper de test `optimizedSrc(url)` qui reconstruit l'URL attendue) ; ajouter : `imageSizes` est transmis au `sizes` de chaque `<img>` ; `imagePriority` retire le `lazy` de l'illustration ou du détourage et du décor ; **la LR en main a trois `<img>` de statue au même `src`** ; un test de garde lit `components/**/*.tsx` (hors tests, `CardJournal`, `PhotoViewer`) et échoue sur tout `<img` d'illustration de carte hors `CardImage.tsx`.
- [ ] **Step 2: Lancer** `npx vitest run components/card/CardImage.test.tsx components/card/CardBase.test.tsx` ; attendu : échec.
- [ ] **Step 3: Implémenter `CardImage`** : état `fallback` (booléen) et compteur d'erreurs remis à zéro quand `src` change (patron « ajuster l'état pendant le rendu », jamais `useEffect` + `setState` : règle `react-hooks/set-state-in-effect`) ; `next/image` avec `width`/`height` de `kind`, `quality={CARD_IMAGE_QUALITY}`, `loading` ou la prop de priorité conforme à la doc de 16.2, `decoding="async"`, `unoptimized` quand `fallback` **ou quand `kind === 'decor'`** (ruling du lead : les décors ont des noms de fichier stables, `public/decors/{type}-{n}.webp`, et le TTL d'un an de l'optimiseur servirait un décor régénéré par `gen-decors --force` périmé pendant un an ; ils restent donc des `<img>` simples, lazy et `decoding="async"`, servis avec le cache d'un jour de `lib/static-cache.ts`). Corriger en conséquence la phrase de `CLAUDE.md` ajoutée par la tâche 1 (« aucune invalidation » ne vaut que pour les illustrations Supabase qui portent `?v=`). Remplacer les 7 `<img>` de `CardBase.tsx` : `ArtLayer` (décor, détourage, illustration brute, prop `priority` transmise), les 4 images de statue LR (la statue porte le `onError` ; les copies ombre et éclairée n'en ont pas, comme avant) ; ajouter les props `imageSizes` et `imagePriority`. Le décor reste `aria-hidden` ; les illustrations `alt=""` comme avant.
- [ ] **Step 4: Relancer** `npx vitest run components/card` ; `npx tsc --noEmit` ; `npx eslint components/card` (les avertissements `no-img-element` de `CardBase.tsx` doivent disparaître). Corriger tout test d'un autre dossier qui échoue pour la même raison (`npx vitest run components lib` une fois en fin de tâche).
- [ ] **Step 5: Documenter** dans `components/card/CLAUDE.md` (un paragraphe : `CardImage`, repli `unoptimized`, `sizes`/`imageSizes`/`imagePriority`, dimensions d'origine, pourquoi sans `fill`, les copies de la LR et leur `src` partagé).
- [ ] **Step 6: Commit** `perf: illustrations et décors en next/image avec repli (#154)`.

---

### Task 3: `sizes` et priorité par écran

**Files:**
- Modify: `components/card/ExpositionClient.tsx`, `components/card/PendingCardArt.tsx` (transmission des props), `components/salle/reserve/Sleeve.tsx`, `components/salle/pantheon/Planche.tsx`, `components/card/CardInspector.tsx`, `components/card/CardFullscreen.tsx`, `components/atelier/RevealScene.tsx`, `components/dev/CardLabClient.tsx` (preset `default` ou le plus proche) et leurs tests ; `CLAUDE.md` ; `components/card/CLAUDE.md` (liste des presets par écran)

**Interfaces:**
- Consumes: Task 2 (`imageSizes`, `imagePriority` de `CardBase`, `PendingCardArt` qui transmet ses props à `CardBase`).

- [ ] **Step 1: Tests d'abord** : pour chaque écran, un test qui monte l'écran avec une carte illustrée et vérifie que le `sizes` des `<img>` de la carte est son preset (`CARD_IMAGE_SIZES.exposition` pour `ExpositionClient`, etc.) ; pour `ExpositionClient`, les deux premières cartes sont en priorité (pas de `lazy`) et la troisième est `lazy`.
- [ ] **Step 2: Lancer** les tests ciblés ; attendu : échec.
- [ ] **Step 3: Passer les props** `imageSizes` (et `imagePriority` pour les deux premières cartes de l'Exposition) depuis chaque écran jusqu'à `CardBase` ; ne rien changer d'autre dans ces composants.
- [ ] **Step 4: Documenter** : `components/card/CLAUDE.md` (table écran → preset) et `CLAUDE.md` (une phrase : « tout nouvel écran qui rend une carte choisit un preset de `CARD_IMAGE_SIZES` »).
- [ ] **Step 5: Vérifier** : `npx vitest run components lib/card-image-sizes.test.ts lib/image-config.test.ts` (relancer isolément un fichier qui time-out sous charge), `npx tsc --noEmit`, `npx eslint components lib`.
- [ ] **Step 6: Commit** `perf: sizes par écran et priorité des deux premières cartes (#154)`.

---

### Task 4: Une seule copie de `sharp` (l'optimiseur de Next sinon renvoie l'original)

**Constat (mesuré par le lead, 2026-11-01)** : `next` dépend en option de `sharp ^0.34.5` (copie imbriquée `node_modules/next/node_modules/sharp`, libvips 8.17.3) et le projet dépend de `sharp ^0.35.3` (racine, libvips 8.18.3, utilisé par les scripts, `lib/chroma-key.ts`, `lib/image-storage.ts`). Chargées dans le même processus (`next start`, CI e2e, `next dev`), les deux libvips se télescopent : `GLib-GObject-CRITICAL value "32" … 'space' of type 'VipsInterpretation'` puis `colourspace: parameter space not set`, et `/_next/image` **renvoie l'image d'origine sans la redimensionner** (200, mêmes octets, `Content-Type` du fichier source). Exemple : une illustration réelle de 1 049 305 octets reste à 1 049 305 octets pour `w=384` et `w=640`. Avec une seule copie (0.35.3), `optimizeImage` de Next donne 32 836 octets (`w=384`), 78 694 (`w=640`), 57 438 (AVIF `w=640`). Sur Vercel l'optimisation est faite par l'infrastructure de Vercel (non vérifié) ; en local et en CI la PR n'a donc aucun effet tant que les deux copies coexistent.

**Files:**
- Modify: `package.json` (clé `overrides`), `package-lock.json`, `CLAUDE.md` (une phrase dans « Images de carte »)
- Create: `lib/__tests__/single-sharp.test.ts`

**Interfaces:**
- Produces: un arbre `node_modules` avec **une seule** copie de `sharp` (celle de la racine, `^0.35.3`).

- [ ] **Step 1: Test d'abord** (`lib/__tests__/single-sharp.test.ts`) : lit `package-lock.json` et vérifie qu'aucune clé `packages` ne vaut `node_modules/next/node_modules/sharp` ni `node_modules/next/node_modules/@img/sharp-*` (une seule version de `sharp` dans le lock) ; vérifie que `package.json` contient `overrides.next.sharp` (valeur `$sharp`). Lancer : échec attendu.
- [ ] **Step 2: Implémenter** : ajouter `"overrides": { "next": { "sharp": "$sharp" } }` à `package.json` ; régénérer le lock avec `npm install` (jamais d'édition à la main du lock ; vérifier que `git diff package-lock.json` ne touche que `sharp`, `@img/sharp-*`, `next` et les dépendances qui en découlent, et que les variantes de plateforme `linux-x64` (CI, Vercel) y figurent). Vérifier après installation, avec un script jetable hors dépôt : `require('next/dist/server/image-optimizer.js').optimizeImage({ buffer, contentType: 'image/webp', quality: 75, width: 384, … })` sur une image PNG ou JPEG de 1024×720 produit un buffer plus petit sans message `GLib-GObject-CRITICAL` (décris le résultat dans le rapport).
- [ ] **Step 3: Vérifier** : `npm ls sharp` (une seule version), `npx vitest run lib/__tests__/single-sharp.test.ts lib/chroma-key.test.ts lib/image-storage.test.ts lib/__tests__/salle-assets.test.ts lib/__tests__/texture-assets.test.ts`, `npx tsc --noEmit`. **Reproductibilité des assets** : relancer `node scripts/salles/gen-textures.mjs` et `node scripts/salles/gen-lumieres.mjs`, puis `git status --porcelain public/salles` doit rester vide (même `sharp` 0.35.3 qu'avant : le lock ne le change pas).
- [ ] **Step 4: Documenter** (`CLAUDE.md`, « Images de carte » : l'override, le symptôme `GLib-GObject-CRITICAL` et « `/_next/image` renvoie l'original », comment le vérifier, et que toute montée de `sharp` ou de `next` impose de contrôler `npm ls sharp`).
- [ ] **Step 5: Commit** `fix: une seule copie de sharp pour que l'optimiseur de Next redimensionne (#154)`.
