<p align="center">
  <img src="./public/brand/atrium_logo-primary.svg" alt="Atrium" width="120" />
</p>

<h1 align="center">Atrium</h1>

<p align="center">
  Tes projets perso, transformés en jeu de cartes à collectionner.
</p>

<p align="center">
  <a href="https://github.com/ouro84/atrium/actions/workflows/ci.yml"><img src="https://github.com/ouro84/atrium/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://atrium-lime.vercel.app/"><img src="https://img.shields.io/badge/déployé-Vercel-black?logo=vercel" alt="Déployé sur Vercel"></a>
</p>

---

**Atrium** est un gestionnaire de projets personnels (Bricolage, Tech, Jardinage…) solo, gamifié sous la forme d'un jeu de cartes à collectionner — inspiré de *Pokémon TCG Pocket*. Il sert à la fois de recensement de tes projets, de guide pédagogique (tutoriel pas à pas + liste de matériel) et de levier de motivation.

L'application est un petit musée romain : chaque écran est une **salle** (Entrée, Atelier, Réserve, Exposition, Panthéon, Profil), éclairée de jour ou de nuit selon le réglage Auto / Jour / Nuit du Profil.

## 🔄 La Core Loop

1. **Atelier** — tu saisis un titre et une catégorie (et, si tu veux, des « Consignes au graveur » : rareté, durée, créature) ; un LLM (Gemini Flash, GLM en secours) génère une carte complète : nom et lore des 3 stades, quêtes tutorées avec sous-étapes, matériel requis. Le reveal montre la carte gravée puis retournée.
2. **Réserve** — la carte attend en backlog, gelée, rangée dans la chemise de sa catégorie, tant qu'elle n'est pas exposée.
3. **Exposition** — jusqu'à 5 cartes actives simultanément. Cocher les quêtes (depuis la fiche ou le cartel sous la carte) fait évoluer la carte en direct (Base → Niveau 1 → Niveau 2 selon le nombre de quêtes cochées). Une carte sans activité depuis 14 jours s'assoupit.
4. **Panthéon** — à 100 % des quêtes cochées, la carte rejoint définitivement le catalogue des projets terminés, sur sa planche avec sa plaque (date d'achèvement, durée du projet).

La rareté (SR → LR) donne à la carte sa **matière** (pierre, acier, argent, laque et or) et ses effets de lumière (reflet holographique en SSR, lumière de niche en UR et LR), visibles dès la création, indépendamment de la progression. Chaque carte reçoit aussi trois illustrations générées (best-effort, jamais bloquant, cascade Cloudflare Workers AI → Pollinations.ai), détourées et posées sur un décor de son type.

Autour de la boucle : édition des quêtes après création, découpage IA d'une quête en sous-étapes, journal photo par carte, et une intégration **Dodojo** (connexion OAuth depuis le Profil, envoi d'une quête depuis la fiche, synchro retour des coches chaque soir par cron). L'app s'installe comme PWA (mode hors-ligne sur le shell applicatif).

Le détail complet des règles de gestion (RG-01 à RG-26) est dans [`SPECS_FONCTIONNELLES.md`](./SPECS_FONCTIONNELLES.md).

## 🛠️ Stack technique

| Rôle | Techno |
|------|--------|
| Framework | Next.js 16 (App Router), build de prod en webpack |
| UI | React 19 + Tailwind CSS v4 (jetons `@theme`, thème jour/nuit) + CSS Modules |
| Typographie | Cinzel (titres) + Alegreya Sans (texte), via `next/font` |
| Langage | TypeScript strict |
| Base de données | Supabase (PostgreSQL + RLS, Auth, Storage) |
| Génération LLM | Google Gemini Flash + GLM (z.ai) en secours |
| Génération d'images | Cloudflare Workers AI / Pollinations.ai, illustrations servies par `next/image` |
| PWA | Serwist (service worker, offline) |
| Hébergement | Vercel (+ Vercel Cron pour la synchro Dodojo) |
| Tests unitaires/intégration | Vitest + Testing Library |
| Tests e2e | Playwright |

Aucune bibliothèque d'icônes ni d'animation : icônes au trait faites maison, effets en CSS. Détail des choix et alternatives écartées dans [`ADR.md`](./ADR.md).

## 🚀 Démarrage local

```bash
git clone https://github.com/ouro84/atrium.git
cd atrium
npm install
cp .env.example .env.local
```

Renseigner dans `.env.local` :

| Variable | Description |
|----------|--------------|
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clé publique Supabase |
| `SUPABASE_SECRET_KEY` | Clé service Supabase (bypass RLS — serveur/tests uniquement) |
| `SUPABASE_DB_PASSWORD` | Mot de passe DB (CLI Supabase, dev local) |
| `GEMINI_API_KEY` | Clé API Google AI Studio |
| `GLM_API_KEY` | Clé z.ai (endpoint général, jamais Coding Plan), dernier secours du LLM |
| `CLOUDFLARE_ACCOUNT_ID` / `CLOUDFLARE_API_TOKEN` | Génération d'images, provider principal |
| `POLLINATION_API_KEY` | Génération d'images, Pollinations.ai (clé obligatoire) |
| `DODOJO_TOKEN_ENC_KEY` | Clé AES-256-GCM (32 octets base64) des tokens Dodojo stockés en base ; même valeur en prod et en preview |
| `CRON_SECRET` | Secret envoyé par Vercel Cron à `/api/cron/dodojo-sync` (401 sans lui) |

Optionnelles — voir [`.env.example`](./.env.example) : `GEMINI_MODEL(S)`, `GLM_MODEL`, `IMAGE_PROVIDER`, `IMAGE_GEN_DISABLE`, `GENERATE_MOCK_MODE`, `DODOJO_BASE_URL` (défaut `https://dodojo.vercel.app`), `SMOKE_TEST_TOKEN`, `E2E_USER_*` et `E2E_BASE_URL`. Pour le CLI Supabase (migrations, dev uniquement, jamais en CI) : `SUPABASE_ACCESS_TOKEN` dans l'environnement du shell.

```bash
npm run dev
```

L'app tourne sur [http://localhost:3000](http://localhost:3000).

## 📜 Scripts disponibles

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

Scripts lancés à la main avec `node` (hors `package.json`) : génération des assets (`scripts/generate-icons.mjs`, `scripts/gen-textures.mjs`, `scripts/gen-decors.mjs`, `scripts/gen-reveal-wall.mjs`, `scripts/salles/`), seed et nettoyage des cartes d'audit (`scripts/dev-mock/`), lot de détourage local (`scripts/cutout/`, Python), mesures de performance (`scripts/perf/`, `scripts/salles/measure-idle.mjs`). Chaque dossier a son README ou son en-tête d'usage.

## ✅ Tests & CI

- **Vitest** couvre la logique métier (`lib/`), les Server Actions, les routes et les composants (Testing Library), plus des gardes sur le CSS (contraste des jetons jour et nuit, budget d'animation des salles).
- **Playwright** couvre les parcours critiques (auth, cycle de vie d'une carte, salles, édition des quêtes, journal, Dodojo, isolation multi-utilisateur RLS, thème, PWA, mouvement réduit) et un smoke test qui crée puis nettoie une vraie carte en prod.
- CI GitHub Actions :
  - [`ci.yml`](./.github/workflows/ci.yml) : un seul job `ci` sur chaque PR, dans l'image Playwright officielle : tests Vitest, lint, build, puis e2e Playwright sur ce même build (hors `@smoke`). Ignoré pour un changement de documentation seule.
  - [`rls.yml`](./.github/workflows/rls.yml) : isolation RLS contre un Supabase local éphémère, déclenché par chemin (migrations, test RLS, `lib/scope.ts`, `lib/dodojo/sync.ts`).
  - [`smoke.yml`](./.github/workflows/smoke.yml) : smoke prod, après chaque déploiement Production réussi, cron hebdomadaire et à la demande.

## 📖 Documentation

- [`SPECS_FONCTIONNELLES.md`](./SPECS_FONCTIONNELLES.md) — vision produit, user stories, règles de gestion, modèle de données, schéma de génération LLM.
- [`docs/features/`](./docs/features/) — fiches des features du cycle de refonte (parcours, critères d'acceptation).
- [`ADR.md`](./ADR.md) — décisions d'architecture (stack, base de données, auth, LLM, images, Dodojo, tests, performance) et prérequis de déploiement.
- [`DESIGN.md`](./DESIGN.md) — système visuel : jetons, thème jour/nuit, typographie, salles, cartes.
- [`PRODUCT.md`](./PRODUCT.md) — intention produit.
- [`CLAUDE.md`](./CLAUDE.md) — conventions de dev, pièges connus (et les `CLAUDE.md` de `lib/`, `components/card/`, `app/api/generate/`).

## 🌐 Production

[https://atrium-lime.vercel.app/](https://atrium-lime.vercel.app/)
