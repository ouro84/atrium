# Release Notes — Atrium

> Mis à jour à chaque PR mergée sur `main` et à chaque release GitHub.
> Format : `## [Unreleased]` pour le travail en cours, `## [vX.Y.Z]` après tag GitHub.

---

## [Unreleased]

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

- Tests d'intégration Server Actions (Supabase test instance)
- Génération d'image via Imagen (Nano Banana)
- Signup public / gestion multi-compte self-service (aujourd'hui : comptes créés manuellement)
