# Feature B — Vue « Prochaines quêtes » (à l'essai)

> Cycle de refonte, issue [#149](https://github.com/ouro84/atrium/issues/149). Règle : **RG-21** (`SPECS_FONCTIONNELLES.md`).
> Ordre d'exécution : après A, **avant** la refonte visuelle [#152](https://github.com/ouro84/atrium/issues/152).
> Statut : **à l'essai**, réévaluée après 2 semaines d'usage.

## Problème résolu

Pour avancer, l'utilisateur doit ouvrir chaque carte, retrouver sa première quête non cochée, puis éventuellement sa sous-étape. Avec 5 cartes exposées, la question « qu'est-ce que je fais maintenant ? » demande 5 ouvertures d'inspecteur. La vue donne la prochaine action concrète de chaque projet, cochable en un tap.

La vue est maintenue même avec Dodojo : tous les utilisateurs n'ont pas les deux applications.

## Parcours utilisateur

1. En haut de `/exposition`, un bandeau repliable **« Prochaines quêtes »**. Pas de nouvelle route ni de feature flag.
2. Une ligne par carte `HAND`, dans l'ordre de la grille de l'Exposition :
   - libellé = **titre du projet** (`origin_title`, repli sur `name_base` pour les anciennes cartes, tronqué à 40 caractères) ;
   - prochaine action = la première sous-étape non cochée de la première quête non cochée, ou la quête elle-même si elle n'a pas de sous-étape ;
   - badge « Assoupie » si la carte est assoupie (RG-22) ; pastille « Dans Dodojo » si l'élément a été envoyé (RG-25).
3. Un tap sur la **case** coche l'élément ; un tap sur le **libellé** ouvre l'inspecteur de la carte.
4. Après une coche, la ligne passe à l'action suivante.

## Règles métier

### RG-21 — Prochaines quêtes

- **Contenu :** une ligne par carte `HAND`. Une carte `HAND` a toujours au moins un élément non coché (sinon elle serait archivée), donc chaque carte a une ligne. Exposition vide : le bandeau n'est pas affiché.
- **Coche :** mise à jour optimiste, via les Server Actions existantes (`toggleQuest` / `toggleQuestStep`). Aucune nouvelle Server Action.
- **Retour :** célébration **seulement** sur un changement de stade ou un archivage ; sinon, retour léger : toast « Coché · Annuler » pendant 5 s. « Annuler » décoche via la même Server Action. Pas d'« Annuler » après un archivage (la carte a quitté l'Exposition ; la célébration remplace le toast).
- **Repli :** replié par défaut sur desktop (`md:` et plus), déplié par défaut sur mobile ; l'état choisi est mémorisé en `localStorage` (lecture et écriture sous `try/catch`, rendu correct sans stockage).
- **Activité :** une coche met à jour `last_activity_at` (RG-22), comme toute coche.
- **Essai :** la vue est réévaluée après 2 semaines d'usage (conserver, ajuster ou retirer).

## Impact sur le modèle de données

Aucun. Dérivé des données déjà chargées par `/exposition` (quêtes et sous-étapes des cartes `HAND`).

## Critères d'acceptation

- [x] Bandeau affiché sur `/exposition`, absent si l'Exposition est vide.
- [x] Sélection de la prochaine action conforme à RG-21 (tests unitaires : quête sans sous-étape, sous-étapes partiellement cochées, première quête cochée).
- [x] Coche optimiste avec retour arrière en cas d'échec et toast d'erreur.
- [x] Toast « Coché · Annuler » fonctionnel ; célébration seulement sur changement de stade ou archivage.
- [x] Repli par défaut desktop, dépli par défaut mobile, état mémorisé ; aucun crash si `localStorage` est indisponible.
- [x] Le libellé ouvre l'inspecteur ; la case se coche au clavier (`button` ou `checkbox` accessible, nom accessible incluant le projet).
- [ ] **Revue à J+14** après la mise en prod : décision conserver / ajuster / retirer notée dans l'issue.

## Décisions d'implémentation (#159)

- Célébration hors inspecteur : animation de stade ou de complétion sur la carte de la grille, puis toast sans « Annuler ». Une carte archivée reste affichée à sa place le temps de l'animation.
- Célébration et toast partent après la réponse serveur ; la coche elle-même est optimiste.
- Badges « Assoupie » et « Dans Dodojo » : emplacement prévu (`NextQuestRow.badges`), alimenté par #160 et #151.
- `last_activity_at` sur les coches : branché par #160 (RG-22).

## Hors périmètre

- Route dédiée, tri ou filtrage de la vue.
- Plusieurs actions par carte.
