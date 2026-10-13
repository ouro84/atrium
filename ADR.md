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
* **Justification :** Free tier suffisant pour un usage solo personnel.
* **Note (issue #25) :** La génération d'images n'utilise finalement **pas** Imagen/Google — voir ADR-08 (cascade de providers gratuits externes, décision prise faute de free tier Imagen confortable au moment de l'implémentation).
* **Alternatives écartées :**
  * *Anthropic Claude / OpenAI GPT-4o-mini* : payants au token, inadaptés à un projet perso sans budget.
* **Contraintes d'implémentation :**
  * La clé API (`GEMINI_API_KEY`) est dans `.env.local` — **jamais exposée côté client**.
  * Tous les appels LLM transitent par une **Route Handler Next.js** (`app/api/generate/route.ts`). Aucun appel direct depuis le navigateur.
  * La réponse est demandée en **JSON strict** via `response_mime_type: "application/json"` ET `responseSchema` (schéma JSON Schema typé). Le `responseSchema` est obligatoire pour forcer la structure et éliminer les hallucinations de format — `response_mime_type` seul ne suffit pas. Voir schéma dans `SPECS_FONCTIONNELLES.md`.
  * **Stratégie d'erreur :** 1 retry automatique en cas de timeout ou rate-limit (délai fixe 2s). Si le second appel échoue, retourner une erreur lisible à l'utilisateur. Aucune carte partielle n'est écrite en base — c'est tout ou rien.
  * **Modèle — cascade multi-modèles (issue #26 / fix free tier) :** `gemini-2.0-flash` a perdu son quota free tier (Google, 2026 — `limit: 0` → `429 RESOURCE_EXHAUSTED` systématique → 503 « Génération échouée »). `lib/gemini.ts` enchaîne une **cascade** de 5 modèles free tier, du plus récent au plus ancien (défaut `gemini-3.5-flash` → `gemini-3.1-flash-lite` → `gemini-3.1-flash-lite-preview` → `gemini-2.5-flash` → `gemini-2.5-flash-lite`, chacun ≈ 20 req/jour → quotas cumulés ; IDs vérifiés en live, toute la famille 2.0 est à limit:0). Sur `429`/`404`/`503`, bascule immédiate au modèle suivant ; sur erreur transitoire, 1 retry/2s puis bascule. Résolution : `GEMINI_MODEL` (force un modèle unique) > `GEMINI_MODELS` (liste CSV) > défaut. Détection avant déploiement : `npm run check:gemini` (vrai appel) ; détection continue : smoke prod. Diagnostic : logs runtime Vercel (`get_runtime_errors`, route `/api/generate`).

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
  * Le job `e2e` (Playwright) est séparé du job `test` et exclut le tag `@smoke`. Le smoke prod tourne dans `.github/workflows/smoke.yml` (dispatch + cron + **`deployment_status`**), cible `https://atrium-lime.vercel.app`.
  * **Job `rls-db`** (issue #26) : lance un Supabase local éphémère (`supabase start` applique les migrations, dont RLS), expose les tables aux rôles API (`grant` anon/authenticated — la RLS reste active), puis exécute `lib/__tests__/rls.integration.test.ts` avec les clés issues de `supabase status -o env`. Rend l'isolation RG-08 vérifiée à chaque PR (auparavant skippée faute de stack).
  * **Smoke post-déploiement** : `smoke.yml` se déclenche automatiquement sur `deployment_status` **Production réussi** (en plus du cron et du dispatch manuel). Effectif une fois le workflow présent sur `main` (GitHub lit les workflows d'event depuis la branche par défaut).
  * **Optimisation des minutes (repo privé, quota 2000 min/mois) :** (1) `concurrency: cancel-in-progress` sur `ci.yml`/`rls.yml` — annule les runs obsolètes ; (2) `paths-ignore` (`**/*.md`, `docs/**`, `.env.example`) — un changement doc-only ne lance pas la CI ; (3) job `e2e` **uniquement sur PR** (`if: github.event_name == 'pull_request'`) — le push sur `main` ne relance que `test` ; (4) `rls-db` déplacé dans `rls.yml`, déclenché **par chemin** (surface RLS : `supabase/**`, `lib/__tests__/rls.integration.test.ts`, `lib/scope.ts`) car le job Docker Supabase (~4 min) est le plus coûteux et RLS change rarement ; (5) smoke cron **hebdomadaire** (lundi) — le smoke post-déploiement couvre la fraîcheur à chaque deploy. Estimé : ~530 → ~130 min/mois.

## ADR-06 — Stratégie de Tests
* **Contexte :** La logique métier (calcul de stade d'évolution, validation du schéma LLM, règles de gestion de l'Exposition) doit être couverte sans nécessiter un navigateur ni une base de données active.
* **Décision :** **Vitest** (tests unitaires et d'intégration) + **Playwright** (tests e2e — livré, issue #19).
* **Justification :** Vitest s'intègre nativement dans l'écosystème Vite/Next.js, syntaxe identique à Jest. La logique dans `lib/` (notamment `card-evolution.ts`) est testable en unitaire pur. Playwright couvre les parcours critiques (création, gestion Exposition, auth, isolation, smoke prod).
* **Alternatives écartées :**
  * *Jest* : fonctionnellement identique à Vitest mais moins bien intégré dans l'écosystème Vite — configuration supplémentaire inutile.
  * *Cypress* : e2e valable mais plus lourd à configurer que Playwright, DX inférieure.
* **Priorité de couverture :**
  1. `lib/card-evolution.ts` — logique de stade d'évolution (unitaire, Phase 1)
  2. `lib/gemini.ts` — validation du schéma JSON retourné (unitaire, Phase 1)
  3. Parcours e2e (Playwright) — **livré (issue #19)** : auth (login/logout/protection), parcours complet (pioche→quêtes→Panthéon), isolation RLS, smoke prod.
* **Suite de régression déploiement (issue #26, PR #28) :** catalogue QA rejoué à chaque déploiement, cas passants ET non-passants, mappé au pipeline (CI bloquant / smoke post-deploy / checklist manuelle). Ajouts :
  * **Intégration Server Actions** (`lib/actions.test.ts`) via mock Supabase chaînable+thenable partagé (`lib/__tests__/supabase-mock.ts`) : RG-01 (Exposition pleine), RG-06 (delete `count:'exact'`), auto-archive, garde de session.
  * **Routes API** : `app/api/generate` (matrice 400/401/503/500/201 + compensation + ordre auth-avant-LLM), `app/auth/confirm` (verifyOtp + redirections + anti open-redirect).
  * **`generateCard`** : logique de retry (1 retry / 2s) avec fake timers.
  * **Composants** (Testing Library) : `CardBase`, `CardInspector`, `HandClient` — états loading/error/empty, interactions, ARIA (a11y sans dépendance axe).
  * **Bornes & entrées adverses** : seuils d'évolution, cas de routage `auth-guard`, bornes du validateur Gemini.
  * **Tier RLS DB activé en CI** via le job `rls-db` (voir ADR-05).
  * *Différé* : régression visuelle (snapshots par stade/rareté) et budgets perf/Lighthouse — nécessitent baselines / infra dédiée.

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
  * **Anti open-redirect (PR #28) :** le paramètre `next` de `/auth/confirm` n'est accepté que s'il est un chemin relatif même-origine (commence par `/` et pas par `//`) ; sinon fallback `/exposition`. Empêche un `next=//evil.com` ou une URL absolue de détourner la redirection post-`verifyOtp`.
  * Migration d'activation destructive (PURGE de `cards`) — voir Prérequis de déploiement.

## ADR-08 — Génération d'Illustrations de Cartes (issue #25)
* **Contexte :** `cards.image_prompt` existait depuis la v1 (prévu pour une future génération d'image, jamais consommé). Contrainte forte : aucun abonnement payant (ni Gemini/Imagen, ni ChatGPT/DALL-E).
* **Décision :** Cascade de 3 providers d'images **gratuits**, sur le même principe de bascule que la cascade texte Gemini (ADR-04) : **Cloudflare Workers AI** (`flux-1-schnell`, 10k neurons/jour) → **Hugging Face Inference Providers** (`FLUX.1-schnell`, free tier) → **Pollinations.ai** (`flux`, gratuit et illimité, sans clé — filet de sécurité final). Stockage dans **Supabase Storage** (bucket `card-art`, public). 3 illustrations par carte (`base`/`nv1`/`nv2`, pas de 4e « shiny » — voir `SPECS_FONCTIONNELLES.md` RG-11), générées **best-effort** (RG-10) au moment de la création.
* **Justification :** Aucun des 3 providers ne nécessite de carte bancaire. Cloudflare (10k neurons/j) couvre largement un usage solo ; HF et Pollinations absorbent les pics/pannes du premier. Contrats API des 3 providers **validés en réel** (`npm run check:image-gen`) avant mise en service, pas seulement déduits de la documentation (le contrat Hugging Face en particulier n'était pas confirmé à 100% par la doc officielle scrappée).
* **Alternatives écartées :**
  * *Google Imagen (« Nano Banana »)* — mentionné comme piste V2 dans ADR-04, mais pas de free tier confortable au moment de l'implémentation ; aurait de toute façon nécessité une cascade de secours (pas de garantie de disponibilité gratuite à long terme).
  * *Génération asynchrone (job/queue en arrière-plan)* — pas d'infrastructure de ce type dans ce repo (pas de queue, pas de cron applicatif) ; la génération synchrone en parallèle des 3 stades (`Promise.allSettled`) reste dans le budget de la requête `POST /api/generate` sans complexité d'orchestration supplémentaire.
* **Contraintes d'implémentation :**
  * `lib/image-gen.ts` (cascade providers, pur, sans dépendance Supabase) est séparé de `lib/image-storage.ts` (upload + orchestration) pour rester mockable indépendamment en tests.
  * Bascule immédiate sur 429/404/503 (ou équivalent détecté dans le corps de réponse) ; 1 retry/2s sur erreur transitoire, même provider — logique identique à `shouldSwitchModel` de `lib/gemini.ts`, mais évaluée par provider (contrats hétérogènes : JSON+base64 pour Cloudflare, binaire brut pour HF, GET simple pour Pollinations).
  * Un échec image ne déclenche **jamais** le rollback `delete cards` de `app/api/generate/route.ts` (réservé aux échecs de données texte) — bloc `try/catch` séparé, après l'insert `materials`.
  * `IMAGE_GEN_DISABLE=true` (job `e2e` de `ci.yml`) coupe la génération en CI — évite une dépendance réseau réelle à 3 fournisseurs externes pendant les tests automatisés.
  * Détection avant déploiement : `npm run check:image-gen` (vrai appel, auto-skip sans `CLOUDFLARE_API_TOKEN`/`HUGGINGFACE_API_TOKEN`).

## ADR-09 — Intégration Dodojo : client MCP OAuth, tokens chiffrés, cron avec clé service (issue #151)
* **Statut :** Acceptée (#149) — implémentation [#151](https://github.com/ouro84/atrium/issues/151). Spécification : `docs/features/dodojo.md`, RG-25/RG-26.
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
  * `list_tasks` renvoie du **texte** (`[x] <uuid> — titre`, sous-tâches indentées), pas du JSON : parsing par regex stricte, test de contrat sur une sortie réelle enregistrée. À documenter dans `CLAUDE.md` avec l'implémentation.
  * La route cron s'exécute sans session : elle doit être exemptée de la garde de session (`lib/auth-guard.ts`) et refuser toute requête sans `CRON_SECRET` valide (401).
  * Un échec de refresh fait passer la connexion à l'état `reconnect` ; aucun token en clair dans les logs.
  * Nouvelles variables : `DODOJO_TOKEN_ENC_KEY`, `CRON_SECRET`, `DODOJO_BASE_URL` (Vercel prod + preview, `.env.example`).

## ADR-10 — Journal photo : bucket Supabase privé et URL signées (feature D)
* **Statut :** Acceptée (#149) — implémentation : issue de la feature D. Spécification : `docs/features/journal-photo.md`, RG-23.
* **Contexte :** Les photos d'avancement d'un projet personnel peuvent montrer l'intérieur d'un logement : contrairement aux illustrations générées (bucket public `card-art`, ADR-08), elles sont sensibles.
* **Décision :** Bucket Supabase Storage **privé** `card-journal`, chemins `{user_id}/{card_id}/{photo_id}.webp`, policies `storage.objects` limitées au dossier `auth.uid()`. Lecture par **URL signées** à durée courte, générées côté serveur. Métadonnées dans `card_photos` (RLS propriétaire). Compression côté client (WebP, 1600 px max), quota de 12 photos par carte vérifié côté serveur.
* **Justification :** Le free tier Supabase Storage (1 Go) suffit avec des photos compressées (~200–400 Ko × 12 par carte). Un bucket privé évite qu'une URL devinée ou partagée expose une photo. La compression côté client réduit le volume transféré sur mobile et le stockage consommé.
* **Alternatives écartées :**
  * *Bucket public comme `card-art`* : URL non révocables, exposition de photos personnelles.
  * *Vercel Blob* : second fournisseur de stockage et de facturation, alors que Supabase Storage et sa RLS sont déjà en place.
* **Contraintes d'implémentation :**
  * La suppression d'une carte purge **explicitement** ses objets (une cascade SQL ne supprime pas les objets Storage), avant la suppression de la ligne `cards` ; un échec de purge annule la suppression. À la différence de `card-art`, aucun orphelin n'est toléré.
  * L'isolation du bucket est testée dans `lib/__tests__/rls.integration.test.ts` (job `rls-db`).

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

---

## Prérequis de déploiement — issue #89 (reprise nv1/nv2 inatteignables)

Avant ce fix, `buildPrompt` (`lib/gemini.ts`) ne gênait pas la génération de contenu nv2
(nom/lore/prompt d'image) pour un projet de 4 à 9 quêtes — un total pourtant insuffisant
pour jamais débloquer nv2 (10 quêtes complétées requises, cf. CLAUDE.md). Les cartes déjà
générées en prod ont donc potentiellement du contenu nv1/nv2 mort (jamais affichable) —
texte en base ET illustration dans le bucket Storage `card-art`.

1. **Backup recommandé** de la table `cards` avant application (purge irréversible de colonnes + suppression d'objets Storage).
2. Lancer en **dry-run** d'abord pour vérifier le volume concerné : `SUPABASE_SECRET_KEY=... NEXT_PUBLIC_SUPABASE_URL=... node scripts/backfill-purge-unreachable-stages.mjs` (n'écrit rien, log ce qui serait purgé).
3. Une fois vérifié, relancer avec `--apply` pour purger réellement (Storage puis colonnes DB).
4. `SUPABASE_SECRET_KEY`/`NEXT_PUBLIC_SUPABASE_URL` doivent pointer sur le projet Supabase de **production** — ce script n'est pas exécuté par la CI ni par un déploiement Vercel, exécution manuelle uniquement.

---

## Prérequis de déploiement — issue #142 (charte de design des créatures)

Appliquer la migration `20260821000000_creature_design_overrides.sql` (deux colonnes `origin_creature_*` nullables sur `cards`, avec contraintes `check`) **avant** le déploiement du code, sinon l'insert de carte échoue sur colonne inexistante. Additive et sans backfill : les cartes existantes gardent `null`, ce qui signifie « valeur tirée par hash », re-dérivable depuis `origin_title` et `type` — elle peut donc être appliquée en avance sans impact sur le code en place. Aucune colonne n'est ajoutée pour `creature_identity`, fusionnée dans les colonnes `image_prompt_*` existantes. Application : `npx supabase db push --linked` (le poste de dev n'a pas de stack locale — ni `supabase/config.toml`, ni Docker — donc pas de répétition possible en local ; le SQL est validé par le job `rls.yml`, qui monte une stack éphémère en CI).