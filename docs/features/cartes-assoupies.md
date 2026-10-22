# Feature F — Cartes assoupies

> Cycle de refonte, issue [#149](https://github.com/ouro84/atrium/issues/149). Règle : **RG-22** (`SPECS_FONCTIONNELLES.md`). Reprend US-03 (Exposition pleine).
> Ordre d'exécution : après B. Rendu final délégué à [#152](https://github.com/ouro84/atrium/issues/152) / [#153](https://github.com/ouro84/atrium/issues/153).

## Problème résolu

L'Exposition est limitée à 5 cartes (RG-01). Un projet abandonné en silence y occupe une place sans que rien ne le signale, et quand l'Exposition est pleine, rien n'aide à choisir quelle carte remiser. F rend visible l'inactivité, sans rien automatiser.

## Parcours utilisateur

1. Une carte `HAND` sans activité depuis **14 jours** devient **assoupie** : son **projecteur est éteint** (passe-partout dans l'ombre, plus de lumière qui respire) et une **fiche « Assoupie · N j »** est collée au bord haut du carton, dans la grille de l'Exposition ; le tiroir Prochaines quêtes (B) porte le badge. La carte elle-même reste intacte : **jamais de désaturation, de voile ni de flou** (#190).
2. Dans l'inspecteur d'une carte assoupie, le bouton **« Remiser »** est mis en avant.
3. Toute activité (coche, édition, photo…) la réveille immédiatement.
4. Exposition pleine (US-03) : depuis la Réserve, « Exposer » est désactivé et un message « Exposition pleine — libère une place » renvoie vers `/exposition`, où les cartes assoupies portent le signal.

Aucune action automatique, aucune notification.

## Règles métier

### RG-22 — Activité et cartes assoupies

- **`last_activity_at`** est mise à jour :
  - à chaque coche ou décoche d'une quête ou d'une sous-étape (y compris via Prochaines quêtes et via la synchro Dodojo, RG-26) ;
  - à chaque édition de quête ou de sous-étape (RG-19), dont l'enregistrement d'un découpage IA (RG-24) ;
  - à chaque ajout de photo au journal (RG-23) ;
  - au passage `DECK` → `HAND`.
  Elle est initialisée à la création de la carte.
- **Seuil :** fixe, **14 jours** sans activité, uniquement pour une carte `HAND`. Le nombre de jours affiché est `floor((now - last_activity_at) / 1 j)`. Le réglage du seuil est reporté au lot 2.
- **Rendu (#190) :** projecteur éteint, fiche « Assoupie · N j » écrite **une seule fois** dans la grille (le cartel dit « Lampe éteinte · une quête la rallume »), jamais de désaturation ; « Remiser » mis en avant dans l'inspecteur, et entrée du menu ⋯ du cartel. Une coche réveille la lampe à la revalidation serveur (le toast l'annonce).
- **Pas d'automatisme :** aucune remise automatique, aucune notification.
- Le calcul est dérivé à l'affichage (fonction pure dans `lib/`) : on ne stocke pas d'état « assoupie ».

### US-03 réécrite

Voir `SPECS_FONCTIONNELLES.md` : à 5/5, la Réserve bloque « Exposer » avec un message et un lien vers l'Exposition. On ne met pas en avant toutes les cartes : le signal ciblé vient des cartes assoupies.

## Impact sur le modèle de données

- `cards.last_activity_at timestamptz not null default now()`.
- Migration : les cartes existantes reçoivent `now()` (départ propre, aucune carte assoupie le jour de la mise en prod).
- Si A est livrée avant F, la colonne est créée par la migration de A (voir [edition-quetes.md](edition-quetes.md)).

## Critères d'acceptation

- [x] Colonne créée, initialisée à `now()` pour l'existant et à la création.
- [x] `last_activity_at` mise à jour par chacun des déclencheurs listés (tests sur les Server Actions concernées), dont `toggleQuest` / `toggleQuestStep` — ce qui couvre aussi les coches depuis le bandeau « Prochaines quêtes » (#159).
- [x] Fonction pure `isDormant` / `dormantDays` testée aux bornes (13 j 23 h, 14 j, statut non `HAND`).
- [x] Fiche « Assoupie · N j » et projecteur éteint sur la grille, jamais de désaturation (#190) ; badge dans le tiroir Prochaines quêtes (badge « Assoupie · N j » via `NextQuestRow.badges`, `id: 'dormant'`, emplacement prévu par #159) ; « Remiser » mis en avant dans l'inspecteur.
- [x] Aucune animation propre à l'assoupie ; la lumière des autres cartes est figée (≈ 85 % de la crête) sous `prefers-reduced-motion`.
- [x] US-03 : message « Exposition pleine » avec lien vers `/exposition` sur la Réserve.

## Hors périmètre

- Seuil réglable par l'utilisateur (lot 2).
- Notification ou remise automatique (contredit `PRODUCT.md`).
