# 🏛️ Architectural Decision Records — Atrium

---

## ADR-01 — Stack Technique Principale
* **Contexte :** Besoin d'une webapp solo, visuellement riche, rapide à développer et maîtrisée par les LLM.
* **Décision :** Framework **Next.js (App Router)** + **TypeScript Strict**.
* **Justification :** Centralisation du frontend et des routes API (LLM) dans un même dépôt autonome. App Router permet des Server Components et des Route Handlers dans le même projet, ce qui est nécessaire pour isoler les appels LLM côté serveur.
* **Versions en place (2026-11-01, `package.json`) :** Next.js 16.2.9, React 19.2.4, TypeScript 5, Tailwind CSS 4, Supabase SSR 0.12, Serwist 9.5, Vitest 4, Playwright 1.61, Node 22 en CI. Le build de prod est forcé en webpack (`next build --webpack`) car `@serwist/next` ne supporte pas Turbopack, bundler par défaut de `next build` en Next 16 ; `npm run dev` reste en Turbopack (sans service worker), `npm run dev:pwa` en webpack (détail : `CLAUDE.md`, « PWA = Serwist »).
* **Alternatives écartées :**
  * *Remix* : même paradigme full-stack, écarté car Next.js est mieux couvert par les LLMs de codage (plus de corpus d'entraînement).
  * *SvelteKit* : plus léger, écarté car l'écosystème React (composants tiers, exemples) est un atout pour la vitesse de développement solo.

## ADR-02 — Base de Données et Persistance
* **Contexte :** Stockage relationnel simple (Cartes → Quêtes/Matériel) avec option de scalabilité future multi-utilisateur.
* **Décision :** **Supabase (PostgreSQL)**.
* **Justification :** Free tier suffisant pour un usage solo (500 MB). Base relationnelle SQL robuste pour les relations `cards → quests → materials`. Auth Supabase disponible sans configuration supplémentaire pour une V2 multi-compte.
* **État (2026-11-01) :** Supabase porte aussi l'authentification et la RLS (ADR-07) et le stockage des fichiers : bucket public `card-art` (illustrations et détourages, ADR-08) et bucket privé `card-journal` (journal photo, ADR-10). Tables : `cards`, `quests`, `quest_steps`, `materials`, `categories`, `card_photos`, `dodojo_connections` (modèle : `SPECS_FONCTIONNELLES.md`). Une seule base partagée par la prod, les previews et les e2e : toute migration se pousse avant la branche qui en dépend (voir Prérequis de déploiement).
* **Alternatives écartées :**
  * *PlanetScale / Neon* : PostgreSQL managé également gratuit, mais nécessite un ORM séparé (Prisma) — couche supplémentaire inutile pour ce scope.
  * *Firebase (Firestore)* : NoSQL inadapté à un modèle relationnel strict avec Foreign Keys.

## ADR-03 — Style et Effets Visuels
* **Contexte :** Une identité de musée romain (« l'atrium », issues #185 à #197) éclairée de jour ou de nuit, et des cartes qui se lisent comme des objets physiques : matière par rareté, reflet holographique qui suit le pointeur, lumières de salle animées. Le tout sur téléphone, sans dégrader l'idle ni l'INP (ADR-11).
* **Décision (révisée par #153, #185 et #215 ; la décision initiale prévoyait Tailwind v4 + Lucide React et un tilt dans un composant `CardHolo.tsx` : ni Lucide ni `CardHolo.tsx` n'existent dans le code) :**
  * **Tailwind CSS v4 en CSS-first** : aucun `tailwind.config`, les jetons vivent dans le bloc `@theme static` de `app/globals.css` (couleurs OKLCH, échelle z, tailles `--container-*`). Tout usage de couleur passe par un jeton (pas de hex, d'`oklch()` littéral ni de `bg-white` dans un composant).
  * **Thème jour/nuit sans script** : réglage Auto / Jour / Nuit stocké par appareil dans le cookie `atrium-theme` (Server Action `setTheme`, `lib/theme.ts`) ; `app/layout.tsx` pose `data-theme` sur `<html>` pour un choix explicite, et les jetons de thème sont surchargés dans deux blocs CSS identiques (`:root[data-theme="dark"]` et `prefers-color-scheme: dark` en Auto). Aucun composant ne lit le thème : il est dans les valeurs des jetons. Le recto des cartes (`card-*`, `type-*`) est fixe jour et nuit.
  * **Typographie** Cinzel (titres, noms de carte) + Alegreya Sans (texte courant), chargées par `next/font/google`.
  * **Matières des cartes et des salles en CSS Modules** (`components/card/CardBase.module.css`, `components/salle/**`), sans couleur littérale ; textures générées par script à graine fixe (sauf quelques sources figées : badigeon, encre, image de l'atelier), jamais éditées à la main.
  * **Holo en CSS + `useHoloMotion`** (`components/card/useHoloMotion.ts`, cœur pur `lib/holo-motion.ts`) : un ressort maison écrit des variables CSS sur la carte, les calques de fusion ne font que les lire ; pointeur seulement, pas de gyroscope ; aucune boucle infinie dans une grille.
  * **Icônes faites maison** au trait (`components/ui/nav-icons.tsx`, glyphes de l'établi), `currentColor`.
  * **Aucune bibliothèque d'animation** : transitions et keyframes CSS, Web Animations API et WebGL écrit à la main pour le reveal de l'Atelier (`components/atelier/engraving/`).
* **Justification :** Zéro dépendance visuelle, bundle minimal. Les jetons rendent le thème nuit et le contraste vérifiables par test (`lib/__tests__/design-contrast.test.ts`, ≥ 4,5:1 dans les deux thèmes) ; le budget d'animation des salles l'est aussi (`lib/__tests__/idle-budget.test.ts`). Le détail vit dans `DESIGN.md` et `CLAUDE.md`.
* **Alternatives écartées :**
  * *Framer Motion* : puissante mais ~50 KB, overkill pour un reflet piloté par quelques variables CSS.
  * *Lucide React (ou une autre bibliothèque d'icônes)* : une dépendance pour une dizaine d'icônes de navigation ; remplacée par des icônes au trait dessinées pour l'identité.
  * *Thème par script inline ou par `localStorage`* : flash au chargement ou script bloquant ; le cookie lu côté serveur suffit.
  * *Tailwind CSS v3* : écarté car v4 apporte de meilleures performances et une config plus simple. **Attention : la majorité des exemples en ligne sont en v3 — toujours vérifier la doc v4 avant de commiter une classe.**

## ADR-04 — LLM de Génération de Cartes
* **Contexte :** La génération de la fiche carte (nom monstrisé, lore, quêtes, matériel, rareté) est le cœur du produit. Elle nécessite un LLM appelé côté serveur, avec un format de sortie structuré et exploitable directement en base.
* **Décision :** **Cascade Gemini (free tier) + GLM gratuit z.ai en dernier secours** (issue #150). Décision initiale (historique) : Google Gemini Flash seul, API gratuite.
* **Justification :** Free tier suffisant pour un usage solo personnel ; les quotas par modèle s'épuisent et les modèles récents sont souvent surchargés, d'où une cascade de plusieurs modèles et un second fournisseur en secours.
* **Note (issue #25) :** La génération d'images n'utilise finalement **pas** Imagen/Google — voir ADR-08 (cascade de providers gratuits externes, décision prise faute de free tier Imagen confortable au moment de l'implémentation).
* **Alternatives écartées :**
  * *Anthropic Claude / OpenAI GPT-4o-mini* : payants au token, inadaptés à un projet perso sans budget.
* **Contraintes d'implémentation :**
  * La clé API (`GEMINI_API_KEY`) est dans `.env.local` — **jamais exposée côté client**.
  * Tous les appels LLM transitent par une **Route Handler Next.js** (`app/api/generate/route.ts`). Aucun appel direct depuis le navigateur.
  * La réponse est demandée en **JSON strict** via `response_mime_type: "application/json"` ET `responseSchema` (schéma JSON Schema typé). Le `responseSchema` est obligatoire pour forcer la structure et éliminer les hallucinations de format — `response_mime_type` seul ne suffit pas. Voir schéma dans `SPECS_FONCTIONNELLES.md`.
  * **Stratégie d'erreur et cascade — historique (issue #26, remplacée par la note du 2026-10-13 ci-dessous) :** 1 retry automatique en cas de timeout ou rate-limit (délai fixe 2s) ; cascade de 5 modèles Gemini free tier (`gemini-3.5-flash` → `gemini-3.1-flash-lite` → `gemini-3.1-flash-lite-preview` → `gemini-2.5-flash` → `gemini-2.5-flash-lite`) car `gemini-2.0-flash` avait perdu son quota free tier (`limit: 0`). Aucune carte partielle n'est écrite en base — c'est tout ou rien (toujours vrai).
  * **Note du 2026-10-13 (issue #150) — cascade bornée Gemini puis GLM :** `lib/llm.ts` (orchestration), `lib/llm-providers.ts` (appels Gemini / GLM), `lib/llm-card.ts` (schéma, validation), `lib/llm-prompt.ts`, `lib/deadline.ts` (timeouts). Ordre par défaut : `gemini-3.6-flash` → `gemini-3.5-flash-lite` → `gemini-2.5-flash` → `gemini-2.5-flash-lite` → `glm-4.7-flash` → `glm-4.5-flash`. Timeouts : **45 s** par appel Gemini, **120 s** par appel GLM, **échéance globale de 270 s** pour la cascade, mesurée depuis le début de la requête (`startedAt` capturé en première ligne de `POST`), sous le timeout de 300 s de la fonction Vercel. Bascule immédiate (sans retry) sur timeout, Gemini 429/404/503 et toute réponse HTTP non-2xx de z.ai ; retry unique après 2 s sur erreur transitoire (réseau, JSON illisible, validation échouée). Sans `GLM_API_KEY`, les maillons GLM sont retirés (un `console.warn`).
  * **Modèles retirés ou écartés, mesures du 2026-10-13 :** `gemini-3.5-flash` et `gemini-3.1-flash-lite*` retirés de la cascade par défaut ; `gemini-3.6-flash` répond souvent 503 « high demand » mais reste en tête car c'est le meilleur quand il répond ; **`gemini-3.8-flash` exclu** : 114 à plus de 200 s pour un prompt d'une ligne, incompatible avec l'échéance de 270 s. GLM gratuit : 36 à 71 s par carte, `glm-4.7-flash` répond souvent 429 / code 1305 (d'où `glm-4.5-flash` en dernier maillon).
  * **GLM = endpoint général, jamais le Coding Plan :** `https://api.z.ai/api/paas/v4/chat/completions`, jamais `/api/coding/...` — la politique d'usage du Coding Plan z.ai le restreint aux outils de code officiels, ce qui exclut une utilisation depuis une application. z.ai n'accepte que `response_format: { type: 'json_object' }` (pas de `json_schema`) : le schéma JSON est donc injecté dans le prompt, la réponse est lue par `extractJson` (tolère les balises ```json) puis validée par `validateGeneratedCard` ; `thinking: { type: 'disabled' }`.
  * **Résolution des modèles :** `GLM_MODEL` (force un seul modèle GLM) > `GEMINI_MODEL` (force un seul modèle Gemini) > `GEMINI_MODELS` (liste CSV Gemini, GLM conservé en secours) > défaut. Détection avant déploiement : `npm run check:gemini` et `npm run check:glm` (vrais appels, lisent `.env.local`) ; détection continue : smoke prod (`SMOKE_TEST_CASCADE` = `gemini-3.5-flash-lite` puis `gemini-2.5-flash-lite`). Diagnostic : logs runtime Vercel (`get_runtime_errors`, route `/api/generate`).

## ADR-05 — CI/CD
* **Contexte :** Garantir qu'aucun code cassé n'atteint `main` sur un projet développé en solo avec un assistant LLM (risque de régression silencieuse).
* **Décision :** **GitHub Actions** (tests Vitest, lint, build puis e2e Playwright sur chaque PR) + **Vercel** (déploiement automatique sur merge dans `main`, previews par branche).
* **Justification :** Vercel détecte Next.js automatiquement, déploiement en 0 config. GitHub Actions bloque le merge si les tests, le lint, le build ou les e2e échouent. Gratuit dans les deux cas pour un repo privé solo.
* **Alternatives écartées :**
  * *Railway / Render* : hébergement alternatif valable, mais Vercel a une intégration Next.js native plus robuste (ISR, Edge Functions, etc.).
* **Configuration requise :**
  * Secrets GitHub Actions : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (⚠️ pas `ANON_KEY` — Supabase SSR v0.12 a renommé cette variable)
  * Pipeline CI : `npm ci → npm run test:run → npm run lint → npm run build → e2e` sur chaque PR (un seul job `ci`, pas de run sur `push` sur `main` depuis le 2026-10-22)
  * Secrets additionnels, réservés à l'étape e2e du job `ci` : `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `GLM_API_KEY`, `E2E_USER_EMAIL`, `E2E_USER_PASSWORD`, `E2E_USER_B_EMAIL`, `E2E_USER_B_PASSWORD`
  * L'étape `e2e` (Playwright, dans l'image officielle `mcr.microsoft.com/playwright`, sur le build du job `ci`) exclut le tag `@smoke`. Le smoke prod tourne dans `.github/workflows/smoke.yml` (dispatch + cron + **`deployment_status`**), cible `https://atrium-lime.vercel.app`.
  * **Job `rls-db`** (issue #26) : lance un Supabase local éphémère (`supabase start` applique les migrations, dont RLS), expose les tables aux rôles API (`grant` anon/authenticated — la RLS reste active), puis exécute `lib/__tests__/rls.integration.test.ts` avec les clés issues de `supabase status -o env`. Rend l'isolation RG-08 vérifiée à chaque PR (auparavant skippée faute de stack).
  * **Smoke post-déploiement** : `smoke.yml` se déclenche automatiquement sur `deployment_status` **Production réussi** (en plus du cron et du dispatch manuel). Effectif une fois le workflow présent sur `main` (GitHub lit les workflows d'event depuis la branche par défaut).
  * **Optimisation des minutes (repo privé, quota 2000 min/mois) :** (1) `concurrency: cancel-in-progress` sur `ci.yml`/`rls.yml` — annule les runs obsolètes ; (2) `paths-ignore` (`**/*.md`, `docs/**`, `.env.example`) — un changement doc-only ne lance pas la CI ; (3) étape `e2e` **uniquement sur PR** (`if: github.event_name == 'pull_request'`), dans le même job que les tests, lint et build (un checkout, un `npm ci` et un `next build` de moins) ; **plus aucun run sur `push` sur `main`** (2026-10-22 : le squash d'une PR à jour redonne l'arbre validé, Vercel reconstruit main, ~6 min économisées par merge) ; `timeout-minutes` sur chaque job ; cache `.next/cache` ; rapport Playwright envoyé seulement en cas d'échec ; image Playwright au lieu d'`apt-get` (11 min pour 23 Mo le 2026-10-22) ; (4) `rls-db` déplacé dans `rls.yml`, déclenché **par chemin** (surface RLS : `supabase/**`, `lib/__tests__/rls.integration.test.ts`, `lib/scope.ts`, `lib/dodojo/sync.ts` depuis #151, et le workflow lui-même) car le job Docker Supabase (~4 min) est le plus coûteux et RLS change rarement ; (5) smoke cron **hebdomadaire** (lundi) — le smoke post-déploiement couvre la fraîcheur à chaque deploy. Estimé : ~530 → ~130 min/mois.

## ADR-06 — Stratégie de Tests
* **Contexte :** La logique métier (calcul de stade d'évolution, validation du schéma LLM, règles de gestion de l'Exposition) doit être couverte sans nécessiter un navigateur ni une base de données active.
* **Décision :** **Vitest** (tests unitaires et d'intégration) + **Playwright** (tests e2e — livré, issue #19).
* **Justification :** Vitest s'intègre nativement dans l'écosystème Vite/Next.js, syntaxe identique à Jest. La logique dans `lib/` (notamment `card-evolution.ts`) est testable en unitaire pur. Playwright couvre les parcours critiques (création, gestion Exposition, auth, isolation, smoke prod).
* **Alternatives écartées :**
  * *Jest* : fonctionnellement identique à Vitest mais moins bien intégré dans l'écosystème Vite — configuration supplémentaire inutile.
  * *Cypress* : e2e valable mais plus lourd à configurer que Playwright, DX inférieure.
* **Priorité de couverture :**
  1. `lib/card-evolution.ts` — logique de stade d'évolution (unitaire, Phase 1)
  2. `lib/llm-card.ts` — validation du schéma JSON retourné (unitaire, Phase 1)
  3. Parcours e2e (Playwright) — **livré (issue #19)** : auth (login/logout/protection), parcours complet (pioche→quêtes→Panthéon), isolation RLS, smoke prod.
* **Suite de régression déploiement (issue #26, PR #28) :** catalogue QA rejoué à chaque déploiement, cas passants ET non-passants, mappé au pipeline (CI bloquant / smoke post-deploy / checklist manuelle). Ajouts :
  * **Intégration Server Actions** (`lib/actions.test.ts`) via mock Supabase chaînable+thenable partagé (`lib/__tests__/supabase-mock.ts`) : RG-01 (Exposition pleine), RG-06 (delete `count:'exact'`), auto-archive, garde de session.
  * **Routes API** : `app/api/generate` (matrice 400/401/503/500/201 + compensation + ordre auth-avant-LLM), `app/auth/confirm` (verifyOtp + redirections + anti open-redirect).
  * **`generateCard`** : logique de retry (1 retry / 2s) avec fake timers.
  * **Composants** (Testing Library) : `CardBase`, `CardInspector`, `HandClient` (devenu `ExpositionClient`, #34) — états loading/error/empty, interactions, ARIA (a11y sans dépendance axe).
  * **Bornes & entrées adverses** : seuils d'évolution, cas de routage `auth-guard`, bornes du validateur Gemini.
  * **Tier RLS DB activé en CI** via le job `rls-db` (voir ADR-05).
* **Gardes visuelles et de performance (refonte #185 → #197, #215, #154) — état au 2026-11-01 :**
  * *Gardé en test (CI bloquante)* : contraste des paires texte/fond dans les deux thèmes (`lib/__tests__/design-contrast.test.ts`, ≥ 4,5:1, 3:1 pour la bordure de champ) ; CSS des cartes et des salles sans couleur littérale (`CardBase.module.css.test.ts` et les tests CSS de chaque salle) ; budget d'animation des salles (keyframes en `opacity`/`translate`/`rotate`/`scale` seulement, pas de filtre sur une règle animée, bloc `prefers-reduced-motion` obligatoire : `lib/__tests__/idle-budget.test.ts`) ; aucune animation en cours sous `prefers-reduced-motion: reduce` sur l'Exposition, la Réserve, le Panthéon et `/login`, jour et nuit (`e2e/reduced-motion.spec.ts`, compte vide : l'air des salles et l'Entrée, pas les cartes) ; une seule copie de `sharp` (`lib/__tests__/single-sharp.test.ts`) ; cibles tactiles ≥ 44 px (`e2e/touch-targets.spec.ts`).
  * *Mesuré à la main, sans seuil en CI* : coût d'idle et images par seconde des salles (`scripts/salles/measure-idle.mjs`, build de prod, CPU 4×) ; poids, LCP, INP de l'inspecteur et idle par page (`scripts/perf/`, comparaison dans une même session seulement : l'INP absolu dérive de plus de 3× d'un jour à l'autre). Bilan : ADR-11.
  * *Toujours différé* : régression visuelle par capture (snapshots par stade/rareté : aucune capture de référence dans le dépôt, le jugement visuel se fait sur `/dev/card-lab` et `/dev/reveal-lab`) et budgets Lighthouse en CI.

## ADR-07 — Authentification & Isolation des Données (issue #19)
* **Contexte :** La v1 ne gérait aucune authentification (`user_id` NULL, pas de RLS). Nécessité d'isoler les données par utilisateur avant d'ouvrir l'app et de fiabiliser les tests e2e.
* **Décision :** **Supabase Auth email/mot de passe, sans signup public** (comptes créés manuellement). Protection des routes via `middleware.ts` (refresh de session + garde). **RLS PostgreSQL** sur `cards`/`quests`/`materials`, policies `user_id = auth.uid()`. Étendue depuis à toutes les tables utilisateur, directement ou via la carte (`quest_steps`, `categories`, `card_photos`, `dodojo_connections`) et au bucket privé `card-journal` (RG-08).
* **Justification :** Le free tier Supabase Auth couvre l'usage solo. RLS déplace l'isolation dans la base : une requête sans filtre `user_id` ne peut plus fuiter de données — le serveur ne peut pas oublier la garde. Pas de signup public = surface d'attaque minimale pour une app perso.
* **Alternatives écartées :**
  * *Filtrage applicatif `.eq('user_id', …)` sans RLS* : une seule requête oubliée fuite tout — écarté au profit de l'enforcement base.
  * *Signup public + vérification email* : inutile pour un usage solo, surface d'attaque supplémentaire.
* **Contraintes d'implémentation :**
  * Logique de garde pure et testable (`lib/auth-guard.ts` → `guardDecision`) consommée par le middleware ; `/api/*` non authentifié → 401, autres routes protégées → redirect `/login`.
  * `SUPABASE_SECRET_KEY` (clé service, bypass RLS) réservée au serveur/tests (`e2e/helpers/admin.ts`) — jamais côté client.
  * Reset password via `resetPasswordForEmail` → `/auth/confirm` (`verifyOtp`) → `/reset-password` : **exige** la config du template email + Redirect URLs Supabase (voir Prérequis de déploiement).
  * **Anti open-redirect (PR #28) :** le paramètre `next` de `/auth/confirm` n'est accepté que s'il est un chemin relatif même-origine (commence par `/` et pas par `//`) ; sinon fallback `/exposition`. Empêche un `next=//evil.com` ou une URL absolue de détourner la redirection post-`verifyOtp`.
  * Migration d'activation destructive (PURGE de `cards`) — voir Prérequis de déploiement.

## ADR-08 — Génération d'Illustrations de Cartes (issue #25)
* **Contexte :** `cards.image_prompt` existait depuis la v1 (prévu pour une future génération d'image, jamais consommé). Contrainte forte : aucun abonnement payant (ni Gemini/Imagen, ni ChatGPT/DALL-E).
* **Décision :** Cascade de **4 maillons** d'images **gratuits** (révisée le 2026-10-13, issue #150), sur le même principe de bascule que la cascade texte (ADR-04) : `cloudflare-klein` (**Cloudflare Workers AI** `@cf/black-forest-labs/flux-2-klein-4b`, multipart) → `pollinations-klein` (**Pollinations.ai**, `model=klein`) → `pollinations-flux` (`model=flux`) → `cloudflare-schnell` (`@cf/black-forest-labs/flux-1-schnell`, JSON, `steps: 4`). Stockage dans **Supabase Storage** (bucket `card-art`, public). 3 illustrations par carte (`base`/`nv1`/`nv2`, pas de 4e « shiny » — voir `SPECS_FONCTIONNELLES.md` RG-11), générées **best-effort** (RG-10) juste après la création, en arrière-plan (`after()`, issue #94 : la réponse de `/api/generate` ne les attend pas), chaque stade écrit dès qu'il est prêt (#194). Depuis #188, chaque illustration est aussi **détourée** côté serveur par clé chroma (`lib/chroma-key.ts`, `cutout_url_<stade>`, même bucket) et posée sur un décor de type statique (`public/decors/`) ; un lot local BiRefNet (`scripts/cutout/`, jamais sur Vercel ni en CI) traite les stades restés sans détourage. Affichage par `next/image` depuis #154 (ADR-11).
* **Historique :** la décision initiale (issue #25) était Cloudflare `flux-1-schnell` → Hugging Face `FLUX.1-schnell` → Pollinations `flux` sans clé. **Hugging Face a été retiré entièrement** (code, tests, `HUGGINGFACE_API_TOKEN`) : `FLUX.1-schnell` répond 410 (modèle retiré côté `hf-inference`, issue #143), puis `sd3-medium` 402 (plus de crédits gratuits). **Pollinations exige désormais une clé** (401 sans `POLLINATION_API_KEY`) : sans clé, ses maillons sont ignorés (bascule immédiate).
* **Justification :** Aucun provider ne nécessite de carte bancaire. Mesures du 2026-10-13 : Cloudflare klein 14 à 26 s par image (~104 neurons/image, budget 10k neurons/jour), Pollinations klein 5,5 à 6 s, Pollinations flux 5 à 8 s, Cloudflare schnell 1,3 s mais carré (recadré ensuite) — d'où sa place en dernier : le plus rapide, mais la moins bonne qualité. Contrats API **validés en réel** (`npm run check:image-gen`) avant mise en service.
* **Alternatives écartées :**
  * *Google Imagen (« Nano Banana »)* — mentionné comme piste V2 dans ADR-04, mais pas de free tier confortable au moment de l'implémentation ; aurait de toute façon nécessité une cascade de secours (pas de garantie de disponibilité gratuite à long terme).
  * *Génération asynchrone (job/queue en arrière-plan)* — pas d'infrastructure de ce type dans ce repo (pas de queue ; le seul cron, ajouté par #151, sert la synchro Dodojo) ; les 3 stades tournent en parallèle (`Promise.allSettled`) dans un `after()` de la même fonction (#94), donc dans son budget de 300 s, sans complexité d'orchestration supplémentaire.
* **Contraintes d'implémentation :**
  * `lib/image-gen.ts` (cascade providers, pur, sans dépendance Supabase) est séparé de `lib/image-storage.ts` (upload + orchestration) pour rester mockable indépendamment en tests.
  * Bascule immédiate sur 429/404/503 (ou équivalent détecté dans le corps de réponse) ; 1 retry/2s sur erreur transitoire, même provider — même logique que la cascade texte (`lib/llm.ts`), évaluée par maillon (contrats hétérogènes : multipart puis JSON+base64 pour Cloudflare, GET simple pour Pollinations). **Timeouts : 45 s par appel, échéance de 290 s** depuis le début de la requête (`startedAt` transmis par `POST /api/generate`, `lib/deadline.ts`).
  * Un échec image ne déclenche **jamais** le rollback `delete cards` de `app/api/generate/route.ts` (réservé aux échecs de données texte) — bloc `try/catch` séparé, après l'insert `materials`.
  * `IMAGE_GEN_DISABLE=true` (étape `e2e` de `ci.yml`) coupe la génération en CI — évite une dépendance réseau réelle à des fournisseurs externes pendant les tests automatisés.
  * Détection avant déploiement : `npm run check:image-gen` (vrai appel, lit `.env.local`, auto-skip sans `CLOUDFLARE_API_TOKEN`).

## ADR-09 — Intégration Dodojo : client MCP OAuth, tokens chiffrés, cron avec clé service (issue #151)
* **Statut :** Acceptée (#149), implémentée (#151). Spécification : `docs/features/dodojo.md`, RG-25/RG-26.
* **Contexte :** Envoyer des quêtes d'Atrium vers Dodojo (application de tâches voisine, repo `../TODOGaming`, projet Supabase distinct, prod `https://dodojo.vercel.app`) et rapatrier les coches. Contrainte : **aucune modification du repo Dodojo**. Dodojo expose un webhook et un serveur MCP (`POST /api/mcp`, JSON-RPC, OAuth 2.1).
* **Décision :**
  * Atrium est un **client MCP OAuth 2.1** de Dodojo : enregistrement dynamique du client (RFC 7591) au moment de la connexion, `redirect_uri = <origine courante>/api/dodojo/callback` (prod et previews sans configuration), PKCE (verifier et `state` dans un cookie httpOnly), scopes `tasks:read tasks:write`, révocation par `/oauth/revoke`.
  * Tokens stockés dans `dodojo_connections` (RLS propriétaire), **chiffrés en AES-GCM** côté applicatif (`lib/crypto.ts`, clé `DODOJO_TOKEN_ENC_KEY`), jamais renvoyés au navigateur.
  * Synchro retour par **cron Vercel** `0 21 * * *` UTC sur `/api/cron/dodojo-sync`, protégé par `CRON_SECRET` (comparaison en temps constant). Le cron utilise la **clé service** (`SUPABASE_SECRET_KEY`) : c'est la **seule** route applicative autorisée à le faire, puisqu'il agit pour tous les utilisateurs sans session. Le bouton « Synchroniser maintenant » exécute le même code sous la session de l'utilisateur (RLS normale).
* **Justification :**
  * Le webhook Dodojo n'accepte que `{title}` : pas de sous-tâches, pas d'id retourné exploitable pour la synchro. Le MCP couvre `add_task` (avec `parent_id`) et `list_tasks`.
  * L'enregistrement dynamique évite de déclarer un client par environnement dans Dodojo (impossible sans modifier Dodojo).
  * Le chiffrement applicatif protège les tokens en cas de fuite d'un dump ou d'une lecture via la clé service : la base seule ne suffit pas à agir dans Dodojo.
  * Un cron quotidien suffit : on accepte de manquer environ 20 % des coches (tâche cochée un autre jour, abandonnée), au lieu d'un mécanisme temps réel qu'il faudrait ajouter côté Dodojo.
* **Alternatives écartées :**
  * *Clé saisie dans le profil + webhook* (version initiale de #151) : le webhook ne couvre ni les sous-tâches ni la lecture des tâches, donc ni l'envoi structuré ni la synchro retour.
  * *Webhook sortant Dodojo → Atrium* : demande une modification de Dodojo.
  * *Synchro sous session utilisateur uniquement* (au chargement de l'app) : rate les jours sans ouverture d'Atrium ; conservée comme complément manuel.
* **Contraintes d'implémentation :**
  * `list_tasks` renvoie du **texte** (`[x] <uuid> — titre`, sous-tâches indentées), pas du JSON : parsing par regex stricte (`lib/dodojo/list-tasks.ts`), test de contrat sur une sortie réelle enregistrée ; documenté dans `CLAUDE.md` (« `list_tasks` renvoie du TEXTE »).
  * La route cron s'exécute sans session : elle doit être exemptée de la garde de session (`lib/auth-guard.ts`) et refuser toute requête sans `CRON_SECRET` valide (401).
  * Seul un refus définitif du refresh (400 `invalid_grant`/`invalid_request`, ou tokens indéchiffrables avec une clé valide) fait passer la connexion à l'état `reconnect` ; une panne passagère (5xx, 429, réseau) ou une clé `DODOJO_TOKEN_ENC_KEY` absente laisse l'état inchangé. Aucun token en clair dans les logs.
  * Nouvelles variables : `DODOJO_TOKEN_ENC_KEY`, `CRON_SECRET`, `DODOJO_BASE_URL` (Vercel prod + preview, `.env.example`).

## ADR-10 — Journal photo : bucket Supabase privé et URL signées (feature D)
* **Statut :** Acceptée (#149), implémentée (#161). Spécification : `docs/features/journal-photo.md`, RG-23.
* **Contexte :** Les photos d'avancement d'un projet personnel peuvent montrer l'intérieur d'un logement : contrairement aux illustrations générées (bucket public `card-art`, ADR-08), elles sont sensibles.
* **Décision :** Bucket Supabase Storage **privé** `card-journal`, chemins `{user_id}/{card_id}/{photo_id}.webp`, policies `storage.objects` limitées au dossier `auth.uid()`. Lecture par **URL signées** à durée courte, générées côté serveur. Métadonnées dans `card_photos` (RLS propriétaire). Compression côté client (WebP, 1600 px max), quota de 12 photos par carte vérifié côté serveur.
* **Justification :** Le free tier Supabase Storage (1 Go) suffit avec des photos compressées (~200–400 Ko × 12 par carte). Un bucket privé évite qu'une URL devinée ou partagée expose une photo. La compression côté client réduit le volume transféré sur mobile et le stockage consommé.
* **Alternatives écartées :**
  * *Bucket public comme `card-art`* : URL non révocables, exposition de photos personnelles.
  * *Vercel Blob* : second fournisseur de stockage et de facturation, alors que Supabase Storage et sa RLS sont déjà en place.
* **Contraintes d'implémentation :**
  * La suppression d'une carte purge **explicitement** ses objets (une cascade SQL ne supprime pas les objets Storage), avant la suppression de la ligne `cards` ; un échec de purge annule la suppression. À la différence de `card-art`, aucun orphelin n'est toléré.
  * L'isolation du bucket est testée dans `lib/__tests__/rls.integration.test.ts` (job `rls-db`).

## ADR-11 — Performance visuelle des cartes (issue #154)
* **Statut :** Acceptée et implémentée (PR #233 à #237, 2026-11-01). Spécification et mesures : `docs/superpowers/specs/2026-10-22-perf-visuelle-cartes-issue-154-design.md` ; outillage : `scripts/perf/`.
* **Contexte :** La refonte (#185 → #197, #215) a ajouté matières, lumières de salle et décors ; les illustrations (PNG ou JPEG de 1024 × 720 selon le fournisseur, détourages WebP, dans Supabase Storage) étaient servies brutes à toutes les tailles, chaque carte en attente d'illustration interrogeait la base seule, et l'ouverture de l'inspecteur pesait sur l'INP.
* **Décision :**
  * **Illustrations par `next/image`** via `CardImage` : WebP seul, qualité 75, six largeurs, `minimumCacheTTL` d'un an (l'URL porte `?v=<horodatage>`, une régénération change l'URL), `remotePatterns` limité au dossier public `card-art` (`lib/image-config.ts`) ; `sizes` choisi par preset de contexte (`lib/card-image-sizes.ts`, jamais écrit à la main). Repli sur l'URL brute à la première erreur de l'optimiseur. Les décors (`public/decors/`, noms stables) ne passent pas par l'optimiseur.
  * **Une seule copie de `sharp`** : override npm `overrides.next.sharp = "$sharp"` ; avec deux libvips dans le même processus, `/_next/image` renvoie l'original sans le redimensionner (garde : `lib/__tests__/single-sharp.test.ts`).
  * **Assets statiques** (`/salles`, `/decors`, `/textures`, `/reveal`) en `public, max-age=86400, stale-while-revalidate=604800`, **jamais `immutable`** (`lib/static-cache.ts`, en prod seulement).
  * **Sondage groupé** des illustrations en attente : une requête `in('id', ids)` par échéance pour toute la page, cadence qui ralentit, pause onglet caché (`lib/card-art-poll.ts`).
  * **`inert` posé une image après l'ouverture d'un dialogue**, retrait synchrone (`components/ui/dialog-stack.ts`) ; plus aucun `backdrop-filter` dans les salles ni sur l'inspecteur (seul le voile de `ConfirmDialog` garde un `backdrop-blur-sm`).
  * **Garde mouvement réduit** : `e2e/reduced-motion.spec.ts` (ADR-06).
* **Bilan (Exposition mobile, Fast 4G, même session que la référence d'avant refonte `6331d7a`) :** poids transféré 1,75 Mo contre 0,64 Mo, **écart assumé** (matières, lumières et décors de la refonte, déjà recompressés) ; LCP 1 836 contre 3 100 ms, INP de l'inspecteur 616 contre 968 ms, fil principal à l'idle 154 contre 580 ms/s ; LCP de la Réserve et du bureau équivalent (+2 à +6 %) ; 0 `backdrop-filter` contre 6. Les illustrations de la base pèsent −73 % à 640 px.
* **Alternatives écartées :**
  * *AVIF* : environ 50 % de temps d'encodage en plus, payé au premier affichage de chaque variante d'une carte neuve.
  * *`immutable` sur les assets statiques* : leurs noms de fichier n'ont pas d'empreinte, un asset régénéré sous le même nom resterait servi indéfiniment.
  * *Un `select` par carte en attente* : N requêtes à chaque échéance ; remplacé par le sondeur partagé.
* **Détail et pièges** (cache sticky de l'optimiseur, seuils des presets, `npm ls sharp` après toute montée de `next` ou `sharp`) : `CLAUDE.md`, « Images de carte : `next/image` », « Cache des assets statiques » et « Performance visuelle : bilan et garde ».

---

## 🤝 Conventions & Workflow Git
* **Branches :** `main` est protégée. Développement exclusif dans des branches de features (`feat/nom-feature`).
* **Commits :** Respect du format `type: description` (`feat:`, `fix:`, `chore:`, `refactor:`, `test:`, `docs:`).
* **Merge :** jamais avant la CI verte ; squash d'une PR à jour avec `main`.
* **Secrets :** Fichier `.env.local` contenant les clés Supabase, strictement listé dans le `.gitignore`.

---

## Prérequis de déploiement — issue #19 (Auth + RLS)

Avant d'appliquer la migration `20260702120000_auth_rls.sql` et de déployer l'auth en prod :

1. **Backup de la table `cards`** — la migration exécute un `delete from public.cards` inconditionnel (irréversible). Sauvegarder avant d'appliquer.
2. **Template email « Reset Password »** + Redirect URLs Supabase configurés (voir le piège reset password dans CLAUDE.md).
3. **Comptes créés manuellement** dans Supabase (pas de signup public) : compte perso + comptes e2e `E2E_USER_*` et `E2E_USER_B_*` (confirmés).
4. **GitHub Secrets** ajoutés pour le job e2e : `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `GLM_API_KEY` (depuis #150), `E2E_USER_EMAIL`, `E2E_USER_PASSWORD`, `E2E_USER_B_EMAIL`, `E2E_USER_B_PASSWORD`.
5. **`smoke.yml`** : vérifier que `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_SECRET_KEY` pointent sur le MÊME projet Supabase que la prod (le cleanup s'y connecte directement).

---

## Prérequis de déploiement — issue #142 (charte de design des créatures)

Appliquer la migration `20260821000000_creature_design_overrides.sql` (deux colonnes `origin_creature_*` nullables sur `cards`, avec contraintes `check`) **avant** le déploiement du code, sinon l'insert de carte échoue sur colonne inexistante. Additive et sans backfill : les cartes existantes gardent `null`, ce qui signifie « valeur tirée par hash », re-dérivable depuis `origin_title` et `type` — elle peut donc être appliquée en avance sans impact sur le code en place. Aucune colonne n'est ajoutée pour `creature_identity`, fusionnée dans les colonnes `image_prompt_*` existantes. Application : `npx supabase db push --linked` (le poste de dev n'a pas de stack locale — ni `supabase/config.toml`, ni Docker — donc pas de répétition possible en local ; le SQL est validé par le job `rls.yml`, qui monte une stack éphémère en CI).

---

## Prérequis de déploiement — issue #158 (édition des quêtes)

**Déjà appliquée en prod** (vérifié le 2026-11-01). Appliquer la migration `20261013120000_cards_last_activity_at.sql` (colonne `cards.last_activity_at timestamptz not null default now()`) **avant** le déploiement du code. Sans elle, `touchCardActivity` logue `Could not find the 'last_activity_at' column` à chaque édition de quête : non bloquant (l'édition est enregistrée, l'échec est best-effort) mais bruyant dans les logs runtime. Additive et sans backfill : les cartes existantes reçoivent `now()` (aucune carte assoupie le jour de la mise en prod), elle peut donc être appliquée en avance sans impact sur le code en place. Application : `npx supabase db push --linked` ; le SQL est validé en CI par le job `rls.yml`. **Depuis #160, bloquant** : `pickCard` écrit `last_activity_at` avec le statut ; sans la migration, « Exposer » échoue. Les e2e tournant contre la base partagée, la migration doit aussi être appliquée avant la CI e2e.

## Prérequis de déploiement — issue #161 (journal photo)

Deux migrations, **déjà appliquées en prod** (2026-10-13/14, revérifié le 2026-11-01) : `20261013180000_card_journal.sql` (table `card_photos`, trigger de quota, bucket privé `card-journal` et ses policies `storage.objects`) et `20261013190000_card_photos_integrity.sql` (trigger `card_photos_immutable_columns` qui interdit de modifier `card_id`/`user_id`/`storage_path`, check `card_photos_storage_path_in_card_folder`). Elles doivent précéder le déploiement du code : sans elles, l'onglet Journal échoue et `deleteCard` ne peut plus lister le dossier Storage, donc **aucune carte ne peut être supprimée**. Additives, sans backfill. Application : `npx supabase db push --linked` (jamais modifier une migration déjà appliquée : tout correctif passe par une nouvelle). Vérifier dans le dashboard Supabase (Storage) que le bucket `card-journal` est **privé**. Les e2e de la branche tournent contre la base de prod : les migrations doivent y être appliquées avant leur CI.

## Prérequis de déploiement — issue #188 (détourage et décors)

1. **Migration `20261016120000_card_cutouts.sql`** (**déjà appliquée en prod**, vérifié le 2026-11-01 ; colonnes `cards.cutout_url_base`, `cutout_url_nv1`, `cutout_url_nv2`, nullables), à appliquer en prod **avant de pousser la branche**, pas seulement avant le merge : la base est partagée entre previews et prod, et dès que la preview tourne, `renderAndStoreStageImage` écrit `cutout_url_*` dans le même `update` que `image_url_*`. Sans la colonne, cet update échoue et l'illustration elle-même n'est plus enregistrée. Additive, sans effet sur le code de `main` : `npx supabase db push --linked`.
2. **Décors `-2` à `-5`** (fait ; depuis #243, la liste servie par type est `DECOR_FILES` dans `lib/card-decor.ts` : 50 décors, 10 Foudre et 8 par autre type) : `node --env-file=.env.local scripts/gen-decors.mjs` (24 appels Cloudflare), contrôle visuel puis commit avant le merge. Un décor absent n'est pas bloquant (`CardBase` retombe sur l'illustration brute), mais la carte perd son habillage.
3. **Stock existant** : après le déploiement, `python scripts/cutout/cutout.py --dry-run`, puis `--preview`, contrôle visuel en taille réelle sur fond magenta, puis le lot réel (`scripts/cutout/README.md`). Local uniquement.

## Prérequis de déploiement — issue #151 (Dodojo)

1. **Migration `20261015120000_dodojo.sql`** (**déjà appliquée en prod**, vérifié le 2026-11-01), à appliquer **avant** le déploiement et avant la CI e2e de la branche (`/profil` lit `dodojo_connections` ; les e2e tournent sur la base de prod) : `npx supabase db push --linked`. Additive (table + colonnes nullables).
2. **`DODOJO_TOKEN_ENC_KEY`** (32 octets base64) dans `.env.local` et dans Vercel **Production et Preview, même valeur** : prod et previews partagent la base, une connexion faite en preview doit rester lisible en prod. La changer fait passer toutes les connexions à « à reconnecter ».
3. **`DODOJO_BASE_URL`** (`https://dodojo.vercel.app`) dans Vercel Production et Preview (optionnelle : c'est aussi la valeur par défaut).
4. **`CRON_SECRET`** dans Vercel Production (et Preview pour un test manuel) ; sans lui la route cron répond 401 à tous les appels. Le cron (`vercel.json`) ne s'exécute que sur le déploiement de Production.
