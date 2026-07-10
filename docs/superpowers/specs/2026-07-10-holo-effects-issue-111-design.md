# Effets holo (UR) / holo suprême (LR) renforcés (issue #111)

> Date : 2026-07-10
> Issue GitHub : [#111](https://github.com/ouro84/atrium/issues/111) — « effets holo (UR)/holo suprême (LR) plus poussés (inspi Pokémon TCG Pocket, parallaxe) »

## Contexte / problème

`getShineTier(rarity)` (`lib/card-evolution.ts`) retourne `none | holo | holo-supreme`, indépendamment du stade — habillage visible dès la création (issue #53). `CardBase.tsx` pose `data-shine={shineTier}` et les classes `.cardHolo`/`.cardHoloSupreme` (`CardBase.module.css`).

État actuel des effets :
- `.cardHolo` (UR) : bordure dorée + `box-shadow` doux, renforcé au hover/focus. Statique, pas d'animation continue.
- `.cardHoloSupreme` (LR) : aura à deux couches (or + violet/primary), **tilt/parallaxe pointeur déjà implémenté** (`onPointerMove`/`onPointerLeave` dans `CardBase.tsx`, variables CSS `--tilt-x`/`--tilt-y`, `±7deg` max, désactivé sous `prefers-reduced-motion`).
- `.holoShimmer` : overlay de gradient linéaire animé (`background-position` en boucle 4s), **partagé** par holo et holo-supreme — c'est le seul effet continu commun aux deux tiers actuellement.
- Aucune lib d'animation dans le projet (`package.json`) — tout est CSS pur (`@keyframes`, `transition`, variables CSS pilotées en JS).

Constat produit (interview 2026-07-09) : ces habillages sont jugés trop pauvres visuellement par rapport à l'inspiration Pokémon TCG Pocket.

## Comportement cible

### Nouveaux effets par tier

- **UR (holo)** : le tilt pointeur reste exclusif à LR (pas d'extension à UR). Nouvel effet composite : gradient conique tournant (`conic-gradient`, rotation lente en boucle) + particules scintillantes en CSS pur (technique multi-`box-shadow` ponctuels animés en opacity/scale, façon "CSS stars"). Teinte **or uniquement**. Intensité/densité de particules modérée.
- **LR (holo suprême)** : même famille d'effet (gradient conique + particules), mais teinte **violette/prismatique** (multi-couleur, pas seulement or), densité de particules et vitesse de rotation supérieures à UR, **plus** le tilt pointeur existant conservé tel quel. La distinction UR/LR se joue donc à la fois sur la palette/forme (or uni vs prismatique) et sur l'intensité (densité/vitesse), pas uniquement sur un curseur d'intensité identique.
- Le shimmer linéaire existant (`.holoShimmer`) est soit remplacé par le nouveau gradient conique, soit conservé en complément superposé — à trancher en implémentation selon rendu visuel réel (pas de contrainte forte ici, l'important est le résultat perçu).

### Gating par contexte (perf)

Un rendu riche (gradient conique + particules animées) sur **chaque** carte UR/LR d'une grille (Exposition/Réserve/Panthéon, potentiellement des dizaines de cartes) coûterait cher en repaint GPU continu. Décision : le rendu complet (gradient tournant + particules + tilt pour LR) n'est actif **que dans `CardInspector`** (une seule carte affichée en grand à la fois). Dans les grilles, les cartes UR/LR gardent l'aura actuelle allégée (`.cardHolo`/`.cardHoloSupreme` tels qu'ils existent aujourd'hui, sans le nouveau gradient/particules) — pas de régression visuelle par rapport à l'existant, juste pas d'enrichissement en grille.

Ceci implique que `CardBase` doit connaître son contexte d'affichage (grille vs inspector) pour appliquer ou non les classes enrichies — probablement une nouvelle prop (ex. `richEffects?: boolean` ou `context: 'grid' | 'inspector'`), `false`/`'grid'` par défaut, `true`/`'inspector'` passé explicitement par `CardInspector.tsx`.

### Accessibilité

`prefers-reduced-motion: reduce` : le gradient conique et les particules deviennent statiques (dernière frame figée ou simple teinte), le tilt reste neutralisé comme aujourd'hui, l'aura (box-shadow) reste (déjà le principe établi : "aura stays, motion is removed").

## Composants touchés

| Fichier | Changement |
|---|---|
| `components/card/CardBase.tsx` | Nouvelle prop pour indiquer le contexte d'affichage (grille vs inspector), propagée en classe conditionnelle. Aucun changement à `getShineTier`/`data-shine`. |
| `components/card/CardBase.module.css` | Nouvelles classes pour le rendu enrichi (gradient conique + particules), variantes teinte or (UR) vs prismatique (LR), activées uniquement en contexte inspector. Fallback `prefers-reduced-motion` étendu aux nouvelles animations. |
| `components/card/CardInspector.tsx` | Passe le contexte "inspector" (prop `richEffects`/`context`) à la `CardBase` qu'il rend, pour les deux faces si applicable. |
| `components/card/ExpositionClient.tsx`, `ReserveClient` (si existant), `PantheonClient.tsx` | Aucun changement — contexte "grille" par défaut, donc rendu allégé inchangé. |
| `lib/card-evolution.ts` | Aucun changement — `getShineTier` reste la seule source de vérité pour le tier, ce travail ne touche que le rendu CSS. |

## Tests

- `CardBase.test.tsx` : classes enrichies présentes uniquement quand le contexte inspector est passé ; absentes en contexte grille (défaut) ; distinction de classe/teinte entre holo et holo-supreme ; tilt toujours exclusif à holo-supreme ; `prefers-reduced-motion` neutralise gradient/particules/tilt mais conserve l'aura (test existant à étendre, pas à dupliquer).
- Visuel/manuel : validation subjective utilisateur (le critère de fait de l'issue est explicitement "validation visuelle/subjective", pas un test automatisé de rendu pixel).

## Hors périmètre

- Pas de changement à la logique de calcul de rareté ni à `getShineTier`.
- Pas d'extension du tilt pointeur à UR.
- Pas de nouvelle dépendance (pas de canvas, pas de WebGL, pas de lib d'animation) — tout reste CSS pur.
- Le habillage global de l'écran Panthéon (fond, header hero) est traité par l'issue #113, pas ici — ce travail ne touche que le rendu individuel d'une carte.
