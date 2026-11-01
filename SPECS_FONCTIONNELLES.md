# 📑 Spécifications Fonctionnelles — Atrium

> **Statut (2026-11-01) :** en production (<https://atrium-lime.vercel.app/>) après le cycle de refonte : correctifs [#156](https://github.com/ouro84/atrium/issues/156), features [#158](https://github.com/ouro84/atrium/issues/158) à [#162](https://github.com/ouro84/atrium/issues/162) et Dodojo [#151](https://github.com/ouro84/atrium/issues/151), identité « atrium » jour/nuit, détourage des créatures et navigation ([#185](https://github.com/ouro84/atrium/issues/185) à [#189](https://github.com/ouro84/atrium/issues/189)), salles du musée ([#190](https://github.com/ouro84/atrium/issues/190) à [#197](https://github.com/ouro84/atrium/issues/197) : Exposition, Réserve, Panthéon, Atelier, Profil, Entrée et inspecteur), cartes à matières ([#153](https://github.com/ouro84/atrium/issues/153), [#215](https://github.com/ouro84/atrium/issues/215)) et performance visuelle ([#154](https://github.com/ouro84/atrium/issues/154)). Spec mise à jour par l'issue [#149](https://github.com/ouro84/atrium/issues/149) (cycle de refonte) à partir de l'inventaire fonctionnel [`docs/INVENTAIRE_FONCTIONNEL.md`](docs/INVENTAIRE_FONCTIONNEL.md) (#148). Les règles RG-19, RG-20 ([#158](https://github.com/ouro84/atrium/issues/158)), RG-21 ([#159](https://github.com/ouro84/atrium/issues/159)), RG-22 ([#160](https://github.com/ouro84/atrium/issues/160)) et RG-23 ([#161](https://github.com/ouro84/atrium/issues/161)) sont **implémentées** ; RG-25 et RG-26 sont **implémentées** (#151) ; RG-24 est **implémentée** ([#162](https://github.com/ouro84/atrium/issues/162)).

---

## 🎯 Vision du Produit
*Atrium* est un gestionnaire de projets personnels (Tech, Bricolage, Jardinage, etc.) solo, gamifié sous la forme d'un jeu de cartes à collectionner (inspiré de *Pokémon TCG Pocket*). Il fait office de recensement, de guide pédagogique (tutoriel et matériel) et de levier de motivation premium.

## 🔄 La Core Loop (Boucle Principale)
1. **L'Atelier :** L'utilisateur saisit un *Titre* et une *Catégorie*. Un LLM génère une fiche monstre complète, une liste de matériel requise et une To-Do list de quêtes tutorées.
2. **L'Exposition :** L'utilisateur gère ses projets actifs depuis son "Exposition" (maximum 5 cartes simultanées) ; les autres attendent dans la "Réserve".
3. **L'Évolution :** Cocher les quêtes fait évoluer la carte (RG-04), modifiant son nom, son lore et son visuel en direct.
4. **Le Panthéon :** À 100%, la carte rejoint définitivement le catalogue des projets terminés. La rareté donne à chaque carte sa matière et son reflet holographique, visibles dès sa création — indépendants de la complétion (voir RG-04a).

---

## 📖 User Stories — Parcours Critiques MVP

### US-01 — Création de carte
**Given** l'utilisateur est sur l'écran Atelier
**When** il saisit un Titre et une Catégorie (et éventuellement les « Consignes au graveur ») et valide
**Then** un appel LLM est déclenché côté serveur (`POST /api/generate`) → la carte générée (noms, lores, quêtes, sous-étapes, matériel, rareté, HP) est insérée en base avec le statut `HAND` s'il reste de la place dans l'Exposition, sinon `DECK` (**RG-01a**) → les illustrations sont lancées en arrière-plan (RG-10, RG-11) → le reveal (« l'Atelier du graveur », #194 : la carte est gravée sur sa plaque puis retournée) présente la carte → à la fin du reveal, l'utilisateur arrive sur l'Exposition ou sur la Réserve selon le statut → en cas d'échec LLM après retry, un message d'erreur s'affiche et aucune carte n'est créée.

### US-02 — Exposer une carte
**Given** l'Exposition contient moins de 5 cartes et l'utilisateur est sur l'écran Réserve
**When** il ouvre une carte en `DECK` (fiche en lecture seule) et clique sur « Exposer »
**Then** le statut de la carte passe à `HAND` → elle disparaît de la Réserve → elle apparaît dans l'Exposition → ses quêtes et sous-étapes redeviennent cochables (fin du gel RG-03) → son matériel reste **informatif, en lecture seule** (pas d'acquisition à cocher ; la colonne `materials.is_acquired` est inutilisée) → `last_activity_at` est remise à maintenant (RG-22).

### US-03 — Exposition pleine
**Given** l'Exposition contient exactement 5 cartes
**When** l'utilisateur est sur l'écran Réserve
**Then** dans la fiche, « Exposer » est indisponible et dessiné (« Exposer · complet », cadenas) avec sa raison écrite au-dessus et un lien vers l'Exposition → la salle n'affiche qu'un message « Exposition pleine — libère une place » avec un lien vers l'Exposition → sur l'Exposition, les cartes assoupies (RG-22) signalent les candidates à remiser. Aucune mise en avant générique des 5 cartes.

### US-04 — Progression et évolution
**Given** une carte est en `HAND` et l'utilisateur coche une quête dans l'Inspecteur de carte
**When** le nombre total de quêtes cochées atteint un seuil (4 ou 10)
**Then** le stade de la carte change (Base → Nv1 ou Nv1 → Nv2) → le nom et le lore affichés basculent vers les valeurs du nouveau stade → l'effet visuel de la carte est mis à jour → si le seuil n'est pas atteint, seule la progression s'incrémente.

### US-05 — Complétion et passage au Panthéon
**Given** une carte est en `HAND` avec N-1 quêtes cochées sur N
**When** l'utilisateur coche la dernière quête
**Then** toutes les quêtes sont cochées → le statut passe à `ARCHIVED` → la carte quitte l'Exposition → elle apparaît dans l'écran Panthéon avec son stade réel (Base/Nv1/Nv2 selon le nombre total de quêtes) et son habillage de rareté inchangé → l'Exposition libère un emplacement.

---

## 🛡️ Règles de Gestion (RG)

### Cycle de vie d'une carte

Les statuts possibles sont **exclusivement** : `DECK`, `HAND`, `ARCHIVED`. Pas d'état intermédiaire, pas d'état "abandonné".

```
[Création LLM] ── RG-01a : HAND si place, sinon DECK
     ↓
   DECK ──── exposition ────→ HAND ──── 100% cochées ────→ ARCHIVED (Panthéon, stade réel conservé)
     │                          │
  suppression               retour DECK
  définitive                (remise)
```

### Gestion de l'Exposition & Anti-Triche
* **RG-01 — Limite de l'Exposition :** L'état `HAND` ne peut contenir que 5 cartes simultanément au maximum.
* **RG-01a — Placement à la génération (issue #104) :** Une carte nouvellement générée est placée directement en `HAND` si l'Exposition contient moins de 5 cartes actives au moment de la génération, sinon elle part en `DECK` (Réserve) — comportement RG-02 inchangé pour le cas plein.
* **RG-02 — Exposition pleine :** Pour exposer une carte de la Réserve quand l'Exposition est pleine, l'utilisateur doit d'abord libérer un emplacement en **remisant une carte** (HAND → DECK) ou en **la complétant** (HAND → ARCHIVED à 100%). Il n'y a pas d'autre option — pas de suppression depuis l'Exposition.
* **RG-03 — Gel de la Réserve :** Une carte en état `DECK` a ses quêtes et son matériel gelés. Aucune interaction possible sans l'exposer. Garantie **côté serveur** (pas seulement par l'UI — correctif [#156](https://github.com/ouro84/atrium/issues/156)). La fiche d'une carte `DECK` s'ouvre depuis la Réserve en lecture seule : cases désactivées, ni édition, ni découpage, ni régénération complète ; seules « Exposer » et « Supprimer » y agissent ([#192](https://github.com/ouro84/atrium/issues/192)). **Rangement ([#191](https://github.com/ouro84/atrium/issues/191)) :** la Réserve est toujours rangée par catégorie, en chemises (de la plus garnie à la moins garnie, « Sans catégorie » en dernier) ; trois tris (récent d'abord, ancien d'abord, rareté SR → LR), un filtre par onglet de catégorie ; plus de « Grouper par catégorie » ni de tri par catégorie. Chaque carte repose dans sa pochette avec le nom du projet, l'avancement et les stades lisibles sans ouvrir la fiche.
* **RG-06 — Suppression :** Une carte ne peut être supprimée définitivement **que depuis la Réserve** (`DECK`) **ou le Panthéon** (`ARCHIVED`). Une carte en `HAND` (Exposition, projet actif) ne peut jamais être supprimée — RG-02 impose de la remiser ou de la compléter, pas de la supprimer. Une confirmation explicite est requise avant toute suppression (action définitive, sans corbeille). La suppression se lance depuis le menu « ⋯ » de la fiche (Réserve, Panthéon), puis confirmation. Une carte `ARCHIVED` est en lecture seule (aucune action de progression), sauf pour le journal photo (RG-23).
* **RG-07 — Sous-étapes de quête :** Une quête peut avoir 0..N sous-étapes (`quest_steps`), proposées par le LLM à la génération ou ajoutées ensuite (RG-19, RG-24).
  * **Avec sous-étapes :** `quests.is_completed` est **dérivé** — la quête est complète si et seulement si toutes ses sous-étapes sont cochées. C'est réversible : décocher une sous-étape décoche la quête. La quête n'est pas cochable directement.
  * **Sans sous-étape :** la quête se coche manuellement (comportement d'origine).
  * Le stade (RG-04) et l'archivage (RG-06) se calculent toujours sur `quests.is_completed` : cocher la dernière sous-étape de la dernière quête archive la carte.

### Génération LLM — Deux axes indépendants
* **RG-04a — La Rareté = Difficulté Technique, et habillage visuel :** La rareté est évaluée par le LLM selon le niveau de compétence requis pour réaliser le projet, **indépendamment du nombre d'étapes** — **sauf** si l'utilisateur la saisit à l'Atelier (champ « Consignes au graveur », ex-« Options avancées », issue #20) : la valeur saisie est alors **forcée** (écrase la sortie LLM) et injectée comme *hint* dans le prompt pour garder le lore/les noms cohérents. Le LLM ne décide que si le champ est vide.
  * `SR` — Facile, compétences courantes (ex: changer une ampoule).
  * `SSR` — Technique, demande de l'attention ou un apprentissage (ex: poser de l'enduit, monter une cuisine IKEA).
  * `UR` — Expert, risque d'erreur élevé ou outil spécialisé requis.
  * `LR` — Maîtrise rare, peu de gens peuvent le faire sans professionnel.

  La rareté pilote aussi un **habillage cosmétique**, indépendant du stade et de la progression ([issue #53](https://github.com/ouro84/atrium/issues/53), redessiné par [#153](https://github.com/ouro84/atrium/issues/153) puis [#215](https://github.com/ouro84/atrium/issues/215)) : la **matière et le gabarit du recto**. `SR` → alcôve de pierre ; `SSR` → porte d'acier brossé avec reflet holographique sur le cadre ; `UR` → porte d'argent à guillochis, illustration pleine hauteur ; `LR` → laque noire et moulure d'or, clef de voûte, rayon de lumière et créature en statue qui déborde du cadre. L'or est réservé à la LR. Visible dès la création de la carte (stade Base compris), sur tous les écrans où elle est rendue, sans dépendre d'une quête cochée, et identique de jour comme de nuit. `getShineTier` (`lib/card-evolution.ts`) garde les paliers historiques (`none` pour SR/SSR, `holo` pour UR, `holo-supreme` pour LR). Le reflet holographique suit le pointeur en plein écran, se démontre périodiquement dans la fiche et reste figé dans les grilles.

  > **RG-04c (issue #35)** : Le `type` (élément) n'est plus décidé par le LLM. Il est résolu depuis le référentiel `categories` (nom → élément figé) de l'utilisateur courant, géré via la section Catégories de `/profil` (issue #88). Une catégorie inconnue ou désactivée bloque la génération (400), avant tout appel LLM.

* **RG-04b — Le Nombre de Quêtes = Granularité du Projet :** Le LLM génère entre **3 et ~15 quêtes** selon le nombre d'étapes distinctes du projet, **indépendamment de sa difficulté**. Exemples : "Faire de l'enduit" → SSR mais 3 quêtes. "Monter une cuisine IKEA" → SSR mais 10–12 quêtes.
  * Le nombre de quêtes détermine les stades d'évolution accessibles (voir RG-04 ci-dessous).
  * Les deux axes sont orthogonaux : une carte peut être rare avec peu de quêtes, ou commune avec beaucoup.
  * La borne 3–15 ne s'applique qu'à la génération. Après création, l'utilisateur peut éditer ses quêtes entre **1 et 15** (RG-19).

### Cycle d'Évolution
* **RG-04 — Stades d'Évolution :** Le stade est déterminé par le **nombre absolu de quêtes cochées**, indépendamment du total :
  * `0 à 3 quêtes cochées` : Stade **Base** (Monstre initial).
  * `4 à 9 quêtes cochées` : Stade **Niveau 1** (Monstre intermédiaire).
  * `10+ quêtes cochées` : Stade **Niveau 2** (Monstre final).

  Il n'y a pas de 4e stade ([issue #53](https://github.com/ouro84/atrium/issues/53)). La complétion à 100% déclenche l'archivage (`status: ARCHIVED`, voir RG-06) mais n'altère pas le rendu visuel du stade : une carte archivée affiche son stade réel (Base/Nv1/Nv2 selon le nombre total de quêtes qu'elle avait).

  > **Conséquence directe :** le nombre total de quêtes plafonne les stades atteignables.
  > - 1–3 quêtes → Base uniquement (Nv1 et Nv2 inaccessibles)
  > - 4–9 quêtes → Base → Nv1 (Nv2 inaccessible)
  > - 10+ quêtes → Base → Nv1 → Nv2
  >
  > Depuis [#150](https://github.com/ouro84/atrium/issues/150), les 3 stades sont toujours générés, même s'ils ne sont pas encore atteignables, pour que l'édition des quêtes (RG-19) puisse les débloquer. Les anciennes cartes sans contenu Nv1/Nv2 le reçoivent à la demande (RG-20).

* **RG-05 — Points de Vie (HP) :** Les HP de la carte sont fixes et indexés sur le temps de travail estimé ($10 \text{ HP} = 1\text{ heure}$), évalués par le LLM — **sauf** si l'utilisateur saisit une durée à l'Atelier (« Consignes au graveur », ex-« Options avancées », issue #20) : alors `hp = round(durée_heures × 10)` **forcé** (durée décimale acceptée, ex. 1,5 h → 15 HP), et la durée est injectée comme *hint* dans le prompt. Le LLM ne décide que si le champ est vide. À l'écran, les points de vie s'écrivent **PV** (`40 PV`) ; la colonne reste `hp`.

### Isolation multi-utilisateur
* **RG-08 — Isolation par utilisateur :** Toute donnée utilisateur (`cards`, `quests`, `quest_steps`, `materials`, `categories`, `card_photos`, bucket `card-journal`, et `dodojo_connections`) est liée à `user_id = auth.uid()`, directement ou via sa carte. RLS active (policies `for all using/with check`). Aucune requête ne retourne les données d'un autre utilisateur. Insert sans session = refusé. Seule exception à l'usage de la session : la route cron `/api/cron/dodojo-sync` (clé service, ADR-09). Migration d'activation : PURGE complète de la table `cards` (suppression inconditionnelle — cascade sur `quests`/`materials`) avant activation de RLS ; les données v1 (`user_id` NULL) sont jetables.

### Référentiel des catégories
* **RG-09 — Référentiel des catégories (per-user, issue #88) :** Les catégories de projet sont gérées dans une table `categories`, scopée par utilisateur (`user_id`, RLS propriétaire — comme `cards`/`quests`/`materials`). Chaque catégorie a un nom unique par utilisateur, un élément associé (fixe) et un statut actif/inactif. Un nouvel utilisateur reçoit automatiquement une copie des 10 catégories par défaut à l'inscription (trigger sur `auth.users`). Seules les catégories actives de l'utilisateur courant apparaissent dans le select de l'Atelier. La carte stocke le **nom** de la catégorie (`cards.category`, sans FK) et l'élément résolu (`cards.type`). Supprimer ou désactiver une catégorie ne change pas les cartes existantes, mais empêche leur régénération complète (qui re-résout la catégorie). Les catégories ne se renomment pas.

### Illustrations de carte (issue #25)
* **RG-10 — Génération best-effort, jamais bloquante :** Contrairement au texte (règle « tout ou rien »), un échec de génération d'image n'empêche pas la création de la carte — `image_url_{stade}` reste `null`, la carte existe avec son texte complet. **Détourage (issue #188)** : juste après chaque génération, la créature est détourée par une clé chroma côté serveur (`lib/chroma-key.ts`) et stockée dans `cutout_url_{stade}` (WebP avec alpha). Le détourage est lui aussi best-effort : s'il échoue (fond non uni, premier plan hors bornes, upload en erreur), `cutout_url_{stade}` reste `null` et la fenêtre d'illustration affiche l'illustration brute, comme avant. La carte montre alors la créature détourée posée sur un **décor de type** (5 décors par type, tiré par hash de `card.id`, donc le même décor aux 3 stades). `image_url_{stade}` et `cutout_url_{stade}` s'écrivent toujours ensemble : régénérer une illustration invalide l'ancien détourage. Un lot local (BiRefNet, `scripts/cutout/`) détoure les stades restés sans détourage.
* **RG-11 — 3 illustrations par carte, un stade d'évolution :** Une carte possède 3 illustrations (`base`/`nv1`/`nv2`), lancées **juste après la création** de la carte, en arrière-plan (`after()`, issue #94) : la réponse de `/api/generate` n'attend pas les images, et le reveal interroge leur disponibilité. Pas de 4e illustration « shiny » : Shiny (issue #53) est un habillage CSS de rareté indépendant du stade, appliqué par-dessus l'illustration réelle — jamais une image séparée.
* **RG-12 — Indépendance par stade :** Chaque stade est généré et peut échouer indépendamment des autres. Un échec sur `nv2` n'affecte pas `base`/`nv1`.
* **RG-13 — Retry manuel par stade :** En cas d'échec, l'utilisateur peut déclencher un retry manuel par stade depuis l'Inspecteur, sans regénérer le texte ni les autres images. Visible uniquement quand le stade est débloqué (seuils RG-04) et son image encore absente.
* **RG-14 — Style visuel imposé :** Un suffixe de style fixe (rendu carte à collectionner, couleurs vives, composition centrée) est appliqué en code à chaque prompt d'illustration avant envoi au provider, indépendamment de ce que le LLM rédige — garantit une cohérence visuelle entre toutes les cartes. Depuis #188 le fond demandé est un fond chroma uni (clause dynamique selon le type, voir RG-15), pas un fond « plat contrastant ».

### Charte de design des créatures (issue #142)
* **RG-15** : La charte de design universelle des illustrations (silhouette, palette, vue, rendu, fond) est appliquée en code par `buildStyleSuffix` (`lib/image-gen.ts`), jamais déléguée au LLM. Le fond est un **fond chroma uni** (vert `#00FF00`, magenta `#FF00FF` pour le type Plante), ni sol ni ombre portée (issue #188) : c'est ce qui permet de détourer la créature par clé chroma.
* **RG-16** : La famille (`animal-reel` | `animal-fantastique` | `objet-mecanique` | `mineral-elemental`) et le registre (`mignon` | `brut` | `noble`) de la créature sont tirés en code par hash stable de `(titre du projet, élément)` (`resolveCreatureDesign`, `lib/creature-design.ts`), surchargeables par l'utilisateur via les « Consignes au graveur » de l'Atelier et persistés dans `cards.origin_creature_family` / `origin_creature_register`. Le LLM choisit uniquement l'archétype parmi les 3 de la case résolue.
* **RG-17** : `creature_identity` est générée une seule fois par le LLM et fusionnée en code dans `image_prompt_base` / `_nv1` / `_nv2` à l'insert. Une carte conserve son identité pour toute sa vie, même si la charte est révisée.
* **RG-18** : Le curseur base → nv2 est relatif au registre : trois courbes distinctes, pas une progression unique du mignon vers l'imposant.

---

## ✨ Nouvelles features (cycle de refonte, #149)

Chaque feature a une fiche détaillée (parcours, textes, modèle de données, critères d'acceptation). Les RG ci-dessous en sont le résumé normatif ; **la fiche fait foi pour le détail**.

**Ordre d'exécution du cycle :** [#156](https://github.com/ouro84/atrium/issues/156) (fix) et [#150](https://github.com/ouro84/atrium/issues/150) (GLM + 3 stades) en parallèle → A → B → F → D → Dodojo [#151](https://github.com/ouro84/atrium/issues/151) → E → [#152](https://github.com/ouro84/atrium/issues/152) → [#153](https://github.com/ouro84/atrium/issues/153) → [#154](https://github.com/ouro84/atrium/issues/154) → [#155](https://github.com/ouro84/atrium/issues/155).

| Feature | Fiche | RG |
|---|---|---|
| A — Édition des quêtes après création | [`docs/features/edition-quetes.md`](docs/features/edition-quetes.md) | RG-19, RG-20 |
| B — Vue « Prochaines quêtes » (à l'essai) | [`docs/features/prochaines-quetes.md`](docs/features/prochaines-quetes.md) | RG-21 |
| F — Cartes assoupies | [`docs/features/cartes-assoupies.md`](docs/features/cartes-assoupies.md) | RG-22 |
| D — Journal photo par carte | [`docs/features/journal-photo.md`](docs/features/journal-photo.md) | RG-23 |
| E — Découpage IA d'une quête | [`docs/features/decoupage-ia.md`](docs/features/decoupage-ia.md) | RG-24 |
| Dodojo — envoi et synchro retour | [`docs/features/dodojo.md`](docs/features/dodojo.md) | RG-25, RG-26 |
| Réserve en chemises par catégorie ([#191](https://github.com/ouro84/atrium/issues/191), [#192](https://github.com/ouro84/atrium/issues/192)) | [`docs/features/reserve-chemises.md`](docs/features/reserve-chemises.md) | RG-03 (rangement), RG-06 |

Non retenues : liste d'achats / matériel interactif (le matériel reste informatif, US-02) ; notifications push (contredit `PRODUCT.md`).

### Édition
* **RG-19 — Édition des quêtes** *(implémentée, #158)* **:** En `HAND` uniquement (vérifié côté serveur), l'utilisateur ajoute, renomme et supprime quêtes et sous-étapes ; chaque opération est enregistrée immédiatement. Une carte compte entre **1 et 15 quêtes**. Le stade (RG-04) et l'état dérivé (RG-07) sont recalculés honnêtement, rétrogradation comprise ; si toutes les quêtes deviennent cochées, la carte est archivée (la confirmation l'annonce). Supprimer une quête est toujours confirmé. Pas de réordonnancement.
* **RG-20 — Stades à la demande** *(implémentée, #158)* **:** Sur une ancienne carte sans contenu Nv1/Nv2, quand un ajout de quête rend un stade atteignable (total de quêtes ≥ 4 ou ≥ 10), son nom, son lore et son illustration sont générés en arrière-plan avec la même identité de créature (RG-17) ; la génération est replanifiée à chaque ajout tant que le stade reste atteignable et absent. Best-effort : en cas d'échec, bouton « Générer le stade ». Pas de backfill global. **Identité = `image_prompt_base` en entier (décision #158)** : `creature_identity` n'étant stockée nulle part, le prompt de base complet tient lieu d'identité (vide sur les très anciennes cartes : le stade est alors décrit sans identité imposée).

### Pilotage
* **RG-21 — Prochaines quêtes (à l'essai)** *(implémentée, #159, réécrite par #190)* **:** Un cartel sous chaque carte de `/exposition` porte la prochaine action de la carte `HAND` (première sous-étape non cochée de la première quête non cochée, ou la quête elle-même), libellée par le titre du projet ; sur téléphone, un tiroir « Prochaines quêtes », fermé par défaut, les réunit (le bandeau repliable de #159 est remplacé, plus de mémorisation `localStorage`). Un tap sur la case coche sans ouvrir l'inspecteur (optimiste, Server Actions existantes) ; célébration seulement sur changement de stade ou archivage, sinon toast « Cochée : {libellé} · Annuler ». Réévalué après 2 semaines d'usage. Célébration sur la carte de la grille (la carte archivée y reste le temps de l'animation), toast sans « Annuler ». Comme toute coche, elle met à jour `last_activity_at` (RG-22, #160).
* **RG-22 — Activité et cartes assoupies** *(implémentée, #160)* **:** `cards.last_activity_at` est mise à jour à chaque coche ou décoche, édition (RG-19, RG-24), ajout de photo (RG-23), synchro Dodojo (RG-26) et passage `DECK` → `HAND` ; initialisée à la création. Une carte `HAND` sans activité depuis **14 jours** est **assoupie** : projecteur éteint et fiche « Assoupie · N j » (jamais de désaturation, #190), « Remiser » mis en avant dans l'inspecteur. Aucune action automatique, aucune notification ; `prefers-reduced-motion` respecté.

### Mémoire du projet
* **RG-23 — Journal photo :** Onglet « Journal » de l'inspecteur (Exposition et Panthéon ; consultable sans écriture depuis la Réserve). Ajout, légende et suppression en `HAND` et en `ARCHIVED`, jamais en `DECK`. **12 photos max** par carte, légende optionnelle (≤ 280 caractères), compression côté client (WebP, 1600 px max). Bucket privé, URL signées, RLS par propriétaire. Supprimer la carte supprime ses photos ; la régénérer les conserve.

### Assistance IA
* **RG-24 — Découpage IA** *(implémentée, #162)* **:** Sur une quête non cochée et sans sous-étape d'une carte `HAND`, le LLM propose **2 à 5** sous-étapes dans une prévisualisation éditable ; rien n'est enregistré avant validation par l'utilisateur.

### Dodojo
* **RG-25 — Envoi vers Dodojo** *(implémentée, #151)* **:** Connexion OAuth 2.1 (client MCP, enregistrement dynamique, PKCE) depuis `/profil` ; tokens chiffrés (AES-GCM) côté serveur. Depuis une carte `HAND`, une quête ou une sous-étape non cochée s'envoie comme tâche Dodojo (une quête avec sous-étapes devient tâche + sous-tâches, sous-étapes cochées exclues). Titre `<tâche> · <titre du projet>`, 140 caractères max. Échec partiel reprenable ; renvoi confirmé (doublons définitifs côté Dodojo).
* **RG-26 — Synchro retour** *(implémentée, #151)* **:** Chaque soir (cron `0 21 * * *` UTC) et à la demande, Atrium coche les éléments cochés dans Dodojo : coche seulement, ids envoyés par Atrium seulement, feuilles seulement, cartes `HAND` seulement ; archivage et montée de stade appliqués. Environ 20 % de cas manqués acceptés.

---

## 🗄️ Modèle de Données (Database)

> **Règle de calcul de la progression :** La progression d'une carte n'est **jamais stockée** en base. Elle est calculée à la volée depuis la table `quests` : `quests_completed / quests_total`. Le stade d'évolution (RG-04) est dérivé du count de `is_completed = true`. Stocker cette valeur créerait deux sources de vérité susceptibles de diverger. De même, l'état « assoupie » (RG-22) est dérivé de `last_activity_at`, jamais stocké.


### 1. Table `cards`
* `id` : UUID (Primary Key)
* `user_id` : UUID **NOT NULL** — FK vers `auth.users`, défaut `auth.uid()`. RLS active (RG-08).
* `status` : TEXT (`'HAND'`, `'DECK'`, `'ARCHIVED'`)
* `type` : TEXT (`'METAL'`, `'EARTH'`, `'PLANT'`, `'FIRE'`, `'WATER'`, `'LIGHTNING'`) — résolu depuis la catégorie (RG-04c)
* `rarity` : TEXT (`'SR'`, `'SSR'`, `'UR'`, `'LR'`)
* `hp` : INTEGER (temps estimé × 10)
* `category` : TEXT — nom de la catégorie d'origine, sans FK (RG-09)
* **Contenu évolutif :** `name_base`, `lore_base` (requis) ; `name_nv1`, `lore_nv1`, `name_nv2`, `lore_nv2` (nullables : anciennes cartes, voir RG-20)
* **Attaques :** `attack_1_name`, `attack_1_dmg` (requis) ; `attack_2_name`, `attack_2_dmg` (nullables)
* **Illustrations (RG-10 à RG-17) :** `image_prompt_base` (requis, `creature_identity` fusionnée), `image_prompt_nv1`, `image_prompt_nv2`, `image_url_base`, `image_url_nv1`, `image_url_nv2` (bucket public `card-art`) ; `cutout_url_base`, `cutout_url_nv1`, `cutout_url_nv2` (nullables, détourage WebP, toujours écrites avec l'`image_url` du même stade, RG-10, migration `20261016120000_card_cutouts.sql`)
* **Origine (saisie Atelier, sert à la régénération) :** `origin_title`, `origin_rarity_override`, `origin_duration_hours`, `origin_comment`, `origin_creature_family`, `origin_creature_register`
* `created_at` : TIMESTAMPTZ
* `archived_at` : TIMESTAMPTZ — date d'archivage (tri du Panthéon, date d'achèvement affichée sur la plaque ; la durée du projet = `archived_at − created_at`, calculée à l'affichage, jamais stockée)
* `last_activity_at` : TIMESTAMPTZ NOT NULL, défaut `now()` — créée par [#158](https://github.com/ouro84/atrium/issues/158) (migration `20261013120000_cards_last_activity_at.sql`), mise à jour par l'édition des quêtes (RG-19) et le découpage IA (RG-24), les coches, l'ajout de photo (RG-23), la synchro Dodojo (RG-26), le passage `DECK` → `HAND` et la régénération complète ([#160](https://github.com/ouro84/atrium/issues/160), RG-22)

### 2. Table `quests`
* `id` : UUID (Primary Key)
* `card_id` : UUID (FK vers `cards`, `on delete cascade`)
* `title` : TEXT (Nom de la tâche)
* `instruction_details` : TEXT (Le tutoriel / guide textuel détaillé de l'étape)
* `sequence_order` : INTEGER (Ordre d'exécution)
* `is_completed` : BOOLEAN (Default: false) — dérivé des sous-étapes si la quête en a (RG-07)
* `dodojo_task_id` : TEXT, `dodojo_sent_at` : TIMESTAMPTZ, `synced_from_dodojo_at` : TIMESTAMPTZ — (RG-25/26, #151)

### 3. Table `quest_steps` (RG-07)
* `id` : UUID (Primary Key)
* `quest_id` : UUID (FK vers `quests`, `on delete cascade`)
* `sequence_order` : INTEGER
* `label` : TEXT
* `is_completed` : BOOLEAN (Default: false)
* `dodojo_task_id` : TEXT, `dodojo_sent_at` : TIMESTAMPTZ, `synced_from_dodojo_at` : TIMESTAMPTZ — (RG-25/26, #151)

### 4. Table `materials`
* `id` : UUID (Primary Key)
* `card_id` : UUID (FK vers `cards`, `on delete cascade`)
* `name` : TEXT (Nom de l'outil ou composant)
* `quantity` : TEXT (ex: "2", "1L", "Sacs de 25kg")
* `is_acquired` : BOOLEAN (Default: false) — **inutilisée** : le matériel est informatif (US-02), aucune action ne l'écrit (la liste du matériel de la fiche la lit encore pour barrer un élément acquis, toujours faux en pratique). Suppression de la colonne prévue au lot 2.

### 5. Table `categories` (RG-09)
* `id` : UUID (Primary Key)
* `user_id` : UUID NOT NULL (FK vers `auth.users`, `on delete cascade`) — **sans défaut `auth.uid()`** : tout insert le passe explicitement
* `name` : TEXT — unique par utilisateur (`unique (user_id, name)`)
* `element` : TEXT (mêmes valeurs que `cards.type`)
* `is_active` : BOOLEAN
* `created_at` : TIMESTAMPTZ

### 6. Table `card_photos` — *(implémentée, #161, RG-23)*
`id`, `card_id` (FK `cards`, cascade), `user_id`, `storage_path`, `caption` (≤ 280), `width`, `height`, `created_at`. Bucket privé `card-journal`. Détail : [`docs/features/journal-photo.md`](docs/features/journal-photo.md).

### 7. Table `dodojo_connections` — (RG-25, #151)
Une ligne par utilisateur : `user_id`, `client_id`, `access_token_enc`, `refresh_token_enc`, `expires_at`, `status` (`connected` | `reconnect`), `last_synced_at`, `created_at`, `updated_at`. Détail : [`docs/features/dodojo.md`](docs/features/dodojo.md).

---

## 🤖 Génération LLM — Schéma de Sortie JSON

Le LLM est appelé côté serveur en mode JSON avec un schéma typé (`RESPONSE_SCHEMA`, `lib/llm-card.ts`) : une cascade de modèles Gemini, puis GLM (z.ai) en dernier secours ([#150](https://github.com/ouro84/atrium/issues/150), ADR-04). Gemini reçoit le schéma en `responseSchema` ; GLM, qui n'accepte que le mode `json_object`, le reçoit dans le prompt. Depuis #150 les 3 stades sont obligatoires. La réponse est validée en code (`validateGeneratedCard`) : tout écart de format déclenche un retry sur le même modèle, puis le modèle suivant, puis une erreur — aucune carte partielle n'est écrite en base.

Le LLM **ne fournit pas** : le `type` (résolu depuis la catégorie, RG-04c), la famille et le registre de la créature (tirés en code, RG-16).

```json
{
  "card": {
    "rarity": "SSR",
    "hp": 80,
    "name_base": "Le Titan des Plans",
    "lore_base": "Un colosse encore à l'état brut, ses boulons non serrés grincent à chaque mouvement.",
    "name_nv1": "L'Assembleur Méthodique",
    "lore_nv1": "Sa structure prend forme. Chaque tiroir clipse avec la précision d'un horloger.",
    "name_nv2": "La Cuisine Forgée",
    "lore_nv2": "Monument domestique. On dit que ses portes ne claquent jamais.",
    "attack_1_name": "Coup de Perceuse",
    "attack_1_dmg": 30,
    "attack_2_name": "Serrage Final",
    "attack_2_dmg": 50,
    "creature_identity": "A stocky iron golem with drawer-shaped plates and a blueprint-blue glow",
    "image_prompt_base": "…",
    "image_prompt_nv1": "…",
    "image_prompt_nv2": "…"
  },
  "quests": [
    {
      "sequence_order": 1,
      "title": "Vider et préparer la pièce",
      "instruction_details": "Démonter l'ancienne cuisine si présente. Dégager 1m² minimum autour de la zone de travail.",
      "steps": [
        { "sequence_order": 1, "label": "Débrancher l'électroménager" },
        { "sequence_order": 2, "label": "Démonter les meubles hauts" }
      ]
    },
    { "sequence_order": 2, "title": "Contrôler la livraison", "instruction_details": "Cocher chaque colis contre le bon de commande. Signaler tout manquant avant de signer." }
  ],
  "materials": [
    { "name": "Perceuse visseuse", "quantity": "1" },
    { "name": "Niveau à bulle", "quantity": "1" },
    { "name": "Chevilles Molly", "quantity": "20" }
  ]
}
```

> **Règles de validation avant insertion en base :**
> - `rarity` ∈ `['SR', 'SSR', 'UR', 'LR']`
> - `hp` > 0
> - `creature_identity` et `image_prompt_base` non vides
> - `quests` : entre 3 et 15 items, chacun avec `sequence_order`, `title`, `instruction_details` ; `steps` optionnel (0..N, chacun avec `sequence_order`, `label`)
> - `materials` : au moins 1 item
> - `name_nv1` / `lore_nv1` / `name_nv2` / `lore_nv2` / `image_prompt_nv1` / `image_prompt_nv2` : **obligatoires** (3 stades toujours générés depuis #150)

### Formulaire avancé — forçage utilisateur (issue #20, #142)

L'écran Atelier (l'établi du graveur, #194) expose une section repliable « Consignes au graveur » (ex-« Options avancées », mêmes champs, même corps de requête) avec des champs **optionnels** :

| Champ (libellé à l'écran) | Effet si renseigné | Fallback si vide |
|-------|--------------------|------------------|
| **Rareté** (tuiles SR/SSR/UR/LR) | Écrase `card.rarity` + hint prompt (RG-04a) | LLM décide |
| **Durée** (heures, > 0 ; curseur à l'heure ou saisie exacte au pas de 0,5) | `hp = round(durée × 10)` forcé + hint prompt (RG-05) | LLM décide |
| **Commentaire** (« Un mot au graveur », texte libre, ≤ 500 car.) | Injecté comme *hint* dans le prompt | — |
| **Famille** (« Créature ») / **Registre** de la créature | Remplace le tirage par hash (RG-16) | Tirage par hash |

> **Ordre d'application :** `app/api/generate/route.ts` valide les champs avancés (400 si rareté hors domaine, durée ≤ 0, commentaire > 500 car.) **avant** tout appel LLM, puis passe les options au générateur. Le forçage (`applyOverrides`) est appliqué **après génération, avant la validation du schéma** — un HP/rareté forcé garantit une carte conforme au schéma même si le LLM a dérivé. Les champs absents (non envoyés par le front) laissent le comportement LLM strictement inchangé.
