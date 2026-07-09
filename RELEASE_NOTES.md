# Release Notes — Atrium

> Mis à jour à chaque PR mergée sur `main` et à chaque release GitHub.
> Format : `## [Unreleased]` pour le travail en cours, `## [vX.Y.Z]` après tag GitHub.

---

## [Unreleased]

### Page Profil + catégories per-user (issue #88)

- Nouvelle page `/profil` (remplace `/admin/referentiels`) : identité (prénom/nom en `user_metadata`, changement de mot de passe), avatar à initiales, stats perso (cartes archivées, catégories actives), et gestion des catégories.
- `categories` devient scopée par utilisateur (`user_id`, RLS propriétaire) au lieu de globale — chaque utilisateur existant a reçu sa propre copie des 10 catégories par défaut ; tout nouvel utilisateur les reçoit automatiquement via un trigger à l'inscription.

### Atelier — catégories dynamiques depuis le référentiel (issue #35, 3/3)

- `app/atelier/page.tsx` devient un Server Component qui fetch les catégories actives depuis `categories` et les passe à `AtelierForm.tsx` (Client Component extrait) — retire le `const CATEGORIES` hardcodé pour de bon.

### Écran admin du référentiel des catégories (issue #35, 2/3)

- Nouvel écran `/admin/referentiels` (lien nav "Référentiels") : CRUD (ajout, activation/désactivation, suppression) sur le référentiel `categories`, via Server Actions (`lib/referentiels-actions.ts`).

### Type de carte déterministe — référentiel categories (issue #35, 1/3)

- Nouvelle table `public.categories` (globale, RLS `auth.uid() is not null`) — seedée avec les 10 catégories existantes, chacune mappée à un élément fixe.
- Le `type` (élément) d'une carte n'est plus décidé par le LLM : `lib/gemini.ts` ne le demande plus, `app/api/generate/route.ts` le résout depuis le référentiel avant génération et l'injecte avant l'insert (RG-04c). Catégorie inconnue/désactivée → 400, aucun appel LLM.
- L'Atelier utilise encore sa liste de catégories hardcodée à ce stade — le référentiel n'a pas encore d'écran de gestion (à venir).

### Shiny devient un habillage de rareté, plus un stade (issue #53)

- **`CardStage`** redevient `base | nv1 | nv2` (`types/index.ts`, `lib/card-evolution.ts`) — Shiny sort de l'enum de stade, `getStage` ne retourne plus jamais `'shiny'`.
- **Nouvelle fonction pure `getShineTier(rarity)`** : `SR`/`SSR` → `none`, `UR` → `holo`, `LR` → `holo-supreme`. Indépendante du stade et de la progression, visible dès la création de la carte.
- **`app/pantheon/page.tsx`** retire le forçage `stage="shiny"` — chaque carte archivée calcule désormais son vrai stade depuis ses quêtes, comme en Exposition/Réserve. Le Panthéon devient une collection façon pokédex, sans trophée visuel uniforme.
- **`CardBase.tsx`/`.module.css`** : `.cardShiny`/`.cardLr`/`.cardUr` scindés en `.cardHolo` (UR, habillage léger) et `.cardHoloSupreme` (LR, aura à deux couches + parallaxe/tilt au pointeur, fallback statique sous `prefers-reduced-motion`). Nouvel attribut `data-shine` sur la carte pour un test fiable, indépendant du mangling des classes CSS modules.
- Supersede l'issue #43 (« aura Shiny à deux couches ») — même aura visuelle, mais déclenchée par la rareté LR plutôt que la complétion à 100%.

### Optimisation des minutes GitHub Actions (repo privé, 2000 min/mois)

- **`concurrency: cancel-in-progress`** sur `ci.yml` et `rls.yml` — annule les runs obsolètes en cas de repush.
- **`paths-ignore`** (`**/*.md`, `docs/**`, `.env.example`) — un changement doc-only ne déclenche plus la CI.
- **`e2e` uniquement sur PR** — le push sur `main` (déjà validé par la PR) ne relance que `test`.
- **`rls-db` déplacé dans `rls.yml`, déclenché par chemin** (surface RLS : `supabase/**`, `lib/__tests__/rls.integration.test.ts`, `lib/scope.ts`) — le job Docker Supabase (~4 min) ne tourne que quand la RLS change.
- **Smoke cron hebdomadaire** (lundi) au lieu de quotidien ; le smoke post-déploiement couvre la fraîcheur à chaque deploy.
- Impact estimé : ~530 → ~130 min/mois.

### Fix — génération de carte cassée en prod (quota free tier Gemini)

- **Symptôme** : « Génération échouée après 2 tentatives » sur `/lab` (503 depuis `/api/generate`).
- **Cause** (logs runtime Vercel) : `gemini-2.0-flash` renvoie `429 RESOURCE_EXHAUSTED` avec `limit: 0` — Google a retiré le quota free tier de ce modèle ; les 2 tentatives échouent.
- **Correctif** : **cascade multi-modèles** dans `lib/gemini.ts` — défaut à 5 modèles, du + récent au + ancien : `gemini-3.5-flash` → `gemini-3.1-flash-lite` → `gemini-3.1-flash-lite-preview` → `gemini-2.5-flash` → `gemini-2.5-flash-lite` (chacun ≈ 20 req/jour free tier ⇒ quotas cumulés, IDs vérifiés en live). Bascule immédiate au modèle suivant sur `429`/`404`/`503`, retry 1×/2s sur erreur transitoire. Résolution `GEMINI_MODEL` (unique) > `GEMINI_MODELS` (CSV) > défaut. Doc `.env.example` + gotcha CLAUDE.md + ADR-04.
- **Détection anticipée** : `npm run check:gemini` (`lib/gemini.live.test.ts`) — vrai appel Gemini validant la carte, à lancer avant déploiement quand on touche au modèle/à la génération. Auto-skip sans `GEMINI_API_KEY` (inerte en CI PR). Comble le trou : tous les autres tests moquent le SDK et ne détectent pas une panne quota/modèle ; seul le smoke prod le faisait (désormais réactivé).

### Suite de régression déploiement prod (issue #26, PR #28)

- **Catalogue QA** rejoué à chaque déploiement : cas passants **et** non-passants, mappés au pipeline (CI bloquant / smoke post-deploy / checklist manuelle). Voir issue #26 pour le catalogue complet.
- **Fix sécurité** — `/auth/confirm` : le paramètre `next` est restreint aux chemins relatifs même-origine (anti open-redirect `//evil.com` / URL absolue), fallback `/hand`.
- **Tests ajoutés** (132 unit/intégration/composant + 6 e2e) :
  - `lib/actions` : RG-01, RG-06 (`count:'exact'`), auto-archive, garde de session (mock Supabase partagé `lib/__tests__/supabase-mock.ts`).
  - `app/api/generate` : matrice de statut + compensation + auth-avant-LLM ; `app/auth/confirm` : verifyOtp + redirections + anti open-redirect.
  - `lib/gemini.generateCard` : retry 1×/2s (fake timers) ; bornes du validateur.
  - Composants `CardBase`/`CardInspector`/`HandClient` + a11y ARIA + soumission reset.
  - Bornes & entrées adverses `card-evolution` / `auth-guard`.
  - e2e `card-lifecycle` : Main pleine (E-06), gel Deck (E-08), suppression (E-09), pause/reprise (E-07).
- **CI** — Nouveau job `rls-db` : Supabase local éphémère (migrations + grants API) exécutant le test d'intégration RLS (RG-08 vérifiée à chaque PR, auparavant skippée). `smoke.yml` déclenché aussi sur `deployment_status` Production réussi.
- *Différé* : régression visuelle et budgets perf/Lighthouse (baselines / infra dédiée).

> **Prérequis de déploiement inchangés** : template email « Reset Password » + Redirect URLs Supabase. Le trigger smoke `deployment_status` devient actif une fois `smoke.yml` sur `main`.

---

**Branch :** `feat/sprint-0-foundations` — MVP (PR #18, mergée) + Auth/RLS/e2e (issue #19)

### Authentification, RLS & tests e2e (issue #19)

- **Auth Supabase** — Connexion email/mot de passe (`/login`), **sans signup public**. Déconnexion, reset password (`/reset-password` + `/auth/confirm`). `AppNav` affichée seulement si session active.
- **Protection des routes** — `middleware.ts` (refresh session + garde) ; logique de routage pure testable `lib/auth-guard.ts`. `/api/*` non authentifié → 401, autres routes protégées → redirect `/login`.
- **Isolation par utilisateur (RG-08)** — Migration `20260702120000_auth_rls.sql` : `cards.user_id` NOT NULL + FK `auth.users` + défaut `auth.uid()`, RLS active sur `cards`/`quests`/`materials` (policies `using`/`with check`). `user_id` scopé à l'insert (`/api/generate`) + garde de session sur les 4 Server Actions.
- **Tests e2e Playwright** — Setup auth (storageState), specs auth / parcours complet (pioche → quêtes → Panthéon) / isolation ; smoke prod `@smoke` (génération Gemini réelle + cleanup). Helper admin clé service pour seed/cleanup ; test d'intégration RLS (Vitest, skipé sans Supabase local).
- **CI** — Job `e2e` séparé (Playwright) sur **chaque PR** (`--grep-invert @smoke`) ; workflow `smoke.yml` (dispatch + cron) contre la prod.

> **Prérequis de déploiement** (détail dans `ADR.md`) : backup `cards` avant migration (PURGE destructive) ; config template email « Reset Password » + Redirect URLs Supabase ; comptes créés manuellement ; GitHub Secrets `SUPABASE_SECRET_KEY` / `GEMINI_API_KEY` / `E2E_*`.

### Nouvelles fonctionnalités

- **`/lab`** — Formulaire création carte : titre + catégorie → Gemini Flash → carte en base (`DECK`). États loading / error / redirect `/deck`.
- **`/deck`** — Liste cartes en attente. Pioche (DECK → HAND, RG-01), suppression (RG-06). Indicateur "Main pleine".
- **`/hand`** — Grille 5 cartes actives. Clic → `CardInspector` drawer. Bouton "Mettre en pause" (HAND → DECK).
- **`CardInspector`** — Drawer slide-over droit : prévisualisation carte, progression (X/Y quêtes · Z%), quêtes cochables avec évolution en direct, matériaux.
- **`/pantheon`** — Galerie lecture seule des cartes terminées (statut `ARCHIVED`, effet Shiny).
- **Navigation globale** — `AppNav` sticky avec liens actifs + bouton "+ Créer".
- **Génération LLM** — `lib/gemini.ts` : client `@google/genai`, JSON mode avec `responseSchema`, 1 retry fixe 2s, validation stricte avant insertion.
- **Server Actions** — `lib/actions.ts` : `pickCard`, `pauseCard`, `toggleQuest` (auto-archive à 100%), `deleteCard`.
- **Migration Supabase** — Tables `cards`, `quests`, `materials` avec contraintes CHECK et FK cascade.

### Règles métier implémentées

- RG-01 : Max 5 cartes en HAND (serveur + UI)
- RG-02 : Pause obligatoire pour libérer un emplacement
- RG-03 : Quêtes gelées en DECK
- RG-04 : Stades calculés depuis quêtes cochées absolues (0–3=Base, 4–9=Nv1, 10+=Nv2, 100%=Shiny)
- RG-05 : HP = temps estimé × 10 (généré LLM)
- RG-06 : Suppression DECK uniquement

### Infrastructure

- CI GitHub Actions : job `test` (`test:run → lint → build`) + job `e2e` (Playwright, `--grep-invert @smoke`) sur chaque PR
- Migration SQL appliquée sur Supabase cloud via CLI
- 34 tests unitaires Vitest : `card-evolution` (11) + `gemini` validateGeneratedCard (10) + `auth-guard` (7) + `scope` (2) + formulaire login RTL (4) ; test d'intégration RLS (skipé sans Supabase local)

---

## À venir — Phase 2

- Régression visuelle (snapshots par stade/rareté) + budgets perf/Lighthouse
- Génération d'image via Imagen (Nano Banana)
- Signup public / gestion multi-compte self-service (aujourd'hui : comptes créés manuellement)
