# 🏛️ Architectural Decision Records — Atrium

---

## ADR-01 — Stack Technique Principale
* **Contexte :** Besoin d'une webapp solo, visuellement riche, rapide à développer et maîtrisée par les LLM.
* **Décision :** Framework **Next.js (App Router)** + **TypeScript Strict**.
* **Justification :** Centralisation du frontend et des routes API (LLM) dans un même dépôt autonome. App Router permet des Server Components et des Route Handlers dans le même projet, ce qui est nécessaire pour isoler les appels LLM côté serveur.
* **Alternatives écartées :**
  * *Remix* : même paradigme full-stack, écarté car Next.js est mieux couvert par les LLMs de codage (plus de corpus d'entraînement).
  * *SvelteKit* : plus léger, écarté car l'écosystème React (composants tiers, exemples) est un atout pour la vitesse de développement solo.

## ADR-02 — Base de Données et Persistance
* **Contexte :** Stockage relationnel simple (Cartes → Quêtes/Matériel) avec option de scalabilité future multi-utilisateur.
* **Décision :** **Supabase (PostgreSQL)**.
* **Justification :** Free tier suffisant pour un usage solo (500 MB). Base relationnelle SQL robuste pour les relations `cards → quests → materials`. Auth Supabase disponible sans configuration supplémentaire pour une V2 multi-compte.
* **Alternatives écartées :**
  * *PlanetScale / Neon* : PostgreSQL managé également gratuit, mais nécessite un ORM séparé (Prisma) — couche supplémentaire inutile pour ce scope.
  * *Firebase (Firestore)* : NoSQL inadapté à un modèle relationnel strict avec Foreign Keys.

## ADR-03 — Style et Effets Visuels
* **Contexte :** Rendu pop, lumineux et premium avec gestion d'effets complexes (dorures, parallaxe 3D, shimmer holographique).
* **Décision :** **Tailwind CSS v4** + **Lucide React** (icônes). Effets parallaxe et holographiques en **CSS pur + event listeners natifs** (sans lib d'animation).
* **Justification :** Tailwind v4 gère les styles réactifs sans surcharge. L'effet parallaxe (tilt 3D au survol) est implémenté via `onMouseMove` + CSS variables dans `CardHolo.tsx` — zéro dépendance supplémentaire, bundle minimal.
* **Alternatives écartées :**
  * *Framer Motion* : puissante mais ~50 KB, overkill pour du tilt de carte. La même chose s'obtient en ~30 lignes de CSS + JS natif.
  * *Tailwind CSS v3* : écarté car v4 apporte de meilleures performances et une config plus simple. **Attention : la majorité des exemples en ligne sont en v3 — toujours vérifier la doc v4 avant de commiter une classe.**

## ADR-04 — LLM de Génération de Cartes
* **Contexte :** La génération de la fiche carte (nom monstrisé, lore, quêtes, matériel, rareté) est le cœur du produit. Elle nécessite un LLM appelé côté serveur, avec un format de sortie structuré et exploitable directement en base.
* **Décision :** **Google Gemini Flash** (API gratuite).
* **Justification :** Free tier suffisant pour un usage solo personnel. Le même compte Google donne accès à **Imagen (Nano Banana)** pour la génération d'images en V2 — un seul fournisseur, une seule clé API, zéro coût.
* **Alternatives écartées :**
  * *Anthropic Claude / OpenAI GPT-4o-mini* : payants au token, inadaptés à un projet perso sans budget.
* **Contraintes d'implémentation :**
  * La clé API (`GEMINI_API_KEY`) est dans `.env.local` — **jamais exposée côté client**.
  * Tous les appels LLM transitent par une **Route Handler Next.js** (`app/api/generate/route.ts`). Aucun appel direct depuis le navigateur.
  * La réponse est demandée en **JSON strict** via `response_mime_type: "application/json"` ET `responseSchema` (schéma JSON Schema typé). Le `responseSchema` est obligatoire pour forcer la structure et éliminer les hallucinations de format — `response_mime_type` seul ne suffit pas. Voir schéma dans `SPECS_FONCTIONNELLES.md`.
  * **Stratégie d'erreur :** 1 retry automatique en cas de timeout ou rate-limit (délai fixe 2s). Si le second appel échoue, retourner une erreur lisible à l'utilisateur. Aucune carte partielle n'est écrite en base — c'est tout ou rien.

## ADR-05 — CI/CD
* **Contexte :** Garantir qu'aucun code cassé n'atteint `main` sur un projet développé en solo avec un assistant LLM (risque de régression silencieuse).
* **Décision :** **GitHub Actions** (lint + build) + **Vercel** (déploiement automatique sur merge dans `main`).
* **Justification :** Vercel détecte Next.js automatiquement, déploiement en 0 config. GitHub Actions bloque le merge si le build ou le lint échoue. Gratuit dans les deux cas pour un repo privé solo.
* **Alternatives écartées :**
  * *Railway / Render* : hébergement alternatif valable, mais Vercel a une intégration Next.js native plus robuste (ISR, Edge Functions, etc.).
* **Configuration requise :**
  * Secrets GitHub Actions : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (⚠️ pas `ANON_KEY` — Supabase SSR v0.12 a renommé cette variable)
  * Pipeline CI : `npm ci → npm run test:run → npm run lint → npm run build` sur chaque PR et push sur `main`
  * Secrets additionnels pour le job e2e : `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `E2E_USER_EMAIL`, `E2E_USER_PASSWORD`, `E2E_USER_B_EMAIL`, `E2E_USER_B_PASSWORD`
  * Le job `e2e` (Playwright) est séparé du job `test` et exclut le tag `@smoke`. Le smoke prod tourne dans `.github/workflows/smoke.yml` (dispatch + cron), cible `https://atrium-lime.vercel.app`.

## ADR-06 — Stratégie de Tests
* **Contexte :** La logique métier (calcul de stade d'évolution, validation du schéma LLM, règles de gestion de la Main) doit être couverte sans nécessiter un navigateur ni une base de données active.
* **Décision :** **Vitest** (tests unitaires et d'intégration) + **Playwright** (tests e2e — livré, issue #19).
* **Justification :** Vitest s'intègre nativement dans l'écosystème Vite/Next.js, syntaxe identique à Jest. La logique dans `lib/` (notamment `card-evolution.ts`) est testable en unitaire pur. Playwright couvre les parcours critiques (création, gestion Main, auth, isolation, smoke prod).
* **Alternatives écartées :**
  * *Jest* : fonctionnellement identique à Vitest mais moins bien intégré dans l'écosystème Vite — configuration supplémentaire inutile.
  * *Cypress* : e2e valable mais plus lourd à configurer que Playwright, DX inférieure.
* **Priorité de couverture :**
  1. `lib/card-evolution.ts` — logique de stade d'évolution (unitaire, Phase 1)
  2. `lib/gemini.ts` — validation du schéma JSON retourné (unitaire, Phase 1)
  3. Parcours e2e (Playwright) — **livré (issue #19)** : auth (login/logout/protection), parcours complet (pioche→quêtes→Panthéon), isolation RLS, smoke prod.

## ADR-07 — Authentification & Isolation des Données (issue #19)
* **Contexte :** La v1 ne gérait aucune authentification (`user_id` NULL, pas de RLS). Nécessité d'isoler les données par utilisateur avant d'ouvrir l'app et de fiabiliser les tests e2e.
* **Décision :** **Supabase Auth email/mot de passe, sans signup public** (comptes créés manuellement). Protection des routes via `middleware.ts` (refresh de session + garde). **RLS PostgreSQL** sur `cards`/`quests`/`materials`, policies `user_id = auth.uid()`.
* **Justification :** Le free tier Supabase Auth couvre l'usage solo. RLS déplace l'isolation dans la base : une requête sans filtre `user_id` ne peut plus fuiter de données — le serveur ne peut pas oublier la garde. Pas de signup public = surface d'attaque minimale pour une app perso.
* **Alternatives écartées :**
  * *Filtrage applicatif `.eq('user_id', …)` sans RLS* : une seule requête oubliée fuite tout — écarté au profit de l'enforcement base.
  * *Signup public + vérification email* : inutile pour un usage solo, surface d'attaque supplémentaire.
* **Contraintes d'implémentation :**
  * Logique de garde pure et testable (`lib/auth-guard.ts` → `guardDecision`) consommée par le middleware ; `/api/*` non authentifié → 401, autres routes protégées → redirect `/login`.
  * `SUPABASE_SECRET_KEY` (clé service, bypass RLS) réservée au serveur/tests (`e2e/helpers/admin.ts`) — jamais côté client.
  * Reset password via `resetPasswordForEmail` → `/auth/confirm` (`verifyOtp`) → `/reset-password` : **exige** la config du template email + Redirect URLs Supabase (voir Prérequis de déploiement).
  * Migration d'activation destructive (PURGE de `cards`) — voir Prérequis de déploiement.

---

## 🤝 Conventions & Workflow Git
* **Branches :** `main` est protégée. Développement exclusif dans des branches de features (`feat/nom-feature`).
* **Commits :** Respect du format `type: description` (`feat:`, `fix:`, `chore:`, `docs:`).
* **Secrets :** Fichier `.env.local` contenant les clés Supabase, strictement listé dans le `.gitignore`.

---

## Prérequis de déploiement — issue #19 (Auth + RLS)

Avant d'appliquer la migration `20260702120000_auth_rls.sql` et de déployer l'auth en prod :

1. **Backup de la table `cards`** — la migration exécute un `delete from public.cards` inconditionnel (irréversible). Sauvegarder avant d'appliquer.
2. **Template email « Reset Password »** + Redirect URLs Supabase configurés (voir le piège reset password dans CLAUDE.md).
3. **Comptes créés manuellement** dans Supabase (pas de signup public) : compte perso + comptes e2e `E2E_USER_*` et `E2E_USER_B_*` (confirmés).
4. **GitHub Secrets** ajoutés pour le job e2e : `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `E2E_USER_EMAIL`, `E2E_USER_PASSWORD`, `E2E_USER_B_EMAIL`, `E2E_USER_B_PASSWORD`.
5. **`smoke.yml`** : vérifier que `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_SECRET_KEY` pointent sur le MÊME projet Supabase que la prod (le cleanup s'y connecte directement).