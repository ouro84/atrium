# scripts/perf — mesure de la performance des grilles de cartes (#154)

Outillage **manuel** (jamais en CI) qui mesure `/exposition` et `/reserve` : LCP, CLS, INP, poids et nombre de
requêtes, images servies trop grandes, coût d'idle (fil principal, images/s, animations infinies visibles) et
effets coûteux (`backdrop-filter`, `will-change`, fusions, filtres, masques). Le même script sert à l'état actuel
et à une référence (un autre build servi sur un autre port, via `--base`) : il n'utilise que des sélecteurs génériques.

Protocole et résultats : `docs/superpowers/specs/2026-10-22-perf-visuelle-cartes-issue-154-design.md`.

| Script | Rôle |
|--------|------|
| `measure-vitals.mjs` | Mesure complète (médiane de N passes), sortie console et JSON |
| `list-requests.mjs` | Requêtes d'une page chargée, par type, plus lourdes en tête ; compte le polling des illustrations |
| `seed-perf-art.mjs` | Complète le seed d'audit : illustration 1024×720 et détourage WebP avec alpha (`--real` : vraies illustrations, voir ci-dessous) |
| `summarize.mjs` | Tableau lisible (TSV) des JSON produits par `measure-vitals.mjs` |
| `trace-inspector.mjs` | Profil de l'ouverture de l'inspecteur (trace Chromium) et A/B entrelacé de l'INP |

## Prérequis

- Un **build de prod** servi sur `http://localhost:3000` : `npm run build && npm run start` (pas `npm run dev` :
  Turbopack, pas de minification, mesures sans valeur).
- `.env.local` renseigné (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, comptes `E2E_USER_*`).
- Une session e2e dans `e2e/.auth/user.json` (gitignoré), produite par le projet Playwright `setup` :

  ```bash
  node --env-file=.env.local node_modules/@playwright/test/cli.js test --project=setup
  ```

  Les deux scripts s'arrêtent avec « session e2e absente (…) » (code 1) si le fichier n'existe pas. Si la session
  a expiré, la page est redirigée vers `/login` : `list-requests.mjs` affiche « <page> : redirigé vers … (session
  expirée ?) » et sort en code 1 ; `measure-vitals.mjs` affiche « passe ignorée : redirigé vers … (session
  expirée ?) » sur stderr à chaque passe (rejouée dans la limite de 3 essais de plus) et n'imprime aucune ligne
  si toutes échouent. Dans les deux cas : relancer la commande ci-dessus.
- Sous **Git Bash** (Windows), préfixer les commandes contenant un chemin commençant par `/` (`--pages /exposition`)
  par `MSYS_NO_PATHCONV=1`, sinon MSYS le convertit en chemin Windows.

## Avertissement : le compte e2e est vidé

Les e2e vident le compte e2e avant et après leur run, et le seed ci-dessous y insère de vraies lignes (base partagée
avec les previews). **Ne jamais lancer deux seeds, ni un seed pendant la CI e2e ou un autre run Playwright, en
parallèle.** Ne seeder que pour la durée d'une session de mesure, puis nettoyer.

## Protocole complet

```bash
# 1. Seed d'audit : 12 cartes réalistes (5 en Exposition, 4 en Réserve…), écrit scripts/dev-mock/seeded-ids.json
node --env-file=.env.local scripts/dev-mock/seed-audit-cards.mjs

# 2. Art de mesure : illustration 1024×720 + détourage WebP pour chaque carte seedée
node --env-file=.env.local scripts/perf/seed-perf-art.mjs

# 3. Mesure (serveur de prod lancé), puis lecture
mkdir -p "$TEMP/perf"
MSYS_NO_PATHCONV=1 node scripts/perf/measure-vitals.mjs --base http://localhost:3000 --label actuel \
  --net fast4g,none --runs 3 --json "$TEMP/perf/perf-actuel.json"
node scripts/perf/summarize.mjs "$TEMP/perf/perf-actuel.json"

# 4. Nettoyage (cartes, photos, card-art/{id}/*, seeded-ids.json)
node --env-file=.env.local scripts/dev-mock/cleanup-audit-cards.mjs
```

### `seed-perf-art.mjs --real` : vraies illustrations

```bash
node --env-file=.env.local scripts/perf/seed-perf-art.mjs --real [--pending N]
```

L'art synthétique du mode par défaut est déjà minuscule (20 à 60 Ko) : il ne montre donc **pas** le gain d'un
redimensionnement par l'optimiseur d'images. `--real` copie à la place de **vraies** illustrations (et leur
détourage) prises dans le stockage public `card-art` des **autres** cartes de la base (jusqu'à 60 candidates,
hors cartes du seed, filtrées sur l'URL `/storage/v1/object/public/card-art/`), triées par poids de
l'illustration de base, puis réparties **du plus léger au plus lourd** sur les cartes seedées (la plus légère sur
la première carte, la plus lourde sur la dernière). Une carte réelle **sans détourage** (lot BiRefNet pas encore
passé) le reste : la carte seedée n'a que l'illustration brute, c'est le cas de l'illustration brute lourde.
Le script s'arrête s'il trouve moins de 3 illustrations réelles. Le type MIME et l'extension d'origine sont
conservés (`base.<ext>`, `base-cutout.<ext>`), et chaque ligne de sortie indique les poids copiés (`[réel]`).

**Lecture seule** de la base pour les cartes des autres comptes (aucune écriture ni suppression) ; **écritures**
uniquement dans les cartes seedées du compte e2e (`card-art/{id}/*` et `image_url_base` / `cutout_url_base`),
nettoyées par `cleanup-audit-cards.mjs` comme le reste. Il télécharge les fichiers sur le réseau (HEAD pour le poids,
puis GET) : à lancer avec la même prudence que le seed (jamais en parallèle d'un run e2e).

Pour comparer deux états : servir l'autre build sur un autre port (`--base http://localhost:3001 --label avant`),
écrire un JSON par état (toujours dans `"$TEMP/perf/"`, jamais à la racine du dépôt : `.gitignore` ne protège que
`perf-*.json`), puis `summarize.mjs a.json b.json`. Le seed s'applique à la base, partagée : il suffit
de le faire une fois pour les deux builds.

## `measure-vitals.mjs`

| Option | Défaut | Effet |
|--------|--------|-------|
| `--base` | `http://localhost:3000` | Origine de l'appli mesurée |
| `--label` | `mesure` | Étiquette recopiée dans chaque ligne de sortie |
| `--pages` | `/exposition,/reserve` | Chemins mesurés, séparés par des virgules |
| `--vp` | `mob,desk` | `mob` (390×844, DPR 2, tactile) et/ou `desk` (1440×900, DPR 1) |
| `--net` | `fast4g` | `fast4g` (9 Mbit/s, 165 ms), `slow4g` (1,6 Mbit/s, 150 ms), `none` (aucune limite) ; liste possible |
| `--runs` | `3` | Passes par combinaison ; la médiane est retenue (une passe en échec est rejouée, 3 essais de plus au plus) |
| `--auth` | `e2e/.auth/user.json` | Session Playwright (`storageState`) |
| `--theme` | `light` | `light` ou `dark` : cookie `atrium-theme` posé avant le chargement |
| `--json` | (aucun) | Écrit toutes les lignes, images détaillées comprises, dans ce fichier (le dossier doit exister) |
| `--no-inp` | (INP mesuré) | Saute la mesure d'INP |

Profil émulé dans chaque passe : CPU ralenti ×4, réseau selon `--net`, mobile 390×844 DPR 2 ou bureau 1440×900.
Une passe = chargement (`load`), 4 s d'attente (LCP, CLS, poids), échantillon DOM/images/animations, 8 s d'idle
(fil principal moyenné sur les 8 s, images/s mesurées par rAF sur les 4 premières), puis INP.

Chaque combinaison page × viewport × réseau imprime une ligne JSON (médiane des passes) qui commence par `label`,
`path`, `vp`, `net` et `runs` (nombre de passes demandées), puis donne : `lcp`, `lcpEl`, `fcp`, `cls`, `inp` et `inpParts` (délai, traitement, présentation),
`kbTotal|kbImg|kbJs|kbCss|kbFont`, `nReq` (hors `/rest/v1/` et `/auth/v1/`), `idleTaskMsPerS|idleScriptMsPerS|
idleStyleMsPerS|idleLayoutMsPerS`, `idleFps`, `heapMB`, `nodes`, `cards`, `backdropFilter`, `filter`, `willChange`,
`blend`, `maskImage`, `animRunning|animInfinite|animInfOnScreen|animNames`, `imgCount`, `pollRequests`, et dans le
JSON `imgs` (par image visible : `src`, `nw×nh` naturels, `cw×ch` affichés, `lazy`, `ratio` = pixels naturels sur
pixels physiques affichés ; au-dessus de 1, l'image est servie plus grande que nécessaire). Le temps de `load`
(`loadMs`) est mesuré à chaque passe mais ni imprimé ni écrit dans le JSON.

L'INP n'est mesuré que sur `/exposition` : il ouvre puis ferme l'inspecteur de deux cartes. Sur `/reserve`, un
clic exposerait la carte.

## `trace-inspector.mjs`

Profile le clic sur la première carte de l'Exposition (ouverture de l'inspecteur) : mobile 390×844 DPR 2, CPU ×4,
2,5 s observées après le clic. Sert à comprendre ce qui compose le délai de présentation de l'INP (le JS ne pèse
que quelques millisecondes). Mêmes prérequis que les autres scripts (build de prod servi, compte e2e seedé, session
`e2e/.auth/user.json`) ; le seed d'audit doit contenir au moins une carte en Exposition.

```bash
node scripts/perf/trace-inspector.mjs --runs 3
node scripts/perf/trace-inspector.mjs --trace --top 30
node scripts/perf/trace-inspector.mjs --ab "main [data-air]{display:none}" --pairs 6
```

| Option | Défaut | Effet |
|--------|--------|-------|
| `--base` | `http://localhost:3000` | Origine de l'appli mesurée |
| `--vp` | `mob` | `mob` (390×844, DPR 2, tactile) ou `desk` (1440×900) |
| `--runs N` | `1` | Répète la mesure, imprime l'INP (événement d'entrée le plus long) de chaque passe et la médiane |
| `--trace` | (aucune trace) | Trace Chromium de la **dernière** passe : somme des durées par fil et événement (`--top N` lignes, 25 par défaut), recalculs de style et mises en page > 15 ms, longues tâches du fil principal (> 40 ms) réparties entre script, style, mise en page et peinture |
| `--invalidations` | (désactivé) | Avec `--trace` : ajoute le suivi des invalidations de style (causes les plus fréquentes). **Très coûteux : il fausse l'INP**, ne jamais lire l'INP d'une passe qui l'utilise |
| `--css "<règles>"` | (aucune) | Injecte une feuille de style juste avant le clic : expérience « et si cet effet n'existait pas ? » |
| `--init "<js>"` | (aucun) | Script exécuté avant la page (expérience sur le navigateur ou le code) |
| `--ab "<css>"` et/ou `--ab-init "<js>"` | (aucun) | **Mode A/B entrelacé** : une passe de chauffe, puis `--pairs N` (6 par défaut) paires baseline (A) puis variante (B) alternées. Imprime les INP de A et de B, et l'écart B−A de chaque paire avec sa médiane |
| `--base-b <url>` | (= `--base`) | Mode A/B entre **deux serveurs** : A = `--base`, B = `--base-b` (chacun avec son propre build de production), mêmes paires entrelacées ; `--ab` / `--ab-init` peuvent s'y ajouter |
| `--auth` | `e2e/.auth/user.json` | Session Playwright |

Comparer `main` à une branche : servir `main` sur `:3000` (`npm run start`) et la branche sur `:3001`
(`npm run build && npm run start -- -p 3001` depuis son worktree), puis

```bash
node scripts/perf/trace-inspector.mjs --base http://localhost:3000 --base-b http://localhost:3001 --pairs 10
```

Une paire dont A ou B n'a capté aucun événement est écartée (`paires écartées : n`) ; médianes et écarts ne portent que
sur les paires complètes. **Ne déclarer un gain que sur des paires entrelacées** (écart B−A par paire, médiane).

**Pourquoi seules les paires entrelacées sont fiables** : l'INP dérive d'un lot de passes à l'autre sur cette machine
(thermique, charge, caches), de plusieurs dizaines de millisecondes ; comparer deux séries lancées l'une après l'autre
attribue cette dérive à la variante. L'alternance A/B l'annule, et seul l'écart par paire (médiane) compte. Les passes
de `--css` / `--init` seules servent à explorer, pas à conclure.

## `list-requests.mjs`

```bash
MSYS_NO_PATHCONV=1 node scripts/perf/list-requests.mjs --base http://localhost:3000 --pages /exposition,/reserve --vp mob --min 10
```

| Option | Défaut | Effet |
|--------|--------|-------|
| `--base` | `http://localhost:3000` | Origine |
| `--pages` | `/exposition,/reserve` | Chemins |
| `--vp` | `mob` | `mob` (390×844 DPR 2) ou `desk` (1440×900) |
| `--min` | `10` | Seuil d'affichage en Ko (les requêtes plus légères sont comptées, pas listées) |
| `--wait` | `6000` | Attente en ms après `load` |
| `--poll-secs` | `0` | Reste N secondes de plus et compte les requêtes vers `/rest/v1/cards` (polling des illustrations) |
| `--auth` | `e2e/.auth/user.json` | Session Playwright |

Sans limitation CPU ni réseau : sert à repérer les requêtes lourdes, pas à mesurer des temps. Pour mesurer le
polling, seeder avec `seed-perf-art.mjs --pending N` (retire l'illustration de N cartes de l'Exposition).

## `seed-perf-art.mjs`

`node --env-file=.env.local scripts/perf/seed-perf-art.mjs [--pending N]`. Lit `scripts/dev-mock/seeded-ids.json`
(le seed d'audit doit avoir été lancé), remplace l'illustration de base de chaque carte par une version 1024×720
(taille réelle de la cascade d'images) et ajoute `base-cutout.webp` (alpha, masque elliptique) pour que la grille
passe par le chemin décor + créature. `--pending N` retire l'illustration de N cartes `HAND`.

## `summarize.mjs`

`node scripts/perf/summarize.mjs a.json [b.json…]` imprime une table TSV par fichier. Colonnes : `label`, `page`,
`vp`, `net`, `LCP` et `FCP` (ms), `CLS`, `INP` (ms), `Ko` (total), `img` et `js` (Ko), `req` (nombre), `idle ms/s`
(temps de tâche du fil principal par seconde d'idle), `style` (recalcul de style, ms/s), `i/s` (images par seconde au
repos), `cartes`, `imgs` (images visibles), `filter`, `blend`, `mask`, `backdrop`, `will-chg` (éléments concernés),
`inf visibles` (animations infinies à l'écran) et `poll` (requêtes `/rest/v1/cards`). Un tiret signifie « non mesuré ».

## Limites

- **Art synthétique** : fixtures agrandies et masque elliptique. Poids du même ordre que la prod, pas identiques ;
  les illustrations réelles pèsent de 40 Ko à 1 Mo, la prod est plus lourde.
- **Pas de GPU réel** : Chromium Playwright tourne en rendu logiciel. Les 60 images/s au repos ne sont pas significatifs ;
  juger la matière ou la fluidité d'une animation sur un GPU réel (voir `CLAUDE.md`, reveal de l'Atelier).
- **INP sur l'Exposition seule** (voir ci-dessus).
- Réserve à 4 cartes dans le seed d'audit : la grille réelle est plus longue.
- Médiane de 3 passes : l'écart d'une passe à l'autre reste de quelques pourcents, ne pas conclure sous ce seuil.
