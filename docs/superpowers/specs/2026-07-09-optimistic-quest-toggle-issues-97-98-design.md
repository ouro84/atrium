# Toggle de quête instantané + inspecteur qui survit à l'archivage — issues #97, #98

> Date : 2026-07-09
> Issues : #97 (P0, latence perceptible au toggle) + #98 (P0, inspecteur se ferme avant complétion 100%)
> PR : une seule — les deux issues touchent la même mécanique (toggle + célébration finale) dans `CardInspector.tsx`/`lib/actions.ts`, et la résolution de #98 rend obsolète le hack de timing utilisé pour #97.

## Constat

**#97** — Cocher une quête déclenche `toggleQuest`/`toggleQuestStep` (`lib/actions.ts`) : écriture DB, recalcul de stade, `maybeArchiveCard` (2 `count()` + éventuel `update`), puis `revalidatePath('/exposition')`. Aucun état optimiste sauf le cas "complétion finale" (`optimisticId`, issue #44). L'utilisateur attend plusieurs secondes pour voir sa case cochée.

**#98** — Sur la dernière quête (complétion 100%, archivage), `handleToggleQuest`/`handleToggleStep` (`CardInspector.tsx`) retardent l'appel serveur de `COMPLETE_CELEBRATION_MS` (1600ms) via `setTimeout`, pour laisser jouer l'animation avant que `revalidatePath('/exposition')` ne fasse disparaître la carte de la liste. Mais la vraie cause de la disparition est plus profonde : `ExpositionClient.tsx` dérive `selected = initialCards.find(c => c.id === selectedId)`, et `initialCards` (fetch serveur, `app/exposition/page.tsx`) ne contient que les cartes `status='HAND'`. Dès que l'archivage passe le statut à `ARCHIVED`, la carte sort de `initialCards` au prochain re-render serveur, `selected` devient `undefined`, l'inspecteur se démonte — quel que soit le délai choisi. Un délai plus long n'aurait fait que repousser le problème (et jamais garanti que l'image nv2, générée en arrière-plan via `after()`, issue #94, soit prête à temps).

## Architecture

### Découplage inspecteur / liste (fix racine #98)

`ExpositionClient.tsx` remplace `selectedId: string | null` par `selectedCard: CardFull | null`, capturé au clic sur une carte de la grille. La grille continue de s'afficher depuis `initialCards` (la carte disparaît normalement de la grille une fois archivée — comportement correct, c'est la Réserve/le Panthéon qui l'affichent désormais). L'inspecteur ouvert, lui, reste sur son snapshot local jusqu'à fermeture manuelle (`onClose` → `setSelectedCard(null)`) — indépendant des re-renders serveur qui suivent un `revalidatePath('/exposition')`.

`readOnly` dans `CardInspector` ne dépend plus seulement de `card.status === 'ARCHIVED'` (stale dans le snapshot, puisque le serveur n'est plus revisité) : `readOnly = card.status === 'ARCHIVED' || (questsTotal > 0 && questsCompleted === questsTotal)`. La règle métier (100% de quêtes ⇒ toujours archivé, RG-04) rend cette déduction locale fiable sans attendre de confirmation serveur.

Le Panthéon (`PantheonClient.tsx`) n'est pas touché : ses cartes sont déjà `ARCHIVED`, aucun toggle n'y est possible, aucun risque de "yank".

### Optimistic UI généralisé (fix #97)

`CardInspector` remplace le pattern `optimisticId` (issue #44) par `useOptimistic<Quest[]>(quests, reducer)` (React 19). Le reducer applique un toggle ponctuel (quest id ou step id → nouvel état `completed`), et si des sous-étapes sont togglées, recalcule `is_completed` de la quête parente selon la même règle que le serveur (`every(step => step.is_completed)`) pour un affichage cohérent avant confirmation.

`questsCompleted`/`questsTotal`/`stage`/`progress`/`readOnly` sont dérivés de cet état optimiste (plus de branchement spécial `optimisticId === id`).

`handleToggleQuest`/`handleToggleStep` : dispatch optimiste synchrone (coche visible immédiatement), puis `startTransition(() => toggleQuest/toggleQuestStep(...))` **immédiat** — plus de `setTimeout` retardant la mutation. La détection de complétion finale (`isFinal`) déclenche `celebration='complete'` en parallèle de la mutation (pas avant) ; le timer CSS (`COMPLETE_CELEBRATION_MS`/`STAGE_CELEBRATION_MS`) ne sert plus qu'à retirer la classe d'animation, jamais à retarder un appel serveur.

Scope volontairement limité au ressenti perçu (critère de fait de #97 : <100ms perçu) — pas d'optimisation des requêtes serveur (`maybeArchiveCard`, `revalidatePath`) : l'écriture réelle reste en arrière-plan, invisible pour l'utilisateur, cohérent avec RG-10 (best-effort) et le pattern déjà établi pour les images.

## Gestion d'erreur

`toggleQuest`/`toggleQuestStep` retournent déjà `{error?}` (`lib/actions.ts`), jusqu'ici ignoré côté client. `CardInspector` ajoute un state `toggleError` affiché comme `imageError` (`role="alert"`, message visible sous la liste de quêtes) si le retour contient une erreur. `useOptimistic` revert automatiquement l'état affiché une fois la transition réglée si le prop `quests` sous-jacent n'a pas bougé (échec ⇒ pas de `revalidatePath` ⇒ pas de nouvelle prop ⇒ la case se redécoche seule) — cohérent avec le message d'erreur affiché au même moment.

## Composants touchés

- `components/card/ExpositionClient.tsx` — `selectedId` → `selectedCard`.
- `components/card/CardInspector.tsx` — `useOptimistic`, suppression du délai avant mutation, `readOnly` étendu, `toggleError`.
- `lib/actions.ts` — inchangé (contrat `{error?}` déjà correct, seulement mieux consommé côté client).
- `components/card/PantheonClient.tsx` — non touché.

## Tests

- `CardInspector.test.tsx` :
  - toggle non-final : case cochée de façon synchrone (avant résolution de la promesse serveur mockée) — vérifie l'optimistic UI.
  - toggle final (complétion 100%) : n'appelle plus `onClose`, l'inspecteur reste monté et affiche la carte au stade final.
  - `readOnly` (checkboxes désactivées) devient vrai dès la complétion optimiste, même si le prop `card.status` reste `HAND`.
  - échec mock de `toggleQuest`/`toggleQuestStep` : `toggleError` affiché, case redécochée après résolution de la transition.
- `ExpositionClient.test.tsx` (créer si absent) : la carte sélectionnée reste affichée dans l'inspecteur même si `initialCards` re-render sans elle (simulate prop update post-archivage).
