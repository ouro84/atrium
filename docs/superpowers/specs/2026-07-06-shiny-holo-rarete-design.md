# Design — Shiny devient un habillage de rareté (Holo / Holo Suprême)

> Date : 2026-07-06
> Remplace la lecture actuelle de RG-04 (Shiny = 4e stade d'évolution).
> Chevauchement à traiter : issue #43 (« implémenter l'aura Shiny à deux couches ») spécifiait déjà une aura à deux couches pour l'ancien stade Shiny — ce document reprend cette même aura visuelle mais change ce qui la déclenche (rareté, pas complétion). #43 est superseded par ce design.

## Contexte

Aujourd'hui, Shiny est une 4e valeur de `CardStage` (`lib/card-evolution.ts`, `getStage`) : dès que `questsCompleted >= questsTotal > 0`, le stade bascule sur `'shiny'`, prioritaire sur `nv1`/`nv2`. Ce même seuil déclenche aussi l'archivage automatique (`maybeArchiveCard`, `lib/actions.ts`) vers le Panthéon, qui force ensuite `stage="shiny"` sur toutes les cartes qu'il affiche, peu importe leur rareté.

Problème : Shiny confond deux notions — la progression (stade) et la préciosité (rareté). Une carte SR (facile) et une carte LR (maîtrise rare) deviennent visuellement identiques une fois à 100%, ce qui aplatit le seul signal qui devrait distinguer les cartes précieuses des cartes communes (RG-04a : « la rareté se voit, elle ne se lit pas »).

Décision de session de brainstorming (2026-07-06) :
- Shiny cesse d'être un stade. `CardStage` redevient `base | nv1 | nv2`, calculé uniquement sur le nombre absolu de quêtes cochées (RG-04, inchangé sur ce point).
- L'archivage auto à 100% quêtes (`maybeArchiveCard`) est **inchangé** — il ne dépend déjà pas du stade, juste du compte de quêtes.
- Le Panthéon perd son forçage `stage="shiny"`. Il affiche chaque carte dans son état naturel (stade réel + habillage de rareté), comme un pokédex : la collection de tout ce qui a été fait, pas une vitrine à trophée uniforme.
- Un nouvel habillage visuel, **indépendant du stade et de la progression**, dérive uniquement de `card.rarity` :
  - `SR` / `SSR` → aucun habillage.
  - `UR` → **Holo** (habillage supplémentaire, palier 1).
  - `LR` → **Holo Suprême** (habillage maximal, effet wow façon carte 3★ Pokémon TCG Pocket — parallaxe/tilt inclus).
- L'habillage Holo/Holo Suprême est visible partout où la carte est rendue (Exposition, Réserve, Atelier, Panthéon, CardInspector), dès le stade Base — pas besoin d'avoir progressé pour l'afficher.

## 1. Règles métier

### RG-04 (révisée)

> **RG-04 — Stades d'Évolution :** Le stade est déterminé par le nombre absolu de quêtes cochées, indépendamment du total :
> - `0 à 3 quêtes cochées` : Stade **Base**.
> - `4 à 9 quêtes cochées` : Stade **Niveau 1**.
> - `10+ quêtes cochées` : Stade **Niveau 2**.
>
> Il n'y a pas de 4e stade. La complétion à 100% déclenche l'archivage (`status: ARCHIVED`, voir RG-06/comportement `maybeArchiveCard`, inchangé) mais n'altère pas le rendu visuel du stade : une carte archivée affiche son stade réel (Base/Nv1/Nv2 selon le nombre total de quêtes qu'elle avait).

### RG-04a (complétée)

> **RG-04a — Rareté = difficulté technique, et habillage visuel :** Rareté SR→LR, indépendante du stade (inchangé). Nouveau : la rareté pilote aussi un habillage cosmétique, indépendant du stade et de la progression :
> - `SR` / `SSR` : aucun habillage spécial.
> - `UR` : habillage **Holo**.
> - `LR` : habillage **Holo Suprême**.
>
> L'habillage est visible dès la création de la carte (stade Base compris) et sur tous les écrans où la carte est rendue. Il ne dépend d'aucune quête cochée.

## 2. Code

### `types/index.ts`

```ts
export type CardStage = 'base' | 'nv1' | 'nv2';
export type ShineTier = 'none' | 'holo' | 'holo-supreme';
```

### `lib/card-evolution.ts`

- `getStage` : retire la branche `shiny`. Reste 3 branches, logique inchangée sinon.
- Nouvelle fonction pure :

```ts
export function getShineTier(rarity: CardRarity): ShineTier {
  if (rarity === 'LR') return 'holo-supreme';
  if (rarity === 'UR') return 'holo';
  return 'none';
}
```

Testable isolément, sans dépendance aux quêtes.

### `components/card/CardBase.tsx` + `CardBase.module.css`

- `isShiny` est remplacé par `shineTier = getShineTier(card.rarity)`, calculé indépendamment de `stage`.
- `STAGE_LABELS` n'inclut plus `shiny` — le badge de stade redevient purement Base/Nv1/Nv2. L'habillage holo est un layer visuel additionnel (bordure/glow/parallaxe), jamais un remplacement du badge de stade.
- CSS : les classes actuelles `cardShiny` / `shinyShimmer` / `progressShiny` sont scindées en deux paliers :
  - `.cardHolo` : habillage supplémentaire léger pour UR (ex. reflet/bordure renforcée, sans parallaxe).
  - `.cardHoloSupreme` : reprend l'aura à deux couches déjà spécifiée dans `DESIGN.md` (`0 0 40px 8px accent-gold 25%, 0 0 80px 20px primary-violet 15%`) + parallaxe/tilt au survol/tap, pour LR.
- La parallaxe de `.cardHoloSupreme` est un ajout de mouvement : doit avoir une alternative `prefers-reduced-motion` (statique, aura seule sans tilt), conformément à la règle d'accessibilité déjà en place dans `CardBase.module.css`.

### `app/pantheon/page.tsx`

- Retire le `stage="shiny"` forcé. Chaque carte du Panthéon calcule son vrai `getStage(questsCompleted, questsTotal)`, exactement comme en Exposition/Réserve. L'habillage holo suit `card.rarity`, identique partout.

### `lib/actions.ts`

- Aucun changement fonctionnel. `maybeArchiveCard` ne référence pas le stade — à vérifier lors de l'implémentation qu'aucun appelant ne présuppose `stage === 'shiny'` comme signal d'archivage (c'est déjà `status === 'ARCHIVED'` qui fait foi).

## 3. Documentation à mettre à jour dans le même commit

Selon la règle de mise à jour de `CLAUDE.md` (toute PR qui modifie une convention documentée doit la corriger) :

- **`CLAUDE.md`** : entrée « Stade d'évolution = nombre absolu de quêtes cochées » (retirer la mention Shiny/100%/Shiny prioritaire), section RG-04/RG-04a du résumé des règles métier.
- **`SPECS_FONCTIONNELLES.md`** : RG-04 (retirer la ligne `100% cochées : Shiny`), le tableau de conséquences (« 1–3 quêtes → Base → Shiny » etc. à réécrire sans Shiny), RG-04a (ajouter la clause habillage).
- **`DESIGN.md`** : la section Elevation « Shiny card aura » devient « Holo Suprême card aura » ; ajouter une entrée « Holo card accent » pour le palier UR. Le vocabulaire `stage indicator` / composant CardBase (section 5) à ajuster pour refléter que Shiny n'est plus un stade.
- **`PRODUCT.md`** : la phrase « chaque projet devient une carte-monstre... qui évolue au fil des quêtes cochées (Base → Nv1 → Nv2 → Shiny) » — retirer Shiny de la chaîne d'évolution, le décrire comme habillage de rareté (UR/LR) séparé.

## 4. Tests à adapter

- `lib/card-evolution.test.ts` : retirer les cas attendant `stage: 'shiny'` à 100% ; ajouter les cas `getShineTier('SR') → 'none'`, `getShineTier('SSR') → 'none'`, `getShineTier('UR') → 'holo'`, `getShineTier('LR') → 'holo-supreme'`.
- `components/card/CardBase.test.tsx` : retirer les assertions liées à `stage="shiny"` ; ajouter des assertions sur le rendu conditionnel de `.cardHolo` / `.cardHoloSupreme` selon `card.rarity`, y compris au stade Base.
- Tout test construisant une carte à 100% de complétion et attendant `stage: 'shiny'` (chercher `'shiny'` dans les fichiers de test) doit être revu pour attendre le stade réel (`nv1`/`nv2`/`base` selon le total de quêtes).
- Ajouter un cas Panthéon : carte SR archivée à 100% → rendu sans habillage holo (juste son stade réel).

## 5. Hors périmètre

- Pas de nouvelle animation "moment de complétion" indépendante du holo — le Panthéon reste un pokédex neutre, sans trophée additionnel (décision explicite de session : « c'est voulu »).
- Pas de nouveau champ en base : `ShineTier` est une fonction pure de `card.rarity`, déjà stocké. Aucune migration nécessaire.
- Le plan d'implémentation détaillé (ordre des commits, découpage PR) n'est pas couvert ici — à faire dans une session dédiée (`writing-plans`).
