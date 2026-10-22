# Feature B — Vue « Prochaines quêtes » (à l'essai)

> Cycle de refonte, issue [#149](https://github.com/ouro84/atrium/issues/149). Règle : **RG-21** (`SPECS_FONCTIONNELLES.md`).
> Ordre d'exécution : après A, **avant** la refonte visuelle [#152](https://github.com/ouro84/atrium/issues/152).
> Statut : **à l'essai**, réévaluée après 2 semaines d'usage.

## Problème résolu

Pour avancer, l'utilisateur doit ouvrir chaque carte, retrouver sa première quête non cochée, puis éventuellement sa sous-étape. Avec 5 cartes exposées, la question « qu'est-ce que je fais maintenant ? » demande 5 ouvertures d'inspecteur. La vue donne la prochaine action concrète de chaque projet, cochable en un tap.

La vue est maintenue même avec Dodojo : tous les utilisateurs n'ont pas les deux applications.

## Parcours utilisateur

1. **Un cartel de papier sous chaque carte** de `/exposition` porte la prochaine quête de son projet (#190). Sur téléphone, le bouton **« Prochaines quêtes »** de l'en-tête ouvre un **tiroir** fermé par défaut qui les réunit. Pas de nouvelle route ni de feature flag. (Le bandeau repliable de #159 n'existe plus : voir RG-21.)
2. Une ligne par carte `HAND` (le cartel, et la ligne du tiroir), dans l'ordre de la grille de l'Exposition :
   - libellé = **titre du projet** (`origin_title`, repli sur `name_base` pour les anciennes cartes, tronqué à 40 caractères) ;
   - prochaine action = la première sous-étape non cochée de la première quête non cochée, ou la quête elle-même si elle n'a pas de sous-étape ;
   - badge « Assoupie » si la carte est assoupie (RG-22) ; pastille « Dans Dodojo » si l'élément a été envoyé (RG-25).
3. Un tap sur la **case ronde de 44 px** coche l'élément **sans ouvrir l'inspecteur** ; dans le tiroir, un tap sur le **libellé** ouvre l'inspecteur de la carte (le tiroir se ferme).
4. Après une coche, le cartel (et la ligne du tiroir, qui reste ouvert) passe à l'action suivante, les traits de progression s'allument, la couleur du type pulse autour de la carte et un toast nomme la quête (« Cochée : {libellé} »).

## Règles métier

### RG-21 — Prochaines quêtes

- **Contenu :** un cartel par carte `HAND` (et une ligne du tiroir). Une carte `HAND` a toujours au moins un élément non coché (sinon elle serait archivée), donc chaque carte a une ligne. Exposition vide ou aucune ligne : pas de bouton ni de tiroir.
- **Coche :** mise à jour optimiste, via les Server Actions existantes (`toggleQuest` / `toggleQuestStep`). Aucune nouvelle Server Action.
- **Retour :** célébration **seulement** sur un changement de stade ou un archivage ; sinon, retour léger : toast « Cochée : {libellé} · Annuler » pendant 5 s (la pulsation de la couleur du type et le toast partent après la réponse serveur ; les traits de progression bougent tout de suite, de façon optimiste). « Annuler » décoche via la même Server Action. Pas d'« Annuler » après un archivage (la carte a quitté l'Exposition ; la célébration remplace le toast).
- **Affichage (réécrit par #190, décision du propriétaire du 2026-10-21) :** le bandeau repliable est **remplacé** par les cartels (bureau, et téléphone sous chaque carte) et par un **tiroir mobile fermé par défaut**. Plus de mémorisation `localStorage` : la clé `atrium.nextQuests.open` d'un navigateur est ignorée sans erreur.
- **Activité :** une coche met à jour `last_activity_at` (RG-22), comme toute coche.
- **Essai :** la vue est réévaluée après 2 semaines d'usage (conserver, ajuster ou retirer).

## Impact sur le modèle de données

Aucun. Dérivé des données déjà chargées par `/exposition` (quêtes et sous-étapes des cartes `HAND`).

## Critères d'acceptation

- [x] Cartel sous chaque carte de `/exposition`, bouton et tiroir absents si l'Exposition est vide (#190).
- [x] Sélection de la prochaine action conforme à RG-21 (tests unitaires : quête sans sous-étape, sous-étapes partiellement cochées, première quête cochée).
- [x] Coche optimiste avec retour arrière en cas d'échec et toast d'erreur.
- [x] Toast « Cochée : {libellé} · Annuler » fonctionnel (y compris tiroir fermé) ; célébration seulement sur changement de stade ou archivage ; pulsation du type après la réponse serveur seulement.
- [x] Tiroir mobile fermé par défaut, case du cartel cochable sans ouvrir l'inspecteur, la même action ne se coche pas deux fois (état `pending` partagé entre cartel et tiroir) ; clé `localStorage` héritée ignorée.
- [x] Le libellé du tiroir ouvre l'inspecteur ; la case se coche au clavier (`button`, nom accessible `Cocher « {libellé} » — {projet}`, identique dans le cartel et le tiroir).
- [ ] **Revue à J+14** après la mise en prod : décision conserver / ajuster / retirer notée dans l'issue.

## Décisions d'implémentation (#159)

- Célébration hors inspecteur : animation de stade ou de complétion sur la carte de la grille, puis toast sans « Annuler ». Une carte archivée reste affichée à sa place le temps de l'animation.
- Célébration et toast partent après la réponse serveur ; la coche elle-même est optimiste.
- Badges « Assoupie » et « Dans Dodojo » : emplacement prévu (`NextQuestRow.badges`), alimenté par #160 et #151.
- `last_activity_at` sur les coches : branché par #160 (RG-22).

## Décisions d'implémentation (#190)

- Composants sous `components/salle/exposition/` : `Cartel`, `NextQuestsSheet` (+ `NextQuestsOpener`), `CarouselNav`. `NextQuestRow` est ré-exporté par `NextQuestsSheet`. `NextQuestsPanel` et `useNextQuestsOpen` sont supprimés.
- Le cartel n'écrit le titre du projet que si `origin_title` existe (sinon il répéterait le nom de la carte, que beaucoup d'e2e cherchent en `getByText` strict).
- Le bouton d'ouverture n'a `aria-expanded` qu'après l'hydratation (signal d'attente des e2e).
- Le toast d'une coche sur une carte assoupie annonce que la lumière se rallume (RG-22).

## Hors périmètre

- Route dédiée, tri ou filtrage de la vue.
- Plusieurs actions par carte.
