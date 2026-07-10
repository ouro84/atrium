# Reveal gacha & holo/holo-suprême — itération 2 (issues #110/#111)

> Date : 2026-07-10
> Suite de : [#110](https://github.com/ouro84/atrium/issues/110) (PR #121, #123) et [#111](https://github.com/ouro84/atrium/issues/111) (PR #122), tous deux mergés. Ce document couvre une itération produit demandant d'aller plus loin sur les deux sujets — pas de nouvelle issue GitHub ouverte à ce stade.

## Contexte

L'état actuel (post-merge) :

- **Reveal** (`components/atelier/RevealOverlay.tsx`) : séquence fixe de 4-5 messages (2.2s chacun, sans répétition) pendant que `/api/generate` tourne en parallèle, puis poll de l'illustration (`useCardImagePoll`, 1.8s/25s timeout), puis halo+shake par rareté (900ms) avant reveal statique. Bouton "Passer" visible seulement pendant le poll, ne saute que l'attente d'image.
- **Holo/holo-suprême** (`components/card/CardBase.tsx`/`.module.css`) : `.cardHolo`/`.cardHoloSupreme` (bordure + aura, partout) ; `.holoShimmer` (balayage linéaire animé, **scopé à `.artZone`**, partout) ; `.richHolo`/`.richHoloSupreme` (gradient conique tournant + particules scintillantes sur toute la carte, **Inspector uniquement**, tilt pointeur exclusif LR).

Constat produit : le reveal manque encore de mise en scène, et le rendu holo — notamment le balayage limité à l'illustration — reste trop pauvre comparé à l'inspiration Pokémon TCG Pocket (cartes holo à bordure métallisée, LR de type "shiny" à paillettes).

## 1. Pool de messages enrichi

`components/atelier/reveal-messages.ts` : le pool passe d'environ 15 à une trentaine d'entrées, en ajoutant des boutades façon "coulisses de dev" à côté des messages thématiques existants (lore/attaques/illustration). Exemples de boutades (liste indicative, à affiner en implémentation) :

- « Si ça avait été mieux pensé, ce serait plus rapide... »
- « Le développeur était en manque d'inspiration ce jour-là... »
- « Un café de plus n'aurait pas fait de mal... »
- « Ce commentaire de code n'aide vraiment personne... »
- « Débogage d'un bug qui n'existe que le vendredi... »
- « Le README ment un peu, comme d'habitude... »
- « Ça marchait en local, promis... »

`pickRevealSteps(stepCount)` est remplacé par un cycleur sans limite de nombre d'étapes : `createRevealCycle(random = Math.random)` retourne une fonction `next(): string` qui pioche dans un sac mélangé (Fisher-Yates), le reconstitue une fois épuisé, et garantit qu'aucun message ne se répète d'affilée (y compris à la jonction entre deux mélanges). Utilisé tant que la phase "sequence" n'est pas terminée (voir §2) — plus de notion de "nombre d'étapes" fixe.

## 2. Timeline du reveal (`RevealOverlay.tsx`)

Tous les paliers sont ancrés sur l'instant de montage de l'overlay (indépendants de la latence réseau), sauf mention contraire :

| t (cumulé) | Événement |
|---|---|
| 0s | Messages démarrent en boucle (cycle du §1), cadence 3-4s par message (aléatoire dans cette fourchette, au lieu de 2.2s fixe) |
| 3s | `CardBaseSkeleton` apparaît en fondu |
| 8s | Glow/aura de la couleur du type de la carte, pulsation douce derrière le skeleton — **si le type n'est pas encore connu à 8s** (fetch/LLM lent), l'aura attend que `poll.card` soit renseigné (dès le premier tick de poll, qui démarre dès que `cardId` est connu) |
| 13s | Bandeau de rareté plein cadre (voir §2.1) — même logique d'attente que l'aura si la rareté n'est pas encore connue |
| dès que l'illustration est prête **et** le bandeau déjà affiché | Flip 3D (voir §2.2) vers le recto final, habillage holo/holo-suprême déjà actif |

Les messages continuent de tourner en fond pendant tout ce temps (ils ne sont jamais remplacés par la construction de la carte — les deux coexistent à l'écran).

### 2.1 Bandeau de rareté

Libellés (mapping fixe, indépendant de l'affichage `card.rarity` existant sur la carte elle-même) :

| Rareté | Libellé bandeau |
|---|---|
| SR | SUPER RARE ! |
| SSR | SUPER SUPER RARE ! |
| UR | ULTRA RARE ! |
| LR | LÉGENDAIRE ! |

Constante `RARITY_BANNER_LABEL: Record<CardRarity, string>` dans `RevealOverlay.tsx`, aux côtés des `SHAKE_AMPLITUDE_PX`/`HALO_COLOR` déjà existants.

### 2.2 Flip 3D + suspense

Le halo+shake par rareté existant (amplitude 0/1/3/6px pour SR/SSR/UR/LR, couleur transparente/transparente/or/violet) est conservé tel quel, mais rejoué **pendant le flip** plutôt qu'en phase "suspense" séparée : le conteneur shake+halo pendant que la carte pivote à 180° (transform 3D, `backface-visibility: hidden`, même famille de technique que le flip recto/verso de `CardInspector`) pour révéler le recto derrière un dos générique (silhouette/à défaut le skeleton lui-même qui sert de "dos").

### 2.3 Bouton Passer

Apparaît dès que `cardId`/`status` sont connus (réponse `/api/generate` reçue), jamais avant. Au clic : nouvelle prop `onSkip(status)` déclenche **immédiatement** `router.push('/exposition' | '/reserve')` (même logique de destination que `onComplete`) — l'overlay est démonté, son poll interne s'arrête, sans impact : la génération d'image tourne côté serveur indépendamment (issue #94) et sera reprise par le mécanisme du §3 dans la grille de destination.

### Cas d'erreur

Comportement inchangé : si `/api/generate` échoue pendant que les messages tournent, le message en cours se termine proprement puis l'overlay se ferme avec l'erreur existante (`role="alert"`).

## 3. Carte "en attente" dans Exposition/Réserve

Aujourd'hui, une carte sans `image_url_base` s'affiche simplement sans illustration (fond dégradé du type, pas d'image) — aucune mise à jour automatique tant que la page n'est pas rechargée.

Nouveau composant `components/card/PendingCardArt.tsx` (mêmes props que `CardBase`, sans `richEffects` — pas utilisé en grille) :

- Si `card.image_url_base` est déjà renseigné → rend `<CardBase>` directement, comportement inchangé.
- Sinon → poll (hook `useCardImagePoll`, **déplacé** de `components/atelier/` vers `components/card/` puisqu'il devient partagé Atelier + grilles, mêmes constantes `IMAGE_POLL_INTERVAL_MS`/`IMAGE_POLL_TIMEOUT_MS` inchangées) :
  - Tant que l'image n'est pas arrivée et que le poll n'a pas expiré → `CardBaseSkeleton` (non cliquable, comportement actuel du skeleton — pas de `role="button"`/`onClick`, juste `role="status"`).
  - Dès que l'image arrive → bascule sur `<CardBase>` avec les données fraîches du poll (`poll.card`, une ligne complète de `cards`).
  - Au timeout (25s) sans image → bascule quand même sur `<CardBase>`, sans illustration (fallback identique au comportement actuel — la carte n'est plus jamais bloquée en skeleton indéfiniment).

`ExpositionClient.tsx` et `ReserveClient.tsx` remplacent leur `<CardBase>` par `<PendingCardArt>` dans le rendu de liste. S'applique à **toute** carte sans image en grille (pas seulement celles issues d'un "Passer") — bénéfice de robustesse généralisé, gratuit avec ce mécanisme.

**Décision prise sans validation explicite (à confirmer en revue de spec) :** pendant l'affichage du skeleton, la carte n'est pas cliquable (pas d'ouverture de `CardInspector`) — cohérent avec le comportement déjà existant de `CardBaseSkeleton`, qui n'a jamais porté d'affordance interactive.

## 4. Holo/holo-suprême — balayage étendu + nouveaux effets Inspector

### 4.1 Balayage étendu à toute la carte (tous contextes, grille + Inspector)

`.holoShimmer` est aujourd'hui appliqué sur `.artZone` seulement (balayage linéaire animé `background-position`, 4s de boucle). Il est déplacé sur l'article `.card` entier (bordure + fond + illustration), et sa teinte se différencie par tier au lieu du gris/or uniforme actuel :

- **UR** : balayage façon métal brossé — bandes de lumière/ombre qui teinte avec `--card-type-color` (variable CSS déjà posée par `CardBase.tsx`), donnant un reflet métallisé propre à l'élément de la carte (ex. un reflet bleuté pour Eau, verdâtre pour Plante), plutôt qu'un balayage or générique.
- **LR** : balayage plus riche, palette dédiée violette/prismatique (distincte du métal UR), cohérente avec l'aura existante à deux couches.

Ce changement touche le rendu **partout** (grille comprise) car c'est un effet CSS unique et bon marché (un seul pseudo-élément animé par carte) — pas de changement de la règle de gating perf du §4.2.

### 4.2 Rendu enrichi Inspector — renforcement (inchangé : Inspector uniquement)

Le rendu riche (`richHolo`/`richHoloSupreme`, gradient conique + particules, gating perf existant conservé — jamais en grille) est renforcé :

- **UR** : le gradient conique de bordure devient un vrai effet "métal brossé" (plusieurs bandes de lumière contrastées façon reflet d'acier) teinté par `--card-type-color` au lieu d'un or uni — cohérent avec le balayage du §4.1. Pas de tilt pointeur (reste exclusif LR, inchangé depuis #111).
- **LR** : palette de particules dédiée et plus riche (violet/magenta/cyan, plusieurs tailles de paillettes façon carte "shiny" — quelques grosses paillettes en croix parmi les petites, densité et vitesse de scintillement supérieures à UR), reflet foil qui suit le tilt pointeur existant (nouvelle variable CSS pilotée par la position du pointeur, un highlight radial qui se déplace avec la souris par-dessus le gradient conique).
- Les deux : un pulse ponctuel de l'aura (box-shadow qui s'étend puis s'estompe une fois) au clic sur la carte dans l'Inspector. Sous `prefers-reduced-motion` : pas de pulse animé, un flash de couleur instantané sans transition.

Références visuelles fournies par l'utilisateur (cartes Pokémon TCG Pocket à bordure métallisée UR, Lucario shiny à paillettes pour LR) à consulter en implémentation pour caler densité/couleurs exactes — ce document fixe l'intention, pas les valeurs `oklch()` précises.

### Accessibilité (inchangée dans le principe)

`prefers-reduced-motion: reduce` : toutes les animations continues (balayage §4.1, gradient conique, particules, pulse clic) deviennent statiques ou sont supprimées ; l'aura (box-shadow) reste ; le tilt pointeur LR reste neutralisé comme aujourd'hui.

## Composants touchés

| Fichier | Changement |
|---|---|
| `components/atelier/reveal-messages.ts` | Pool étendu (~30 messages, ajout boutades dev) ; `pickRevealSteps` remplacé par `createRevealCycle` (cycle sans fin, sac mélangé) |
| `components/atelier/RevealOverlay.tsx` | Timeline à paliers fixes (3s/8s/13s) + bandeau rareté + flip 3D + nouveau prop `onSkip` (skip immédiat, plus seulement skip du poll image) |
| `components/atelier/RevealOverlay.module.css` | Nouvelles classes/animations : fade skeleton, pulse aura par type, pop-in bandeau, flip 3D |
| `components/atelier/AtelierForm.tsx` | Passe un handler `onSkip` à `RevealOverlay` (même destination que `onComplete`) |
| `components/atelier/useCardImagePoll.ts` → `components/card/useCardImagePoll.ts` | Déplacé (devient partagé Atelier + grilles), aucun changement de logique |
| `components/card/PendingCardArt.tsx` (nouveau) | Wrapper `CardBase`/`CardBaseSkeleton` piloté par le poll d'image partagé |
| `components/card/ExpositionClient.tsx`, `components/card/ReserveClient.tsx` | `<CardBase>` → `<PendingCardArt>` dans le rendu de liste |
| `components/card/CardBase.tsx` | `.holoShimmer` déplacé de l'`artZone` vers l'article ; nouvelle logique de teinte par tier ; variable CSS pour le highlight foil suivant le pointeur (LR) ; handler de pulse au clic |
| `components/card/CardBase.module.css` | `.holoShimmer` réécrit (teinte par tier, portée élargie) ; `.richHolo`/`.richHoloSupreme` renforcés (métal brossé UR, palette LR dédiée, foil suivant le tilt) ; nouvelle classe de pulse au clic ; extensions `prefers-reduced-motion` |

## Tests

- `reveal-messages.test.ts` : taille du pool, présence des boutades, `createRevealCycle` ne répète jamais deux fois de suite (y compris à la jonction de deux mélanges), couvre tout le pool avant répétition.
- `RevealOverlay.test.tsx` (réécriture partielle) : paliers 3s/8s/13s respectés (mock timers) ; aura/bandeau attendent les données si le fetch est lent ; flip seulement après image prête ET bandeau affiché ; bouton Passer absent avant `cardId` connu, présent et fonctionnel après (`onSkip` appelé avec le bon `status`) ; erreur `/api/generate` termine le message en cours avant de remonter l'erreur ; `prefers-reduced-motion` neutralise les animations continues.
- `AtelierForm.test.tsx` : `onSkip` déclenche le `router.push` selon `status`, comme `onComplete`.
- `PendingCardArt.test.tsx` (nouveau) : rend `CardBase` direct si image déjà présente ; rend `CardBaseSkeleton` puis bascule sur `CardBase` une fois le poll résolu ; retombe sur `CardBase` sans image au timeout.
- `ExpositionClient.test.tsx` / `ReserveClient.test.tsx` : extension pour vérifier l'usage de `PendingCardArt` à la place de `CardBase`.
- `CardBase.test.tsx` : teinte du balayage par tier (type color UR / palette LR) et portée élargie (plus limitée à l'artZone) ; classes renforcées Inspector-only inchangées en gating ; pulse au clic présent/absent selon `prefers-reduced-motion`.
- e2e : mise à jour du parcours de création pour couvrir le nouveau bouton Passer (redirection immédiate + apparition du skeleton en grille) ; `IMAGE_GEN_DISABLE=true` en CI signifie que le skeleton retombera systématiquement sur le fallback timeout — prévoir un test dédié ou un timeout de test cohérent avec les 25s du poll.

## Hors périmètre

- Pas de nouvelle dépendance d'animation, pas de son.
- Pas de changement à `getShineTier` ni au calcul de rareté.
- Le rendu riche (`richHolo`/`richHoloSupreme`) reste Inspector-only — seul le balayage léger (§4.1) devient visible partout.
- Pas d'extension du tilt pointeur à UR (reste exclusif LR).
