<p align="center">
  <img src="./atrium_logo.svg" alt="Atrium" width="120" />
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

## 🔄 La Core Loop

1. **Atelier** — tu saisis un titre et une catégorie ; un LLM (Gemini Flash, GLM en secours) génère une carte complète : nom, lore, quêtes tutorées et matériel requis.
2. **Réserve** — la carte attend en backlog, gelée, tant qu'elle n'est pas exposée.
3. **Exposition** — jusqu'à 5 cartes actives simultanément. Cocher les quêtes fait évoluer la carte en direct (Base → Niveau 1 → Niveau 2 selon le nombre de quêtes cochées).
4. **Panthéon** — à 100% des quêtes cochées, la carte rejoint définitivement le classeur des projets terminés. Les cartes rares (rareté **UR**/**LR**) portent un habillage holographique (Holo/Holo Suprême) visible dès leur création, indépendant de leur progression.

Chaque carte reçoit aussi une illustration générée (best-effort, jamais bloquant, cascade Cloudflare Workers AI → Pollinations.ai), et l'app s'installe comme PWA (mode hors-ligne sur le shell applicatif).

Le détail complet des règles de gestion (RG-01 à RG-14) est dans [`SPECS_FONCTIONNELLES.md`](./SPECS_FONCTIONNELLES.md).

## 🛠️ Stack technique

| Rôle | Techno |
|------|--------|
| Framework | Next.js (App Router) |
| UI | React 19 + Tailwind CSS v4 |
| Langage | TypeScript strict |
| Base de données | Supabase (PostgreSQL + RLS) |
| Génération LLM | Google Gemini Flash + GLM (z.ai) en secours |
| Génération d'images | Cloudflare Workers AI / Pollinations.ai |
| PWA | Serwist (service worker, offline) |
| Hébergement | Vercel |
| Tests unitaires/intégration | Vitest |
| Tests e2e | Playwright |

Détail des choix et alternatives écartées dans [`ADR.md`](./ADR.md).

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

`GEMINI_MODEL(S)`, `GLM_MODEL`, `IMAGE_PROVIDER`, `IMAGE_GEN_DISABLE`, `GENERATE_MOCK_MODE`, `E2E_USER_*` et `E2E_BASE_URL` sont optionnels — voir [`.env.example`](./.env.example).

```bash
npm run dev
```

L'app tourne sur [http://localhost:3000](http://localhost:3000).

## 📜 Scripts disponibles

| Commande | Effet |
|----------|-------|
| `npm run dev` | Serveur de développement |
| `npm run build` | Build de production |
| `npm run start` | Sert le build de production |
| `npm run lint` | ESLint |
| `npm run test:run` | Suite Vitest (unitaire/intégration) |
| `npm run test:e2e` | Suite Playwright (hors smoke prod) |
| `npm run test:e2e:smoke` | Smoke test prod (création réelle via le LLM) |
| `npm run check:gemini` | Vérifie qu'un modèle Gemini free tier répond réellement (lit `.env.local`) |
| `npm run check:glm` | Vérifie que GLM (z.ai) répond réellement (lit `.env.local`) |
| `npm run check:image-gen` | Vérifie qu'un fournisseur d'images répond réellement (lit `.env.local`) |
| `npm run check:image-gen` | Vérifie que la cascade de génération d'images répond réellement |
| `npm run seed:mock-cards` | Seed des cartes fixtures (`GENERATE_MOCK_MODE`) |

## ✅ Tests & CI

- **Vitest** couvre la logique métier (`lib/`) et les Server Actions/routes.
- **Playwright** couvre les parcours critiques (auth, cycle de vie d'une carte, isolation multi-utilisateur RLS) et un smoke test qui crée puis nettoie une vraie carte en prod.
- CI GitHub Actions : [`ci.yml`](./.github/workflows/ci.yml) (lint + tests + build, sur chaque PR), [`rls.yml`](./.github/workflows/rls.yml) (isolation RLS, déclenché par chemin), [`smoke.yml`](./.github/workflows/smoke.yml) (smoke prod, cron hebdomadaire + post-déploiement).

## 📖 Documentation

- [`SPECS_FONCTIONNELLES.md`](./SPECS_FONCTIONNELLES.md) — vision produit, user stories, règles de gestion, schéma de génération LLM.
- [`ADR.md`](./ADR.md) — décisions d'architecture (stack, base de données, auth, stratégie de tests).
- [`CLAUDE.md`](./CLAUDE.md) — conventions de dev, pièges connus, structure de dossiers.

## 🌐 Production

[https://atrium-lime.vercel.app/](https://atrium-lime.vercel.app/)
