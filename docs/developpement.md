# Développement

Ce fichier regroupe ce qu'il faut pour faire tourner et tester Atrium en local : les variables d'environnement, les scripts et la CI. Le démarrage rapide est dans le [README](../README.md).

## Variables d'environnement

Après `cp .env.example .env.local`, renseigne dans `.env.local` :

| Variable | Description |
|----------|--------------|
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clé publique Supabase |
| `SUPABASE_SECRET_KEY` | Clé service Supabase (bypass RLS : serveur/tests uniquement) |
| `SUPABASE_DB_PASSWORD` | Mot de passe DB (CLI Supabase, dev local) |
| `GEMINI_API_KEY` | Clé API Google AI Studio |
| `GLM_API_KEY` | Clé z.ai (endpoint général, jamais Coding Plan), dernier secours du LLM |
| `CLOUDFLARE_ACCOUNT_ID` / `CLOUDFLARE_API_TOKEN` | Génération d'images, provider principal |
| `POLLINATION_API_KEY` | Génération d'images, Pollinations.ai (clé obligatoire) |
| `DODOJO_TOKEN_ENC_KEY` | Clé AES-256-GCM (32 octets base64) des tokens Dodojo stockés en base ; même valeur en prod et en preview |
| `CRON_SECRET` | Secret envoyé par Vercel Cron à `/api/cron/dodojo-sync` (401 sans lui) |

Optionnelles, voir [`.env.example`](../.env.example) : `GEMINI_MODEL(S)`, `GLM_MODEL`, `IMAGE_PROVIDER`, `IMAGE_GEN_DISABLE`, `GENERATE_MOCK_MODE`, `DODOJO_BASE_URL` (défaut `https://dodojo.vercel.app`), `SMOKE_TEST_TOKEN`, `E2E_USER_*` et `E2E_BASE_URL`. Pour le CLI Supabase (migrations, dev uniquement, jamais en CI) : `SUPABASE_ACCESS_TOKEN` dans l'environnement du shell.

## Scripts npm

| Commande | Effet |
|----------|-------|
| `npm run dev` | Serveur de développement (Turbopack, sans service worker) |
| `npm run dev:pwa` | Serveur de développement en webpack, service worker actif (tester le hors-ligne) |
| `npm run build` | Build de production (`next build --webpack`, imposé par Serwist) |
| `npm run start` | Sert le build de production |
| `npm run lint` | ESLint |
| `npm run test` / `npm run test:run` | Vitest (mode watch / un seul passage) |
| `npm run test:e2e` | Suite Playwright, smoke prod inclus (il crée de vraies cartes via le LLM) ; pour l'exclure comme en CI : `npm run test:e2e -- --grep-invert @smoke` |
| `npm run test:e2e:smoke` | Smoke test prod (création réelle via le LLM, puis nettoyage) |
| `npm run check:gemini` | Vérifie qu'un modèle Gemini free tier répond réellement (lit `.env.local`) |
| `npm run check:glm` | Vérifie que GLM (z.ai) répond réellement (lit `.env.local`) |
| `npm run check:image-gen` | Vérifie qu'un fournisseur d'images répond réellement (lit `.env.local`) |
| `npm run seed:mock-cards` | Seed des cartes fixtures (`GENERATE_MOCK_MODE`) |

## Scripts lancés à la main

Ces scripts se lancent avec `node` et ne figurent pas dans `package.json` : génération des assets (`scripts/generate-icons.mjs`, `scripts/gen-textures.mjs`, `scripts/gen-decors.mjs`, `scripts/gen-reveal-wall.mjs`, `scripts/salles/`), seed et nettoyage des cartes d'audit (`scripts/dev-mock/`), lot de détourage local (`scripts/cutout/`, Python), mesures de performance (`scripts/perf/`, `scripts/salles/measure-idle.mjs`). Chaque dossier a son README ou son en-tête d'usage.

## Tests & CI

- Vitest couvre la logique métier (`lib/`), les Server Actions, les routes et les composants (Testing Library), plus des gardes sur le CSS (contraste des jetons jour et nuit, budget d'animation des salles).
- Playwright couvre les parcours critiques (auth, cycle de vie d'une carte, salles, édition des quêtes, journal, Dodojo, isolation multi-utilisateur RLS, thème, PWA, mouvement réduit) et un smoke test qui crée puis nettoie une vraie carte en prod.
- CI GitHub Actions :
  - [`ci.yml`](../.github/workflows/ci.yml) : un seul job `ci` sur chaque PR, dans l'image Playwright officielle : tests Vitest, lint, build, puis e2e Playwright sur ce même build (hors `@smoke`). Ignoré pour un changement de documentation seule.
  - [`rls.yml`](../.github/workflows/rls.yml) : isolation RLS contre un Supabase local éphémère, déclenché par chemin (migrations, test RLS, `lib/scope.ts`, `lib/dodojo/sync.ts`).
  - [`smoke.yml`](../.github/workflows/smoke.yml) : smoke prod, après chaque déploiement Production réussi, cron hebdomadaire et à la demande.
