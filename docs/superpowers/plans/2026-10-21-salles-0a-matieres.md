# Salles, PR 0a « Matières » (Cabinet des feuilles) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Poser le socle de matière des salles (jetons `--color-mat-*` et variables `--mat-*` jour et nuit, textures et lumières pré-rendues avec leurs scripts reproductibles, placement du grain, composant `<Grain>`, garde d'idle et outil de mesure) **sans aucun changement visible** : rien ne consomme encore ces briques, la PR 0b les branchera.

**Architecture:** `app/globals.css` reçoit 42 jetons de couleur de matière (jour dans `@theme static`, 36 surchargés à l'identique dans les deux blocs nuit) et 11 variables non colorées (`:root` jour, 10 surchargées en nuit). Les WebP vivent dans `public/salles/{tex,lumiere}/` (hors précache) et sont produits **octet pour octet** par deux scripts Node portés du prototype (`scripts/salles/`), vérifiés contre les fichiers du prototype. Un module pur `lib/salle-grain.ts` tire variante, décalage, taille, rotation et opacité d'un identifiant (FNV-1a + mulberry32 exportés de `lib/texture-placement.ts`) ; `components/salle/Grain.tsx` les pose en variables CSS. Deux gardes : `lib/__tests__/idle-budget.test.ts` (audit textuel des CSS Modules de `components/salle/**`) et `scripts/salles/measure-idle.mjs` (mesure manuelle Playwright + CDP).

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript strict (`allowJs`), Tailwind CSS v4 (`@theme static`), CSS Modules, `sharp` du `package-lock`, Vitest 4 (+ jsdom pour le composant), `@playwright/test` (outil manuel seulement).

**Spec:** `docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md` (lire en entier : §4 contraintes, §5 découpage, §6 contrat de la brique commune, §8 choix). Prototype de référence, **non suivi par git, absent du worktree, à lire par chemin absolu, jamais copié ni commité** : `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/concours-salles-2/d/boucle-11/` (`salles.css` l. 14-116 et 166-235 ; `common.js` l. 229-247 ; `tools/gen-tex.cjs`, `gen-verriere.cjs`, `verriere-tilleul.cjs`, `teinte-tilleul.cjs`, `badigeon.cjs`, `idle.mjs`, `fps.mjs`) et `…/d/boucle-12/` (`tools/soleil-tilleul.cjs`, `assets/tex/soleil-tilleul*.webp`). Ci-dessous « PROTO11 » et « PROTO12 » désignent ces deux dossiers.

**Entrées hors dépôt préparées par le rédacteur du plan** (même machine, chemin absolu, emplacement durable non suivi par git) : `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/concours-salles-2/d/salles-0a-inputs/`
- `badigeon-source.jpg` (JPEG 1024², sortie brute de Cloudflare `flux-2-klein-4b`, boucle 5 du concours), sha256 `5461f7337d4c9aeb37d61a244e2e83e349dc14e6352ee1514a6f7a6257fa501a` ;
- `ink.webp` (160², masque d'encre extrait de la data-URL de `PROTO11/salles.css:64`), sha256 `998469896e893e8210e53bbf1dbbbda5e7fb5b2eec9a857549e90158bc3486e4`.
Si un fichier manque ou si son sha256 diffère : **s'arrêter et prévenir le lead** (ne rien régénérer par Cloudflare). `ink.webp` peut être réextrait sans le dossier : décoder en base64 la valeur `data:image/webp;base64,…` de `--mat-ink` dans `PROTO11/salles.css` et vérifier le même sha256.

## Global Constraints

- Sous-agent dans un **worktree git isolé**, branche `feat/salles-0a-matieres` depuis `main` à jour ; jamais de commit sur `main` ; **PAS de push** (le lead pousse, ouvre la PR, fusionne en squash quand la CI est verte). `npm ci` si `node_modules` est absent. Ne jamais copier `.env.local`.
- Commits `type: description` en français (`feat:`, `test:`, `refactor:`, `docs:`, `chore:`), un par tâche, terminés par la ligne d'attribution que le harnais fournit.
- **TDD** : chaque tâche commence par le test qui échoue. Lancer un fichier : `npx vitest run <chemin>`. Tests : français, colocalisés `*.test.ts(x)`, gardes transverses dans `lib/__tests__/`, pragma `// @vitest-environment jsdom` en tête des tests de composant, `afterEach(() => cleanup())`. Un helper partagé de test porte un nom **hors** `*.test.ts` (patron `lib/__tests__/supabase-mock.ts`).
- **Aucun changement visible** : aucun composant existant ne lit un jeton `mat-` ni `<Grain>` dans cette PR. `grep -rn "mat-\|salles/" app components --include=*.tsx` ne doit rien trouver hors `components/salle/`.
- **Tout est jeton** : pas de hex, d'`oklch()` littéral, de `rgb(`, `white`/`black` ni de `dark:` dans un composant ou un CSS Module ; les valeurs `oklch()` n'existent que dans `app/globals.css`, écrites sans zéro décimal superflu (`oklch(0.5 0.2 27)`).
- **`app/globals.css`, règles gardées par les tests existants** :
  - `lib/__tests__/design-contrast.test.ts` : `extractColorTokens` lit `--color-*` du premier `@theme static` et des ouvreurs `:root[data-theme="dark"] {` et `@media (prefers-color-scheme: dark) {` ; **chaque surcharge nuit remplace un jeton jour existant** ; aucune surcharge nuit ne commence par `scrim`, `on-scrim`, `type-`, `card-`, `gold` ; les deux blocs nuit ont les mêmes `--color-*` ; chacun contient `color-scheme: dark;` **avant sa première `}`** ; valeurs analysables par `parseOklch` (`oklch(L C H)` ou `oklch(L C H / A)`).
  - `lib/__tests__/atrium-decor.test.ts` : les deux blocs nuit sont **textuellement identiques** une fois commentaires et espaces normalisés (couvre donc aussi les `--mat-*`) ; le premier `:root {` du fichier est le bloc jour (il porte `--atrium-*` et recevra les `--mat-*`) ; `body` garde `background-color: var(--color-void);`.
  - Ne jamais écrire, même en commentaire, les chaînes `:root {`, `:root[data-theme="dark"] {` ni `@media (prefers-color-scheme: dark) {` avant les vrais blocs (les tests cherchent par `indexOf`). Les blocs nuit restent **hors `@layer`**.
  - `components/card/CardBase.module.css.test.ts` (« aucune couleur hors des jetons déclarés ») et `lib/theme.test.ts` (`--color-void`) : non touchés, doivent rester verts.
- **`url()` dans une variable personnalisée : chemin absolu `/salles/…`** (un chemin relatif se résout selon la feuille qui lit la variable ; patron `--atrium-image`).
- **Précache PWA = liste blanche** (`PRECACHED_PUBLIC_FILES` de `next.config.ts`, deux fonds d'atrium) : `public/salles/` **n'y entre pas** dans cette PR (la PR 4 y ajoutera un jeu minimal, §8.5 de la spec).
- **Assets générés** : jamais édités à la main ; scripts sans chemin absolu Windows (chemins par `fileURLToPath(new URL(…, import.meta.url))`), graine fixe, sortie identique octet pour octet à chaque relance avec le `sharp` du `package-lock` (vérifié par le rédacteur : les sorties du prototype se reproduisent à l'octet près avec ce `sharp`).
- **Mouvement** (pour la garde d'idle) : `@keyframes` des salles n'animent que `opacity`, `translate`, `rotate`, `scale` ; pas de `filter`, `backdrop-filter`, `mix-blend-mode` sur une règle qui porte une `animation` ; un bloc `@media (prefers-reduced-motion: reduce)` dans tout module qui anime. Cette PR n'ajoute **aucune** animation.
- **Interdits** : écriture en base, appel payant (LLM, Cloudflare), modification du prototype, suppression d'`AtriumBackdrop` ou des `--atrium-*` (c'est la PR 0b).

## Review Focus

1. **`url()` relatif dans une variable** : un `--mat-*` écrit `url('salles/…')` ou `url("assets/tex/…")` (copié du prototype) se résoudrait selon la feuille lectrice et donnerait une image absente sans erreur. Attendu : toutes les `url()` de `globals.css` absolues et pointant un fichier existant. Test : Task 5, « chaque url() de globals.css est absolue et existe dans public/ ».
2. **Angles morts du parseur de la garde d'idle** : une `animation` posée dans un `@media` ou un `@supports`, la forme longue `animation-name`, `@-webkit-keyframes`, `transform` dans une keyframe, `animation: none` à côté d'un `filter`. Attendu : violation dans les quatre premiers cas, aucune pour `animation: none`. Tests : Task 8, fixtures.
3. **Identifiants limites pour le grain** : chaîne vide, accents (`Réserve`), identifiants proches (`card-1` / `card-10`) ; et le bug du prototype (`split(/s+/)`) où une matière n'était jamais posée. Attendu : les quatre matières sortent toujours, toutes leurs variantes sont atteintes, la sortie est stable. Tests : Task 6.
4. **Parité jour/nuit des nouvelles variables** : une `--mat-*` ajoutée au jour mais oubliée dans un des blocs nuit (la nuit garderait la valeur du jour, ex. verrière allumée la nuit). Attendu : les 10 variables variables présentes dans les deux blocs, `--mat-sky: none` la nuit, `--mat-ink` jour seulement. Tests : Task 5 et `atrium-decor.test.ts` existant.
5. **Tampon lisible à pleine opacité mais pas à son opacité réelle** (≈ 0,7 sous le masque d'encre, surtout la nuit sur `board`/`folder`/`sheet-*` et `stamp-ht` sur `plate`) : la paire non composée passe, l'écran échoue. Attendu : paires **composées** ≥ 4,5:1 jour et nuit, valeurs renforcées par l'exécutant (décision du propriétaire 2026-10-21). Test : Task 4, `describeComposedPairs`.
6. **Dérive des assets à la relance** (montée de `sharp`, script modifié) : un fichier de `public/salles/` différent de ce que le script produit. Attendu : relancer les deux scripts laisse `git status --porcelain public/salles` vide. Vérification : étape finale des Tasks 2 et 3 (et README).

## Table des matières (source des PR suivantes)

Jetons de couleur `--color-mat-<nom>` (42). Jour = bloc `@theme static`, section « Matières des salles ». Nuit = les deux blocs nuit, **dans l'ordre de la table**, après `--color-engrave`. « hérité » = pas de surcharge nuit (valeur jour dans les deux thèmes).

| Nom (`--color-mat-…`) | Prototype (`--mat-…`) | Jour | Nuit |
|---|---|---|---|
| `board` | `board` | `oklch(0.96 0.012 82)` | `oklch(0.25 0.012 60)` |
| `board-core-lit` | `core-lit` | `oklch(0.995 0.004 85)` | `oklch(0.45 0.02 70)` |
| `board-core-shade` | `core-shade` | `oklch(0.86 0.016 76)` | `oklch(0.17 0.01 58)` |
| `board-backing` | `backing` | `oklch(0.9 0.016 78)` | `oklch(0.16 0.01 58)` |
| `board-ur` | `board-ur` | `oklch(0.9 0.008 250)` | `oklch(0.3 0.008 250)` |
| `board-ur-fillet` | `board-ur-fillet` | `oklch(0.42 0.02 250)` | `oklch(0.6 0.02 250)` |
| `board-lr` | `board-lr` | `oklch(0.2 0.012 55)` | `oklch(0.13 0.008 55)` |
| `board-lr-core` | `board-lr-core` | `oklch(0.82 0.03 80)` | `oklch(0.62 0.03 80)` |
| `board-off` | `board-off` | `oklch(0.8 0.022 72)` | `oklch(0.19 0.01 58)` |
| `board-ur-off` | `board-ur-off` | `oklch(0.76 0.01 250)` | `oklch(0.22 0.008 250)` |
| `board-lr-off` | `board-lr-off` | `oklch(0.16 0.01 55)` | `oklch(0.1 0.006 55)` |
| `cimaise` | `cimaise` | `oklch(0.6 0.072 60)` | `oklch(0.165 0.011 58)` |
| `cimaise-line` | `cimaise-line` | `oklch(0.5 0.066 54)` | `oklch(0.12 0.01 58)` |
| `rail` | `rail` | `oklch(0.7 0.05 66)` | `oklch(0.26 0.014 60)` |
| `wall-edge` | `wall-edge` | `oklch(0.42 0.03 62 / 0.2)` | `oklch(0.08 0.01 55 / 0.55)` |
| `wall-floor` | `wall-floor` | `oklch(0.42 0.03 62 / 0.12)` | `oklch(0.08 0.01 55 / 0.35)` |
| `ambient` | `ambient` | `oklch(1 0.025 85 / 0.55)` | `oklch(0.8 0.09 78 / 0.2)` |
| `shadow-spot` | `shadow-spot` | `oklch(0.22 0.04 50 / 0.44)` | `oklch(0.04 0.01 55 / 0.72)` |
| `shadow-sky` | `shadow-sky` | `oklch(0.22 0.04 50 / 0.3)` | `oklch(0.04 0.01 55 / 0.4)` |
| `folder` | `folder` | `oklch(0.935 0.02 80)` | `oklch(0.255 0.014 64)` |
| `folder-edge` | `folder-edge` | `oklch(0.82 0.026 74)` | `oklch(0.33 0.016 66)` |
| `tissue` | `tissue` | `oklch(0.99 0.006 85 / 0.55)` | `oklch(0.95 0.01 85 / 0.2)` |
| `tissue-fold` | `tissue-fold` | `oklch(0.995 0.004 85 / 0.75)` | `oklch(0.95 0.01 85 / 0.42)` |
| `tissue-edge` | `tissue-edge` | `oklch(1 0 0 / 0.8)` | `oklch(0.95 0.01 85 / 0.45)` |
| `sheet-1` | `sheet-1` | `oklch(0.975 0.01 85)` | `oklch(0.245 0.012 60)` |
| `sheet-2` | `sheet-2` | `oklch(0.965 0.018 88)` | `oklch(0.235 0.015 66)` |
| `sheet-3` | `sheet-3` | `oklch(0.958 0.006 75)` | `oklch(0.25 0.008 72)` |
| `sheet-4` | `sheet-4` | `oklch(0.952 0.02 78)` | `oklch(0.24 0.016 56)` |
| `plate` | `plate` | `oklch(0.21 0.012 60)` | `oklch(0.155 0.01 60)` |
| `plate-2` | `plate-2` | `oklch(0.23 0.02 48)` | `oklch(0.17 0.016 48)` |
| `plate-ink` | `plate-ink` | `oklch(0.97 0.01 82)` | hérité |
| `plate-muted` | `plate-muted` | `oklch(0.8 0.02 75)` | hérité |
| `plate-rule` | `plate-rule` | `oklch(0.97 0.01 82 / 0.18)` | hérité |
| `rake` | `rake` | `oklch(0.92 0.06 83 / 0.16)` | hérité |
| `cover` | `cover` | `oklch(0.44 0.024 58)` | `oklch(0.15 0.01 56)` |
| `cover-ink` | `cover-ink` | `oklch(0.96 0.01 80)` | hérité |
| `stamp` | `stamp` | `oklch(0.34 0.14 350)` ¹ | `oklch(0.8 0.14 350)` ¹ |
| `stamp-ht` | `stamp-ht` | `oklch(0.78 0.14 350)` ¹ | hérité |
| `rule` | `rule` | `oklch(0.25 0.02 55 / 0.16)` | `oklch(0.93 0.015 80 / 0.13)` |
| `rule-strong` | `rule-strong` | `oklch(0.25 0.02 55 / 0.32)` | `oklch(0.93 0.015 80 / 0.28)` |
| `shadow` | `shadow` | `oklch(0.14 0.015 55 / 0.2)` | `oklch(0.06 0.01 55 / 0.5)` |
| `shadow-deep` | `shadow-deep` | `oklch(0.14 0.015 55 / 0.34)` | `oklch(0.06 0.01 55 / 0.72)` |

¹ **Valeurs de départ du prototype, à renforcer en Task 4 (décision du propriétaire 2026-10-21).** Un tampon est imprimé à son opacité réelle (≈ 0,7 sous le masque `--mat-ink`) : composé sur son fond, il doit tenir ≥ 4,5:1, jour **et** nuit. L'exécutant mesure et choisit la valeur OKLCH (méthode en Task 4) ; la table ne fixe pas de valeur inventée. `stamp-ht` reste sans surcharge nuit (même valeur dans les deux thèmes, posé sur `plate` / `plate-2`, sombres dans les deux).

**Valeurs retenues (Task 4, exécutant, 2026-10-21)**, `C` et `H` du prototype conservés, `L` seul bougé au centième, composé à `STAMP_ALPHA = 0,7` : `stamp` jour inchangé `oklch(0.34 0.14 350)` (pire paire 5,21:1 sur `folder`) ; `stamp` nuit `0.72 → 0.8` (pire paire 4,60:1 sur `folder`, 4,85:1 sur `surface` ; 0,79 donnait 4,49:1) ; `stamp-ht` `0.72 → 0.78` (pire paire 4,57:1 jour sur `plate-2`, 4,89:1 nuit ; 0,77 donnait 4,44:1). Prototype : nuit 3,64:1 et `stamp-ht` 3,81:1.

Variables non colorées `--mat-<nom>` (11). Jour = premier bloc `:root {` (celui des `--atrium-*`), après eux. Nuit = les deux blocs nuit, après `--atrium-spot`, avant `color-scheme: dark;`.

| Variable | Jour | Nuit | Lue par |
|---|---|---|---|
| `--mat-plaster-opacity` | `0.12` | `0.17` | grain `plaster` |
| `--mat-badigeon-opacity` | `0.34` | `0.2` | grain `badigeon` |
| `--mat-grain-opacity` | `0.34` | `0.2` | grain `paper` |
| `--mat-cloth-opacity` | `0.42` | `0.5` | grain `cloth` |
| `--mat-scallop-opacity` | `1` | `0.8` | feston (PR 1) |
| `--mat-crown-hi` | `0.9` | `0.85` | couronne qui respire (PR 1) |
| `--mat-wash-opacity` | `0.92` | `0.6` | lavis (PR 3, 6) |
| `--mat-plate-glow` | `0.34` | `0.62` | halo du hors-texte (PR 3) |
| `--mat-daylight` | `oklch(0.99 0.035 85 / 0.32)` | `oklch(0.99 0.035 85 / 0)` | lumière de la verrière (PR 0b, 1) |
| `--mat-sky` | pile ci-dessous | `none` | `Wall` (PR 0b) |
| `--mat-ink` | `url('/salles/tex/ink.webp')` | (jour seulement, fixe) | masque des tampons (PR 3, 4) |

Valeur jour de `--mat-sky` (port de `--mat-sky-shafts`, `PROTO11/salles.css:88-95`, URL et jeton renommés) :

```css
  --mat-sky:
    url('/salles/lumiere/verriere.webp') var(--sky-pos, right -3vw top 30px) / var(--sky-size, clamp(560px, 58vw, 900px)) auto no-repeat,
    url('/salles/lumiere/verriere.webp') var(--sky-pos, right -3vw top 30px) / var(--sky-size, clamp(560px, 58vw, 900px)) auto no-repeat,
    url('/salles/lumiere/verriere.webp') var(--sky-pos, right -3vw top 30px) / var(--sky-size3, 0px) auto no-repeat,
    radial-gradient(ellipse 60% 70% at 100% 100%, color-mix(in oklch, var(--color-mat-cimaise) 34%, transparent), transparent 72%),
    linear-gradient(180deg, color-mix(in oklch, var(--color-mat-cimaise) 20%, transparent) 0, color-mix(in oklch, var(--color-mat-cimaise) 16%, transparent) 30%, color-mix(in oklch, var(--color-mat-cimaise) 32%, transparent) 100%);
```

Les `var(--sky-*)` sont substituées **sur `:root`**, là où `--mat-sky` est déclarée : une salle qui veut déplacer la verrière pose `--sky-pos` / `--sky-size` / `--sky-size3` sur `:root` (comme le prototype), pas sur un descendant. À écrire dans `CLAUDE.md` (Task 10).

## Choix du plan (non tranchés par la spec)

1. **Trois noms du contrat ne sont pas des couleurs** dans le prototype : `crown-hi` et `plate-glow` sont des nombres (devenus `--mat-crown-hi`, `--mat-plate-glow`), `ink` est un masque d'image (devenu `--mat-ink`, fichier `public/salles/tex/ink.webp`). Il n'existe donc **pas** de `--color-mat-crown-hi`, `--color-mat-plate-glow` ni `--color-mat-ink`. La paire « `ink` sur `board` » du contrat est testée avec l'encre de thème `--color-ink`.
2. **`--color-mat-ambient` ajouté** (absent de la liste du contrat, lu par le prototype sous les passe-partout LR, `salles.css:598, 688`). **`--mat-wall-top` non porté** : il vaut `--color-void` dans les deux thèmes ; les salles liront `--color-void`.
3. **Masque d'encre en fichier** plutôt qu'en data-URL de 7 Ko dans le CSS global : `ink.webp` est une entrée commitée telle quelle (le ré-encodage 160 px du prototype n'est pas documenté), comme le dit le README.
4. **`verriere.webp` est reproductible** (contrairement à ce que dit §6) : `gen-verriere.cjs` redonne les octets du prototype avec le `sharp` du dépôt. Il est donc porté dans `gen-lumieres.mjs` et vérifié comme les autres. **La seule entrée non reproductible est la photo source du badigeon**, commitée dans `scripts/salles/sources/badigeon-source.jpg` (541 Ko) ; le badigeon lui-même est régénéré depuis elle à l'octet près.
5. Non portés car hors contrat ou abandonnés par la boucle 12 : `pool`, `shade`, `ink-src`, `tilleul-carreau(-2)`.
6. Le hash du grain est `fnv1a(`${kind}:${id}`)` puis `mulberry32` (pas le `rnd(h, k)` du prototype) : les placements ne recopient pas ceux du prototype, seules les bornes comptent (§9 de la spec).
7. La règle globale `html[data-idle="paused"]` arrive avec la première couche animée (PR 0b) ; la PR 0a ne livre que la garde et l'outil de mesure.
8. Garde textuelle ajoutée : `next.config.ts` ne mentionne pas `salles/` (la PR 4 la remplacera par sa liste blanche explicite).
9. Pas de modification de `DESIGN.md` (rien de visible) ; `CLAUDE.md` racine reçoit la section « Matières des salles ».

## Structure des fichiers

| Fichier | Rôle |
|---|---|
| `lib/texture-placement.ts` (modifié) | exporte `fnv1a`, `mulberry32` ; rien d'autre ne change |
| `scripts/salles/lib.mjs` | primitives partagées des deux scripts (port verbatim de `gen-tex.cjs`) |
| `scripts/salles/gen-textures.mjs` | papier, toile, enduit, badigeon → `public/salles/tex/` |
| `scripts/salles/gen-lumieres.mjs` | halo, motes, wash, lamp, scallop, crown, leaves, verriere, verriere-tilleul(-2), soleil-tilleul(-2) → `public/salles/lumiere/` |
| `scripts/salles/sources/badigeon-source.jpg` | entrée non reproductible (Cloudflare) |
| `scripts/salles/README.md` | provenance de chaque fichier, commandes, version de `sharp` |
| `public/salles/tex/*.webp`, `public/salles/lumiere/*.webp` | assets (22 + 12) |
| `lib/__tests__/salle-assets.test.ts` | liste, dimensions, alpha, poids des assets ; garde de précache |
| `lib/__tests__/css-blocks.ts` | helpers de test (`stripComments`, `blockBody`, `normalize`) |
| `app/globals.css` (modifié) | jetons et variables de matière |
| `lib/__tests__/design-contrast.test.ts` (modifié) | noms des jetons de matière, paires de texte jour et nuit |
| `lib/__tests__/salle-materials.test.ts` | variables `--mat-*`, parité nuit, `url()` absolues et existantes |
| `lib/salle-grain.ts` + `.test.ts` | placement déterministe du grain |
| `components/salle/Grain.tsx`, `Grain.module.css`, `Grain.test.tsx`, `Grain.module.css.test.ts` | couche de grain statique |
| `lib/__tests__/idle-budget.test.ts` | audit des CSS Modules de `components/salle/**` |
| `scripts/salles/idle-metrics.mjs` + `idle-metrics.test.ts` | fonctions pures de la mesure |
| `scripts/salles/measure-idle.mjs` | outil manuel Playwright + CDP |
| `CLAUDE.md` (modifié) | section « Matières des salles » |

---

### Task 1: Exporter `fnv1a` et `mulberry32`

**Files:**
- Modify: `lib/texture-placement.ts:17-36` (ajouter `export` aux deux fonctions)
- Test: `lib/texture-placement.test.ts`

**Interfaces:**
- Produces: `fnv1a(input: string): number` (entier non signé 32 bits) ; `mulberry32(seed: number): () => number` (flottants dans [0, 1)). Utilisés par la Task 6.

- [ ] **Step 1: Write the failing tests** (nouveau `describe` dans `lib/texture-placement.test.ts`)

```ts
import { fnv1a, mulberry32, texturePlacement } from './texture-placement';
describe('fnv1a et mulberry32 (exportés pour lib/salle-grain.ts)', () => {
  it('fnv1a : valeurs de référence FNV-1a 32 bits', () => {
    expect(fnv1a('')).toBe(2166136261);
    expect(fnv1a('a')).toBe(0xe40c292c);
  });
  it('mulberry32 : suite de référence pour la graine 1', () => {
    const r = mulberry32(1);
    expect(r()).toBeCloseTo(0.6270739405881613, 15);
    expect(r()).toBeCloseTo(0.002735721180215478, 15);
  });
  it('texturePlacement inchangé (valeur figée avant l’export)', () => {
    expect(texturePlacement('Exposition')).toEqual({ x: 92.4, y: 76.3, scale: 227, rotate: 86.1 });
  });
});
```

- [ ] **Step 2: Run** `npx vitest run lib/texture-placement.test.ts` — Expected: FAIL (`fnv1a` n'est pas exporté).
- [ ] **Step 3: Implement** : `export` devant `function fnv1a` et `function mulberry32`, commentaires conservés.
- [ ] **Step 4: Run** `npx vitest run lib/texture-placement.test.ts` — Expected: PASS (les tests existants aussi).
- [ ] **Step 5: Commit** `refactor: exporter fnv1a et mulberry32 de texture-placement`

---

### Task 2: Textures des salles (papier, toile, enduit, badigeon, encre)

**Files:**
- Create: `scripts/salles/lib.mjs`, `scripts/salles/gen-textures.mjs`, `scripts/salles/sources/badigeon-source.jpg` (copié depuis les entrées hors dépôt), `scripts/salles/README.md` (partie textures)
- Create: `public/salles/tex/paper-{1..6}.webp`, `cloth-{1..5}.webp`, `plaster-{1..5}.webp`, `badigeon-{1..5}.webp` (générés), `public/salles/tex/ink.webp` (copié)
- Test: `lib/__tests__/salle-assets.test.ts`

**Interfaces:**
- Produces (`scripts/salles/lib.mjs`, port **verbatim** de `PROTO11/tools/gen-tex.cjs` l. 6-23, 59-66, 153-160, sans `require` absolu) : `mulberry32(a)`, `makeNoise(seed, P)` (bruit **signé** `r() * 2 - 1` : ne pas réutiliser celui de `scripts/gen-textures.mjs`), `clamp(x, a = 0, b = 1)`, `smooth(a, b, x)`, `boxBlur(src, W, H, r)`, `saveSigned(outDir, name, S, field, light, dark, gain, q = 82)`, `light(outDir, name, W, H, fn, col)` (PRNG `mulberry32(999 + W)` à chaque appel, WebP sans perte).
- Produces : `node scripts/salles/gen-textures.mjs [outDir]` (défaut `public/salles/tex`).

- [ ] **Step 1: Write the failing test** `lib/__tests__/salle-assets.test.ts` (environnement node, `sharp`)

```ts
const TEX: ReadonlyArray<readonly [string, number]> = [
  ...[1, 2, 3, 4, 5, 6].map(n => [`paper-${n}`, 256] as const),
  ...[1, 2, 3, 4, 5].map(n => [`cloth-${n}`, 256] as const),
  ...[1, 2, 3, 4, 5].map(n => [`plaster-${n}`, 384] as const),
  ...[1, 2, 3, 4, 5].map(n => [`badigeon-${n}`, 384] as const),
  ['ink', 160],
];
describe('assets des salles : public/salles/tex', () => {
  it.each(TEX)('%s.webp : carré de %i px, avec alpha, moins de 350 Ko', async (name, side) => {
    const file = join(process.cwd(), 'public', 'salles', 'tex', `${name}.webp`);
    const meta = await sharp(file).metadata();
    expect([meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual(['webp', side, side, true]);
    expect(statSync(file).size).toBeLessThan(350 * 1024);
  });
  it('aucun fichier en trop dans public/salles/tex', () => {
    expect(readdirSync(join(process.cwd(), 'public', 'salles', 'tex')).sort())
      .toEqual(TEX.map(([n]) => `${n}.webp`).sort());
  });
  it('public/salles reste hors précache (next.config.ts)', () => {
    expect(readFileSync(join(process.cwd(), 'next.config.ts'), 'utf8')).not.toMatch(/salles\//);
  });
});
```

- [ ] **Step 2: Run** `npx vitest run lib/__tests__/salle-assets.test.ts` — Expected: FAIL (fichiers absents).
- [ ] **Step 3: Copy the inputs** : `badigeon-source.jpg` vers `scripts/salles/sources/`, `ink.webp` vers `public/salles/tex/` ; vérifier les deux sha256 de l'en-tête (`sha256sum`).
- [ ] **Step 4: Implement `scripts/salles/lib.mjs`** (exports ci-dessus, `outDir` passé en paramètre au lieu de la constante `OUT`).
- [ ] **Step 5: Implement `scripts/salles/gen-textures.mjs`** : port verbatim de `paper()` (table `PAPER`), `cloth()`, `plaster()` (`gen-tex.cjs` l. 26-57, 134-144) et de `PROTO11/tools/badigeon.cjs` (source = `scripts/salles/sources/badigeon-source.jpg`, `CROPS`, `C = 640`, `S = 384`) ; en tête, un commentaire d'usage (patron `scripts/gen-textures.mjs`) qui dit « ne jamais éditer les WebP à la main ». Ne génère pas `ink.webp`.
- [ ] **Step 6: Generate and compare to the prototype** : `node scripts/salles/gen-textures.mjs`, puis pour chaque fichier généré `cmp public/salles/tex/<f> "PROTO11/assets/tex/<f>"`. Expected : aucune différence (21 fichiers). Une différence = port infidèle : corriger le script, jamais le fichier.
- [ ] **Step 7: Write `scripts/salles/README.md`** (partie textures) : par fichier, fonction source du prototype, graines (`PAPER`, `101 + k * 17`, `701 + k * 29`), dimensions ; badigeon = photo Cloudflare `@cf/black-forest-labs/flux-2-klein-4b`, 1024², prompt « flat photo of a tadelakt lime plaster wall, warm ochre, cloud-like variations, trowel marks », réduite par `badigeon.cjs` ; `ink.webp` = data-URL du prototype, non regénérée ; « la reproductibilité vaut pour la version de `sharp` du `package-lock` : après une montée de `sharp`, relancer, contrôler visuellement, commiter le diff ».
- [ ] **Step 8: Run** `npx vitest run lib/__tests__/salle-assets.test.ts` — Expected: PASS.
- [ ] **Step 9: Re-run for byte stability** : `node scripts/salles/gen-textures.mjs && git status --porcelain public/salles` après `git add` — Expected : aucune ligne modifiée.
- [ ] **Step 10: Commit** `feat: textures des salles (papier, toile, enduit, badigeon) et leur script`

---

### Task 3: Lumières pré-rendues

**Files:**
- Create: `scripts/salles/gen-lumieres.mjs`, `public/salles/lumiere/{halo,motes,wash,lamp,scallop,crown,leaves,verriere,verriere-tilleul,verriere-tilleul-2,soleil-tilleul,soleil-tilleul-2}.webp`
- Modify: `scripts/salles/README.md` (partie lumières), `lib/__tests__/salle-assets.test.ts`

**Interfaces:**
- Consumes: `scripts/salles/lib.mjs` (Task 2).
- Produces : `node scripts/salles/gen-lumieres.mjs [outDir]` (défaut `public/salles/lumiere`).

- [ ] **Step 1: Write the failing test** (même fichier, second `describe`)

```ts
const LUMIERE: ReadonlyArray<readonly [string, number, number]> = [
  ['halo', 512, 512], ['motes', 720, 480], ['wash', 520, 680], ['lamp', 512, 448],
  ['scallop', 600, 860], ['crown', 600, 361], ['leaves', 640, 460], ['verriere', 1050, 750],
  ['verriere-tilleul', 1050, 750], ['verriere-tilleul-2', 1050, 750],
  ['soleil-tilleul', 532, 420], ['soleil-tilleul-2', 532, 420],
];
// it.each(LUMIERE) : format webp, largeur, hauteur, hasAlpha true, < 350 Ko ; liste exacte du dossier.
```

- [ ] **Step 2: Run** `npx vitest run lib/__tests__/salle-assets.test.ts` — Expected: FAIL (dossier absent).
- [ ] **Step 3: Implement `gen-lumieres.mjs`**, dans cet ordre (les compositions **relisent sur disque** les fichiers déjà écrits, comme le prototype, sinon les octets diffèrent) :
  1. `halo`, `motes` (graine `4242`, 700 particules), `wash`, `lamp`, `scallop` (`{ d: 0.42, alpha: 31, soft: 11, ppu: 300, off: 30, k: 18, col: [255, 238, 206] }`) : port verbatim de `gen-tex.cjs` l. 75-88, 95-101, 115-132, 146, 181 ;
  2. `crown` : mode `crown` de `gen-tex.cjs` l. 193-199, lu depuis `scallop.webp` écrit ;
  3. `leaves` : `leaves()` de `gen-tex.cjs` (graine `5511`, `col: [46, 34, 22]`) encodé **sans perte en mémoire**, puis re-teinte de `teinte-tilleul.cjs` (RGB `44, 52, 68`, alpha conservé, `quality: 82, alphaQuality: 90`), écrit une seule fois ;
  4. `verriere` : port verbatim de `gen-verriere.cjs` (SVG, LCG `s = 215`, `resize(1050, 750)`, `quality: 72, alphaQuality: 80`) ;
  5. `verriere-tilleul`, `verriere-tilleul-2` : **premier** bloc de `verriere-tilleul.cjs` seulement (le second, `tilleul-carreau`, n'est pas porté) ;
  6. `soleil-tilleul`, `soleil-tilleul-2` : port verbatim de `PROTO12/tools/soleil-tilleul.cjs`.
  Ne pas produire `pool`, `shade`, `ink-src`.
- [ ] **Step 4: Generate and compare** : `node scripts/salles/gen-lumieres.mjs`, puis `cmp` de chaque fichier avec `PROTO11/assets/tex/<f>` (`PROTO12/assets/tex/` pour `soleil-tilleul*`). Expected : 12 fichiers identiques.
- [ ] **Step 5: Complete the README** : provenance par fichier (fonction, graine, entrées : `crown` ← `scallop`, `verriere-tilleul*` et `soleil-tilleul*` ← `verriere` + `leaves`), note « verriere reproductible (choix 4 du plan) », liste des sorties du prototype non portées et pourquoi.
- [ ] **Step 6: Run** `npx vitest run lib/__tests__/salle-assets.test.ts` — Expected: PASS.
- [ ] **Step 7: Re-run for byte stability** : `node scripts/salles/gen-lumieres.mjs` puis `git status --porcelain public/salles` (après `git add`) — Expected : vide.
- [ ] **Step 8: Commit** `feat: lumières pré-rendues des salles et leur script`

---

### Task 4: Jetons de couleur des matières

**Files:**
- Modify: `app/globals.css` (section `@theme static` après `--color-engrave` ; les deux blocs nuit après `--color-engrave`)
- Test: `lib/__tests__/design-contrast.test.ts`

**Interfaces:**
- Produces : les 42 `--color-mat-*` de la Table des matières ; Tailwind v4 en génère les utilitaires (`bg-mat-folder`, `text-mat-plate-ink`, `border-mat-rule`…).

- [ ] **Step 1: Write the failing tests** (ajouts à `design-contrast.test.ts`)

```ts
const MAT_TOKENS = ['board', 'board-core-lit', 'board-core-shade', 'board-backing', 'board-ur', 'board-ur-fillet',
  'board-lr', 'board-lr-core', 'board-off', 'board-ur-off', 'board-lr-off', 'cimaise', 'cimaise-line', 'rail',
  'wall-edge', 'wall-floor', 'ambient', 'shadow-spot', 'shadow-sky', 'folder', 'folder-edge', 'tissue',
  'tissue-fold', 'tissue-edge', 'sheet-1', 'sheet-2', 'sheet-3', 'sheet-4', 'plate', 'plate-2', 'plate-ink',
  'plate-muted', 'plate-rule', 'rake', 'cover', 'cover-ink', 'stamp', 'stamp-ht', 'rule', 'rule-strong',
  'shadow', 'shadow-deep'].map(n => `mat-${n}`);
const MAT_FIXED = ['plate-ink', 'plate-muted', 'plate-rule', 'rake', 'cover-ink', 'stamp-ht'].map(n => `mat-${n}`);

/** Texte posé sur une matière des salles (#190-#197) : planchers opaques, jour et nuit. */
const MATERIAL_TEXT_PAIRS: readonly Pair[] = [
  ...['mat-board', 'mat-board-ur', 'mat-folder', 'mat-sheet-1', 'mat-sheet-2', 'mat-sheet-3', 'mat-sheet-4']
    .flatMap((bg): Pair[] => [['ink', bg], ['muted', bg]]),
  ['primary', 'mat-board'], ['primary', 'mat-folder'],
  ['mat-plate-ink', 'mat-plate'], ['mat-plate-ink', 'mat-plate-2'],
  ['mat-plate-muted', 'mat-plate'], ['mat-plate-muted', 'mat-plate-2'],
  ['mat-cover-ink', 'mat-cover'],
];

/**
 * Tampons (#193, #197) : imprimés à leur opacité réelle sous le masque --mat-ink, donc testés
 * COMPOSÉS sur leur fond (décision du propriétaire 2026-10-21), jamais à pleine opacité.
 * STAMP_ALPHA = opacité de la règle du tampon × couverture moyenne du masque, mesurée en Step 1 bis.
 */
const STAMP_ALPHA = 0.7;
const STAMP_COMPOSED_PAIRS: readonly Pair[] = [
  ...['mat-board', 'mat-folder', 'mat-sheet-1', 'mat-sheet-2', 'mat-sheet-3', 'mat-sheet-4']
    .map((bg): Pair => ['mat-stamp', bg]),
  ['mat-stamp-ht', 'mat-plate'], ['mat-stamp-ht', 'mat-plate-2'],
  ['mat-stamp', 'surface'], // tampon du billet de l'Entrée (PR 4), posé sur le papier `surface`
];
function describeComposedPairs(title: string, tokens: Record<string, string>, pairs: readonly Pair[]) {
  describe(title, () => {
    it.each(pairs)('%s composé à STAMP_ALPHA sur %s ≥ 4,5:1', (fg, bg) => {
      const back = srgb(tokenValue(tokens, bg));
      const ink = compositeOver(srgb(tokenValue(tokens, fg)), STAMP_ALPHA, back);
      expect(contrastRatioRgb(ink, back)).toBeGreaterThanOrEqual(4.5);
    });
  });
}
```

Plus : `it('jetons de matière : exactement ceux du contrat')` → `Object.keys(dayTokens).filter(k => k.startsWith('mat-')).sort()` égale `[...MAT_TOKENS].sort()` ; `it('matières : surchargées en nuit sauf les six fixes')` → les clés `mat-*` de `nightOverrides` triées égalent `MAT_TOKENS` privé de `MAT_FIXED` ; `describePairs('matières des salles, jour', dayTokens, MATERIAL_TEXT_PAIRS)` et `describePairs('matières des salles, nuit', nightTokens, MATERIAL_TEXT_PAIRS)` (placer ce dernier après la définition de `nightTokens`) ; `describeComposedPairs('tampons composés, jour', dayTokens, STAMP_COMPOSED_PAIRS)` et `describeComposedPairs('tampons composés, nuit', nightTokens, STAMP_COMPOSED_PAIRS)`. `compositeOver`, `srgb` et `contrastRatioRgb` viennent de `lib/contrast.ts` (déjà exportés : le mélange se fait dans l'espace sRGB encodé, comme le compositeur du navigateur). Ratios attendus au plus bas (paires non composées) : jour `muted`/`mat-board-ur` 5,80 ; nuit `primary`/`mat-folder` 5,09.

- [ ] **Step 1 bis: Mesurer l'opacité réelle du tampon** (avant de lancer le test). Dans `PROTO11/salles.css`, lire l'opacité de la règle `.stamp` (et de ses variantes) et la couverture du masque `ink.webp` (moyenne du canal alpha, `sharp(...).stats()`). `STAMP_ALPHA` = leur produit, arrondi au centième **par défaut** (vers le bas) ; s'il diffère de 0,7, écrire la valeur mesurée et sa méthode dans le commentaire du test. Borne : la valeur testée n'est jamais au-dessus de l'opacité réelle (sinon le test serait plus indulgent que l'écran).
- [ ] **Step 2: Run** `npx vitest run lib/__tests__/design-contrast.test.ts` — Expected: FAIL (`Jeton --color-mat-board absent`).
- [ ] **Step 3: Implement** : dans `@theme static`, une section commentée « Matières des salles (Cabinet des feuilles, #190-#197, PR 0a) : groupe thème, surchargées en nuit sauf plate-ink, plate-muted, plate-rule, rake, cover-ink, stamp-ht » avec les 42 lignes de la table ; dans **chacun** des deux blocs nuit, les 36 surcharges dans l'ordre de la table, texte identique.
- [ ] **Step 3 bis: Renforcer les tampons jusqu'au seuil composé.** Relancer le test : les paires `tampons composés` qui échouent désignent les valeurs à changer (`--color-mat-stamp` jour, `--color-mat-stamp` nuit dans les **deux** blocs nuit, `--color-mat-stamp-ht` jour seulement). Méthode : garder `C` et `H` du prototype, ne bouger que `L`, par dichotomie au centième, dans le sens qui éloigne la luminance du fond (plus sombre sur un fond clair, plus clair sur un fond sombre) ; retenir la valeur la plus proche du prototype qui fait passer **toutes** les paires du jeton (jour et nuit pour `stamp-ht`, qui n'a pas de surcharge). Borne : ≥ 4,5:1 composé, jamais un seuil abaissé ni un `STAMP_ALPHA` relevé pour faire passer. Écrire la valeur sans zéro décimal superflu, la reporter dans la Table des matières (note ¹) et noter les ratios obtenus dans le message de commit.
- [ ] **Step 4: Run** `npx vitest run lib/__tests__/design-contrast.test.ts lib/__tests__/atrium-decor.test.ts lib/theme.test.ts components/card/CardBase.module.css.test.ts` — Expected: PASS (paires composées comprises).
- [ ] **Step 5: Commit** `feat: jetons de couleur des matières des salles`

---

### Task 5: Variables non colorées `--mat-*`

**Files:**
- Create: `lib/__tests__/css-blocks.ts`, `lib/__tests__/salle-materials.test.ts`
- Modify: `app/globals.css` (bloc `:root` jour après `--atrium-spot` ; deux blocs nuit après `--atrium-spot`)

**Interfaces:**
- Produces (`lib/__tests__/css-blocks.ts`) : `stripComments(css: string): string` ; `blockBody(source: string, opener: string): string` (corps entre accolades du premier bloc ouvert par `opener`, comptage d'accolades, lève si introuvable) ; `normalize(text: string): string` (commentaires retirés, espaces réduits). Même algorithme que `atrium-decor.test.ts`, qui n'est pas modifié (la PR 0b le supprime).
- Produces : les 11 variables de la Table des matières.

- [ ] **Step 1: Write the failing tests** `lib/__tests__/salle-materials.test.ts`

```ts
const VARYING = ['plaster-opacity', 'badigeon-opacity', 'grain-opacity', 'cloth-opacity', 'scallop-opacity',
  'crown-hi', 'wash-opacity', 'plate-glow', 'daylight', 'sky'].map(n => `--mat-${n}`);
const decl = (body: string, name: string): string | undefined =>
  new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(stripComments(body))?.[1].replace(/\s+/g, ' ').trim();

it.each(VARYING)('%s : déclarée le jour, surchargée la nuit avec une autre valeur', name => {
  expect(decl(day, name)).toBeDefined();
  expect(decl(nightExplicit, name)).toBeDefined();
  expect(decl(nightExplicit, name)).not.toBe(decl(day, name));
});
it('la verrière s’éteint la nuit', () => expect(decl(nightExplicit, '--mat-sky')).toBe('none'));
it('la verrière du jour empile trois fois verriere.webp', () =>
  expect(decl(day, '--mat-sky')?.match(/url\('\/salles\/lumiere\/verriere\.webp'\)/g)).toHaveLength(3));
it('le masque d’encre est fixe : jour seulement', () => {
  expect(decl(day, '--mat-ink')).toBe("url('/salles/tex/ink.webp')");
  expect(decl(nightExplicit, '--mat-ink')).toBeUndefined();
});
it('aucune autre variable --mat-* que celles du contrat', () => {
  const names = [...stripComments(css).matchAll(/(--mat-[a-z0-9-]+)\s*:/g)].map(m => m[1]);
  expect(new Set(names)).toEqual(new Set([...VARYING, '--mat-ink']));
});
it('chaque url() de globals.css est absolue et existe dans public/', () => {
  const urls = [...stripComments(css).matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map(m => m[1]);
  expect(urls.length).toBeGreaterThan(0);
  for (const u of urls) {
    expect(u, u).toMatch(/^\//);
    expect(existsSync(join(process.cwd(), 'public', u)), u).toBe(true);
  }
});
```
(`day = blockBody(css, ':root {')`, `nightExplicit = blockBody(css, ':root[data-theme="dark"] {')`.) La PR 0b ajoutera `--mat-crown-img` à `VARYING` en livrant cette variable (décision du propriétaire 2026-10-21) : 0a ne la déclare pas.

- [ ] **Step 2: Run** `npx vitest run lib/__tests__/salle-materials.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement `css-blocks.ts`** (helpers ci-dessus).
- [ ] **Step 4: Implement `globals.css`** : compléter le commentaire du bloc jour (« variables non couleur des salles : opacités, verrière `--mat-sky`, masque d'encre `--mat-ink` ; `url()` absolues ; `--sky-*` à poser sur `:root` ») puis les 11 déclarations ; dans les deux blocs nuit, les 10 surcharges avant `color-scheme: dark;`, texte identique.
- [ ] **Step 5: Run** `npx vitest run lib/__tests__/salle-materials.test.ts lib/__tests__/atrium-decor.test.ts lib/__tests__/design-contrast.test.ts` — Expected: PASS.
- [ ] **Step 6: Commit** `feat: variables de matière des salles (opacités, verrière, encre)`

---

### Task 6: Placement du grain (`lib/salle-grain.ts`)

**Files:**
- Create: `lib/salle-grain.ts`, `lib/salle-grain.test.ts`

**Interfaces:**
- Consumes: `fnv1a`, `mulberry32` (Task 1) ; variables `--mat-grain-opacity`, `--mat-cloth-opacity`, `--mat-plaster-opacity`, `--mat-badigeon-opacity` (Task 5) ; fichiers `public/salles/tex/<kind>-<n>.webp` (Task 2).
- Produces (noms du contrat §6) :
  - `type GrainKind = 'paper' | 'cloth' | 'plaster' | 'badigeon'`
  - `const GRAIN_VARIANTS: Record<GrainKind, number>` = `{ paper: 6, cloth: 5, plaster: 5, badigeon: 5 }`
  - `interface GrainPlacement { kind: GrainKind; variant: number; src: string; x: number; y: number; size: number; rotate: number; opacity: number }` (`x`, `y`, `size` en px entiers ; `rotate` en degrés entiers ; `opacity` = **facteur** arrondi à 2 décimales, appliqué à la variable de la matière)
  - `grainPlacement(id: string, kind: GrainKind): GrainPlacement`
  - `grainStyle(id: string, kind: GrainKind): Record<string, string>` → exactement `--g-img`, `--g-x`, `--g-y`, `--g-size`, `--g-rot`, `--g-op`
- Algorithme (fixé ici, déterministe) : `const r = mulberry32(fnv1a(`${kind}:${id}`))`, tirages **dans cet ordre** : `variant = 1 + Math.floor(r() * GRAIN_VARIANTS[kind])` ; `size = Math.round(min + r() * amp)` avec `(min, amp)` = paper `(200, 190)`, cloth `(200, 190)`, plaster `(520, 360)`, badigeon `(760, 520)` (valeurs de `PROTO11/common.js:232-234`) ; `x = Math.round(r() * size)` ; `y = Math.round(r() * size)` ; `rotate = Math.floor(r() * 360)` ; `opacity = Math.round((0.8 + r() * 0.35) * 100) / 100`. `src = /salles/tex/${kind}-${variant}.webp`. Style : `--g-img: url("<src>")`, `--g-x: <x>px`, `--g-y: <y>px`, `--g-size: <size>px`, `--g-rot: <rotate>deg`, `--g-op: calc(var(<variable de la matière>) * <opacity>)` avec paper → `--mat-grain-opacity`, cloth → `--mat-cloth-opacity`, plaster → `--mat-plaster-opacity`, badigeon → `--mat-badigeon-opacity`.

- [ ] **Step 1: Write the failing tests** `lib/salle-grain.test.ts`

```ts
const KINDS: GrainKind[] = ['paper', 'cloth', 'plaster', 'badigeon'];
const IDS = ['', 'Réserve', 'wall', ...Array.from({ length: 200 }, (_, i) => `card-${i}`)];
const BOUNDS = { paper: [200, 390], cloth: [200, 390], plaster: [520, 880], badigeon: [760, 1280] } as const;

describe('grainPlacement', () => {
  it.each(KINDS)('%s : la matière demandée sort toujours, toutes ses variantes sont atteintes', kind => {
    const seen = new Set<number>();
    for (const id of IDS) {
      const p = grainPlacement(id, kind);
      expect(p.kind).toBe(kind);
      expect(p.src).toBe(`/salles/tex/${kind}-${p.variant}.webp`);
      seen.add(p.variant);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: GRAIN_VARIANTS[kind] }, (_, i) => i + 1));
  });
  it.each(KINDS)('%s : bornes de taille, décalage, rotation et opacité', kind => {
    for (const id of IDS) {
      const p = grainPlacement(id, kind);
      expect(p.size).toBeGreaterThanOrEqual(BOUNDS[kind][0]); expect(p.size).toBeLessThanOrEqual(BOUNDS[kind][1]);
      expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(p.size);
      expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(p.size);
      expect(Number.isInteger(p.rotate)).toBe(true); expect(p.rotate).toBeGreaterThanOrEqual(0); expect(p.rotate).toBeLessThan(360);
      expect(p.opacity).toBeGreaterThanOrEqual(0.8); expect(p.opacity).toBeLessThanOrEqual(1.15);
    }
  });
  it('stable pour un même id, variable d’un id à l’autre', () => {
    expect(grainPlacement('card-1', 'paper')).toEqual(grainPlacement('card-1', 'paper'));
    expect(grainPlacement('card-1', 'paper')).not.toEqual(grainPlacement('card-10', 'paper'));
  });
  it('chaque variante existe dans public/salles/tex', () => { /* existsSync pour kind × 1..n */ });
});
describe('grainStyle', () => {
  it('pose les six variables, l’opacité suit la variable de la matière', () => {
    const s = grainStyle('card-1', 'cloth');
    expect(Object.keys(s).sort()).toEqual(['--g-img', '--g-op', '--g-rot', '--g-size', '--g-x', '--g-y']);
    expect(s['--g-img']).toMatch(/^url\("\/salles\/tex\/cloth-[1-5]\.webp"\)$/);
    expect(s['--g-op']).toMatch(/^calc\(var\(--mat-cloth-opacity\) \* (0\.[89]\d?|1(\.\d{1,2})?)\)$/);
    expect(s['--g-rot']).toMatch(/^\d{1,3}deg$/);
  });
  it.each([['paper', '--mat-grain-opacity'], ['plaster', '--mat-plaster-opacity'], ['badigeon', '--mat-badigeon-opacity']] as const)(
    '%s lit %s, déclarée dans globals.css', (kind, v) => {
      expect(grainStyle('x', kind)['--g-op']).toContain(`var(${v})`);
      expect(readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8')).toMatch(new RegExp(`${v}\\s*:`));
    });
});
```

- [ ] **Step 2: Run** `npx vitest run lib/salle-grain.test.ts` — Expected: FAIL (module absent).
- [ ] **Step 3: Implement `lib/salle-grain.ts`** : module pur (aucun import serveur ni React), en-tête de commentaire qui renvoie au contrat §6 et rappelle que le hash ne doit jamais changer de valeur (sinon tous les grains bougent).
- [ ] **Step 4: Run** `npx vitest run lib/salle-grain.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: placement déterministe du grain des salles`

---

### Task 7: Composant `<Grain>`

**Files:**
- Create: `components/salle/Grain.tsx`, `components/salle/Grain.module.css`, `components/salle/Grain.test.tsx`, `components/salle/Grain.module.css.test.ts`

**Interfaces:**
- Consumes: `grainStyle`, `GrainKind` (Task 6).
- Produces : `export function Grain({ id, kind, className }: { id: string; kind: GrainKind; className?: string })` ; composant **sans hook ni `'use client'`** (utilisable dans un composant serveur, `Wall` de la PR 0b). Rend un unique `<span aria-hidden="true" data-grain={kind}>` avec `className` = `styles.grain` + `className`, `style` = `grainStyle(id, kind)` (cast en `CSSProperties`). **Contrat du parent** (JSDoc + `CLAUDE.md`) : le parent est positionné (`relative` ou `absolute`) et crée un contexte d'empilement (`isolation: isolate`), sinon le grain (`z-index: -1`) passe sous le mur.
- CSS (port de `PROTO11/salles.css:360-365`) : `.grain` = `position: absolute; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; border-radius: inherit;` ; `.grain::before` = `content: ""; position: absolute; inset: -60%;` image `var(--g-img)`, taille `var(--g-size) var(--g-size)`, position `var(--g-x) var(--g-y)`, `rotate: var(--g-rot)`, `opacity: var(--g-op)`. Calque **statique** : ni `animation`, ni `transition`, ni `filter`, ni couleur.

- [ ] **Step 1: Write the failing tests**
  - `Grain.test.tsx` (jsdom) : `render(<Grain id="card-1" kind="paper" />)` → `container.firstElementChild` est un `SPAN`, `aria-hidden="true"`, `data-grain="paper"`, aucun texte ; pour chacune des six clés `k` de `grainStyle('card-1', 'paper')`, `el.style.getPropertyValue(k)` égale la valeur attendue ; `className="extra"` → la classe contient `extra` **et** `_grain_` ; deux `Grain` d'ids différents n'ont pas le même `--g-x`/`--g-img`/`--g-rot` ensemble ; `kind="badigeon"` → `--g-op` contient `--mat-badigeon-opacity`.
  - `Grain.module.css.test.ts` (lecture textuelle, commentaires retirés, patron `CardBase.module.css.test.ts`) : la règle `.grain::before` lit `var(--g-img)`, `var(--g-size)`, `var(--g-x)`, `var(--g-y)`, `var(--g-rot)`, `var(--g-op)` ; `.grain` a `pointer-events: none` et `z-index: -1` ; le fichier ne contient ni `animation`, ni `transition`, ni `filter`, ni `mix-blend-mode`, ni `oklch(`, ni `#[0-9a-f]{3,8}\b`, ni `rgb(`, ni `\b(white|black)\b(?!-)`.
- [ ] **Step 2: Run** `npx vitest run components/salle/` — Expected: FAIL.
- [ ] **Step 3: Implement** `Grain.module.css` puis `Grain.tsx`.
- [ ] **Step 4: Run** `npx vitest run components/salle/` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: composant Grain des salles`

---

### Task 8: Garde d'idle (`lib/__tests__/idle-budget.test.ts`)

**Files:**
- Create: `lib/__tests__/idle-budget.test.ts`

**Interfaces:**
- Consumes: `stripComments` (Task 5) ; `components/salle/Grain.module.css` (Task 7, premier fichier scanné).
- Produces (local au fichier de test, aucun export) : `auditIdleCss(css: string): string[]` (liste de violations lisibles, vide si conforme).
- Algorithme (fixé ici) : (1) `stripComments` ; (2) extraire chaque bloc `@keyframes` / `@-webkit-keyframes` par comptage d'accolades ; dans ses blocs feuilles (`/([^{}]+)\{([^{}]*)\}/g`), chaque propriété déclarée doit appartenir à `opacity`, `translate`, `rotate`, `scale`, `animation-timing-function` (sinon violation « @keyframes <nom> anime <prop> ») ; (3) retirer ces blocs, puis pour chaque bloc feuille restant (y compris imbriqué dans `@media`/`@supports`/`@container`) : il est **animé** s'il déclare `animation` ou `animation-name` avec une valeur autre que `none` ; un bloc animé qui déclare `filter`, `backdrop-filter`, `-webkit-backdrop-filter` ou `mix-blend-mode` est une violation ; (4) si le fichier a au moins une keyframe ou un bloc animé, il doit contenir `/@media[^{]*prefers-reduced-motion\s*:\s*reduce/`.
- Fichiers scannés : tous les `*.module.css` sous `components/salle/` (lecture récursive `readdirSync(dir, { recursive: true })`), chemin affiché dans le message d'échec.

- [ ] **Step 1: Write the failing tests**

```ts
const RM = '@media (prefers-reduced-motion: reduce) { .a { animation: none; } }';
describe('auditIdleCss (fixtures)', () => {
  it('module statique : conforme', () => expect(auditIdleCss('.a { opacity: 0.5; }')).toEqual([]));
  it('opacity / translate / rotate / scale animés avec bloc réduit : conforme', () =>
    expect(auditIdleCss(`@keyframes k { from { opacity: 0; translate: 0 0; } to { opacity: 1; rotate: 2deg; scale: 1.02; } } .a { animation: k 9s infinite; } ${RM}`)).toEqual([]));
  it.each([
    ['background-position animé', `@keyframes k { to { background-position: 10px 0; } } .a { animation: k 9s; } ${RM}`],
    ['transform animé', `@keyframes k { to { transform: translateX(2px); } } .a { animation: k 9s; } ${RM}`],
    ['-webkit-keyframes', `@-webkit-keyframes k { to { width: 2px; } } ${RM}`],
    ['filter sur une règle animée dans un @media', `@keyframes k { to { opacity: 1; } } @media (width >= 48rem) { .a { animation: k 9s; filter: blur(2px); } } ${RM}`],
    ['animation-name + mix-blend-mode dans un @supports', `@keyframes k { to { opacity: 1; } } @supports (scale: 1) { .a { animation-name: k; mix-blend-mode: screen; } } ${RM}`],
    ['animation sans bloc prefers-reduced-motion', '@keyframes k { to { opacity: 1; } } .a { animation: k 9s; }'],
  ])('%s : violation', (_label, css) => expect(auditIdleCss(css).length).toBeGreaterThan(0));
  it('animation: none à côté d’un filter : conforme', () =>
    expect(auditIdleCss('.a { animation: none; filter: blur(1px); }')).toEqual([]));
});
describe('CSS Modules des salles', () => {
  const files = /* *.module.css sous components/salle/ */ [];
  it('au moins un module scanné (la garde n’est pas vide)', () => expect(files.length).toBeGreaterThan(0));
  it.each(files)('%s respecte le budget d’idle', file => expect(auditIdleCss(readFileSync(file, 'utf8'))).toEqual([]));
});
```

- [ ] **Step 2: Run** `npx vitest run lib/__tests__/idle-budget.test.ts` — Expected: FAIL (`auditIdleCss` non défini).
- [ ] **Step 3: Implement** `auditIdleCss` et le scan dans le fichier de test.
- [ ] **Step 4: Run** `npx vitest run lib/__tests__/idle-budget.test.ts` — Expected: PASS (fixtures + `Grain.module.css`).
- [ ] **Step 5: Commit** `test: garde du budget d'idle des salles`

---

### Task 9: Outil de mesure d'idle (`scripts/salles/measure-idle.mjs`)

**Files:**
- Create: `scripts/salles/idle-metrics.mjs`, `scripts/salles/idle-metrics.test.ts`, `scripts/salles/measure-idle.mjs`
- Modify: `scripts/salles/README.md` (section « Mesurer l'idle »)

**Interfaces:**
- Produces (`idle-metrics.mjs`, pur, types en JSDoc ; importable depuis un test TS grâce à `allowJs`) :
  - `meanAbsDiff(a: Uint8Array, b: Uint8Array): number` (moyenne de `|a[i] − b[i]|` sur tous les octets, échelle 0-255 ; lève si les longueurs diffèrent) ;
  - `median(xs: number[]): number` (lève sur tableau vide ; moyenne des deux du milieu si pair) ;
  - `layerBudget(vp: 'mob' | 'desk'): number` (3 et 6) ;
  - `parseArgs(argv: string[]): { base: string; pages: string[]; viewports: ('mob' | 'desk')[]; themes: ('light' | 'dark')[]; auth: string | null }` : options `--base` (défaut `http://localhost:3000`), `--pages` (liste séparée par des virgules, chemins ou URL complètes `http(s):`/`file:` ; défaut `/exposition,/reserve,/pantheon,/profil,/login`), `--vp mob|desk`, `--theme light|dark` (défaut : les deux), `--auth <fichier>` (défaut `e2e/.auth/user.json`), `--no-auth` (→ `null`).
- Produces (`measure-idle.mjs`, port de `PROTO11/tools/idle.mjs` + `fps.mjs`, `import { chromium } from '@playwright/test'`, `sharp` pour décoder les captures) : pour chaque viewport (`mob` 390 × 844, `desk` 1440 × 900) × thème × page : contexte `reducedMotion: 'no-preference'`, `storageState` si `auth` existe (sinon avertissement : les routes protégées redirigent vers `/login`), cookie `atrium-theme=<thème>` sur l'hôte de `base` quand l'URL est `http(s)` ; navigation, attente 1,2 s ; **couches** = nombre d'éléments distincts portant une animation infinie en cours et visible (filtre de `idle.mjs` l. 21-27) ; captures à 0, 5 et 10 s → écarts 0-5 s et 5-10 s par `meanAbsDiff` ; CDP `Emulation.setCPUThrottlingRate` 4 → i/s = médiane de 5 fenêtres de 2 s, et pire image (ms) ; puis **témoin figé** dans la même passe (nouveau contexte `reducedMotion: 'reduce'`, même page, mêmes i/s). Sortie : une ligne TSV par mesure (`page vp thème couches N/budget écart0-5 écart5-10 i/s idle i/s témoin pire image`), suffixée `HORS BUDGET` si `couches > layerBudget(vp)`. `--help` affiche l'usage. Aucun chemin absolu.

- [ ] **Step 1: Write the failing tests** `scripts/salles/idle-metrics.test.ts` : `meanAbsDiff(Uint8Array.of(0, 10, 255), Uint8Array.of(10, 10, 0))` = `265 / 3` ; longueurs différentes → lève ; `median([3, 1, 2])` = 2, `median([1, 2, 3, 10])` = 2,5, `median([])` lève ; `layerBudget('mob')` = 3, `layerBudget('desk')` = 6 ; `parseArgs([])` = défauts ci-dessus ; `parseArgs(['--pages', '/reserve,file:///x/entree.html?theme=dark', '--vp', 'mob', '--theme', 'dark', '--no-auth'])` → `pages` à deux entrées intactes, `viewports ['mob']`, `themes ['dark']`, `auth null` ; `--vp tablette` lève.
- [ ] **Step 2: Run** `npx vitest run scripts/salles/idle-metrics.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `idle-metrics.mjs`, puis `measure-idle.mjs`.
- [ ] **Step 4: Run** `npx vitest run scripts/salles/idle-metrics.test.ts` et `node scripts/salles/measure-idle.mjs --help` — Expected: PASS, usage affiché.
- [ ] **Step 5: Sanity run against the prototype** (pas d'appli ni de session) : `node scripts/salles/measure-idle.mjs --no-auth --vp mob --theme dark --pages "file:///C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/concours-salles-2/d/boucle-11/entree.html?theme=dark&state=login"` (le chemin absolu est dans la **commande**, jamais dans le script), puis la même page avec l'outil d'origine : `node "PROTO11/tools/idle.mjs" entree:login mob dark`. Expected : même nombre de couches ; écarts du même ordre (± 30 %). Si Chromium manque : `npx playwright install chromium`. Coller les deux lignes dans le rapport de tâche.
- [ ] **Step 6: Document** dans le README : usage, prérequis (`npm run build && npm run start` ou `npm run dev:pwa`, session `e2e/.auth/user.json` produite par le projet Playwright `setup`), budgets (§3 de la spec : ≤ 3 couches téléphone, ≤ 6 bureau ; Entrée téléphone nuit et Exposition bureau jour à 60 i/s sous CPU 4×), lecture du témoin figé.
- [ ] **Step 7: Commit** `feat: outil de mesure d'idle des salles`

---

### Task 10: `CLAUDE.md` et vérification d'ensemble

**Files:**
- Modify: `CLAUDE.md` (racine) : nouvelle entrée courte « **Matières des salles (Cabinet des feuilles, PR 0a)** » dans « Pièges et décisions non-évidentes », après « Décor de l'atrium (issue #186) »

**Interfaces:**
- Consumes: tout ce qui précède.

- [ ] **Step 1: Write the entry** (8 à 12 lignes, prose du fichier) qui dit : 42 jetons `--color-mat-*` (`@theme static`, table de référence dans ce plan), surchargés dans **les deux** blocs nuit sauf `plate-ink`, `plate-muted`, `plate-rule`, `rake`, `cover-ink`, `stamp-ht`, utilitaires Tailwind `bg-mat-*` ; 11 variables `--mat-*` (bloc `:root` jour + deux blocs nuit), `--mat-ink` jour seulement, `--mat-sky: none` la nuit et ses `--sky-pos|size|size3` à poser sur `:root` (substitution à la déclaration) ; `url()` absolues ; assets `public/salles/{tex,lumiere}` **hors précache**, produits octet pour octet par `scripts/salles/gen-textures.mjs` et `gen-lumieres.mjs` (`sharp` du `package-lock`), jamais édités à la main, seules entrées commitées `scripts/salles/sources/badigeon-source.jpg` et `public/salles/tex/ink.webp` (provenance : `scripts/salles/README.md`) ; `lib/salle-grain.ts` (hash à ne jamais changer) et `<Grain>` (parent positionné + `isolation: isolate`) ; garde `lib/__tests__/idle-budget.test.ts` (scanne `components/salle/**/*.module.css`) ; mesure `scripts/salles/measure-idle.mjs` ; tampons : `stamp` et `stamp-ht` sont testés **composés** à l'opacité réelle du tampon (`STAMP_ALPHA` ≈ 0,7 sous `--mat-ink`) sur leurs fonds (`board`, `folder`, `sheet-*` ; `plate`, `plate-2`), ≥ 4,5:1 jour et nuit (`describeComposedPairs` de `design-contrast.test.ts`) ; changer l'un de ces jetons, l'opacité d'un tampon ou `ink.webp` impose de relancer ce test.
- [ ] **Step 2: Run the whole suite** : `npx vitest run` — Expected: PASS, aucun test existant cassé.
- [ ] **Step 3: Typecheck and lint** : `npx tsc --noEmit` puis `npm run lint` — Expected: 0 erreur.
- [ ] **Step 4: No visible change** : `grep -rn "mat-\|/salles/\|Grain" app components --include=*.tsx --include=*.ts | grep -v "components/salle/"` — Expected : rien (hors `globals.css`, qui n'est pas un `.ts(x)`).
- [ ] **Step 5: Build check** : `npm run build`, puis `grep -c "salles/" public/sw.js` — Expected : build vert, `0`. Si le build échoue faute de variables d'environnement, ne pas copier `.env.local` : le noter dans le rapport (la CI le fera).
- [ ] **Step 6: Commit** `docs: matières des salles dans CLAUDE.md`

---

## Auto-revue

1. **Couverture de la spec (§6, partie 0a)** : jetons et table (Tasks 4-5) ; paires de texte jour et nuit (Task 4) ; assets `tex` et `lumiere` de la liste du contrat (Tasks 2-3, plus `ink.webp`) ; scripts portés sans chemin absolu, graine fixe, README de provenance (Tasks 2-3) ; `fnv1a`/`mulberry32` exportés (Task 1) ; `salle-grain` avec les noms exacts et le test « 200 identifiants, quatre matières, toutes variantes, stabilité » (Task 6) ; `<Grain>` (Task 7) ; garde d'idle aux trois règles du contrat (Task 8) ; `measure-idle.mjs` (écarts 0-5 / 5-10 s, i/s avec témoin figé, couches) (Task 9) ; `CLAUDE.md` (Task 10). Hors 0a et renvoyé à 0b : règle `html[data-idle="paused"]`, figé à 85 % sous mouvement réduit, `Wall`, `Air`.
2. **Pas à pas** : chaque étape de code donne fichier, signature et valeurs ; les seuls corps fournis sont des algorithmes que les tests ne fixent pas seuls (ordre des tirages du grain, parseur de la garde) ; les ports « verbatim » renvoient à des lignes précises du prototype et sont vérifiés par `cmp`.
3. **Cohérence des noms** : `fnv1a`, `mulberry32`, `GrainKind`, `GRAIN_VARIANTS`, `GrainPlacement`, `grainPlacement`, `grainStyle`, `--g-img|x|y|size|rot|op`, `stripComments`/`blockBody`/`normalize`, `auditIdleCss`, `meanAbsDiff`/`median`/`layerBudget`/`parseArgs` : identiques d'une tâche à l'autre et conformes au contrat §6.
4. **Review Focus** : chaque ligne a son test (Tasks 5, 8, 6, 5, 4 pour les tampons composés, et l'étape de relance des Tasks 2-3).
5. **Proportion** : le plan fixe les décisions (noms, valeurs, ordre des tirages, règles du parseur, vérifications octet par octet) ; le code des ports n'est pas recopié, il est désigné par lignes du prototype.
