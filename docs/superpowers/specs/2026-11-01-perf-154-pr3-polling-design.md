# Perf #154, PR 3 — polling des illustrations borné et groupé

> Suite de `2026-10-22-perf-visuelle-cartes-issue-154-design.md`. PR 1 (#233, assets) et PR 2 (#234, `next/image`) fusionnées.

## Constat

`useCardImagePoll(cardId)` (`components/card/useCardImagePoll.ts`) interroge `cards` toutes les 1,8 s jusqu'à 25 s :
**16 requêtes `/rest/v1/cards` par carte sans illustration et par visite** (32 mesurées pour 2 cartes sur l'Exposition),
chacune un `select('*')` d'une seule ligne. `PendingCardArt` monte un hook par carte (Exposition et Réserve). Le reveal
(`useRevealArt`, plafond de 45 s) utilise le même hook. Rien ne se met en pause quand l'onglet est caché : un onglet
d'Exposition oublié en arrière-plan continue de poller jusqu'au plafond, et le plafond passe pendant ce temps.

## Décisions

1. **Un seul sondeur par page** (`lib/card-art-poll.ts`, module sans React) : les abonnés d'un même rendu sont groupés en
   **une requête `select('*').in('id', ids)` par échéance**, quel que soit leur nombre. `useCardImagePoll` garde sa
   signature (`{ card, ready, skip }`, options `{ timeoutMs }`) et s'abonne au sondeur.
2. **Cadence à ralentissement** pour les grilles (Exposition, Réserve) : 1 800, 2 500, 3 500, 5 000, 7 000 ms puis 7 000 ms
   (`PENDING_SCHEDULE`) : 6 requêtes au plus sur les 25 s (contre 16 par carte). **Le reveal garde sa cadence constante de
   1 800 ms** (`REVEAL_SCHEDULE`) : l'illustration arrive en quelques secondes, il doit la voir tout de suite ; il n'a
   qu'une carte.
3. **Pause hors onglet visible** : aucune requête tant que `document.hidden` ; le temps passé caché ne compte pas dans le
   délai (au retour, une requête immédiate puis la cadence reprend là où elle en était).
4. Le sondeur s'arrête dès qu'il n'a plus d'abonné ; une erreur de lecture est loggée et le sondage continue (comportement
   actuel, `console.error`) ; `ready` devient vrai quand `image_url_base` est présente ou que le délai est écoulé.
5. Aucune dépendance nouvelle ; le client Supabase vient de `@/lib/supabase/client` comme aujourd'hui.

## Critères

- Exposition avec 2 cartes sans illustration, 25 s d'attente : **au plus 7 requêtes** `/rest/v1/cards` au total (32 aujourd'hui).
- Aucune requête pendant qu'un onglet est caché ; le délai ne s'écoule pas pendant ce temps.
- Le reveal garde une cadence de 1,8 s (aucune régression de réactivité : test).
- Tests existants de `PendingCardArt`, `useRevealArt`, `ExpositionClient*`, `ReserveClient`/`Sleeve` inchangés dans leur sens.
