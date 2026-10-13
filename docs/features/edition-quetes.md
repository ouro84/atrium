# Feature A — Édition des quêtes après création

> Cycle de refonte, issue [#149](https://github.com/ouro84/atrium/issues/149). Règles : **RG-19**, **RG-20** (`SPECS_FONCTIONNELLES.md`).
> Ordre d'exécution : après [#156](https://github.com/ouro84/atrium/issues/156) et [#150](https://github.com/ouro84/atrium/issues/150).
> **Implémentée par [#158](https://github.com/ouro84/atrium/issues/158).**

## Problème résolu

Les quêtes sont figées à la création. Quand le LLM a mal découpé le projet, oublié une étape ou proposé une étape inutile, l'utilisateur n'a pas d'autre choix que de cocher des quêtes qui ne correspondent pas à ce qu'il fait, ou de régénérer toute la carte (impossible dès la première coche). La carte cesse alors de refléter le projet réel.

## Parcours utilisateur

1. Sur une carte `HAND`, l'utilisateur ouvre l'inspecteur. L'en-tête de la section **Quêtes** porte un bouton crayon **« Modifier »**.
2. En mode édition :
   - chaque titre de quête et chaque libellé de sous-étape devient un champ texte ; le détail d'une quête (`instruction_details`) est éditable dans un champ dépliable ;
   - chaque quête et chaque sous-étape porte un bouton 🗑 ;
   - chaque quête porte **« + Sous-étape »** ; la liste se termine par **« + Ajouter une quête »** ;
   - les cases à cocher sont désactivées (aucune coche possible en mode édition).
3. Chaque opération est **enregistrée immédiatement** (une Server Action par ajout, renommage ou suppression). Un renommage s'enregistre au blur ou sur Entrée. Mise à jour optimiste, retour arrière en cas d'échec.
4. Un nouvel ajout est inséré en fin de liste (pas de réordonnancement, voir *Hors périmètre*).
5. **« Terminé »** referme le mode édition.

En mode normal (hors édition), chaque quête et chaque sous-étape porte un menu **« ⋯ »** qui accueille les actions ponctuelles des autres features : « Envoyer vers Dodojo » ([dodojo.md](dodojo.md)) et « Découper avec l'IA » ([decoupage-ia.md](decoupage-ia.md)).

> **Livraison #158 :** le menu « ⋯ » n'est **pas** livré avec A. Il arrive avec la première feature qui l'utilise ([#162](https://github.com/ouro84/atrium/issues/162) ou [#151](https://github.com/ouro84/atrium/issues/151)) ; A ne porte que le bouton « Modifier ».

Le mode édition n'existe pas en `DECK` (carte non ouvrable, RG-03) ni en `ARCHIVED` (inspecteur en lecture seule, RG-06).

## Règles métier

### RG-19 — Édition des quêtes

- **Statut :** l'édition n'est possible qu'en `HAND`, vérifié **côté serveur** par chaque Server Action (pas seulement par l'UI).
- **Bornes :** une carte compte entre **1 et 15 quêtes**. La borne 3–15 de RG-04b ne s'applique qu'à la génération LLM.
- **Champs :** titre de quête obligatoire (1–120 caractères, espaces de bord retirés), détail optionnel (≤ 2000 caractères), libellé de sous-étape obligatoire (1–120 caractères). Les sous-étapes n'ont pas de détail.
- **Recalcul honnête :** toute opération recalcule le stade (RG-04) et l'état dérivé des quêtes (RG-07), rétrogradation comprise :
  - supprimer une quête cochée retire sa progression ;
  - ajouter une sous-étape non cochée à une quête cochée la décoche ;
  - supprimer la dernière sous-étape d'une quête la repasse en mode manuel : elle garde son `is_completed` du moment ;
  - supprimer la seule sous-étape non cochée d'une quête la complète ; supprimer la seule quête non cochée complète la carte.
- **Archivage :** si une opération laisse toutes les quêtes cochées, la carte passe en `ARCHIVED` comme pour une coche (RG-06 / US-05), avec la même célébration.
- **Célébration :** une montée de stade ou un archivage déclenché par une édition joue la même célébration qu'une coche. Une rétrogradation ne joue aucune célébration.
- **Activité :** chaque opération met à jour `cards.last_activity_at` (RG-22).
- **Ordre :** un élément ajouté prend `max(sequence_order) + 1` dans sa liste. Une suppression ne renumérote pas (les trous sont sans effet sur l'affichage, trié par `sequence_order`).

### RG-20 — Génération à la demande des stades devenus atteignables

Concerne les **anciennes cartes** générées sans contenu Nv1/Nv2 (projet de moins de 4 ou de 10 quêtes avant #150). Après #150, toute carte possède ses 3 stades : cette règle ne s'applique plus qu'au stock existant. **Pas de backfill global.**

- **Déclencheur :** un ajout de quête alors que le **total** de quêtes rend un stade atteignable (≥ 4 → Nv1, ≥ 10 → Nv2) et que `name_nv{n}` est nul. Le stade est *atteignable* ; on n'attend pas qu'il soit *atteint*. La génération est planifiée à **chaque** ajout tant que ces conditions tiennent, pas seulement au franchissement du seuil : un ajout ultérieur relance automatiquement une génération échouée, et un doublon est sans effet (mise à jour gardée par `name_nv{n} IS NULL`).
- **Génération :** asynchrone via `after()` — nom, lore, `image_prompt_nv{n}` et illustration du stade. Le prompt réutilise l'identité de la créature et la famille/le registre résolus (RG-16, RG-18), pour que le stade reste la même créature.
- **Identité (décision #158) :** `creature_identity` (RG-17) n'est stockée nulle part (fusionnée dans les prompts, absente avant #142). L'identité transmise au LLM et préfixée au prompt du stade est donc **`image_prompt_base` en entier**. Les cartes très anciennes dont `image_prompt_base` est vide (défaut de colonne) n'ont pas d'identité : le LLM décrit alors la créature entière et ce prompt sert seul. La mise à jour de la carte est gardée par `name_nv{n} IS NULL` : une génération concurrente (`after()` et retry manuel) n'en écrase pas une autre.
- **Best-effort, jamais bloquant** (même logique que RG-10) : l'édition est enregistrée quoi qu'il arrive. Tant que `name_nv{n}` est nul, l'onglet du stade affiche le nom et le lore du stade précédent et un bouton **« Générer le stade »** (retry manuel, même principe que RG-13).
- Si le stade est atteint avant la fin de la génération, la célébration de montée de stade a lieu quand même, sur le visuel en attente.
- Une suppression qui fait repasser le total sous un seuil **ne supprime pas** le contenu déjà généré : il redevient simplement inatteignable.

## Textes

| Cas | Titre | Corps | Boutons |
|---|---|---|---|
| Supprimer une quête non cochée | Supprimer la quête ? | « {titre} » et ses {n} sous-étapes seront supprimées. *(phrase « et ses… » omise sans sous-étape)* | Supprimer · Annuler |
| Supprimer une quête cochée | Supprimer une quête terminée ? | « {titre} » est cochée : sa progression sera perdue. + si rétrogradation : La carte redescendra au stade {Base / Niveau 1}. | Supprimer · Annuler |
| Une suppression termine le projet | Terminer le projet ? | Toutes les quêtes restantes sont cochées : cette suppression termine le projet et la carte rejoindra le Panthéon. | Supprimer et terminer · Annuler |
| Une sous-étape change le stade | Changer de stade ? | La carte {montera / redescendra} au stade {X}. | Continuer · Annuler |
| Élément envoyé dans Dodojo (ajout au corps) | — | Elle reste dans Dodojo. | — |

- La suppression d'une **quête** est toujours confirmée. La suppression d'une **sous-étape** est immédiate, sauf si elle change le stade ou déclenche l'archivage (confirmation ci-dessus).
- 15 quêtes atteintes : « + Ajouter une quête » désactivé, aide « 15 quêtes maximum ».
- Dernière quête : 🗑 désactivé, aide « Une carte garde au moins une quête ».
- Échec serveur : retour arrière optimiste + toast « Modification non enregistrée — réessaie. »
- Carte sortie de l'Exposition entre-temps (refus serveur) : « Cette carte n'est plus dans l'Exposition. »

## Impact sur le modèle de données

- Aucune nouvelle table.
- `cards.last_activity_at` (RG-22) : A étant livrée avant F, **A crée la colonne** (migration `20261013120000_cards_last_activity_at.sql`, `timestamptz not null default now()`, sans backfill) et la met à jour à chaque édition ; F (#160) la consomme et branche coches et `DECK → HAND`. La migration doit être appliquée avant le déploiement (`ADR.md`).
- RLS existante (propriétaire) sur `quests` / `quest_steps` : suffisante pour insert, update et delete.

## Critères d'acceptation

- [x] Ajouter, renommer et supprimer une quête et une sous-étape depuis l'inspecteur d'une carte `HAND`.
- [x] Les Server Actions refusent toute édition sur une carte `DECK` ou `ARCHIVED` (test qui échoue sans la garde).
- [x] Bornes 1–15 quêtes et longueurs de champs validées côté serveur.
- [x] Chaque cas de recalcul de RG-19 couvert par un test unitaire (rétrogradation, décoche par ajout de sous-étape, passage en mode manuel, complétion par suppression, archivage).
- [x] Confirmations conformes au tableau des textes, y compris l'annonce explicite de l'archivage.
- [x] Montée de stade et archivage par édition jouent la célébration ; rétrogradation non. *(inclut les décoches : aucune célébration quand le stade baisse)*
- [x] RG-20 : une ancienne carte passée à 4 (ou 10) quêtes reçoit nom, lore et illustration du stade, avec la même identité (`image_prompt_base`, voir RG-20) ; un échec laisse le bouton « Générer le stade ».
- [x] `last_activity_at` mis à jour à chaque opération. *(migration à appliquer avant déploiement, voir `ADR.md`)*
- [x] Trois états UI (loading, error, empty) sur chaque action ; navigation clavier et lecteur d'écran dans le mode édition.

## Hors périmètre

- Réordonnancement des quêtes et des sous-étapes (lot 2).
- Édition du matériel (le matériel reste informatif, voir US-02).
- Propagation d'un renommage ou d'une suppression vers Dodojo (voir RG-26).
