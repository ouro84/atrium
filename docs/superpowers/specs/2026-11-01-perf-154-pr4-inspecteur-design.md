# Perf #154, PR 4 — ouverture de l'inspecteur (INP)

> Suite de `2026-10-22-perf-visuelle-cartes-issue-154-design.md`. PR 1 à 3 fusionnées (#233, #234, #235).

## Constat

Ouvrir l'inspecteur (clic sur une carte de l'Exposition) coûte une INP de 650 à 800 ms en conditions normales de la mesure
(CPU ×4, Chromium sans GPU) contre 280 à 340 ms avant la refonte. Le « délai de présentation » de ~700 ms est celui de la
première image après le clic : le gestionnaire de clic (rendu React du dialogue, effets de `Dialog`) tient le fil principal,
puis style, mise en page et peinture suivent. Un profil CPU de l'ouverture attribue ~830 ms (sur 5,4 s échantillonnées, sous
profileur) à `focus` : l'appel force le recalcul de style et la mise en page de ce qui vient d'être monté. La trace (sans suivi
d'invalidation) montre surtout du style (~850 ms en 24 recalculs sur 2,5 s, les holos qui écrivent des variables CSS à chaque
image comptent) et de la mise en page (~550 ms en 7 passes).

## Ce qui a été essayé (A/B entrelacé : baseline et variante en alternance sur 6 à 8 paires, `scripts/perf/trace-inspector.mjs`)

La machine dérive (la même baseline mesure de 750 à 2 600 ms d'une série à l'autre) : seules les paires entrelacées sont
fiables, l'écart médian B−A étant l'indicateur.

| Variante (injectée avant le clic) | Écart médian B−A | Verdict |
|---|---|---|
| dos de carte masqué (`display: none`) | −8 ms | bruit |
| `will-change` retiré partout | +8 ms | bruit |
| animations et transitions coupées | +264 ms (paires de −536 à +624) | bruit |
| `focus()` sans défilement (`preventScroll`) | 0 ms | bruit |
| `inert` jamais posé sur les enfants de `body` | **−248 ms (8 paires sur 8 négatives)** | levier réel |
| `inert` sauté pour `script`, `style`, `link`, `noscript` | +40 ms | bruit |
| **`inert` posé après la première image** (`requestAnimationFrame` puis `setTimeout 0`) | **−128 ms (8 paires sur 8 négatives)** | retenu |

Autres essais (séries non entrelacées, bruités, tous dans le bruit) : `filter`/`backdrop-filter`, modes de fusion, masques,
couches d'air, `box-shadow` : aucun effet isolable.

## Décision

1. **`dialog-stack` pose `inert` après la première image** : poser `inert` sur les ~26 enfants de `body` invalide le style de
   toute la salle derrière le dialogue (≈ 535 éléments, l'essentiel du coût du premier recalcul). Le voile du dialogue couvre
   déjà l'écran et le piège de Tab de `Dialog` garde le clavier dedans : décaler `inert` d'une image (≈ 16 ms, ≈ 100 ms sur un
   téléphone lent) ne change rien pour l'utilisateur. **La pose est différée, le retrait reste synchrone** (au retrait de la
   pile, la page redevient interactive tout de suite ; différer le retrait ferait ignorer un tap juste après la fermeture).
2. Annuler la pose en attente si la pile se vide avant son exécution (jamais d'`inert` résiduel) ; un dialogue qui s'empile
   par-dessus un autre profite du même mécanisme.
3. **Ce que le changement fait et ne fait pas** : le recalcul de style n'est pas supprimé, il passe juste après la première
   peinture (longue tâche à l'image 2) ; le gain porte sur l'INP de l'ouverture (la première image du dialogue). La mesure
   A/B entrelacée `main` contre la branche (`trace-inspector.mjs --base … --base-b …`) est publiée par le lead dans la PR.
4. L'outillage d'expérience (`trace-inspector.mjs` : trace, longues tâches, A/B entrelacé) est versionné avec son mode d'emploi.

## Critères

- Écart médian B−A ≤ −100 ms sur ≥ 8 paires entrelacées (build de production, CPU ×4) entre `main` et la branche.
- Aucune régression d'accessibilité : `inert` est bien posé une image après l'ouverture (test avec horloge simulée), retiré
  de façon synchrone, jamais laissé en place après fermeture ; Échap, piège de Tab et retour du focus inchangés.
- Tests de `Dialog`, `dialog-stack`, inspecteur, plein écran, visionneuse, confirmation et e2e inchangés dans leur sens
  (ceux qui lisent `inert` attendent désormais la pose différée).

## Hors périmètre

Rendu React du dialogue lui-même (aucun profil lisible en production : pas de source maps), holo `demo-repeat` (PR 5),
décors versionnés (PR 5).
