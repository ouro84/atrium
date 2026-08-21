# 📑 Spécifications Fonctionnelles — Atrium

> **Statut :** MVP v1 implémenté — branch `feat/sprint-0-foundations`, déployé sur Vercel

---

## 🎯 Vision du Produit
*Atrium* est un gestionnaire de projets personnels (Tech, Bricolage, Jardinage, etc.) solo, gamifié sous la forme d'un jeu de cartes à collectionner (inspiré de *Pokémon TCG Pocket*)[cite: 1]. Il fait office de recensement, de guide pédagogique (tutoriel et matériel) et de levier de motivation premium[cite: 1].

## 🔄 La Core Loop (Boucle Principale)
1. **L'Invocation :** L'utilisateur saisit un *Titre* et une *Catégorie*. Un LLM génère une fiche monstre complète, une liste de matériel requise et une To-Do list de quêtes tutorées.
2. **L'Exposition :** L'utilisateur gère ses projets actifs depuis son "Exposition" (maximum 5 cartes simultanées).
3. **L'Évolution :** Cocher les quêtes fait gagner de l'XP à la carte, modifiant son nom, son lore et son visuel en direct.
4. **Le Panthéon :** À 100%, la carte rejoint définitivement le classeur des projets terminés. Les cartes de rareté UR/LR portent un habillage holographique (Holo/Holo Suprême), visible dès leur création — indépendant de la complétion (voir RG-04a, issue #53).

---

## 📖 User Stories — Parcours Critiques MVP

### US-01 — Création de carte
**Given** l'utilisateur est sur l'écran Atelier  
**When** il saisit un Titre et une Catégorie et valide  
**Then** un appel Gemini Flash est déclenché côté serveur → la carte générée (nom, lore, quêtes, matériel, rareté, HP) est insérée en base avec le statut `DECK` → l'utilisateur est redirigé vers la Réserve où la nouvelle carte est visible → en cas d'échec LLM après retry, un message d'erreur s'affiche et aucune carte n'est créée.

### US-02 — Exposer une carte
**Given** l'Exposition contient moins de 5 cartes et l'utilisateur est sur l'écran Réserve  
**When** il clique sur "Exposer" sur une carte en `DECK`  
**Then** le statut de la carte passe à `HAND` → elle disparaît de la Réserve → elle apparaît dans l'Exposition → ses quêtes et son matériel sont dégelés et interactifs.

### US-03 — Exposition pleine
**Given** l'Exposition contient exactement 5 cartes  
**When** l'utilisateur tente d'exposer une carte depuis la Réserve  
**Then** l'action est bloquée → un message indique que l'Exposition est pleine et qu'il faut libérer un emplacement → les boutons "Remiser" sur les cartes en Exposition deviennent visuellement mis en avant.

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
[Création LLM]
     ↓
   DECK ──── exposition ────→ HAND ──── 100% cochées ────→ ARCHIVED (Panthéon, stade réel conservé)
     │                          │
  suppression               retour DECK
  définitive                (remise)
```

### Gestion de l'Exposition & Anti-Triche
* **RG-01 — Limite de l'Exposition :** L'état `HAND` ne peut contenir que 5 cartes simultanément au maximum.
* **RG-02 — Exposition pleine :** Pour exposer une carte de la Réserve quand l'Exposition est pleine, l'utilisateur doit d'abord libérer un emplacement en **remisant une carte** (HAND → DECK) ou en **la complétant** (HAND → ARCHIVED à 100%). Il n'y a pas d'autre option — pas de suppression depuis l'Exposition.
* **RG-01a — Placement à la génération (issue #104) :** Une carte nouvellement générée est placée directement en `HAND` si l'Exposition contient moins de 5 cartes actives au moment de la génération, sinon elle part en `DECK` (Réserve) — comportement RG-02 inchangé pour le cas plein.
* **RG-03 — Gel de la Réserve :** Une carte en état `DECK` a ses quêtes et son matériel gelés. Aucune interaction possible sans l'exposer.
* **RG-06 — Suppression :** Une carte ne peut être supprimée définitivement **que depuis la Réserve** (`DECK`) **ou le Panthéon** (`ARCHIVED`). Une carte en `HAND` (Exposition, projet actif) ne peut jamais être supprimée — RG-02 impose de la remiser ou de la compléter, pas de la supprimer. Une confirmation explicite est requise avant toute suppression (action définitive, sans corbeille).

### Génération LLM — Deux axes indépendants
* **RG-04a — La Rareté = Difficulté Technique, et habillage visuel :** La rareté est évaluée par le LLM selon le niveau de compétence requis pour réaliser le projet, **indépendamment du nombre d'étapes** — **sauf** si l'utilisateur la saisit à l'Atelier (champ « Options avancées », issue #20) : la valeur saisie est alors **forcée** (écrase la sortie LLM) et injectée comme *hint* dans le prompt pour garder le lore/les noms cohérents. Le LLM ne décide que si le champ est vide.
  * `SR` — Facile, compétences courantes (ex: changer une ampoule).
  * `SSR` — Technique, demande de l'attention ou un apprentissage (ex: poser de l'enduit, monter une cuisine IKEA).
  * `UR` — Expert, risque d'erreur élevé ou outil spécialisé requis.
  * `LR` — Maîtrise rare, peu de gens peuvent le faire sans professionnel.

  La rareté pilote aussi un **habillage cosmétique**, indépendant du stade et de la progression ([issue #53](https://github.com/ouro84/atrium/issues/53)) : `SR`/`SSR` → aucun habillage ; `UR` → habillage **Holo** ; `LR` → habillage **Holo Suprême** (aura à deux couches + parallaxe). Visible dès la création de la carte (stade Base compris), sur tous les écrans où elle est rendue, sans dépendre d'une quête cochée. Voir `getShineTier` (`lib/card-evolution.ts`).

  > **RG-04c (issue #35)** : Le `type` (élément) n'est plus décidé par le LLM. Il est résolu depuis le référentiel `categories` (nom → élément figé) de l'utilisateur courant, géré via la section Catégories de `/profil` (issue #88). Une catégorie inconnue ou désactivée bloque la génération (400), avant tout appel LLM.

* **RG-04b — Le Nombre de Quêtes = Granularité du Projet :** Le LLM génère entre **3 et ~15 quêtes** selon le nombre d'étapes distinctes du projet, **indépendamment de sa difficulté**. Exemples : "Faire de l'enduit" → SSR mais 3 quêtes. "Monter une cuisine IKEA" → SSR mais 10–12 quêtes.
  * Le nombre de quêtes détermine les stades d'évolution accessibles (voir RG-04 ci-dessous).
  * Les deux axes sont orthogonaux : une carte peut être rare avec peu de quêtes, ou commune avec beaucoup.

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

* **RG-05 — Points de Vie (HP) :** Les HP de la carte sont fixes et indexés sur le temps de travail estimé ($10 \text{ HP} = 1\text{ heure}$), évalués par le LLM — **sauf** si l'utilisateur saisit une durée à l'Atelier (« Options avancées », issue #20) : alors `hp = round(durée_heures × 10)` **forcé** (durée décimale acceptée, ex. 1,5 h → 15 HP), et la durée est injectée comme *hint* dans le prompt. Le LLM ne décide que si le champ est vide.

### Isolation multi-utilisateur
* **RG-08 — Isolation par utilisateur :** Toute `card` / `quest` / `material` est liée à `user_id = auth.uid()`. RLS active sur les 3 tables (policies `for all using/with check`). Aucune requête ne retourne les données d'un autre utilisateur. Insert sans session = refusé. Migration d'activation : PURGE complète de la table `cards` (suppression inconditionnelle — cascade sur `quests`/`materials`) avant activation de RLS ; les données v1 (`user_id` NULL) sont jetables.

### Référentiel des catégories
* **RG-09 — Référentiel des catégories (per-user, issue #88) :** Les catégories de projet sont gérées dans une table `categories`, scopée par utilisateur (`user_id`, RLS propriétaire — comme `cards`/`quests`/`materials`). Chaque catégorie a un nom unique par utilisateur, un élément associé (fixe) et un statut actif/inactif. Un nouvel utilisateur reçoit automatiquement une copie des 10 catégories par défaut à l'inscription (trigger sur `auth.users`). Seules les catégories actives de l'utilisateur courant apparaissent dans le select de l'Atelier. Aucune FK depuis `cards` — la catégorie n'est jamais persistée sur une carte, seul l'élément résultant l'est.

### Illustrations de carte (issue #25)
* **RG-10 — Génération best-effort, jamais bloquante :** Contrairement au texte (règle « tout ou rien »), un échec de génération d'image n'empêche pas la création de la carte — `image_url_{stade}` reste `null`, la carte existe avec son texte complet.
* **RG-11 — 3 illustrations par carte, un stade d'évolution :** Une carte possède 3 illustrations (`base`/`nv1`/`nv2`), générées **au moment de la création** (même timing que le texte). Pas de 4e illustration « shiny » : Shiny (issue #53) est un habillage CSS de rareté indépendant du stade, appliqué par-dessus l'illustration réelle — jamais une image séparée.
* **RG-12 — Indépendance par stade :** Chaque stade est généré et peut échouer indépendamment des autres. Un échec sur `nv2` n'affecte pas `base`/`nv1`.
* **RG-13 — Retry manuel par stade :** En cas d'échec, l'utilisateur peut déclencher un retry manuel par stade depuis l'Inspecteur, sans regénérer le texte ni les autres images. Visible uniquement quand le stade est débloqué (seuils RG-04) et son image encore absente.
* **RG-14 — Style visuel imposé :** Un suffixe de style fixe (rendu carte à collectionner, couleurs vives, composition centrée) est appliqué en code à chaque prompt d'illustration avant envoi au provider, indépendamment de ce que le LLM rédige — garantit une cohérence visuelle entre toutes les cartes.

### Charte de design des créatures (issue #142)
* **RG-15** : La charte de design universelle des illustrations (silhouette, palette, vue, rendu, fond) est appliquée en code par `buildStyleSuffix` (`lib/image-gen.ts`), jamais déléguée au LLM.
* **RG-16** : La famille (`animal-reel` | `animal-fantastique` | `objet-mecanique` | `mineral-elemental`) et le registre (`mignon` | `brut` | `noble`) de la créature sont tirés en code par hash stable de `(titre du projet, élément)` (`resolveCreatureDesign`, `lib/creature-design.ts`), surchargeables par l'utilisateur via « Options avancées » du Labo et persistés dans `cards.origin_creature_family` / `origin_creature_register`. Le LLM choisit uniquement l'archétype parmi les 3 de la case résolue.
* **RG-17** : `creature_identity` est générée une seule fois par le LLM et fusionnée en code dans `image_prompt_base` / `_nv1` / `_nv2` à l'insert. Une carte conserve son identité pour toute sa vie, même si la charte est révisée.
* **RG-18** : Le curseur base → nv2 est relatif au registre : trois courbes distinctes, pas une progression unique du mignon vers l'imposant.

---

## 🗄️ Modèle de Données (Database)

> **Règle de calcul de la progression :** La progression d'une carte n'est **jamais stockée** en base. Elle est calculée à la volée depuis la table `quests` : `quests_completed / quests_total`. Le stade d'évolution (RG-04) est dérivé du count de `is_completed = true`. Stocker cette valeur créerait deux sources de vérité susceptibles de diverger.

### 1. Table `cards`
* `id` : UUID (Primary Key)
* `user_id` : UUID **NOT NULL** — FK vers `auth.users`, défaut `auth.uid()`. RLS active (RG-08) : isolation par utilisateur, aucune requête ne retourne les données d'un autre. (Depuis issue #19 ; auparavant nullable/anonyme en v1.)
* `status` : TEXT (`'HAND'`, `'DECK'`, `'ARCHIVED'`)
* `type` : TEXT (`'METAL'`, `'EARTH'`, `'PLANT'`, etc.)
* `rarity` : TEXT (`'SR'`, `'SSR'`, `'UR'`, `'LR'`)
* `hp` : INTEGER (Temps estimé * 10)
* `image_prompt` : TEXT (Pour la future V2 Nano Banana)
* **Contenu Évolutif (JSON ou colonnes) :**
  * Stade Base : `name_base`, `lore_base`
  * Stade Niveaux 1 & 2 : `name_nv1`, `lore_nv1`, `name_nv2`, `lore_nv2`
  * Attaques : `attack_1_name`, `attack_1_dmg`, `attack_2_name`, `attack_2_dmg`

### 2. Table `quests`
* `id` : UUID (Primary Key)
* `card_id` : UUID (Foreign Key vers `cards`)
* `title` : TEXT (Nom de la tâche)
* `instruction_details` : TEXT (Le tutoriel / guide textuel détaillé de l'étape)
* `sequence_order` : INTEGER (Ordre d'exécution)
* `is_completed` : BOOLEAN (Default: false)

### 3. Table `materials`
* `id` : UUID (Primary Key)
* `card_id` : UUID (Foreign Key vers `cards`)
* `name` : TEXT (Nom de l'outil ou composant)
* `quantity` : TEXT (ex: "2", "1L", "Sacs de 25kg")
* `is_acquired` : BOOLEAN (Default: false)

---

## 🤖 Génération LLM — Schéma de Sortie JSON

L'API Gemini Flash est appelée en mode JSON strict (`response_mime_type: "application/json"` **+** `responseSchema` JSON Schema typé — les deux sont obligatoires). Le schéma attendu en réponse est le suivant. Tout écart de format doit déclencher une erreur — aucune carte partielle n'est écrite en base.

```json
{
  "card": {
    "type": "METAL",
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
    "image_prompt": "A massive metallic kitchen monster assembling itself, bolts flying, blueprint aesthetic, epic fantasy card art"
  },
  "quests": [
    { "sequence_order": 1, "title": "Vider et préparer la pièce", "instruction_details": "Démonter l'ancienne cuisine si présente. Dégager 1m² minimum autour de la zone de travail." },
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
> - `type` ∈ valeurs d'éléments définis (METAL, EARTH, PLANT, etc.)
> - `hp` > 0
> - `quests` : entre 3 et 15 items, chacun avec `sequence_order`, `title`, `instruction_details`
> - `materials` : au moins 1 item
> - Si `name_nv1` / `name_nv2` sont absents (projet < 4 quêtes) → champs `null` acceptés

### Formulaire avancé — forçage utilisateur (issue #20)

L'écran Atelier expose une section repliée « Options avancées » avec 3 champs **optionnels** :

| Champ | Effet si renseigné | Fallback si vide |
|-------|--------------------|------------------|
| **Rareté** (select SR/SSR/UR/LR) | Écrase `card.rarity` + hint prompt (RG-04a) | LLM décide |
| **Durée** (heures, > 0, décimales OK) | `hp = round(durée × 10)` forcé + hint prompt (RG-05) | LLM décide |
| **Commentaire** (texte libre, ≤ 500 car.) | Injecté comme *hint* dans le prompt | — |

> **Ordre d'application :** `app/api/generate/route.ts` valide les champs avancés (400 si rareté hors domaine, durée ≤ 0, commentaire > 500 car.) **avant** tout appel LLM, puis passe les options à `generateCard`. Le forçage (`applyOverrides`, `lib/gemini.ts`) est appliqué **après génération, avant `validateGeneratedCard`** — un HP/rareté forcé garantit une carte conforme au schéma même si le LLM a dérivé. Les champs absents (non envoyés par le front) laissent le comportement LLM strictement inchangé.