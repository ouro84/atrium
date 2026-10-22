# Inventaire fonctionnel — Atrium

> Issue [#148](https://github.com/ouro84/atrium/issues/148) — étape 1/8 du cycle de refonte.
> Photographie du code au commit `efe6b26` (2026-10-12).
> Ce document est un **constat** : aucune suppression ni correction de code n'est faite ici. Les statuts « refondre » / « supprimer » sont traités par des issues dédiées, créées dans [#149](https://github.com/ouro84/atrium/issues/149) (nouvelles features) ou dans l'issue de durcissement [#156](https://github.com/ouro84/atrium/issues/156) (défauts, voir §4).

## Légende

| Colonne | Valeurs |
|---|---|
| **Nature** | `user` (action visible de l'utilisateur) · `tech` (route/endpoint technique, infra) · `dev` (outillage de développement, jamais en prod) |
| **Statut** | ✅ **conserver** · 🔧 **refondre** (comportement à corriger ou à faire évoluer) · 🗑️ **supprimer** |

---

## 1. Inventaire par écran

### 1.1 Transverse — layout, navigation, PWA

| Route | Action | Comportement actuel | RG | Server Action / endpoint | Nature | Statut | Justification |
|---|---|---|---|---|---|---|---|
| (layout) `app/layout.tsx` | Affichage de la nav | `AppNav` monté seulement si session ; lit prénom/nom dans `user_metadata` ; monte `ToastProvider` et `UpdateToast` | — | — | user | ✅ | Socle de l'app. |
| (layout) `AppNav` | Naviguer | Liens Exposition / Réserve / Panthéon, « + Créer » → `/atelier`, avatar initiales → `/profil` | — | — | user | ✅ | — |
| (layout) `AppNav` | Menu mobile | Burger `< md` qui ouvre le drawer `#app-nav-drawer` (`aria-expanded`) | — | — | user | ✅ | Mobile = 80 % de l'usage (`PRODUCT.md`). |
| (layout) `AppNav` | Se déconnecter | `<form action={signOut}>` → `/login` | — | `signOut` (`lib/auth-actions.ts:6`) | user | ✅ | — |
| `/` | Accueil | Redirection vers `/exposition` | — | — | tech | ✅ | — |
| (middleware) | Garde d'auth | Hors chemins publics : `/api/*` → 401, sinon redirect `/login` | — | `lib/auth-guard.ts` → `guardDecision` | tech | ✅ | Décision pure testée. |
| `/manifest.webmanifest` | Installabilité PWA | Manifeste généré (`app/manifest.ts`) | — | — | tech | ✅ | — |
| `/sw.js` | Service worker | Serwist : `NetworkOnly` sur `/api` + Supabase, fallback `/offline` | — | `app/sw.ts` | tech | ✅ | Cache = app shell uniquement (voir `CLAUDE.md`). |
| `/offline` | Hors-ligne | Page statique « Pas de connexion » | — | — | user | ✅ | — |
| (layout) `UpdateToast` | Mettre à jour l'app | Toast « Nouvelle version disponible » → `messageSkipWaiting()` puis reload | — | — | user | ✅ | — |

### 1.2 Authentification

| Route | Action | Comportement actuel | RG | Server Action / endpoint | Nature | Statut | Justification |
|---|---|---|---|---|---|---|---|
| `/login` | Se connecter | `signInWithPassword` → `/exposition`. Pas d'écran d'inscription (comptes créés côté Supabase) | — | client Supabase | user | ✅ | Usage solo, inscription non requise. |
| `/login` | Mot de passe oublié | `resetPasswordForEmail` (redirectTo `/auth/confirm?next=/reset-password`) | — | client Supabase | user | ✅ | Dépend du template email personnalisé (voir `CLAUDE.md`). |
| `GET /auth/confirm` | Valider le lien email | `verifyOtp(token_hash, type)` → `next` (garde anti open-redirect) ou `/login` | — | `app/auth/confirm/route.ts` | tech | ✅ | — |
| `/reset-password` | Définir un nouveau mot de passe | `updateUser` → `/exposition` | — | client Supabase | user | ✅ | — |

### 1.3 Atelier — création de carte

| Route | Action | Comportement actuel | RG | Server Action / endpoint | Nature | Statut | Justification |
|---|---|---|---|---|---|---|---|
| `/atelier` | Saisir un projet | Établi du graveur (`Etabli`, #194 PR c) : titre inscrit sur la plaque témoin + catégorie (catégories actives de l'utilisateur, radios) | RG-04c, RG-09 | — | user | ✅ | Refondu par #194 : l'écran est « l'établi », plus un formulaire. |
| `/atelier` | Consignes au graveur | Section repliable du bon : rareté (tuiles), durée exacte en heures (curseur + nombre, PV en regard), commentaire (≤ 500), famille, registre ; chaque réponse se grave aussitôt sur la plaque témoin | RG-04a, RG-05, RG-16 | — | user | ✅ | Ex-« Options avancées » ; mêmes champs et même corps de requête. |
| `/atelier` | « Graver la carte » | `fetch POST /api/generate`, passation (la plaque témoin glisse jusqu'à celle du graveur), puis `RevealOverlay` avec indice de cartel ; à la fin, navigation vers `/exposition` ou `/reserve` selon le statut | RG-01a | `POST /api/generate` | user | ✅ | Comportement conforme à RG-01a (la spec US-01 est en retard, voir §2). |
| `/atelier` | Reveal gacha | Messages tournants, skeleton à 3 s, bandeau rareté à 13 s, flip quand l'image est prête ; « Passer » / « Continuer » ; poll de l'image | RG-10 | `useCardImagePoll` | user | ✅ | Absent de la spec (voir §2). **Refondu par #194** : plus d'attente imposée ni de boutades (PR a), puis « l'Atelier du graveur » (PR b, `CLAUDE.md` et `DESIGN.md`). |
| `POST /api/generate` | Générer une carte | Validation des champs (400) → auth (401) → catégorie → élément (RG-04c) → mode mock / token smoke / `createCardRecord` ; 201 `{cardId,status}`, 503 erreur LLM, 500 sinon | RG-01a, RG-04a/b/c, RG-05, RG-17 | `app/api/generate/route.ts`, `lib/card-creation.ts:38` | tech | 🔧 | Pipeline LLM migré vers GLM dans [#150](https://github.com/ouro84/atrium/issues/150), qui génère aussi systématiquement les 3 stades. |
| `POST /api/generate` | Images différées | Illustrations des 3 stades lancées après la réponse via `after()` | RG-10 à RG-14 | `card-creation.ts:158` | tech | ✅ | La spec RG-11 dit « même timing que le texte » : la spec est en retard (voir §2). |

### 1.4 Exposition (`HAND`)

| Route | Action | Comportement actuel | RG | Server Action / endpoint | Nature | Statut | Justification |
|---|---|---|---|---|---|---|---|
| `/exposition` | Voir ses cartes actives | Grille des cartes `HAND` (quêtes, sous-étapes, matériel), compteur « n/5 », état vide avec lien vers la Réserve. Erreur Supabase → `throw` | RG-01 | `app/exposition/page.tsx` | user | ✅ | — |
| `/exposition` | « Remiser » | `HAND` → `DECK` ; toast de succès **toujours** affiché, même en cas d'échec | RG-02 | `remiserCardAction` → `pauseCard` (`lib/actions.ts:54`) | user | 🔧 | Le wrapper avale l'erreur (`lib/exposition-actions.ts`) → toast mensonger. Voir §4. **Depuis #190 :** « Remiser » est une entrée du menu ⋯ du cartel (`menuitem` `Remiser {nom}`), plus un bouton de la grille. |
| `/exposition` | Exposition pleine | Aucune mise en avant de « Remiser » quand 5/5 | RG-02, US-03 | — | user | 🔧 | La spec US-03 prévoit la mise en avant ; à rapprocher de F (cartes endormies) dans #149. |
| `/exposition` | Ouvrir une carte | Clic → `CardInspector` (drawer) | — | — | user | ✅ | — |

### 1.5 Inspecteur de carte (`CardInspector`, `CardFullscreen`)

| Route | Action | Comportement actuel | RG | Server Action / endpoint | Nature | Statut | Justification |
|---|---|---|---|---|---|---|---|
| Exposition / Panthéon | Fermer | Backdrop, bouton ✕ | — | — | user | ✅ | — |
| Exposition / Panthéon | Retourner la carte | Flip recto/verso ; verso = lores verrouillés selon la progression | RG-04 | — | user | ✅ | Bloc verso dupliqué avec `CardFullscreen` (voir §3). |
| Exposition / Panthéon | Onglets de stade | Base / Nv1 / Nv2 | RG-04 | — | user | ✅ | — |
| Exposition / Panthéon | Plein écran | `CardFullscreen` : retour, Escape, backdrop, flip, swipe, holo interactif (ressort maison `useHoloMotion`, souris et glisser au doigt, sans gyroscope ; #153) pour toutes les raretés (SR : glare doux seulement) | RG-04a | — | user | ✅ | Absent de la spec. |
| Exposition | Cocher une quête | Optimiste, célébrations « stage » / « complete », archivage auto à 100 % | RG-04, RG-06 | `toggleQuest` (`lib/actions.ts:106`) | user | 🔧 | Ne vérifie **pas** `status = HAND` côté serveur : RG-03 n'est garantie que par l'UI. Voir §4. |
| Exposition | Cocher une sous-étape | Recalcule `quests.is_completed` (dérivé), archivage auto | RG-07 | `toggleQuestStep` (`lib/actions.ts:133`) | user | 🔧 | Même défaut RG-03 que `toggleQuest`. RG-07 absente de la spec. |
| Exposition | Ajouter / modifier une quête | **N'existe pas** : quêtes figées à la création *(constat #148 — **livré #158**, RG-19)* | RG-04b | — | user | 🔧 | Feature A de #149 (édition des quêtes) — livrée par #158 (`lib/quest-edit-actions.ts`, mode édition de `CardInspector`). |
| Exposition | « Générer l'illustration (stade) » | Relance l'image d'un stade (re-résolution du design) | RG-13 | `regenerateCardImage` (`lib/actions.ts:184`) | user | ✅ | — |
| Exposition | « Régénérer toute la carte » | Si `origin_title` et 0 quête cochée : **supprime la carte** puis `createCardRecord` ; statut recalculé ; **sans confirmation** | RG-04c | `regenerateCard` (`lib/actions.ts:267`) | user | 🔧 | Contourne RG-06 (supprime une carte `HAND`) et action destructive sans confirmation. Voir §4. |
| Réserve / Panthéon | « Supprimer » | Menu « ⋯ » de la fiche (Réserve et Panthéon), avec `ConfirmDialog` ; jamais en `HAND` | RG-06 | `deleteCard` (`lib/actions.ts`) | user | ✅ | #192, #193. |
| Exposition / Panthéon | Voir le matériel | Liste en **lecture seule** (`is_acquired` affiché barré) | US-02 | — | user | ✅ | Décision #149 : le matériel reste informatif ; US-02 (« matériel interactif ») est retirée de la spec. |
| Réserve / Panthéon | Lecture seule | Inspecteur sans action de progression pour `DECK` et `ARCHIVED` (garde client `canEdit`, `CardInspector.tsx`) | RG-03, RG-06 | — | user | ✅ | Garde serveur traitée avec RG-03 (§4). |

### 1.6 Réserve (`DECK`)

| Route | Action | Comportement actuel | RG | Server Action / endpoint | Nature | Statut | Justification |
|---|---|---|---|---|---|---|---|
| `/reserve` | Voir ses cartes en réserve | Grille `DECK` + progression des quêtes. **Erreurs Supabase ignorées** (`app/reserve/page.tsx:11-22`) | RG-03 | — | user | 🔧 | Une erreur réseau affiche une Réserve vide au lieu d'un état d'erreur. Voir §4. |
| `/reserve` | Trier / filtrer / grouper | Chemises par catégorie (#191, toujours rangées, de la plus garnie à la moins garnie), onglets de catégorie (filtre), trois tris (récent, ancien, rareté) ; « Grouper par catégorie » et le tri par catégorie n'existent plus | — | — | user | ✅ | Logique pure dans `lib/reserve.ts` ; fiche `docs/features/reserve-chemises.md`. |
| `/reserve` | « Exposer » | Depuis la fiche (#192) : `DECK` → `HAND` ; « Exposer · complet » indisponible et expliqué si Exposition pleine ; refus serveur affiché en alerte, toast seulement en cas de succès | RG-01, RG-02 | `pickCard` (`lib/actions.ts`), appelé par `CardInspector` | user | ✅ | Wrapper `void` supprimé et résultat de l'update vérifié (#156). |
| `/reserve` | « Supprimer » | Depuis la fiche (#192) : menu « ⋯ » « Actions de la carte », puis `ConfirmDialog` | RG-06 | `deleteCard`, appelé par `CardInspector` | user | ✅ | — |
| `/reserve` | Ouvrir une carte | Fiche en lecture seule (RG-03) : bouton « Consulter {nom} » qui enveloppe la carte ; cases désactivées, ni édition, ni découpage, ni régénération complète ; journal consultable sans écriture (#192) | RG-03 | — | user | ✅ | La carte elle-même reste non cliquable (`CardBase`). |

### 1.7 Panthéon (`ARCHIVED`)

| Route | Action | Comportement actuel | RG | Server Action / endpoint | Nature | Statut | Justification |
|---|---|---|---|---|---|---|---|
| `/pantheon` | Voir ses trophées | Cartes `ARCHIVED` + `computeCardStats`. Erreur rendue inline via un flag (pas de `throw`) | RG-06 | `app/pantheon/page.tsx` | user | 🔧 | Stratégie d'erreur divergente de l'Exposition, fetch quasi dupliqué (voir §3). |
| `/pantheon` | Badges de rareté | Compteurs par rareté | RG-04a | — | user | ✅ | Absent de la spec. |
| `/pantheon` | Trier / filtrer | Date d'archivage, rareté (sections LR→SR), catégorie ; filtre catégorie | — | — | user | ✅ | Dupliqué avec la Réserve. |
| `/pantheon` | Inspecter | `CardInspector` en lecture seule | RG-06 | — | user | ✅ | — |

### 1.8 Profil

| Route | Action | Comportement actuel | RG | Server Action / endpoint | Nature | Statut | Justification |
|---|---|---|---|---|---|---|---|
| `/profil` | Modifier prénom / nom | `user_metadata` | — | `updateProfile` (`lib/profile-actions.ts:7`) | user | ✅ | — |
| `/profil` | Changer le mot de passe | Avec confirmation | — | `updatePassword` (`lib/profile-actions.ts:27`) | user | ✅ | — |
| `/profil` | Statistiques | Onglets « Chiffres » / « Graphique », compteurs Panthéon et catégories actives | — | — | user | ✅ | Absent de la spec. |
| `/profil` | Ajouter une catégorie | Nom + élément ; doublon → « Ce nom existe déjà » | RG-09 | `createCategory` (`lib/referentiels-actions.ts:9`) | user | ✅ | — |
| `/profil` | Activer / désactiver | — | RG-09 | `toggleCategoryActive` (`:53`) | user | ✅ | — |
| `/profil` | Supprimer une catégorie | **Sans confirmation** | RG-09 | `deleteCategory` (`:70`) | user | 🔧 | Action destructive sans confirmation. Voir §4. |
| `/profil` | Renommer une catégorie | **Aucune UI** | RG-09 | `updateCategory` (`:29`) | tech | 🗑️ | Server Action sans appelant (testée seulement). `cards.category` stocke le **nom** : un renommage casserait la re-résolution de `regenerateCard`. À supprimer, ou à refondre avec un renommage en cascade si le besoin apparaît. |
| `/profil` | Connecter Dodojo | **N'existe pas** | — | — | user | 🔧 | [#151](https://github.com/ouro84/atrium/issues/151), réécrite dans #149 (OAuth MCP). |

### 1.9 Outillage de développement

| Route / fichier | Action | Comportement actuel | Nature | Statut | Justification |
|---|---|---|---|---|---|
| `/dev/card-lab` + `components/dev/CardLabClient.tsx` | Preview type/rareté | 6 fixtures en mémoire, statut + `richEffects` ; `notFound()` en prod | dev | ✅ | Utile pour #152/#153. |
| `GENERATE_MOCK_MODE` + `lib/mock-generate.ts` | Génération sans LLM | Mode mock de `/api/generate` (fail-closed en prod) | dev | ✅ | — |
| `SMOKE_TEST_TOKEN` | Smoke prod | Token dédié au smoke `@smoke` | tech | ✅ | — |
| `scripts/dev-mock/*` | Seed de cartes mock, textures holo | Scripts locaux | dev | ✅ | — |
| `scripts/generate-icons.mjs` | Générer logo + icônes | Source de vérité des icônes (voir `CLAUDE.md`) | dev | ✅ | — |
| `scripts/backfill-purge-unreachable-stages.mjs` | Backfill one-shot (#89) | Déjà exécuté | dev | 🗑️ | Script one-shot sans usage futur ; deviendrait faux après #150 (3 stades toujours générés). |
| `lib/gemini.ts`, `lib/gemini.live.test.ts`, `GEMINI_MODEL(S)` | Client LLM | Cascade de 5 modèles Gemini | tech | 🔧 | Remplacé par GLM dans #150. |
| `IMAGE_PROVIDER`, `IMAGE_GEN_DISABLE` | Debug cascade images | Flags d'environnement documentés | dev | ✅ | — |

### 1.10 Server Actions — récapitulatif de couverture

| Action | Fichier | Couverte en | Statut |
|---|---|---|---|
| `getUserOrError` | `lib/actions.ts:13` | §3 | 🔧 |
| `pickCard` / `exposeCardAction` | `lib/actions.ts:23` / `lib/reserve-actions.ts:6` | §1.6 | 🔧 |
| `pauseCard` / `remiserCardAction` | `lib/actions.ts:54` / `lib/exposition-actions.ts:6` | §1.4 | 🔧 |
| `toggleQuest` | `lib/actions.ts:106` | §1.5 | 🔧 |
| `toggleQuestStep` | `lib/actions.ts:133` | §1.5 | 🔧 |
| `regenerateCardImage` | `lib/actions.ts:184` | §1.5 | ✅ |
| `deleteCard` / `deleteCardAction` | `lib/actions.ts:242` / `lib/card-actions.ts:6` | §1.5, §1.6 | ✅ |
| `regenerateCard` | `lib/actions.ts:267` | §1.5 | 🔧 |
| `signOut` | `lib/auth-actions.ts:6` | §1.1 | ✅ |
| `updateProfile` / `updatePassword` | `lib/profile-actions.ts` | §1.8 | ✅ |
| `createCategory` / `toggleCategoryActive` | `lib/referentiels-actions.ts` | §1.8 | ✅ |
| `deleteCategory` | `lib/referentiels-actions.ts:70` | §1.8 | 🔧 |
| `updateCategory` | `lib/referentiels-actions.ts:29` | §1.8 | 🗑️ |

---

## 2. Écarts entre `SPECS_FONCTIONNELLES.md` et le code

Tous ces écarts sont résolus par la mise à jour de la spec dans #149.

### 2.1 Spécifié mais absent du code

| Spec | Constat | Décision |
|---|---|---|
| US-02 — matériel « dégelé et interactif » | Aucune action sur `is_acquired` ; matériel en lecture seule | Retirer de la spec : le matériel reste informatif. |
| US-03 — « boutons Remiser mis en avant » quand l'Exposition est pleine | Aucune mise en avant | À reprendre dans #149 (lien avec la feature F, cartes endormies). |
| RG-03 — Réserve gelée | Garantie uniquement par l'UI | Garde serveur ajoutée par l'issue de durcissement (§4). |

### 2.2 Comportement divergent

| Spec | Code | Fait foi |
|---|---|---|
| US-01 : insert en `DECK` puis redirection Réserve | RG-01a : `HAND` s'il reste de la place, sinon `DECK`, puis reveal | **Code (RG-01a)** — US-01 à réécrire. |
| US-01 / schéma JSON : « Gemini Flash » | Cascade de 5 modèles Gemini | Remplacé par GLM (#150). |
| RG-11 : images « au moment de la création (même timing que le texte) » | Générées après la réponse via `after()` (#94) | **Code**. |
| RG-16 : « Options avancées du Labo » | L'écran s'appelle Atelier | **Code** (vocabulaire #34). |
| Modèle de données : colonne `image_prompt` | Supprimée ; remplacée par `image_prompt_base/nv1/nv2` + `image_url_*` | **Code**. |
| Modèle de données | N'inclut pas `category`, `archived_at`, `origin_*`, ni les tables `quest_steps` et `categories` | **Code**. |
| Schéma JSON LLM : `type`, `image_prompt` | Le LLM ne fournit plus `type` ; `RESPONSE_SCHEMA` contient `creature_identity`, `image_prompt_base/nv1/nv2`, `quests[].steps` | **Code** (sera réécrit avec #150). |
| RG-06 : suppression seulement depuis `DECK`/`ARCHIVED` | `regenerateCard` supprime une carte `HAND` | **Spec** — défaut à corriger (§4). |

### 2.3 Présent dans le code mais absent de la spec

RG-07 (sous-étapes `quest_steps`) · régénération complète d'une carte · écran Profil (identité, mot de passe, statistiques, catégories) · statistiques et badges de rareté au Panthéon · tri / filtre / regroupement en Réserve et au Panthéon · reveal gacha · plein écran avec tilt · PWA (offline, toast de mise à jour) · login et reset de mot de passe · champs famille / registre dans le tableau du formulaire avancé · mode mock et token smoke.

### 2.4 Autres documents de référence en décalage

| Document | Décalage |
|---|---|
| `CLAUDE.md` | « RG-01 à RG-08 » alors que la spec va jusqu'à RG-18 ; RG-02 cite « défausser » (la spec interdit la suppression depuis l'Exposition) ; « Labo » dans RG-04a/RG-05. |
| `components/card/CLAUDE.md` | Décrit une mutation de célébration « délibérément retardée de 1,6 s » ; le code (`CardInspector.tsx:26-28`, `:139-143`) lance la mutation immédiatement. |
| `lib/card-creation.ts:48` | Commentaire « Labo ». |

---

## 3. Code mort, dupliqué ou legacy

| Constat | Emplacement | Statut |
|---|---|---|
| Server Action sans appelant UI | `updateCategory` (`lib/referentiels-actions.ts:29`) | 🗑️ |
| Helper exposé comme Server Action (exporté depuis un fichier `'use server'`) | `getUserOrError` (`lib/actions.ts:13`) | 🔧 déplacer hors du module `'use server'` |
| Export utilisé seulement par les tests | `CardBaseSkeleton` (`components/card/CardBase.tsx:376`) | ✅ à brancher comme état loading des grilles (#152) |
| Wrappers `void` qui avalent les erreurs | `lib/reserve-actions.ts`, `lib/exposition-actions.ts` | 🔧 (§4) |
| Wrapper dont la justification « void pour form action » ne s'applique pas | `deleteCardAction` (`lib/card-actions.ts:6`) | 🔧 fusionner avec `deleteCard` |
| `NEON_TYPE_COLORS` désynchronisé de `TYPE_COLORS` (WATER, LIGHTNING) malgré le commentaire | `RevealOverlay.tsx:44-45` vs `CardBase.tsx:24-25` | ✅ soldé par #194 (PR a) : palette néon supprimée |
| Fetch Exposition / Panthéon quasi identique, deux stratégies d'erreur | `app/exposition/page.tsx:11-47`, `app/pantheon/page.tsx:9-47` | 🔧 |
| Tri / filtre dupliqués (`sortCards`, `ALL_CATEGORIES`, `UNCATEGORIZED`) | `ReserveClient.tsx:18-58`, `PantheonClient.tsx:16-69` | 🔧 extraire dans `lib/` |
| Bloc verso (lores verrouillés) dupliqué | `CardInspector.tsx:239-249`, `CardFullscreen.tsx:102-112` | 🔧 |
| Comptage `HAND` et constante 5 répétés | `actions.ts:29-34`, `card-creation.ts:71-75`, `mock-generate.ts:31-35`, `reserve/page.tsx:43`, `ExpositionClient.tsx:63` | 🔧 constante `MAX_HAND` unique |
| Recherche catégorie → élément dupliquée | `api/generate/route.ts:93-107`, `actions.ts:308-322` | 🔧 |
| Cinq listes de raretés | `gemini.ts:103`, `AtelierForm.tsx:9`, `PantheonClient.tsx:19,55`, `StatsClient.tsx:7` | 🔧 source unique dans `types`/`lib` (avant #150, qui réécrit `gemini.ts`) |
| UI qui importe depuis le module Gemini | `ReserveClient.tsx:12`, `PantheonClient.tsx:8` (`VALID_RARITIES`) | 🔧 (même chantier) |
| Handlers identiques | `handleOverlayComplete` / `handleOverlaySkip` (`AtelierForm.tsx:81-87`) | 🔧 |
| Script one-shot | `scripts/backfill-purge-unreachable-stages.mjs` | 🗑️ |

Les éléments 🔧 de cette section sont des refactorings sans changement de comportement : ils sont regroupés dans l'issue de durcissement (§4) quand ils touchent aux Server Actions, sinon dans une issue `refactor:` créée par #149.

---

## 4. Défauts constatés

Traités par [#156](https://github.com/ouro84/atrium/issues/156), en parallèle du cycle 1→8 (hors #148 qui reste une PR doc pure).

| # | Défaut | Emplacement | Impact |
|---|---|---|---|
| D1 | RG-03 non garantie côté serveur : `toggleQuest` / `toggleQuestStep` ne vérifient pas `status = HAND` (idem lecture seule `ARCHIVED`) | `lib/actions.ts:106`, `:133` | Une requête directe peut modifier une carte gelée ou archivée. |
| D2 | Toast de succès affiché même en cas d'échec | `ExpositionClient.tsx:39-40`, `ReserveClient.tsx:85-86`, wrappers `lib/*-actions.ts` | Retour utilisateur mensonger. |
| D3 | `pickCard` ne vérifie pas le résultat de l'update (carte non-`DECK` → « succès » silencieux) | `lib/actions.ts:38-42` | Idem D2. |
| D4 | Erreurs Supabase ignorées à la Réserve | `app/reserve/page.tsx:11-22` | Erreur réseau = Réserve vide, pas d'état d'erreur (règle « trois états UI »). |
| D5 | `regenerateCard` supprime une carte `HAND` et peut changer son statut | `lib/actions.ts:267-335` | Contourne RG-06. |
| D6 | « Régénérer toute la carte » sans confirmation | `CardInspector.tsx:346-355` | Action destructive en un clic. |
| D7 | Suppression de catégorie sans confirmation | `ReferentielsClient.tsx:45` | Idem D6. |
