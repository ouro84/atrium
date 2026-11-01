# Performance visuelle des cartes (#154) — état des lieux et découpage

> Étape 0 de l'issue #154 (suivi #199, ordre 10/11), 2026-10-22. Mesures : `scripts/perf/` (voir son README).
> Référence « avant refonte » = commit `6331d7a` (juste avant #185) ; « actuel » = `main` à `e41deb6`.

## Protocole

Build de prod (`npm run build && npm run start`), Chromium Playwright, CPU ralenti ×4, réseau « Fast 4G » de DevTools
(9 Mbit/s, 165 ms) ou sans limite, médiane de 3 passes, compte e2e seedé (`seed-audit-cards.mjs` : 5 cartes en
Exposition, 4 en Réserve ; `seed-perf-art.mjs` : illustration 1024×720 et détourage WebP avec alpha synthétiques).
Mobile 390×844 DPR 2, bureau 1440×900. INP = pire interaction d'une ouverture/fermeture de l'inspecteur (Exposition seule :
sur la Réserve un clic exposerait la carte).

Limites : art synthétique (les illustrations réelles pèsent 40 Ko à 1 Mo, 4 sur 8 au-dessus de 500 Ko : la prod est plus
lourde), pas de GPU réel (les 60 i/s ne sont pas significatifs), Réserve à 4 cartes.

## Résultats, Exposition mobile

| | Avant refonte | Actuel |
|---|---|---|
| Poids transféré | 600 Ko | 3 111 Ko (images 252 Ko → 2 664 Ko) |
| Requêtes | 28 | 70 |
| LCP (Fast 4G / sans réseau) | 1 420 / 1 400 ms | 2 372 / 952 ms |
| INP (inspecteur) | 280–340 ms | 620–690 ms (présentation ~700 ms, JS ~2 ms) |
| Fil principal à l'idle | 610 ms/s | 256 ms/s |
| Recalcul de style à l'idle | 120 ms/s | 68 ms/s |
| `backdrop-filter` | 6 | 0 |
| CLS | 0 | 0 |

Réserve mobile : 539 Ko → 2 096 Ko ; idle 587 → 135 ms/s. Bureau : mêmes sens.

## Causes du poids (Exposition mobile, 2 664 Ko d'images)

- `public/salles/lumiere/verriere*.webp` ×3 : 904 Ko (1050×750, WebP avec alpha, 308 Ko chacune). Les trois sont utilisées
  (`.pane` et les deux variantes de `.crownSun` sur des passe-partout différents) : il n'y a rien à ne pas charger.
- `public/textures/` : `stone.png` 202 Ko, `hatch.png` 167 Ko, `brushed.png` 75 Ko (PNG gris, utilisés en luminance par les cartes).
- `public/salles/tex/` : cinq `paper-*` (88 Ko pour 256²), plâtre, badigeon, tissu : ≈ 780 Ko. Le coût vient de l'alpha
  (`alphaQuality: 90`) et du bruit de chroma des deux couleurs alternées par `saveSigned`.
- Décors de carte ~210 Ko, illustrations et détourages ~170 Ko (art synthétique).
- `Cache-Control: public, max-age=0` sur `/salles`, `/decors`, `/textures` : chaque visite revalide chaque fichier.

Autres constats : polling des illustrations en attente = 16 requêtes `/rest/v1/cards` par carte et par visite
(25 s ÷ 1,8 s ; 32 mesurées pour 2 cartes) ; illustrations 1024×720 servies en `<img>` brut dans ~151×107 px (×11 de
pixels), sans `loading` ni `sizes` ; aucune animation infinie de carte en grille (les 3 visibles sont `Air` et `Lamp`) ;
effets en grille : 11 `filter`, 16 fusions, 7 masques, 0 `will-change`.

## Découpage

1. **PR 1 — mesure et assets** (ce plan) : `scripts/perf/` versionné ; en-têtes de cache sur `/salles`, `/decors`,
   `/textures`, `/reveal` ; textures de carte PNG → WebP ; recompression des textures et lumières des salles. Cible :
   Exposition mobile ≤ 2,0 Mo (3,1 Mo aujourd'hui) sans différence visible.
2. **PR 2 — illustrations** : `next/image` (ou équivalent) avec `sizes` et lazy, priorité aux premières cartes.
3. **PR 3 — polling** : borné, espacé, en pause hors onglet visible, regroupé en une requête par page.
4. **PR 4 — INP de l'inspecteur** : trace du délai de présentation, calques différés à l'ouverture, démo holo. Cible : INP ≤ référence.
5. **PR 5 — effets en grille et `prefers-reduced-motion`** : mesure GPU si possible, test e2e, mesures finales, CLAUDE.md.

## Décisions de la PR 1

- Cache : `public, max-age=86400, stale-while-revalidate=604800`, pas `immutable` : les fichiers gardent leur nom quand
  un script les régénère ; au pire une visite sert l'ancienne version un jour.
- Aucune dimension de fichier ne change (les tests de dimensions restent) ; seuls le format (textures de carte) et
  les paramètres d'encodage (salles) changent. Aucune règle CSS ne change hormis les noms de fichier des textures de carte.
- Fidélité : un fichier recompressé est accepté si, composé sur gris moyen, l'écart moyen absolu avec le fichier
  d'avant est ≤ 1,5 (échelle 0-255) et le 99,9ᵉ centile ≤ 10. Le contrôle visuel des pages est fait par le lead sur captures.

## Résultats finaux (PR 5, 2026-11-01)

Mesure du même jour, sur le même compte seedé **avec de vraies illustrations** (`seed-perf-art.mjs --real`), même machine,
deux serveurs de prod lancés l'un après l'autre : `main` à `f9d1961` (PR 1 à 4) contre la référence `6331d7a`
(avant #185). Commande : `measure-vitals.mjs --net fast4g,none --runs 3`. Les INP absolus dérivent d'une session à
l'autre (la référence mesurait 280–340 ms d'INP et 1 420 ms de LCP le 2026-10-22, 970–1 080 ms et 3 100 ms ce jour-là : machine plus chargée) : seule la comparaison **dans la même
session** vaut.

Exposition mobile, Fast 4G :

| | Référence `6331d7a` | `main` (PR 1-4) |
|---|---|---|
| Poids transféré | 640 Ko | 1 750 Ko (images 1 305 Ko) |
| Requêtes | 27 | 64 |
| LCP | 3 100 ms | 1 836 ms |
| INP (inspecteur) | 968 ms | 616 ms |
| Fil principal à l'idle | 580 ms/s | 154 ms/s |
| `backdrop-filter` | 6 | 0 |
| `filter` / fusions / masques | 2 / 6 / 1 | 9 / 16 / 7 |
| CLS | 0 | 0 |

Réserve mobile, Fast 4G : poids 633 → 1 405 Ko, LCP 2 060 → 2 108 ms, idle 448 → 43 ms/s. Bureau : poids même sens, LCP de l'Exposition 2 356 → 2 508 ms (+6 %), INP 736 → 720 ms.

Lecture : **le poids reste au-dessus de la référence** (+1,1 Mo à l'Exposition, +0,8 Mo à la Réserve ; ce sont les
matières, lumières et décors de la refonte, déjà recompressés par la PR 1), mais l'INP, le coût d'idle et le LCP mobile de l'Exposition sont **meilleurs** que la référence, et le LCP de la Réserve
et du bureau **équivalent (+2 à +6 %)**, et il n'y a plus aucun `backdrop-filter`. Les `filter`, fusions et masques sont plus
nombreux qu'avant (matières de carte) : leur coût n'apparaît ni à l'idle ni à l'INP (ablations de la PR 4, toutes dans le bruit).

`prefers-reduced-motion: reduce` : zéro animation en cours sur l'Exposition, la Réserve, le Panthéon et `/login`, jour et
nuit, gardé (compte vide : air des salles et Entrée, pas les cartes) par `e2e/reduced-motion.spec.ts` (avec un témoin qui prouve que la sonde voit les animations quand le mouvement
n'est pas réduit).

Hors de cette PR, repoussés : versionnement `?v=` et redimensionnement des décors (≈ 150–210 Ko par page), décision sur
`holo="demo-repeat"` de l'inspecteur (choix de #153), ménage des worktrees.
