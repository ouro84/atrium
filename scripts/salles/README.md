# scripts/salles

Matières des salles (« Cabinet des feuilles », PR 0a, issues #190-#197). Ces scripts produisent
`public/salles/tex/` et `public/salles/lumiere/`. Ce sont des ports **verbatim** des outils du
prototype retenu du concours des salles (`docs/superpowers/prototypes/concours-salles-2/d/boucle-11/tools/`
et `…/d/boucle-12/tools/`, dossier non suivi par git) : **les pixels** sont ceux du prototype. Depuis #154
(PR 1) **l'encodage WebP** ne l'est plus : il est réglé pour le poids (section « Encodage »), donc les octets
des fichiers ne sont plus ceux du prototype.

**Ne jamais éditer les WebP à la main** : modifier le script, relancer, contrôler visuellement, commiter.

## Commandes

```sh
node scripts/salles/gen-textures.mjs [outDir]   # défaut : public/salles/tex
node scripts/salles/gen-lumieres.mjs [outDir]   # défaut : public/salles/lumiere
git status --porcelain public/salles            # doit rester vide après une relance
```

**Reproductibilité** : elle vaut pour la version de `sharp` du `package-lock` (0.35.3 à l'écriture).
Après une montée de `sharp`, relancer les deux scripts, contrôler visuellement les textures et les
lumières, et commiter le diff dans la même PR que la montée.

Fichiers partagés : `lib.mjs` (port de `gen-tex.cjs` l. 6-23, 59-66, 153-160 : `mulberry32`,
`makeNoise` signé, `clamp`, `smooth`, `saveSigned`, `light`, `boxBlur`, plus les réglages d'encodage
`WEBP_*`).

## Textures (`public/salles/tex/`, `gen-textures.mjs`)

| Fichier | Taille | Source du prototype | Graines / paramètres |
|---|---|---|---|
| `paper-1..6.webp` | 256² | `gen-tex.cjs`, `paper()` | table `PAPER` : `[11, 4, 120]`, `[23, 6, 160]`, `[37, 3, 90]`, `[41, 8, 200]`, `[53, 5, 140]`, `[67, 4, 110]` (graine, cellules, fibres) ; `WEBP_GRAIN` |
| `cloth-1..5.webp` | 256² | `gen-tex.cjs`, `cloth()` | graine `101 + k * 17` ; `WEBP_GRAIN` |
| `plaster-1..5.webp` | 384² | `gen-tex.cjs`, `plaster()` | graine `701 + k * 29` ; `WEBP_PLASTER` |
| `badigeon-1..5.webp` | 384² | `badigeon.cjs` | recadrages `CROPS` de 640² dans la photo source, réduits à 384² ; `WEBP_BADIGEON` |
| `ink.webp` | 160² | data-URL de `--mat-ink`, `d/boucle-11/salles.css:64` | **entrée commitée telle quelle**, non régénérée |

- **Badigeon** : la seule entrée non reproductible est la photo source
  `scripts/salles/sources/badigeon-source.jpg` (JPEG 1024², sha256
  `5461f7337d4c9aeb37d61a244e2e83e349dc14e6352ee1514a6f7a6257fa501a`), sortie brute de Cloudflare
  `@cf/black-forest-labs/flux-2-klein-4b` (boucle 5 du concours), prompt « flat photo of a tadelakt lime
  plaster wall, warm ochre, cloud-like variations, trowel marks ». Le script en garde la luminance,
  soustrait l'éclairage (flou de 160 px), rend chaque recadrage tuilable et l'encode en RGBA signé.
  Ne jamais la régénérer (appel payant, sortie non déterministe).
- **Encre** : `ink.webp` (sha256 `998469896e893e8210e53bbf1dbbbda5e7fb5b2eec9a857549e90158bc3486e4`) est le
  masque des tampons, décodé de la data-URL base64 du prototype. Son ré-encodage à 160 px n'est pas
  documenté dans le prototype : il est commité tel quel. Le changer impose de relancer
  `lib/__tests__/design-contrast.test.ts` (tampons composés).

## Lumières (`public/salles/lumiere/`, `gen-lumieres.mjs`)

Toutes en WebP avec alpha, couleur constante, l'intensité est dans l'alpha. Ordre d'écriture imposé :
les compositions relisent sur disque les fichiers déjà écrits (comme le prototype ; sinon les octets
diffèrent). **Passe finale (#154)** : `scallop`, `leaves` et `verriere` sont d'abord écrits à l'ancien
encodage (`scallop` sans perte, `leaves` q 82 / alpha 90, `verriere` q 72 / alpha 80), parce que `crown`,
`verriere-tilleul*` et `soleil-tilleul*` les relisent : leurs entrées, donc les octets de `crown` et de
`soleil-tilleul*`, ne changent pas. Une passe finale, après toutes les compositions, les réécrit au nouvel
encodage depuis leur tampon brut (aucun second encodage avec perte). Ne jamais la déplacer avant une
composition. `wash` et `verriere-tilleul*` ne sont relus par personne : écrits une seule fois.

| Fichier | Taille | Source du prototype | Graine / entrées |
|---|---|---|---|
| `halo.webp` | 512 × 512 | `gen-tex.cjs`, `lights()` | tramage `mulberry32(999 + W)` (toutes les `light()`) ; sans perte |
| `motes.webp` | 720 × 480 | `gen-tex.cjs`, `lights()` | `mulberry32(4242)`, 700 particules ; sans perte |
| `wash.webp` | 520 × 680 | `gen-tex.cjs`, `boucle3()` | `WEBP_WASH` |
| `lamp.webp` | 512 × 448 | `gen-tex.cjs`, `boucle5()` | sans perte |
| `scallop.webp` | 600 × 860 | `gen-tex.cjs`, `scallop()` | `{ d: 0.42, alpha: 31, soft: 11, ppu: 300, off: 30, k: 18 }` ; sans perte puis `WEBP_SCALLOP` (passe finale) |
| `crown.webp` | 600 × 361 | `gen-tex.cjs`, mode `crown` | ← `scallop.webp` (42 % du haut, alpha × 1,7) ; sans perte |
| `leaves.webp` | 640 × 460 | `gen-tex.cjs`, `leaves()` puis `teinte-tilleul.cjs` | `mulberry32(5511)` ; encodé sans perte en mémoire, re-teinté (44, 52, 68), WebP q 82 puis `WEBP_LEAVES` (passe finale) |
| `verriere.webp` | 1050 × 750 | `gen-verriere.cjs` | SVG rendu par `sharp`, LCG `s = 215` ; WebP q 72 puis `WEBP_VERRIERE` (passe finale) |
| `verriere-tilleul.webp`, `-2` | 1050 × 750 | `verriere-tilleul.cjs` (premier bloc) | ← `verriere.webp` + `leaves.webp` ; `WEBP_VERRIERE` |
| `soleil-tilleul.webp`, `-2` | 532 × 420 | `d/boucle-12/tools/soleil-tilleul.cjs` | ← `verriere.webp` + `leaves.webp` ; WebP q 66 (**non recompressé** : déjà léger, 54 Ko) |

- **`verriere.webp` est reproductible** (choix 4 du plan PR 0a) : `gen-verriere.cjs` redonne les octets du
  prototype avec le `sharp` du dépôt (le rendu SVG passe par la librsvg embarquée dans `sharp`).
- **Sorties du prototype non portées** : `pool.webp` (lampe de tableau, abandonnée avant la boucle 11),
  `shade.webp` (ombre de nuage de la boucle 3, abandonnée), `ink-src.webp` (source du masque d'encre ; le
  masque `ink.webp` est commité tel quel) et `tilleul-carreau(-2).webp` (second bloc de
  `verriere-tilleul.cjs`, remplacé par le soleil du tilleul de la boucle 12). Aucune n'est dans le
  contrat de la spec (§6).

## Encodage (#154, PR 1)

Réglages dans `lib.mjs` (`WEBP_*`), tous en `effort: 6` (déterministe). Méthode : pour chaque famille, grille de
`quality` × `alphaQuality` (plus `nearLossless`) encodée **depuis le tampon brut** du générateur, comparée à
l'**ancien fichier** (`git show HEAD:<chemin>`, décodé RGBA, composé sur gris 128) ; critère : écart moyen
absolu ≤ 1,5 et 99,9ᵉ centile ≤ 10 (échelle 0-255), tenu par **chaque** fichier de la famille. On retient le plus
petit encodage qui le respecte, avec une marge quand l'écart est à moins de 0,05 du seuil.

| Famille | Réglage | Poids avant → après | Écart moyen (max) | 99,9ᵉ centile (max) | Niveaux d'alpha |
|---|---|---|---|---|---|
| `paper-*` | `WEBP_GRAIN` : sans perte proche (`nearLossless`, 40) | 88 → 37-38 Ko | 0,96 | 4 | 110-126 (avant 135-153) |
| `cloth-*` | `WEBP_GRAIN` | 88-89 → 38-39 Ko | 0,94 | 4 | 115-123 (avant 142-152) |
| `plaster-*` | `WEBP_PLASTER` : q 30, alpha 65 | 140-153 → 71-82 Ko | 1,39 | 6 | 15 (avant 127-175) |
| `badigeon-*` | `WEBP_BADIGEON` : q 40, alpha 71 | 139-148 → 80-87 Ko | 1,27 | 9 | 24 (avant 128-135) |
| `verriere` | `WEBP_VERRIERE` : q 30, alpha 70 | 301 → 123 Ko | 0,61 | 3 | 16 (avant 96) |
| `verriere-tilleul`, `-2` | `WEBP_VERRIERE` | 300-302 → 115-116 Ko | 0,58 | 3 | 16 (avant 159) |
| `leaves` | `WEBP_LEAVES` : q 40, alpha 80 | 82 → 53 Ko | 0,21 | 1 | 96 (avant 176) |
| `scallop` | `WEBP_SCALLOP` : q 20, alpha 79 | 110 → 56 Ko | 0,22 | 1 | 88 (avant 256) |
| `wash` | `WEBP_WASH` : sans perte proche, 60 | 74 → 58 Ko | 0,01 | 1 | 251 (inchangé) |

- **Cibles de poids** : atteintes pour paper, cloth, verrières, leaves, scallop, wash. **Manquées** : plaster
  (cible 75 Ko, max 82) et badigeon (cible 75 Ko, max 87) : plus bas, le critère de fidélité échoue (badigeon :
  écart moyen > 1,5 dès alpha 70, 99,9ᵉ centile > 10 sous q 30 ; plaster : écart moyen > 1,5 sous q 30 / alpha 60).
  Les plafonds de `lib/__tests__/salle-assets.test.ts` suivent ces poids.
- **Pourquoi l'alpha pèse tant** : à `alphaQuality ≤ 70`, libwebp réduit l'alpha à `2 + alphaQuality / 5` niveaux (16 à 70) ;
  au-delà il garde plus de niveaux mais le coût monte vite (alpha 80 : 96 niveaux). La couleur, elle, vaut peu (≈ 23 Ko par
  texture de 384²). Le grain des textures et celui de la verrière (±3 %) servent de tramage à ces niveaux réduits.
- **Banding (lumières à alpha dégradé)** : `scallop` perd le tramage de `light()` (88 niveaux au lieu de 256) et les
  verrières n'ont plus que 16 niveaux (pas de 10,5 sur 255, erreur max 6-7) : aucune marche visible à contraste réel
  ni ×2 ; de légères marches du feston apparaissent à contraste ×4. `wash` garde 251 niveaux et son tramage (proche
  du sans perte). Si une capture montre des marches : `scallop` à alpha 80 (63 Ko, 96 niveaux) ou en
  `WEBP_WASH` (93 Ko, 256 niveaux) ; verrières à alpha 71 (24 niveaux, 150-156 Ko, au-dessus de la cible de 140 Ko).
- `halo`, `motes`, `lamp`, `crown`, `soleil-tilleul*`, `ink` n'ont **pas** été recompressés (octets identiques).
- **Reproductibilité** : deux relances successives des deux scripts laissent `git status --porcelain public/salles`
  identique (vérifié) ; elle vaut pour le `sharp` du `package-lock`.

## Mesurer l'idle (`measure-idle.mjs`)

Outil **manuel** (pas un test, jamais en CI), port de `d/boucle-11/tools/idle.mjs` et `fps.mjs`. Il sert
aux PR de salle à prouver le budget d'idle de la spec (§3). Fonctions pures dans `idle-metrics.mjs`
(testées par `idle-metrics.test.ts`).

```sh
npm run build && npm run start                 # ou : npm run dev:pwa
npx playwright test --project=setup            # produit la session e2e/.auth/user.json
node scripts/salles/measure-idle.mjs --vp desk --theme light --pages /exposition
node scripts/salles/measure-idle.mjs --help
```

Prérequis : une appli servie sur `--base` (défaut `http://localhost:3000`) et la session
`e2e/.auth/user.json` du projet Playwright `setup` (sinon les routes protégées redirigent vers
`/login`, et l'outil le signale). Le thème passe par le cookie `atrium-theme` posé sur l'hôte de
`--base`. Une URL `file:` (prototype) est acceptée telle quelle, avec `--no-auth`. Si Chromium manque :
`npx playwright install chromium`.

Colonnes (une ligne TSV par page × viewport × thème) :

- **couches N/budget** : éléments distincts portant une animation en cours et visible, infinie **ou**
  de durée active > 10 s (convention du reveal : des itérations finies longues au lieu d'`infinite`).
  Budget : **≤ 3 sur téléphone** (390 × 844), **≤ 6 sur bureau** (1440 × 900) ; au-delà, la ligne finit
  par `HORS BUDGET`.
- **écart0-5**, **écart5-10** : écart moyen entre deux captures (0-255, tous pixels et canaux). Un idle
  mort donne ≈ 0 ; la PR 1 exige ≥ 1,5 au bureau de jour (décision du propriétaire, spec §10.6).
- **i/s idle** : médiane de 5 fenêtres de 2 s sous CPU ralenti 4× (CDP), et **pire image** en ms.
  Entrée au téléphone de nuit et Exposition au bureau de jour doivent rester à **60 i/s**.
- **i/s témoin** : même page, même passe, en `prefers-reduced-motion: reduce` (idle figé). Si le
  témoin tombe lui aussi sous 60, c'est la machine qui est chargée, pas l'idle : relancer à froid.

Contrôle de l'outil contre l'original (2026-10-21, Entrée du prototype, téléphone, nuit) :
`measure-idle.mjs` → couches 3, écarts 3,94 / 3,79, 60 i/s (témoin 60) ; `idle.mjs` → couches 3,
écart min 3,84 moy 4,30, 60 i/s. (`idle.mjs` ne compte que les animations infinies ; le prototype
n'ayant pas de boucle finie longue sur cette page, le décompte est le même.)
