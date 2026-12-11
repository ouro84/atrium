<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-white.svg">
    <img src="docs/assets/logo.svg" alt="Atrium" width="120">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/ouro84/atrium/actions/workflows/ci.yml"><img src="https://github.com/ouro84/atrium/actions/workflows/ci.yml/badge.svg?event=pull_request" alt="CI"></a>
  <a href="https://github.com/ouro84/atrium/actions/workflows/rls.yml"><img src="https://github.com/ouro84/atrium/actions/workflows/rls.yml/badge.svg?event=pull_request" alt="RLS DB"></a>
  <a href="https://github.com/ouro84/atrium/actions/workflows/smoke.yml"><img src="https://github.com/ouro84/atrium/actions/workflows/smoke.yml/badge.svg" alt="Smoke prod"></a>
  <a href="LICENSE.md"><img src="https://img.shields.io/badge/licence-PolyForm%20Noncommercial-blue" alt="Licence PolyForm Noncommercial 1.0.0"></a>
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white" alt="Supabase">
</p>

# Atrium

Atrium transforme tes projets perso (bricolage, tech, jardinage...) en cartes à collectionner, dans l'esprit de Pokémon TCG Pocket. Chaque projet devient une carte qui évolue quand tu coches ses quêtes, avec un tutoriel pas à pas et la liste du matériel.

C'est un gestionnaire de projets pour une seule personne : il recense tes projets, te guide pas à pas et sert de levier de motivation. L'app est pensée d'abord pour le téléphone (installable en PWA) et fonctionne aussi sur ordinateur.

## Ce que fait Atrium

L'application est un petit musée romain : chaque écran est une salle (Entrée, Atelier, Réserve, Exposition, Panthéon, Profil), éclairée de jour ou de nuit selon le réglage Auto / Jour / Nuit du Profil. Un projet suit quatre étapes, la boucle de jeu :

1. Atelier : tu saisis un titre et une catégorie (et, si tu veux, des « Consignes au graveur » : rareté, durée, créature). Un LLM (Gemini Flash, GLM en secours) génère une carte complète : nom et lore des 3 stades, quêtes tutorées avec sous-étapes, matériel requis. Le reveal montre la carte gravée puis retournée.
2. Réserve : la carte attend en backlog, gelée, rangée dans la chemise de sa catégorie, tant qu'elle n'est pas exposée.
3. Exposition : jusqu'à 5 cartes actives simultanément. Cocher les quêtes (depuis la fiche ou le cartel sous la carte) fait évoluer la carte en direct, de Base à Niveau 1 puis Niveau 2 selon le nombre de quêtes cochées. Une carte sans activité depuis 14 jours s'assoupit.
4. Panthéon : à 100 % des quêtes cochées, la carte rejoint définitivement le catalogue des projets terminés, sur sa planche avec sa plaque (date d'achèvement, durée du projet).

La rareté (SR, SSR, UR, LR) donne à la carte sa matière (pierre, acier, argent, laque et or) et ses effets de lumière (reflet holographique en SSR, lumière de niche en UR et LR), visibles dès la création, indépendamment de la progression. Chaque carte reçoit aussi trois illustrations générées (best-effort, jamais bloquant, cascade Cloudflare Workers AI puis Pollinations.ai), détourées et posées sur un décor de son type.

Autour de la boucle : édition des quêtes après création, découpage IA d'une quête en sous-étapes, journal photo par carte, et une intégration avec [Dodojo](https://github.com/ouro84/dodojo), l'app de tâches du quotidien du même auteur (connexion OAuth depuis le Profil, envoi d'une quête depuis la fiche, synchro retour des coches chaque soir par cron). L'app s'installe comme PWA, avec un mode hors-ligne sur le shell applicatif.

## Instance en ligne

Une instance tourne sur [atrium-lime.vercel.app](https://atrium-lime.vercel.app). C'est celle de l'auteur : elle n'a pas d'inscription publique, les comptes sont créés à la main dans Supabase et chaque compte ne voit que ses propres cartes. Pour essayer Atrium, lance ta propre instance.

## Stack

- Next.js 16 (App Router, build de production en webpack), React 19, TypeScript strict.
- Tailwind CSS v4 et CSS Modules, thème jour/nuit, Cinzel et Alegreya Sans via `next/font`. Aucune bibliothèque d'icônes ni d'animation : icônes au trait faites maison, effets en CSS.
- Supabase : PostgreSQL avec RLS, Auth, Storage.
- Génération de cartes par Google Gemini Flash, avec GLM (z.ai) en secours. Illustrations par Cloudflare Workers AI ou Pollinations.ai, servies par `next/image`.
- PWA avec Serwist, hébergement Vercel (et Vercel Cron pour la synchro Dodojo).
- Tests avec Vitest et Testing Library, e2e avec Playwright.

## Démarrage rapide

Il te faut Node.js 22 (la version de la CI), un projet Supabase (les migrations sont dans `supabase/migrations`), une clé Google AI Studio pour Gemini, un compte Cloudflare (Workers AI) et une clé Pollinations pour les illustrations. La clé z.ai (GLM) sert de secours. Comme il n'y a pas d'inscription, crée ton premier compte à la main dans Supabase.

```bash
git clone https://github.com/ouro84/atrium.git
cd atrium
npm install
cp .env.example .env.local   # puis renseigne les variables
npm run dev
```

L'app tourne sur [http://localhost:3000](http://localhost:3000). Les variables d'environnement, les scripts npm et la CI sont décrits dans [docs/developpement.md](./docs/developpement.md).

## Documentation

- [`SPECS_FONCTIONNELLES.md`](./SPECS_FONCTIONNELLES.md) : vision produit, user stories, règles de gestion (RG-01 à RG-26), modèle de données, schéma de génération LLM.
- [`docs/features/`](./docs/features/) : fiches des features du cycle de refonte (parcours, critères d'acceptation).
- [`docs/developpement.md`](./docs/developpement.md) : variables d'environnement, scripts, tests et CI.
- [`ADR.md`](./ADR.md) : décisions d'architecture (stack, base de données, auth, LLM, images, Dodojo, tests, performance) et prérequis de déploiement.
- [`DESIGN.md`](./DESIGN.md) : système visuel (jetons, thème jour/nuit, typographie, salles, cartes).
- [`PRODUCT.md`](./PRODUCT.md) : intention produit.
- [`CLAUDE.md`](./CLAUDE.md) : contexte et consignes pour les agents de code, avec les conventions de dev et les pièges connus (complété par les `CLAUDE.md` de `lib/`, `components/card/` et `app/api/generate/`).
- [`AGENTS.md`](./AGENTS.md) : un court rappel pour les agents de code, qui renvoie à la documentation de Next.js livrée dans `node_modules`.

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE.md) : tu peux utiliser, modifier et partager le code à des fins non commerciales. Toute utilisation commerciale est interdite.
