# Panthéon — visualiser les stades d'évolution antérieurs (issue #84)

> Date : 2026-07-09
> Issue GitHub : [#84](https://github.com/ouro84/atrium/issues/84) — « Dans le panthéon les différents niveaux d'évolution sont visualisables »

## Contexte / problème

Une carte archivée (`ARCHIVED`) a toujours `questsCompleted === questsTotal`. `getStage()` (`lib/card-evolution.ts`) est donc déterministe à partir du seul `questsTotal` : une carte archivée affiche systématiquement son **stade final atteint** (Nv2 si ≥10 quêtes, Nv1 si 4–9, Base sinon) — jamais les stades antérieurs.

`app/pantheon/page.tsx` est aujourd'hui un Server Component pur : il ne fetch que les comptes de quêtes (pas les quêtes/sous-étapes/matériaux complets), et ne branche aucun `CardInspector` — les cartes de la grille ne sont pas cliquables. Il n'existe donc **aucun moyen** de revoir l'illustration, le nom ou le lore d'un stade antérieur (Base/Nv1) d'une carte archivée qui a évolué plus loin — comportement attendu façon pokédex, actuellement absent.

## Comportement cible

1. Cliquer une carte du Panthéon ouvre `CardInspector`, comme pour Exposition/Réserve.
2. Dans l'inspector, une barre de tabs `Base / Nv. 1 / Nv. 2` apparaît au-dessus de la face recto de la carte. Cliquer un tab change le **stade affiché** (`viewStage`) — art, nom, lore de la face recto — indépendamment du vrai stade de progression.
3. La barre de progression et le badge de stade suivent toujours la vraie progression réelle (`questsCompleted`/`questsTotal`), jamais `viewStage` — seul l'art/nom/lore de la face recto change.
4. Un tab n'est cliquable que si son stade est débloqué (`isStageUnlocked(stage, questsCompleted)`).
5. Un stade non débloqué est affiché en tab désactivé avec une icône cadenas — **uniquement** si la carte est `HAND` ou `DECK` (affordance « encore à débloquer »). Si la carte est `ARCHIVED`, les stades non débloqués sont **masqués** (rien ne les débloquera jamais ; un cadenas serait trompeur).
6. Si un seul stade est visible au total (unlocked + éventuels verrouillés affichés), la barre de tabs entière est masquée — rien à switcher.
7. `viewStage` s'aligne automatiquement sur le vrai stade courant à chaque avancée de progression (une quête cochée qui fait passer Nv1→Nv2 doit ramener l'affichage sur Nv2), mais reste librement navigable par l'utilisateur entre deux avancées.

## Garde lecture seule (cartes archivées)

`CardInspector` n'a jamais été ouvert pour une carte `DECK` (Réserve n'a pas de bouton d'ouverture — RG-03 est respectée par absence d'accès) ni pour une carte `ARCHIVED`. L'ouvrir pour une carte archivée expose pour la première fois les checkboxes de quêtes/sous-étapes sur une carte qui doit rester figée à 100%.

- Si `card.status === 'ARCHIVED'`, tous les checkboxes (quête + sous-étape) sont `disabled`, en plus des conditions existantes (`isPending`, `celebration === 'complete'`, `hasSteps` pour la case parente).
- La génération/regénération d'illustration (best-effort, issue #25) reste active pour une carte archivée — un échec de génération peut encore être retenté après archivage, aucune raison de bloquer.

## Composants touchés

| Fichier | Changement |
|---|---|
| `app/pantheon/page.tsx` | Fetch complet `quests(*, quest_steps(*))` + `materials` (même pattern que `app/exposition/page.tsx`), plus `quests`/`materials` par carte. Rendu délégué à `PantheonClient`. Conserve ses états loading/error/empty actuels (Server Component). |
| `components/card/PantheonClient.tsx` (nouveau) | Client Component sur le modèle de `ExpositionClient.tsx` : `useState(selectedId)`, grille de `CardBase` (stade = vrai stade final, inchangé), `onClick` ouvre `CardInspector`. Pas de formulaires Server Action (Panthéon n'a ni Exposer, ni Remiser, ni Supprimer). |
| `components/card/CardInspector.tsx` | Ajoute l'état `viewStage` (init = `stage`, resynchronisé via `useEffect` quand `stage` avance). Ajoute la barre de tabs (rendu conditionnel selon règles ci-dessus). La `CardBase` de la face recto reçoit `stage={viewStage}` au lieu de `stage`. Ajoute `readOnly = card.status === 'ARCHIVED'` et l'injecte dans les `disabled` des checkboxes quête/sous-étape. |
| `lib/card-evolution.ts` | Aucun changement — `isStageUnlocked` déjà exporté et suffisant. |

## Tests

- `CardInspector.test.tsx` : tabs rendues/masquées selon débloqué+statut (cas HAND avec tab verrouillée visible, cas ARCHIVED avec tab verrouillée masquée, cas 1 seul stade visible → pas de barre) ; clic sur un tab change art/nom/lore affichés sans toucher `questsCompleted`/progress ; `viewStage` se resynchronise quand `stage` avance (avancer une quête pendant qu'un stade antérieur est affiché manuellement) ; checkboxes `disabled` quand `card.status === 'ARCHIVED'`.
- `app/pantheon/page.test.tsx` (si existant) : adapter les mocks Supabase au nouveau fetch (`quests`+`quest_steps`+`materials`), vérifier le passage des données à `PantheonClient`.
- e2e (`e2e/core-loop.spec.ts` ou nouveau spec dédié) : parcours complet jusqu'à l'archivage, ouvrir la carte dans le Panthéon, vérifier que le tab Base affiche l'art/nom initial et que le tab Nv2 (ou le stade final) affiche l'art/nom final.

## Hors périmètre

- Pas de 4e stade « shiny » ni de changement à `getShineTier`/`getStage` — ce comportement reste inchangé (voir CLAUDE.md, issue #53).
- Pas de dé-archivage ni de possibilité de décocher une quête d'une carte archivée.
- La grille du Panthéon elle-même continue d'afficher chaque carte à son stade final réel (inchangé depuis l'issue #53) — seul l'inspector permet de naviguer les stades antérieurs.
