# Contexte projet — Atrium

> Dernière mise à jour : 2026-10-16
> Stack : Next.js (App Router) + TypeScript Strict + Supabase + Vercel + Tailwind CSS v4 + Gemini Flash (GLM z.ai en secours)

---

## Langue

Toujours répondre en français à l'utilisateur, sans exception. Le code, les commits, les noms de variables/fonctions restent en anglais (convention du projet) — seule la communication avec l'utilisateur (messages, explications, résumés) est en français.

---

## Règle de mise à jour de ce fichier

Ce fichier est un critère de merge. Toute PR qui introduit un nouveau piège,
modifie une convention, ou solde une dette documentée ici doit mettre ce fichier
à jour dans le même commit.

Cas déclencheurs :
- Nouveau comportement non-évident découvert pendant le dev
- Convention modifiée (nommage, structure, workflow Git)
- Dette soldée → supprimer ou annoter l'entrée concernée
- Nouvelle dépendance avec comportement non-standard
- Changement de version majeure d'une lib

---

## Ce projet en une phrase

Atrium est un gestionnaire de projets personnels solo (Tech, Bricolage, Jardinage…) gamifié sous forme de jeu de cartes à collectionner — inspiré de Pokémon TCG Pocket — utilisé sur desktop via navigateur.

---

## Documents de référence — lire en début de session

| Fichier | Rôle |
|---------|------|
| `SPECS_FONCTIONNELLES.md` | Périmètre MVP, modèle de données, règles métier (RG-01 à RG-26), schéma JSON LLM — source de vérité pour toute décision de code |
| `docs/features/*.md` | Fiches des features du cycle de refonte (#149) : parcours, textes, modèle de données, critères d'acceptation — font foi pour le détail des RG-19 à RG-26 |
| `docs/INVENTAIRE_FONCTIONNEL.md` | Inventaire fonctionnel (#148) : écrans, actions, statut conserver / refondre / supprimer |
| `ADR.md` | Stack, conventions Git, secrets, décision LLM (ADR-04), auth & RLS (ADR-07), cascade images (ADR-08), prérequis de déploiement |

**Lire `SPECS_FONCTIONNELLES.md` et `ADR.md` avant toute session de code.**
Ne jamais improviser un choix que ces documents ont déjà tranché.

---

## Outils disponibles

| Outil | Usage |
|-------|-------|
| `gh` (GitHub CLI) | Gérer le backlog GitHub Projects, créer des PRs, lister les issues |
| Supabase CLI | Migrations, introspection de schéma |

---

## Conventions — non négociables

### Commits
Format : `type: description courte`

| Type | Usage |
|------|-------|
| `feat:` | Nouvelle fonctionnalité |
| `fix:` | Correction de bug |
| `chore:` | Maintenance (dépendances, config) |
| `refactor:` | Réécriture sans changement de comportement |
| `test:` | Ajout ou modification de tests |
| `docs:` | Documentation uniquement |

### Workflow Git
- `main` = branche de production, toujours déployable
- Une branche par feature : `feat/nom-de-la-feature`
- Jamais de commit direct sur `main`
- **Jamais de merge avant la CI verte.**

### Secrets
- `.env.local` dans `.gitignore` — jamais commité
- `.env.example` commité avec les noms de variables, sans valeurs
- Variables requises : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `GEMINI_API_KEY`
- Cascade LLM (issue #150) : `GLM_API_KEY` (clé z.ai endpoint général, **jamais une clé de Coding Plan** ; absente → maillons GLM retirés avec un warn). `GEMINI_MODEL`/`GEMINI_MODELS`/`GLM_MODEL` optionnelles (voir `lib/CLAUDE.md`).
- `SUPABASE_SECRET_KEY` : clé service (bypass RLS). **Serveur / tests e2e uniquement** (`e2e/helpers/admin.ts`) — jamais côté client. **Exception unique (ADR-09)** : `lib/supabase/service.ts`, importé seulement par `app/api/cron/dodojo-sync/route.ts` — vérifié par `lib/__tests__/service-key-usage.test.ts`, qui échoue si un autre fichier d'`app/`, `lib/` ou `components/` importe ce module ou lit `SUPABASE_SECRET_KEY`.
- Cascade images (issues #25 puis #150) : `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `POLLINATION_API_KEY` (**requises** ; `sk_`/`pk_` — sans clé Pollinations répond 401 et ses maillons sont ignorés). `HUGGINGFACE_API_TOKEN` n'existe plus (Hugging Face retiré). `IMAGE_PROVIDER` force un seul fournisseur (debug) parmi `cloudflare-klein`, `pollinations-klein`, `pollinations-flux`, `cloudflare-schnell` ; `IMAGE_GEN_DISABLE=true` coupe toute génération (utilisé en CI e2e).
- Comptes e2e (jamais commités, en CI via GitHub Secrets ; le job e2e a aussi `GEMINI_API_KEY` et `GLM_API_KEY`) : `E2E_USER_EMAIL`, `E2E_USER_PASSWORD`, `E2E_USER_B_EMAIL`, `E2E_USER_B_PASSWORD` ; `E2E_BASE_URL` (défaut localhost, prod pour le smoke).
- `SUPABASE_ACCESS_TOKEN` pour le CLI Supabase (usage dev uniquement, jamais en CI)
- Dodojo (issue #151, ADR-09) : `DODOJO_TOKEN_ENC_KEY` (32 octets base64, chiffre les tokens OAuth en base ; **même valeur en prod et en preview**, base partagée) et `DODOJO_BASE_URL` (optionnelle, défaut `https://dodojo.vercel.app`). `CRON_SECRET` (Vercel Production et Preview : secret envoyé par Vercel Cron en `Authorization: Bearer …` à `/api/cron/dodojo-sync`).

---

## Règles de code

1. **TypeScript strict partout.** Corriger les erreurs de typage, ne pas les contourner avec `any`.
2. **`app/` pour l'UI, `lib/` pour la logique.** La logique métier dans `lib/` se teste sans lancer le navigateur.
3. **Trois états UI minimum.** Tout écran gère : loading, error, empty.
4. **Jamais de `try/catch` vide.** Toute erreur capturée est loggée ou affichée.
5. **Mobile-first.** Tailwind : classes base = mobile, `md:` = desktop.

---

## Pièges et décisions non-évidentes

> Le détail spécifique à `components/card/`, `app/api/generate/` et `lib/` a été migré vers un `CLAUDE.md` propre à chacun de ces dossiers (check `/doctor`, 2026-07-13) — ils ne chargent qu'en travaillant sous ce dossier. Ce qui reste ici est transverse (sécurité, infra, conventions app-wide).

**Tailwind v4 ≠ v3** — La majorité des exemples en ligne et du corpus d'entraînement des LLMs est sur Tailwind v3. La syntaxe de certaines classes a changé en v4 (notamment les variants, la config). En cas de doute sur une classe, vérifier la [doc officielle v4](https://tailwindcss.com/docs) avant de commiter. Ne pas copier-coller des snippets v3 sans vérification.

**Tailwind v4 : les tailles `max-w-*` viennent du namespace `--container-*`, pas `--width-*` (issue #22)** — Pour ajouter un palier `max-w-*` custom (ex. `max-w-page`), déclarer `--container-page: <valeur>` dans le bloc `@theme` de `app/globals.css` (jamais `tailwind.config`, CSS-first). `--width-*` pilote `w-*`/`h-*`/`gap-*` (échelle d'espacement), pas les tailles nommées de `max-w-*`. Le token `--container-page: 112.5rem` (1800px) est le container fluide de l'app (`AppNav`, écrans `/exposition` `/reserve` `/pantheon`).

**Couleurs : tout est jeton, `@theme static`, et un test de contraste garde les seuils (issue #185)** — Le bloc de jetons de `app/globals.css` est `@theme static` (pas `@theme`) : Tailwind v4 élague sinon les variables qu'aucune classe n'utilise, et les CSS modules qui lisent `var(--color-…)` (ex. `--color-primary-dim`, `--color-card-paper`) se retrouvaient avec une variable absente. Jetons ajoutés : `on-primary`, `on-danger`, `border-input` (bordure de champ ≥ 3:1), `scrim`/`on-scrim` (voile et texte de voile, **ne s'inversent jamais**), `card-paper`/`card-ink`/`card-muted` (recto de carte, **fixes quel que soit le thème**, ne jamais les surcharger), `type-X` et son jumeau `type-X-ink`. `gold` est supprimé (règle « Gold Scarcity » abandonnée). Pas de `text-white`, `bg-white`, hex ni `oklch()` en littéral dans un composant : `text-on-primary` sur `bg-primary`, `bg-scrim/40` pour un voile, `border-border-input` pour un champ ; une couleur de type n'est jamais un texte (aplat + `-ink`). `lib/contrast.ts` (OKLCH → sRGB, ratio WCAG, `extractColorTokens`) et `lib/__tests__/design-contrast.test.ts` lisent `globals.css` et échouent si une paire texte/fond passe sous 4,5:1 (3:1 pour la bordure de champ) : changer un jeton de couleur impose de relancer ce test, qui vérifie les deux thèmes (le thème nuit réutilise `describePairs` avec les jetons jour fusionnés aux surcharges nuit). Écrire les valeurs OKLCH sans zéro décimal superflu (`oklch(0.5 0.2 27)`) : des tests comparent des styles calculés. **Tout nouvel usage de couleur passe par un jeton** (`bg-surface`, `text-on-primary`, `ring-offset-void`…) : un hex, un `oklch()` en littéral, `bg-white`, un `ring-offset` laissé au blanc par défaut ou un `dark:` casse la nuit en silence. Détail des types et du recto : `components/card/CLAUDE.md`.

**Thème jour/nuit : cookie `atrium-theme`, pas de script, deux blocs CSS identiques (issue #185, PR D)** — Réglage Auto / Jour / Nuit dans `/profil` → « Apparence » (`components/profil/ThemeSetting.tsx`). Stocké **par appareil** dans le cookie `atrium-theme` (`auto` | `light` | `dark`, 1 an, `path=/`, `SameSite=Lax`, non `httpOnly`), jamais dans Supabase ; absent = `auto`. Écrit par la Server Action `setTheme` (`lib/theme-actions.ts`, liste blanche stricte, sans session), logique pure dans `lib/theme.ts` (`parseTheme`, `themeAttribute`, `themeColorFor`, `applyTheme`). **Anti-flash sans script inline** : `app/layout.tsx` lit le cookie (`cookies()`) et pose `data-theme="light"|"dark"` sur `<html>` pour un choix explicite, **rien** en Auto. `generateViewport()` (remplace l'ancien `export const viewport`, `colorScheme: 'light'` figé a disparu) lit le même cookie : `colorScheme` = `light dark` | `light` | `dark`, `themeColor` = `#eee5d8` (jour) / `#1b1612` (nuit) — ce sont `--color-void` jour et nuit convertis en sRGB, **à recalculer avec `lib/theme.ts` si ces jetons changent** (`lib/theme.test.ts` échoue sinon) ; en Auto, deux `theme-color` à media query. `app/manifest.ts` reste **statique en jour** (compromis assumé, ne pas y toucher). **CSS** : `app/globals.css` surcharge les jetons du groupe « thème » (void, surface, surface-raised, ink, muted, border-input, primary, primary-dim, on-primary, danger, danger-dim, on-danger) dans `:root[data-theme="dark"]` **et** dans `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }` (Auto) ; les deux blocs sont **dupliqués volontairement et doivent rester identiques** (`lib/__tests__/design-contrast.test.ts` les compare), **hors `@layer`** (une règle non superposée bat le `@layer theme` de `@theme static`, vérifié dans le CSS du build). **Ne changent jamais** : `scrim`, `on-scrim`, `card-*`, `type-*` (le recto de carte est un objet physique ; un voile sur le recto se construit avec `card-*`/`scrim`, jamais avec `surface`). Aucun composant ne lit `data-theme` ni `prefers-color-scheme` : le thème est dans les valeurs des jetons. Valeurs, ratios mesurés et fonctionnement : `DESIGN.md` §2. Test e2e (sans seed) : `e2e/theme.spec.ts`.

**Décor de l'atrium (issue #186)** — `app/layout.tsx` monte `<AtriumBackdrop />` (composant serveur, calque `position: fixed; z-index: -1`, `aria-hidden`) et `<IdlePause />` (client, pose `data-idle="paused"` sur `<html>` pendant `document.hidden`) **seulement si l'utilisateur est connecté** (même condition que `AppNav`) ; login, reset et `/offline` gardent l'aplat `void` jusqu'à #197. **`body` garde `background-color: var(--color-void)`** (visible pendant le chargement de l'image ; `e2e/theme.spec.ts` le vérifie) et `--color-void` ne change pas. Les variables **non couleur** `--atrium-image|leaf|sun|moon|spot` ont leur valeur jour dans un bloc `:root` de `app/globals.css` et leur valeur nuit dans les **deux** blocs nuit, qui doivent rester **textuellement identiques** (`lib/__tests__/atrium-decor.test.ts` ; `extractColorTokens` ne voit que `--color-*`) : le fond suit le réglage Auto / Jour / Nuit, pas le système, sans script. Nouveaux jetons de couleur du groupe « thème », surchargés en nuit : `veil`, `stone-hi|mid|lo`, `engrave` (paires de contraste dans `design-contrast.test.ts` ; celles du `veil` sont un **plancher**, l'alpha étant ignoré : la lisibilité réelle du texte posé sur l'image se contrôle sur capture). **Animer uniquement `transform`/`opacity`** (`translate`, `rotate`, `scale` en propriétés séparées pour composer deux animations), jamais `mix-blend-mode` ni `filter` sur un calque animé, durées premières entre elles ; `prefers-reduced-motion` coupe tout (`AtriumBackdrop.module.css`). **Textures** `public/textures/stone.png` et `wood.png` : générées par `scripts/gen-textures.mjs` (graine fixe, relancer donne les mêmes octets) — **ne jamais éditer les PNG à la main** ; les textures holo restent à #153 (`scripts/dev-mock/generate-holo-textures.mjs`). `lib/texture-placement.ts` (`texturePlacement(id)`, `texturePlacementStyle(id)`) tire position, échelle et rotation d'un identifiant. `components/ui/RoomTitle.tsx` (frise de pierre gravée, `h1` au texte exact du titre) est utilisé par Exposition, Réserve, Panthéon et Profil (pas l'Atelier, #194). **Précache PWA = liste blanche explicite** : `next.config.ts` (`PRECACHED_PUBLIC_FILES`) ajoute à `additionalPrecacheEntries` les seuls `atrium/day.webp` et `atrium/night.webp` (révision = hash md5 du fichier) ; rien d'autre de `public/` n'est précaché, les textures (holo comprises) et les futurs décors (`public/decors/`, #188) sont servis mais hors précache — **tout nouveau fichier de `public/` reste hors précache** tant qu'il n'est pas ajouté à cette liste. **Piège Serwist** : dès que `additionalPrecacheEntries` est défini (c'est le cas, `/offline`), `globPublicPatterns` est **ignoré** (`@serwist/next/dist/index.mjs`, le glob de `public/` n'est évalué que si l'option est absente) : ne pas y revenir. Vérification : `grep -oE "'url':'[^']*'" public/sw.js` après `npm run build`. Détail : `DESIGN.md` §2 « The atrium decor » et §5 « Room title ».

**Nav mobile = barre d'onglets en bas (issue #189)** — Sous `md` (768px), plus aucun en-tête : `components/ui/TabBar.tsx` rend une barre fixe en bas avec 5 onglets (Exposition, Réserve, **Atelier** au centre en disque pourpre surélevé, Panthéon, Profil), icônes au trait faites maison (`components/ui/nav-icons.tsx`, aucune dépendance). `AppNav.tsx` garde la barre du haut, `hidden md:block`, **sans Déconnexion** (salles, CTA Atelier, avatar ; anneau d'état actif sur Atelier et l'avatar) et monte `TabBar`. Liste des salles et règle d'état actif (`isActive` : égalité ou préfixe `href + '/'`, donc `/profil` n'active pas Panthéon et `/reserve-old` n'active pas Réserve) dans `components/ui/nav-items.ts`. **Deux landmarks `navigation` aux noms distincts** : « Navigation principale » (haut) et « Onglets » (bas). jsdom n'évalue pas les media queries (comme le flip recto/verso de `CardInspector`) : `components/ui/AppNav.test.tsx` assert sur la structure, les noms de landmarks et `aria-current`, jamais sur une visibilité CSS. **Le lien Profil existe en double** (avatar du haut + onglet du bas) : cibler via `within(nav)` dans les tests, jamais `getByRole('link', { name: 'Profil' })` seul. **Déconnexion** : section « Session » en fin de `/profil` (`components/profil/SessionSection.tsx`, Server Action `signOut`) ; les specs e2e passent par `/profil`. **Contrat d'espace réservé (consommé par les toasts de #187)** : `app/layout.tsx` pose `data-nav="tabbar"` sur `<body>` **seulement si connecté** ; `app/globals.css` définit alors `--app-bottom-inset` = `4rem + env(safe-area-inset-bottom, 0px)` sous `md`, `0px` dès `md` et hors connexion, et `main` l'utilise en `padding-bottom` (4rem = `h-16` de `TabBar`, les deux valeurs vont ensemble ; `lib/__tests__/app-bottom-inset.test.ts` garde le contrat). Les toasts se poseront à `bottom: calc(var(--app-bottom-inset, 0px) + 1rem)`. `generateViewport()` n'a **pas** `viewportFit: 'cover'` (sans lui `env(safe-area-inset-bottom)` vaut 0 et iOS cale déjà la page au-dessus de l'indicateur d'accueil) : ne pas l'ajouter sans revoir ce calcul. **Piège e2e :** un sélecteur générique `[role="list"] > li"` matche aussi les `<ul role="list">` de la barre du haut (`<header>`) et de la barre d'onglets en plus de la grille de cartes — toujours scoper à `main [role="list"] > li` dans les specs Playwright qui comptent des colonnes (`e2e/responsive.spec.ts`).

**Vocabulaire produit (issue #34)** — Le vocabulaire "jeu de cartes" (Main/Deck/Laboratoire/Piocher/Mettre en pause) a été remplacé par un vocabulaire temple romain/musée : `Main` → **Exposition** (`/exposition`, `ExpositionClient.tsx`), `Deck` → **Réserve** (`/reserve`), `Laboratoire` → **Atelier** (`/atelier`), "Piocher" → **"Exposer"**, "Mettre en pause" → **"Remiser"**. Restent inchangés : les statuts DB (`HAND`/`DECK`/`ARCHIVED`), les noms des Server Actions dans `lib/actions.ts` (`pickCard`/`pauseCard`/`deleteCard`), les clés du `RESPONSE_SCHEMA` Gemini, et les termes "Supprimer"/"Matériel"/"Quêtes"/"Base"/"Niveau 1"/"Niveau 2". Ne jamais renommer `pickCard`/`pauseCard`/`deleteCard` pour suivre ce vocabulaire — ils sont documentés 1:1 avec RG-01/02/03/06/07.

**Lexique : « Atelier » = nom unique de la création, « PV » à l'affichage (issue #185)** — Le bouton primaire de `AppNav` (desktop + drawer) s'appelle **Atelier** (ancien « + Créer ») et mène à `/atelier`. À l'écran, les points de vie s'écrivent **PV** (`40 PV`, `aria-label` de `CardBase`, placeholder « 10 PV = 1 h »), jamais « HP » ; la colonne DB `hp`, les props `card.hp` et RG-05 gardent `hp`. Le jargon technique (« LLM », « tirage ») n'apparaît plus dans les textes affichés : `AtelierForm` dit « Laisser l'Atelier décider ».

**Typographie : Cinzel + Alegreya Sans (issue #185)** — `app/layout.tsx` charge Cinzel (500/600/700, `--font-cinzel`), Alegreya Sans (400/500/700 + italique 400, `--font-alegreya-sans`) et Geist Mono via `next/font/google` ; Chakra Petch et Onest sont retirées. `--font-display` = Cinzel (titres, noms de carte, labels courts), `--font-body` = Alegreya Sans (texte courant). **Jamais de Cinzel en paragraphe** : ses minuscules s'affichent en petites capitales. `body` est à `1.0625rem`/`1.6` (x-height d'Alegreya plus petit), les `h1…h6` à `600`/`0.06em` ; pas de `tracking-tight` ni d'espacement négatif sur du `font-display`. Détail : `DESIGN.md` §3.

**Auth = middleware obligatoire** — Toute route hors `/login`, `/reset-password`, `/auth/*`, `/manifest.webmanifest`, `/sw.js`, `/offline`, `/api/cron/dodojo-sync` (cron Vercel sans session, protégé par `CRON_SECRET` dans la route, 401 sinon) exige une session. La décision de routage est une fonction pure testable (`lib/auth-guard.ts` → `guardDecision`), consommée par `lib/supabase/middleware.ts`. Ne pas dupliquer la logique de garde ailleurs. Les routes `/api/*` non authentifiées renvoient 401 (pas de redirect). `/manifest.webmanifest`, `/sw.js` et `/offline` sont publics (issue #68) : ce sont des routes Next (pas des fichiers `public/` statiques comme `icon.png`/`apple-icon.png`, qui échappent déjà au middleware via son `matcher`), donc sans cette exception explicite dans `PUBLIC_PATHS` elles seraient redirigées vers `/login` — cassant le service worker/l'installabilité PWA pour un visiteur non connecté, et pire pour `/offline` : le SW la précache une fois pour toutes (`additionalPrecacheEntries`, revision fixe) au premier chargement, donc si ce premier chargement redirige vers `/login`, c'est le HTML de login qui reste figé comme fallback offline.

**RLS active — user_id jamais optionnel côté insert** — Depuis la migration `20260702120000_auth_rls.sql`, `cards.user_id` est `NOT NULL DEFAULT auth.uid()`. La route `/api/generate` attache explicitement `user_id` et rejette (401) sans session. Le `with check` RLS refuserait un insert scopé sur un autre utilisateur.

**Clé service = tests uniquement, jamais côté client** — `SUPABASE_SECRET_KEY` bypasse RLS. Réservée au seed/cleanup e2e (`e2e/helpers/admin.ts`) et à l'admin. Jamais importée dans un composant ou une route exposée. **Exception unique (ADR-09)** : `lib/supabase/service.ts`, importé seulement par `app/api/cron/dodojo-sync/route.ts` — vérifié par `lib/__tests__/service-key-usage.test.ts`, qui échoue si un autre fichier d'`app/`, `lib/` ou `components/` importe ce module ou lit `SUPABASE_SECRET_KEY`.

**e2e : storageState pour l'auth, seed via clé service** — Le projet Playwright `setup` (`e2e/auth.setup.ts`) se connecte une fois et sauvegarde `e2e/.auth/user.json` (gitignoré). Les données de test sont seedées/nettoyées via la clé service, pas via l'UI. Le smoke prod (`@smoke`) est le seul à générer une vraie carte (LLM réel) et nettoie en fin de run.

**Reset password = config Supabase obligatoire, sinon cassé silencieusement** — Le flow « mot de passe oublié » appelle `resetPasswordForEmail(email, { redirectTo: '…/auth/confirm?next=/reset-password' })`, et `app/auth/confirm/route.ts` attend les params `token_hash` + `type` pour appeler `verifyOtp`. Le template email **par défaut** de Supabase n'émet PAS `token_hash` (il pointe vers l'endpoint hébergé). Sans personnalisation, le lien de reset atterrit sur `/login` et la feature est cassée. Prérequis de déploiement : (1) personnaliser le template email « Reset Password » sur `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password` ; (2) ajouter `<site>/auth/confirm` à la liste blanche des Redirect URLs Supabase (prod + previews).

**`next` dans `/auth/confirm` = chemin relatif même-origine uniquement** — Le paramètre `next` est passé à `new URL(next, request.url)` puis à `NextResponse.redirect`. Sans garde, `next=//evil.com` ou une URL absolue permettrait un open-redirect. `app/auth/confirm/route.ts` n'accepte que les valeurs commençant par `/` **et** pas par `//` ; sinon fallback `/exposition`. Ne pas retirer cette garde. Test : `app/auth/confirm/route.test.ts` (N-40).

**CI-DB (RLS) = Supabase local éphémère** — Le job `rls-db` de `.github/workflows/rls.yml` (déclenché sur les changements de `supabase/**`, `lib/__tests__/rls.integration.test.ts`, `lib/scope.ts`, `lib/dodojo/sync.ts`) lance `supabase start` (applique les migrations, dont RLS) et exécute `lib/__tests__/rls.integration.test.ts` (y compris le test d'isolation par utilisateur de la synchro Dodojo sous client service) avec `SUPABASE_LOCAL_URL/_ANON_KEY/_SERVICE_KEY` exportées depuis `supabase status -o env`. Le test s'auto-skip si ces variables sont vides (dev local sans stack). Le smoke prod (`smoke.yml`) tourne aussi automatiquement après chaque déploiement **Production** réussi (`deployment_status`), en plus du cron et du manuel.

**PWA = Serwist, build de prod forcé en webpack (Next 16 / issue #68)** — `@serwist/next` ne supporte pas Turbopack, qui est pourtant le bundler **par défaut de `next build` en Next 16** (pas seulement `next dev`). Sans intervention, `npm run build` échoue (`ERROR: This build is using Turbopack, with a webpack config and no turbopack config`). `package.json` force donc `"build": "next build --webpack"` — **tout** le build de prod (Vercel + CI) tourne en webpack, pas seulement le service worker ; c'est un compromis assumé (build un peu plus lent) plutôt que d'adopter `@serwist/turbopack` (expérimental, architecture différente : route handler dédié + `SerwistProvider`). `npm run dev` (Turbopack) reste inchangé et n'a pas de SW actif — affiche un warning Serwist inoffensif au démarrage, sans bloquer. Pour tester le offline en local : `npm run dev:pwa` (`next dev --webpack`) ou un build de prod (`npm run build && npm run start`).
**Mise à jour (Next 16.2.9, issue #133)** : le warning Serwist ci-dessus est devenu une **erreur fatale** — `npm run dev` (Turbopack) affichait `✓ Ready` puis crashait aussitôt (`⨯ ERROR: This build is using Turbopack, with a webpack config and no turbopack config`), serveur inutilisable sans qu'aucune requête n'aboutisse (constaté en session : un dev server dans cet état continue d'occuper le port mais ne sert plus rien, symptôme trompeur — "je ne vois aucun changement" alors que le code est correct). Fix : `next.config.ts` déclare désormais une clé `turbopack: {}` (vide, suggestion officielle Next.js) à côté de la clé `webpack` injectée par `withSerwistInit` — suffit à lever l'erreur sans changer le bundler réellement utilisé (`npm run build`/`dev:pwa` restent en webpack via leur flag explicite `--webpack`). Si ce genre de crash silencieux revient après une future montée de version Next/Serwist, vérifier en premier qu'un serveur `next dev` a bien atteint `Ready` **et** répondu à une requête réelle (pas seulement le log de démarrage) avant de chercher ailleurs.

**`clientsClaim` du SW volontairement désactivé — race condition avec le login (issue #68)** — `app/sw.ts` n'active PAS `clientsClaim: true`. Avec cette option, le tout premier service worker installé prend le contrôle de la page **déjà ouverte** qui l'a enregistré (ex. `/login`, puisque `UpdateToast` est monté sur toutes les pages, connecté ou non) en pleine session, pile au moment où l'utilisateur peut être en train de soumettre le formulaire — créant une race condition qui casse `signInWithPassword` (`TypeError: Failed to fetch`), observée de façon reproductible en CI (bug réel constaté sur la PR #79, pas une flakiness réseau). Sans `clientsClaim`, une page déjà ouverte reste non-contrôlée par le SW jusqu'à sa prochaine navigation — comportement standard, sans risque. Conséquence : le reload après mise à jour (`UpdateToast`) ne peut plus dépendre de l'event `controlling` (qui ne se déclenche qu'avec `clientsClaim` ou une navigation fraîche) — le clic sur "Rafraîchir" appelle `messageSkipWaiting()` **puis** `window.location.reload()` directement, sans attendre de confirmation ; la nouvelle navigation récupère naturellement le SW actif. Ne jamais réactiver `clientsClaim` sans revalider ce scénario de login en e2e.

**Cache PWA = app shell uniquement, jamais les données Supabase (issue #68)** — `app/sw.ts` force `NetworkOnly` sur `/api/*` et le domaine `NEXT_PUBLIC_SUPABASE_URL`, placé **avant** les règles `defaultCache` de Serwist dans le tableau `runtimeCaching` (premier match gagne — l'ordre compte). Un utilisateur hors-ligne voit le shell précaché + `app/offline/page.tsx` (fallback sur navigation ratée), jamais une carte/quête périmée servie comme si elle était à jour. Ne jamais ajouter de règle de cache pour ces routes.

**Logo = `currentColor` généré, jamais dupliqué à la main (issue #68)** — `components/ui/Logo.tsx` importe `LOGO_PATH` depuis `components/ui/logo-path.ts`, un fichier **généré** (pas à écrire à la main) par `scripts/generate-icons.mjs` à partir de `public/brand/atrium_logo.svg` (source de vérité). Le même script produit aussi les 3 SVG couleur (`public/brand/atrium_logo-{primary,ink,white}.svg`) et toutes les icônes raster (`app/icon.png`, `app/apple-icon.png`, `public/icons/icon-{192,512,maskable-512}.png`). Si le logo change : éditer uniquement `public/brand/atrium_logo.svg`, puis relancer `node scripts/generate-icons.mjs` — ne jamais éditer `logo-path.ts` ou les PNG à la main. Couleurs de recoloration = conversion sRGB exacte des tokens **jour** de `app/globals.css` (identité « atrium romain ») : `--color-primary` `oklch(0.4 0.15 350)` → pourpre impériale `#7d1453`, `--color-ink` `oklch(0.25 0.02 55)` → encre chaude `#291f18`, et blanc `#ffffff` — **à recalculer** (et le script à relancer, puis `COLORS`/`VOID_BG` mis à jour) si ces tokens `oklch()` changent. Le nouveau logo n'a que changé de couleur : sa forme est inchangée (refonte de forme = issue #198). `Logo.tsx` utilise `currentColor`, donc suit la classe de texte de son contexte (`text-primary` sur `/login` et `/offline`, couleur héritée dans `AppNav`) — jamais de hex en dur dans le composant. **`viewBox` recadré sur le contenu réel, pas `0 0 2528 2340`** : le fichier source exporté avait un `viewBox` bien plus grand que la pyramide elle-même (le motif n'occupait qu'environ 40% du cadre), rendant le logo minuscule et mal centré partout où il apparaissait. `logo-path.ts` exporte donc aussi `LOGO_VIEW_BOX` (calculé une fois via un rendu 1:1 + `sharp().trim()` pour trouver la bounding box exacte du tracé, `640 640 1220 1060`), utilisé par `Logo.tsx` — si le logo source est un jour remplacé, recalculer un `viewBox` recadré de la même façon plutôt que de réutiliser tel quel le `viewBox` de l'export d'origine.

**Icônes PWA `icon-192`/`icon-512` = fond plein obligatoire, jamais transparent (issue carré noir au splash Android)** — `scripts/generate-icons.mjs` générait ces deux icônes ("any" purpose) avec fond transparent, en s'appuyant sur `icon-maskable-512` (fond `--color-void` plein) pour couvrir le cas Android adaptive icon. En pratique, Chrome/Android peut ignorer l'icône maskable au moment de générer le splash screen du WebAPK installé et utiliser l'icône "any" à la place — une zone transparente y est alors comblée en **noir** par défaut (bug/comportement documenté, `GoogleChromeLabs/bubblewrap#112`), reproductible même hors dark mode système (constaté : Android + Chrome, PWA installée, carré noir autour du logo uniquement, reste de l'écran blanc). Fix : `icon-192.png`/`icon-512.png` sont désormais rasterisées avec `.flatten({ background: VOID_BG })` comme `apple-icon.png`, donc sans canal alpha (`hasAlpha: false`, vérifiable via `sharp(file).metadata()`). **Depuis l'identité « atrium romain » (#185, PR C), `app/icon.png` (favicon 48px) est lui aussi plein** : fond pierre jour `VOID_BG` = `oklch(0.925 0.02 78)` → `#eee5d8` (`{ r: 238, g: 229, b: 216 }`), car un pourpre sombre sur un onglet de navigateur sombre serait illisible avec un fond transparent. **Les 5 icônes raster** (`icon`, `apple-icon`, `icon-192`, `icon-512`, `icon-maskable-512`) sont donc `hasAlpha: false` — vérifié par `app/manifest.test.ts` (`sharp(file).metadata()` + pixel de coin = pierre). Le maskable garde sa zone de sécurité de 80 %. `app/manifest.ts` : `background_color` et `theme_color` = `#eee5d8` (pierre jour) ; le manifeste est statique et ne peut pas suivre le thème nuit, donc un splash/barre de titre PWA clair sur un téléphone en mode sombre est un compromis assumé. Ne jamais repasser une de ces icônes en fond transparent en pensant que le maskable suffit, et recalculer `VOID_BG` + `manifest.ts` si `--color-void` change. `<meta name="color-scheme">` est émis dès le parsing HTML par `generateViewport()` de `app/layout.tsx` (valeur dynamique depuis #185 PR D : voir « Thème jour/nuit ») — ce n'était pas la cause de ce bug précis (repro confirmée hors dark mode).

**`/dev/card-lab` — grille de preview type/rareté, sans Supabase (distinct de `GENERATE_MOCK_MODE`)** — `app/dev/card-lab/page.tsx` (Server Component, garde `NODE_ENV === 'production' → notFound()`, même pattern fail-closed que `GENERATE_MOCK_MODE`, voir `app/api/generate/CLAUDE.md`) rend `components/dev/CardLabClient.tsx` : 6 objets `Card` fixtures (Lorem Ipsum) **construits en mémoire, aucun insert Supabase** — un par `CardType`, les 4 `CardRarity` représentées, stades variés (base/nv1/nv2). `/dev/card-lab` sert uniquement à itérer sur le rendu visuel de `CardBase` (palette type, habillage rareté) — les 6 cartes n'ont pas d'id réel, `CardInspector` n'y est pas branché (une Server Action dessus échouerait). Deux contrôles globaux (statut HAND/DECK/ARCHIVED, toggle `richEffects`) permettent de comparer tous les états sans re-seed. Toujours derrière le middleware d'auth (pas ajouté à `PUBLIC_PATHS`) — page de dev, pas une route publique.

**Dodojo : client OAuth sans modifier Dodojo (issue #151, ADR-09)** — Atrium s'inscrit dynamiquement (RFC 7591) à **chaque** connexion, avec `redirect_uri = <origine de la requête>/api/dodojo/callback` (prod et previews sans configuration). Le verifier PKCE, le `state`, le `client_id` et la `redirect_uri` exacte voyagent dans le cookie `dodojo_oauth` **chiffré** (`httpOnly`, `sameSite: 'lax'` — le retour de Dodojo est une navigation GET cross-site, `strict` perdrait le cookie —, `path: /api/dodojo/callback`, 10 min). **Le login Dodojo ignore son paramètre `next`** : un utilisateur non connecté à Dodojo atterrit sur l'accueil de Dodojo et le flux s'arrête en silence ; d'où le texte d'aide « Connecte-toi d'abord à Dodojo… » sur `/profil`, seul contournement possible sans toucher Dodojo. Tous les échecs du callback renvoient sur `/profil?dodojo=error`, jamais une page d'erreur — sauf session Atrium absente, où le middleware répond 401 avant la route (`/api/*`, `lib/auth-guard.ts`). Détail des modules : `lib/CLAUDE.md`.

**Dodojo : `list_tasks` renvoie du TEXTE, parsé par regex stricte (RG-26, issue #151)** — Ni JSON ni `structuredContent` : une ligne d'en-tête `Tâches du <date> — n active(s) sur m :`, puis `[x] <uuid> — titre` / `[ ] …`, sous-tâches indentées de 2 espaces, tiret U+2014, suffixes ` · deadline HH:MM` / ` · EN RETARD`. `lib/dodojo/list-tasks.ts` ne lit que le début de ligne (indentation, case, uuid) ; toute ligne non reconnue est ignorée et loggée (tronquée). Si Dodojo change ce gabarit (`../TODOGaming/lib/mcp-tools.ts`), la synchro ne cochera plus rien en silence : mettre à jour la regex **et** la fixture de `lib/dodojo/list-tasks.test.ts`. Seul `[x]` compte, les tâches abandonnées ne sont pas listées.

---

## Règles métier critiques (résumé)

Détail complet dans `SPECS_FONCTIONNELLES.md`.

- **RG-01** : Max 5 cartes en état `HAND` simultanément.
- **RG-01a** : Carte générée → `HAND` s'il reste de la place, sinon `DECK`.
- **RG-02** : Exposition pleine → obligation de remiser ou de compléter une carte avant d'en exposer une nouvelle. Jamais de suppression depuis l'Exposition (RG-06).
- **RG-03** : Carte en `DECK` → quêtes et matériel gelés, aucune interaction possible.
- **RG-04** : Stade (Base/Nv1/Nv2) calculé sur quêtes cochées (absolu). Pas de 4e stade : 100% déclenche l'archivage, pas un changement de stade.
- **RG-04a** : Rareté = difficulté technique (SR→LR), indépendante du nombre de quêtes. **Overridable** : saisie utilisateur à l'Atelier → valeur forcée, LLM = fallback (issue #20). Pilote aussi l'habillage Holo (UR) / Holo Suprême (LR), indépendant du stade (issue #53).
- **RG-04b** : Nombre de quêtes = granularité du projet (3–15), indépendant de la rareté.
- **RG-05** : HP fixes, indexés sur le temps estimé (10 HP = 1h). **Overridable** : durée saisie à l'Atelier → `hp = round(durée × 10)` forcé, LLM = fallback (issue #20).
- **RG-06** : Suppression seulement depuis `DECK` ou `ARCHIVED`, avec confirmation. `ARCHIVED` = lecture seule (sauf journal photo, RG-23).
- **RG-07** : Une quête peut avoir 0..N sous-étapes (`quest_steps`). Avec sous-étapes → `is_completed` **dérivé** (toutes cochées ⇔ quête complète, réversible). Sans sous-étape → comportement manuel inchangé.
- **RG-04c** : Type (élément) déterminé par la catégorie via le référentiel `categories`, jamais par le LLM.
- **RG-09** : Référentiel des catégories scopé par utilisateur (`public.categories`, RLS propriétaire, seed automatique à l'inscription), géré via la section Catégories de `/profil`.
- **RG-10 à RG-14** : Illustrations de carte (issue #25) — best-effort jamais bloquant, 3 stades (pas de 4e « shiny »), indépendance par stade, retry manuel, style imposé en code.
- **RG-15 à RG-18** : Charte de design des créatures (issue #142) — charte universelle en code, famille et registre tirés par hash et surchargeables, `creature_identity` fusionnée aux 3 prompts, curseur de stade relatif au registre.
- **RG-19/RG-20** : implémentées (#158) — édition des quêtes 1–15 en `HAND`, stades à la demande ; voir `lib/CLAUDE.md` et `components/card/CLAUDE.md`. Prérequis de déploiement : migration `last_activity_at` (`ADR.md`).
- **RG-21** : implémentée (#159) — bandeau « Prochaines quêtes » sur `/exposition` ; voir `components/card/CLAUDE.md`.
- **RG-22** : implémentée (#160) — cartes assoupies à 14 j ; voir `lib/CLAUDE.md` et `components/card/CLAUDE.md`. Prérequis de déploiement bloquant : migration `last_activity_at` (`ADR.md`).
- **RG-23** : implémentée (#161) — journal photo (onglet « Journal (n) » de l'inspecteur, bucket privé `card-journal`) ; voir `lib/CLAUDE.md` et `components/card/CLAUDE.md`. Prérequis de déploiement bloquant : migrations `card_journal` et `card_photos_integrity` (`ADR.md`, déjà appliquées en prod).
- **RG-25/RG-26** : implémentées (#151) — connexion Dodojo (`/profil`), envoi depuis l'inspecteur (menu « ⋯ »), synchro retour (cron `0 21 * * *` + « Synchroniser maintenant »). Voir `lib/CLAUDE.md` et `components/card/CLAUDE.md`. Prérequis de déploiement : migration `20261015120000_dodojo.sql`, `DODOJO_TOKEN_ENC_KEY`, `CRON_SECRET` (`ADR.md`).
- **RG-24** : implémentée (#162) — découpage IA d'une quête depuis le menu « ⋯ » de l'inspecteur, prévisualisation éditable, enregistrement par `splitQuest` ; proposition servie par `POST /api/quest-split` (pas une Server Action). Voir `lib/CLAUDE.md` et `components/card/CLAUDE.md`.

---

## URL de production

https://atrium-lime.vercel.app/
