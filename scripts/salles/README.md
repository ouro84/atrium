# scripts/salles

Matières des salles (« Cabinet des feuilles », PR 0a, issues #190-#197). Ces scripts produisent
`public/salles/tex/` et `public/salles/lumiere/`. Ce sont des ports **verbatim** des outils du
prototype retenu du concours des salles (`docs/superpowers/prototypes/concours-salles-2/d/boucle-11/tools/`
et `…/d/boucle-12/tools/`, dossier non suivi par git) : leurs sorties sont identiques octet pour octet
aux fichiers du prototype.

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
`makeNoise` signé, `clamp`, `smooth`, `saveSigned`, `light`, `boxBlur`).

## Textures (`public/salles/tex/`, `gen-textures.mjs`)

| Fichier | Taille | Source du prototype | Graines / paramètres |
|---|---|---|---|
| `paper-1..6.webp` | 256² | `gen-tex.cjs`, `paper()` | table `PAPER` : `[11, 4, 120]`, `[23, 6, 160]`, `[37, 3, 90]`, `[41, 8, 200]`, `[53, 5, 140]`, `[67, 4, 110]` (graine, cellules, fibres) ; WebP q 82 |
| `cloth-1..5.webp` | 256² | `gen-tex.cjs`, `cloth()` | graine `101 + k * 17` ; WebP q 82 |
| `plaster-1..5.webp` | 384² | `gen-tex.cjs`, `plaster()` | graine `701 + k * 29` ; WebP q 72 |
| `badigeon-1..5.webp` | 384² | `badigeon.cjs` | recadrages `CROPS` de 640² dans la photo source, réduits à 384² ; WebP q 80 |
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
diffèrent).

| Fichier | Taille | Source du prototype | Graine / entrées |
|---|---|---|---|
| `halo.webp` | 512 × 512 | `gen-tex.cjs`, `lights()` | tramage `mulberry32(999 + W)` (toutes les `light()`) ; sans perte |
| `motes.webp` | 720 × 480 | `gen-tex.cjs`, `lights()` | `mulberry32(4242)`, 700 particules ; sans perte |
| `wash.webp` | 520 × 680 | `gen-tex.cjs`, `boucle3()` | sans perte |
| `lamp.webp` | 512 × 448 | `gen-tex.cjs`, `boucle5()` | sans perte |
| `scallop.webp` | 600 × 860 | `gen-tex.cjs`, `scallop()` | `{ d: 0.42, alpha: 31, soft: 11, ppu: 300, off: 30, k: 18 }` ; sans perte |
| `crown.webp` | 600 × 361 | `gen-tex.cjs`, mode `crown` | ← `scallop.webp` (42 % du haut, alpha × 1,7) ; sans perte |
| `leaves.webp` | 640 × 460 | `gen-tex.cjs`, `leaves()` puis `teinte-tilleul.cjs` | `mulberry32(5511)` ; encodé sans perte en mémoire, re-teinté (44, 52, 68), WebP q 82 |
| `verriere.webp` | 1050 × 750 | `gen-verriere.cjs` | SVG rendu par `sharp`, LCG `s = 215` ; WebP q 72 |
| `verriere-tilleul.webp`, `-2` | 1050 × 750 | `verriere-tilleul.cjs` (premier bloc) | ← `verriere.webp` + `leaves.webp` ; WebP q 82 |
| `soleil-tilleul.webp`, `-2` | 532 × 420 | `d/boucle-12/tools/soleil-tilleul.cjs` | ← `verriere.webp` + `leaves.webp` ; WebP q 66 |

- **`verriere.webp` est reproductible** (choix 4 du plan PR 0a) : `gen-verriere.cjs` redonne les octets du
  prototype avec le `sharp` du dépôt (le rendu SVG passe par la librsvg embarquée dans `sharp`).
- **Sorties du prototype non portées** : `pool.webp` (lampe de tableau, abandonnée avant la boucle 11),
  `shade.webp` (ombre de nuage de la boucle 3, abandonnée), `ink-src.webp` (source du masque d'encre ; le
  masque `ink.webp` est commité tel quel) et `tilleul-carreau(-2).webp` (second bloc de
  `verriere-tilleul.cjs`, remplacé par le soleil du tilleul de la boucle 12). Aucune n'est dans le
  contrat de la spec (§6).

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
