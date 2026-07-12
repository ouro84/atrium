# Contexte projet — Atrium

> Dernière mise à jour : 2026-07-12
> Stack : Next.js (App Router) + TypeScript Strict + Supabase + Vercel + Tailwind CSS v4 + Gemini Flash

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
| `SPECS_FONCTIONNELLES.md` | Périmètre MVP, modèle de données, règles métier (RG-01 à RG-08), schéma JSON LLM — source de vérité pour toute décision de code |
| `ADR.md` | Stack, conventions Git, secrets, décision LLM (ADR-04), auth & RLS (ADR-07), cascade images (ADR-08), prérequis de déploiement |

**Lire `SPECS_FONCTIONNELLES.md` et `ADR.md` avant toute session de code.**
Ne jamais improviser un choix que ces documents ont déjà tranché.

---

## Stack technique

| Rôle | Techno | Version |
|------|--------|---------|
| Framework full-stack | Next.js (App Router) | latest |
| Base de données | Supabase (PostgreSQL) | — |
| Hébergement | Vercel | — |
| CSS | Tailwind CSS v4 | v4.x |
| Icônes | Lucide React | latest |
| Typage | TypeScript strict | — |
| LLM génération | Google Gemini Flash | free tier |
| Versioning | Git + GitHub | — |
| Tests unitaires + intégration | Vitest | — |
| Tests e2e | Playwright | livré (issue #19) |

---

## Structure de dossiers cible

```
atrium/
├── app/
│   ├── layout.tsx              # Layout global + AppNav
│   ├── page.tsx                # Redirect vers /exposition
│   ├── exposition/page.tsx     # Écran Exposition (5 cartes actives) — Server Component
│   ├── reserve/page.tsx        # Écran Réserve (idées en attente) — Server Component
│   ├── pantheon/page.tsx       # Écran Panthéon (cartes ARCHIVED, stade réel + habillage Holo/Holo Suprême) — Server Component
│   ├── profil/page.tsx         # Écran Profil (identité + mdp + catégories per-user) — Server Component
│   ├── atelier/page.tsx        # Écran Atelier (création) — Client Component
│   ├── login/page.tsx          # Connexion email/mdp + mot de passe oublié — Client Component
│   ├── reset-password/page.tsx # Définir un nouveau mot de passe — Client Component
│   ├── auth/confirm/route.ts   # Route Handler — verifyOtp du lien email (reset)
│   ├── dev/card-lab/page.tsx   # Grille de 6 cartes fixtures Lorem ipsum (dev only, voir piège ci-dessous)
│   └── api/
│       └── generate/route.ts   # Route Handler LLM — appels Gemini côté serveur
├── middleware.ts               # Refresh session Supabase + protection des routes (garde)
├── components/
│   ├── ui/
│   │   └── AppNav.tsx          # Navigation globale sticky (Client Component)
│   ├── card/
│   │   ├── CardBase.tsx             # Rendu visuel carte (tous états/stades)
│   │   ├── CardBase.module.css      # Effets visuels CSS
│   │   ├── CardInspector.tsx        # Drawer slide-over — flip recto/verso + quêtes/sous-étapes + matériel (Client Component)
│   │   ├── CardInspector.module.css # Effets flip recto/verso (CSS pur, issue #23)
│   │   ├── HoloTilt.tsx             # Tilt réel (souris+gyroscope, react-parallax-tilt) pour le reflet riche UR/LR de CardInspector
│   │   └── ExpositionClient.tsx     # Grille Exposition avec state drawer (Client Component)
│   ├── dev/
│   │   └── CardLabClient.tsx        # Grille de preview type/rareté, données fixtures locales (voir piège)
│   └── profil/
│       ├── IdentiteClient.tsx       # Identité + mdp + avatar + stats (Client Component, issue #88)
│       └── ReferentielsClient.tsx   # CRUD catégories per-user (déplacé depuis components/admin/, issue #88)
├── lib/
│   ├── supabase/
│   │   ├── client.ts           # createBrowserClient
│   │   ├── server.ts           # createServerClient (async)
│   │   └── middleware.ts       # updateSession — refresh cookies + garde (consommé par middleware.ts)
│   ├── actions.ts              # Server Actions : pickCard, pauseCard, toggleQuest, toggleQuestStep, deleteCard (+ garde session)
│   ├── auth-actions.ts         # Server Action signOut ('use server')
│   ├── auth-guard.ts           # guardDecision / isPublicPath — logique de routage pure, testable
│   ├── scope.ts                # requireUserId — helper pur (throw si pas de session)
│   ├── exposition-actions.ts   # Wrapper void Server Actions pour ExpositionClient (voir piège ci-dessous)
│   ├── gemini.ts               # Client Gemini + validation + retry
│   ├── card-evolution.ts       # Calcul stade d'évolution (logique pure, testable)
│   ├── profile.ts              # Initiales + couleur d'avatar (logique pure, testable, issue #88)
│   ├── profile-actions.ts      # Server Actions updateProfile/updatePassword (issue #88)
│   ├── image-gen.ts            # Cascade providers image (Cloudflare/HF/Pollinations, issue #25)
│   └── image-storage.ts        # Upload Supabase Storage + orchestration multi-stades (issue #25)
├── types/
│   └── index.ts                # Types TypeScript partagés (Card, Quest, Material…)
├── e2e/                        # Tests Playwright (specs *.spec.ts — hors périmètre Vitest)
│   ├── auth.setup.ts           # Login programmatique → storageState (e2e/.auth/user.json)
│   ├── helpers/admin.ts        # Seed/cleanup via clé service (SUPABASE_SECRET_KEY)
│   ├── auth.spec.ts            # Login invalide, protection route, logout
│   ├── core-loop.spec.ts       # Parcours pioche → quêtes → Panthéon
│   ├── isolation.spec.ts       # RLS : A ne voit pas les cartes de B
│   └── smoke.spec.ts           # @smoke prod — création réelle Gemini + cleanup
├── supabase/
│   └── migrations/
│       ├── 20260629000000_init.sql       # Migration initiale — tables cards, quests, materials
│       ├── 20260702120000_auth_rls.sql   # PURGE + user_id NOT NULL + RLS (RG-08)
│       ├── 20260703000000_quest_steps.sql # Table quest_steps + RLS (RG-07, issue #23)
│       └── 20260708130000_card_images.sql # image_prompt_*/image_url_* + bucket card-art + RLS storage (issue #25)
├── .github/workflows/
│   ├── ci.yml                  # test:run → lint → build + job e2e (Playwright) sur chaque PR
│   └── smoke.yml               # Smoke prod @smoke (workflow_dispatch + cron)
├── public/
├── .env.local                  # Secrets — JAMAIS dans Git
├── .env.example                # Template variables — dans Git
└── CLAUDE.md
```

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
- `SUPABASE_SECRET_KEY` : clé service (bypass RLS). **Serveur / tests e2e uniquement** (`e2e/helpers/admin.ts`) — jamais côté client.
- Cascade images (issue #25) : `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `HUGGINGFACE_API_TOKEN` (requises pour les 2 premiers providers), `POLLINATION_API_KEY` (optionnelle, `sk_`/`pk_`, évite le throttling par IP mutualisée sur le fallback gratuit). `IMAGE_PROVIDER` force un seul fournisseur (debug), `IMAGE_GEN_DISABLE=true` coupe toute génération (utilisé en CI e2e).
- Comptes e2e (jamais commités, en CI via GitHub Secrets) : `E2E_USER_EMAIL`, `E2E_USER_PASSWORD`, `E2E_USER_B_EMAIL`, `E2E_USER_B_PASSWORD` ; `E2E_BASE_URL` (défaut localhost, prod pour le smoke).
- `SUPABASE_ACCESS_TOKEN` pour le CLI Supabase (usage dev uniquement, jamais en CI)

---

## Règles de code

1. **TypeScript strict partout.** Corriger les erreurs de typage, ne pas les contourner avec `any`.
2. **`app/` pour l'UI, `lib/` pour la logique.** La logique métier dans `lib/` se teste sans lancer le navigateur.
3. **Trois états UI minimum.** Tout écran gère : loading, error, empty.
4. **Jamais de `try/catch` vide.** Toute erreur capturée est loggée ou affichée.
5. **Mobile-first.** Tailwind : classes base = mobile, `md:` = desktop.

---

## Pièges et décisions non-évidentes

**Tailwind v4 ≠ v3** — La majorité des exemples en ligne et du corpus d'entraînement des LLMs est sur Tailwind v3. La syntaxe de certaines classes a changé en v4 (notamment les variants, la config). En cas de doute sur une classe, vérifier la [doc officielle v4](https://tailwindcss.com/docs) avant de commiter. Ne pas copier-coller des snippets v3 sans vérification.

**Tailwind v4 : les tailles `max-w-*` viennent du namespace `--container-*`, pas `--width-*` (issue #22)** — Pour ajouter un palier `max-w-*` custom (ex. `max-w-page`), déclarer `--container-page: <valeur>` dans le bloc `@theme` de `app/globals.css` (jamais `tailwind.config`, CSS-first). `--width-*` pilote `w-*`/`h-*`/`gap-*` (échelle d'espacement), pas les tailles nommées de `max-w-*`. Le token `--container-page: 112.5rem` (1800px) est le container fluide de l'app (`AppNav`, écrans `/exposition` `/reserve` `/pantheon`).

**Nav mobile = hamburger/drawer dans `AppNav.tsx`, testé via `aria-expanded` (issue #22)** — Sous `md` (768px), la nav complète (`ul` liens + "+ Créer" + Déconnexion) est `hidden md:flex` et remplacée par un bouton hamburger (`aria-expanded`, `aria-controls="app-nav-drawer"`) qui monte/démonte un panneau `#app-nav-drawer`. Comme pour le flip recto/verso de `CardInspector`, jsdom n'évalue pas les media queries : les tests (`components/ui/AppNav.test.tsx`) assertent sur `aria-expanded`, jamais sur une visibilité CSS. **Piège e2e :** un sélecteur générique `[role="list"] > li"` matche aussi le `<ul role="list">` de `AppNav` (rendu dans `<header>`, avant `<main>`) en plus de la grille de cartes — toujours scoper à `main [role="list"] > li` dans les specs Playwright qui comptent des colonnes (`e2e/responsive.spec.ts`).

**`current_progression` n'existe pas en base** — La progression d'une carte n'est jamais stockée. Elle se calcule toujours depuis `quests` : `COUNT(*) FILTER (WHERE is_completed = true) / COUNT(*)`. Ne jamais créer ce champ ni le cacher dans un state React non synchronisé.

**Type de carte = résolu depuis `categories`, plus décidé par le LLM (issue #35, RG-04c)** — `public.categories` associe chaque catégorie à un `element` (`CardType`) figé, géré via la section Catégories de l'écran `/profil` (`lib/referentiels-actions.ts`) — **devenu scopé par utilisateur depuis l'issue #88, voir l'entrée dédiée ci-dessous**. `app/atelier/page.tsx` (Server Component) fetch les catégories actives et les passe en props à `AtelierForm.tsx` (Client Component) — plus de `const CATEGORIES` hardcodé. `lib/gemini.ts` ne demande plus `type` au LLM (`RESPONSE_SCHEMA`/`buildPrompt` ne le mentionnent plus). `app/api/generate/route.ts` résout `category → element` juste après la garde d'auth, avant tout appel LLM (catégorie inconnue/désactivée → 400 `Catégorie invalide`), et injecte `type` sur la carte juste avant l'insert. Ne jamais réintroduire `type` dans le schema Gemini ou dans `buildPrompt`.

**Catégories scopées par utilisateur, seed automatique à l'inscription (issue #88)** — Depuis la migration `20260709000000_categories_per_user.sql`, `categories` porte un `user_id` obligatoire (comme `cards`/`quests`/`materials`), l'unicité du nom est `(user_id, name)` (plus globale), et la policy RLS `categories_owner_all` remplace la policy `categories_authenticated_all` de l'issue #35 — un utilisateur ne voit et ne modifie que ses propres catégories. Un trigger `on_auth_user_created_categories` (fonction `security definer`, sinon la policy RLS bloquerait l'insert du seed lui-même) seed automatiquement les 10 catégories par défaut à l'inscription (`auth.users`). Aucun changement requis dans `app/api/generate/route.ts` ou `lib/referentiels-actions.ts` : les requêtes `.eq(...)` existantes restent identiques, RLS filtre déjà sur `auth.uid()` de façon transparente. `/admin/referentiels` a disparu ; la gestion des catégories vit désormais dans la section Catégories de `/profil` (`components/profil/ReferentielsClient.tsx`), aux côtés de l'identité (prénom/nom en `user_metadata`, changement de mot de passe sans re-saisie de l'ancien) — voir `docs/superpowers/specs/2026-07-09-profil-categories-per-user-design.md`.

**Stade d'évolution = nombre absolu de quêtes cochées** — Pas un pourcentage. Seuils : 0–3 cochées = Base, 4–9 = Nv1, 10+ = Nv2. Il n'y a pas de 4e stade : la complétion à 100% déclenche l'archivage (`ARCHIVED`) mais n'altère pas le stade affiché — une carte archivée garde son stade réel. La logique est dans `lib/card-evolution.ts` (`getStage`), elle est la seule source de vérité. Ne pas recalculer inline dans les composants.

**Shiny n'est plus un stade — c'est un habillage de rareté, `getShineTier` (issue #53)** — `CardStage` est `base | nv1 | nv2` uniquement ; `getShineTier(rarity)` (`lib/card-evolution.ts`) retourne `none` (SR/SSR), `holo` (UR) ou `holo-supreme` (LR), indépendamment du stade et de la progression — visible dès la création de la carte, sur tous les écrans (`CardBase.tsx` : classes `.cardHolo`/`.cardHoloSupreme`, attribut `data-shine`). `app/pantheon/page.tsx` calcule le vrai stade de chaque carte archivée (comme Exposition/Réserve) au lieu de forcer un stade uniforme — le Panthéon est une collection façon pokédex, pas une vitrine à trophée. Ne jamais réintroduire un 4e stade ou un forçage de stade dans le Panthéon pour représenter la complétion : c'est `status === 'ARCHIVED'` qui porte ce signal, pas le stade visuel.

**Refonte visuelle types/rareté — la bordure appartient TOUJOURS au type, jamais à la rareté ni au statut** — Deux vagues sur `CardBase.tsx`/`CardBase.module.css` (et `RevealOverlay.tsx` pour la variante néon), la 2e corrigeant un vrai défaut de la 1re trouvé en revue visuelle par l'utilisateur.
1. **Palette des 6 types retouchée en entier** (`TYPE_COLORS`) — l'ancienne palette avait FEU/TERRE à seulement 27° d'écart de teinte à luminosité quasi identique (illisible en vision daltonienne) ; nouvel écart ≥ 36° entre deux types voisins, EARTH éloigné de `gold` en chroma (pas seulement en teinte). **LIGHTNING est passé deux fois** : un premier essai jaune-vert (h116°) rendait un "vert bizarre" — un jaune assez sombre pour l'AA sur fond quasi-blanc dérive toujours vers l'olive, jamais vers un vrai jaune électrique (piège de contraste inhérent à toute teinte jaune utilisée comme texte plat). Fixé en violet-magenta (h330°, `oklch(0.44 0.19 330)`), qui évite ce piège et reste à 52° de `primary` (h278°) pour ne jamais lire comme le violet UI de l'app. **Icônes passées de tracé fin (stroke 2.4px) à silhouette pleine (fill)** : un tracé fin sur une forme détaillée est illisible à 10-11px — FEU et MÉTAL en particulier étaient méconnaissables ; `TYPE_ICONS` (`CardBase.tsx`) rend désormais des silhouettes simples remplies (bouclier/montagne/feuille/flamme/goutte/éclair). **`RevealOverlay.tsx` a sa propre copie néon (`NEON_TYPE_COLORS`, même hue/chroma, L/C remontés pour un fond sombre) — toujours resynchroniser les deux fichiers ensemble**, sinon la carte révélée n'a pas la même teinte que la même carte en grille juste après. **Piège OKLCH/Playwright** : écrire les valeurs sans zéro décimal superflu (`oklch(0.4 ...)`, pas `oklch(0.40 ...)`) — un test e2e compare la valeur brute de `--card-type-color` (`getPropertyValue`, string verbatim) à la couleur calculée du navigateur (`getComputedStyle`, qui normalise `0.40` en `0.4`) ; un trailing zero fait échouer cette comparaison alors que la couleur réelle est identique.
2. **Système de rareté à 4 paliers, tous indexés sur des classes dédiées** (`.cardMatteSR`/`.cardSatinSSR`/`.cardHolo`/`.cardHoloSupreme`), `getShineTier` (`lib/card-evolution.ts`, `none|holo|holo-supreme`) inchangé. **Défaut trouvé en revue visuelle (1re version) et corrigé** : `.cardHolo`/`.cardHoloSupreme` recoloraient la bordure en `gold`, écrasant entièrement la couleur du type — une carte PLANTE en UR rendait un contour orange, aucune carte UR/LR ne montrait plus jamais sa vraie couleur de type. **Règle absolue désormais** : `.card { border: 2px solid var(--card-type-color); }` et *rien d'autre* ne touche `border-color` — ni `.cardHand`, ni `.cardArchived`, ni `.cardHolo`/`.cardHoloSupreme`. La rareté se lit exclusivement via des calques posés PAR-DESSUS la bordure : SR (`.cardMatteSR`, grain papier `feTurbulence`, statique) → SSR (`.cardSatinSSR`, un seul reflet satiné diagonal statique — un premier essai en rayures répétées lisait comme une grille de tableur, remplacé) → UR (`.holoShimmer` + petit halo doré ambiant : reflet fin teinté par le type, `mix-blend-mode: overlay`, ~12% de la diagonale de la carte, opacité de pointe 0.35 — un premier essai, bande large en alpha plat, rendait un aplat de couleur diagonal massif, pas un reflet) → LR (même mécanique bi-teinte or+type, opacité 0.45, PLUS un accent or fixe **`.lrGoldRing`** — grille uniquement, voir entrée #3 — qui distingue LR de UR au repos, indépendamment de toute animation). **Piège z-index/peinture** : `.lrGoldRing` est un `<span>` dédié, dernier enfant du DOM de l'article — un `box-shadow: inset` posé sur `.card` lui-même serait peint SOUS `artZone`/`content` (enfants opaques dans le flux normal), donc invisible ; seul un pseudo-élément `::after` (comme `.holoShimmer`) ou un élément réel positionné après ces enfants peint par-dessus. Tilt souris (`--tilt-x/y`, `--foil-x/y`, `rotateX/rotateY`) supprimé entièrement (gadget non fonctionnel au tactile, 80% de l'usage). Hover desktop (`(hover: hover) and (pointer: fine)`) rejoue le sweep ; mobile s'appuie sur la boucle ambiante rare. `prefers-reduced-motion` fige le reflet à une position/opacité flatteuse plutôt que de l'aplatir à zéro.

3. **Itération suivante (retour utilisateur post-`/dev/card-lab`) : bordure/rareté corrigées mais rendu encore jugé "kitsch"** — `.lrGoldRing` en anneau plein sur 4 côtés lisait comme une double bordure → remplacé par 2 éclats de coin (haut-gauche/bas-droit, `radial-gradient`, mêmes coordonnées que l'axe du sweep 115°). `type-water` (h200, trop vert) → retendu en h235 (bleu franc) ; distance de hue avec `type-metal` (h250, quasi achromatique C0.035) reste sans risque de confusion malgré le rapprochement, la chroma tranche. **Localisation par palier ajoutée** (façon Yu-Gi-Oh, la surface couverte grandit avec le palier, pas juste l'opacité) : SR = bande nom/badges seule (`clip-path: inset(50% 0 38% 0)`), SSR/UR = tout le cadre hors art zone (`inset(50% 0 0 0)`), LR = carte entière sans clip — + textures raster dédiées UR/LR (`public/textures/holo/*.webp`, générées via `sharp`+SVG, `scripts/dev-mock/generate-holo-textures.mjs`, jamais sourcées en externe pour éviter tout risque de licence).
   **Spike WebGL mesuré puis rejeté** : avant de retoucher `CardInspector` en aveugle, un spike react-three-fiber (Fresnel shader, tilt réel souris+gyroscope) a été mesuré (pas supposé) sur build de prod, isolé (`/dev/holo-spike`, supprimé depuis) : desktop 53-54fps (sous 55), mobile 4x throttle 32-33fps (sous 45, largement), 6x throttle ~5fps (gel) — stable sur 2 runs, confirmé sur téléphone réel par l'utilisateur, une passe d'optimisation (dpr=1, antialiasing off) n'a rien changé. `three`/`@react-three/fiber` désinstallés.
   **Repli CSS shippé** : méthode de [`simeydotme/pokemon-cards-css`](https://github.com/simeydotme/pokemon-cards-css) (référence explicitement demandée par l'utilisateur) — `react-parallax-tilt` (`HoloTilt.tsx`, ~5 Ko, gère souris + gyroscope + permission iOS nativement) pilote `--pointer-x`/`--pointer-y` en style inline (posés impérativement via `onMove`, jamais via un state React — évite un re-render par mousemove), consommées par `.richHolo`/`.richHoloSupreme::before` (`CardBase.module.css`) : un vrai reflet ARC-EN-CIEL (pas teinté par le type/l'or — la diffraction d'un foil réel est indépendante du pigment de l'illustration, un vrai arc-en-ciel lit plus "authentique" qu'un balayage mono-teinte), `background-blend-mode: overlay` puis `mix-blend-mode: color-dodge`. **Deux pièges trouvés à l'implémentation** : (1) ni `THREE.Color`, ni `getComputedStyle(el).color` ne normalisent `oklch()` en `rgb()` — les deux renvoient la chaîne verbatim, silencieusement inexploitable ; seule lecture fiable = peindre un pixel sur un `<canvas>` et lire `getImageData` (la couleur réellement affichée, peu importe l'espace colorimétrique d'entrée) ; (2) `.richHolo`/`.richHoloSupreme::before` sans `clip-path` couvrait toute la carte — `.content` n'a pas de fond opaque, le calque `color-dodge` rendait nom/HP/badges illisibles ; corrigé en cantonnant le reflet à la zone art (`clip-path: inset(0 0 50% 0)`), comme un vrai reflet de carte physique. **Le sweep ambiant de grille (`.holoShimmer`) et `.lrGoldRing` sont tous deux coupés dès que `richEffects` est actif** (`CardBase.tsx` : `(isHolo || isHoloSupreme) && !richEffects`) — ils existent pour la grille (aucun tilt disponible), le reflet interactif de `CardInspector` les remplace, ne s'additionne jamais à eux (deux calques de blend-mode colorés empilés = exactement le bug d'illisibilité ci-dessus). **Inspiration précise par palier (motif nommé façon cosmos/starlight/tinsel) volontairement pas encore tranchée** — discussion séparée à venir, ce qui est en place est le mécanisme (source de tilt, empilement des calques, zone de clip), pas l'art direction finale.

**`CardInspector` ouvert pour une carte `ARCHIVED` (Panthéon) — lecture seule + stade affiché ≠ vrai stade (issue #84)** — Jusqu'ici `CardInspector` n'était ouvert que pour `HAND` (Exposition) ; il ne l'était jamais pour `DECK` (Réserve n'a pas de bouton d'ouverture) ni pour `ARCHIVED`. `PantheonClient.tsx` (nouveau, sur le modèle d'`ExpositionClient.tsx`, branché par `app/pantheon/page.tsx` qui fetch désormais quêtes+sous-étapes+matériaux complets au lieu des seuls comptes) l'ouvre aussi pour les cartes archivées afin de permettre de reparcourir leurs stades d'évolution passés (art/nom/lore par stade débloqué, façon pokédex) — sans quoi une carte archivée reste figée sur son seul stade final (`getStage` est déterministe à partir du seul `questsTotal` une fois `questsCompleted === questsTotal`). Deux conséquences : (1) `readOnly = card.status === 'ARCHIVED'` désactive tous les checkboxes de quête/sous-étape — sans ça, décocher une quête d'une carte à 100% casserait l'invariant « archivée ⇒ 100% » (aucune logique de dé-archivage n'existe) ; (2) un état `viewStage`, indépendant du vrai stade de progression, pilote l'art/nom/lore de la face recto via une barre de tabs `role="tablist"` (Base/Nv.1/Nv.2, un tab par stade débloqué) — la barre de progression reste toujours sur le vrai `questsCompleted`/`questsTotal`. Un tab verrouillé reste visible+désactivé (affordance « encore à débloquer ») seulement si la carte n'est pas `ARCHIVED` ; masqué si `ARCHIVED` (rien ne débloquera plus). **Piège React 19 / eslint `react-hooks/set-state-in-effect`** : resynchroniser `viewStage` sur `stage` quand la vraie progression avance ne doit **pas** passer par `useEffect(() => setViewStage(stage), [stage])` (cascading render, bloqué par le linter) — utiliser le pattern « ajuster le state pendant le rendu » recommandé par React (comparer à un state `trackedStage` et appeler les deux `setState` dans le corps du composant, pas dans un effet).

**`ExpositionClient` : `selectedCard` doit rester dérivé de `initialCards`, jamais figé au clic (issue #110)** — Cocher une quête dans `CardInspector` (Exposition) se décochait toute seule 2-3s après la coche, sans erreur visible ; fermer/rouvrir l'inspecteur montrait l'état réel. Cause : `ExpositionClient` stockait `selectedCard` comme l'objet `Card` complet capturé au clic (`useState<CardFull | null>`) — son tableau `quests` ne se resynchronisait jamais avec `initialCards` après le `revalidatePath('/exposition')` de `toggleQuest`. `useOptimistic` (dans `CardInspector`) affiche la coche immédiatement, mais une fois la transition résolue (réponse de la Server Action), React retombe sur sa base — ici le snapshot figé, toujours `is_completed: false` — d'où le retour en arrière visible après le round-trip réseau. Fix : `selectedId` (string) + un state `snapshot` resynchronisé pendant le rendu (même pattern que `trackedStage` dans `CardInspector`, issue #84) tant que la carte reste dans `initialCards` ; le snapshot ne sert de secours que si la carte disparaît de la liste (archivage, issue #98 — l'inspecteur ne doit pas se fermer tout seul en pleine célébration). `PantheonClient.tsx` n'a jamais eu ce piège : il ne stocke que `selectedId` et redérive la carte depuis la liste vivante à chaque rendu — s'inspirer de ce pattern pour tout futur écran qui ouvre `CardInspector` depuis une liste revalidée.

**Appels LLM côté serveur uniquement** — `GEMINI_API_KEY` ne doit jamais transiter côté client. Tous les appels Gemini passent par `app/api/generate/route.ts`. Tout composant qui a besoin de génération appelle cette route via `fetch`, jamais l'API Gemini directement.

**Génération LLM = tout ou rien** — Aucune carte n'est écrite en base si le JSON retourné par Gemini est invalide ou incomplet. Valider le schéma avant tout `INSERT`. Voir les règles de validation dans `SPECS_FONCTIONNELLES.md`.

**Retry LLM : 1 seul retry, délai fixe 2s** — En cas de timeout ou rate-limit Gemini, on retente une fois après 2 secondes. Si le second appel échoue, on retourne une erreur lisible à l'utilisateur. Logique centralisée dans `lib/gemini.ts`, ne pas dupliquer dans les routes.

**Gemini JSON mode : utiliser `responseSchema`** — Ne pas se contenter de `response_mime_type: "application/json"`. Passer le `responseSchema` typé à l'API pour forcer la structure et éliminer les hallucinations de format. Le schéma de référence est dans `SPECS_FONCTIONNELLES.md`.

**Modèle Gemini = cascade multi-modèles, `gemini-2.0-flash` a perdu le free tier** — Depuis 2026, `gemini-2.0-flash` renvoie `429 RESOURCE_EXHAUSTED` avec `limit: 0` sur le free tier. `lib/gemini.ts` enchaîne désormais une **cascade** de 5 modèles, du plus récent au plus ancien (défaut `gemini-3.5-flash` → `gemini-3.1-flash-lite` → `gemini-3.1-flash-lite-preview` → `gemini-2.5-flash` → `gemini-2.5-flash-lite`) : sur quota `429`, modèle absent `404` ou modèle surchargé `503`/`UNAVAILABLE`, on bascule **immédiatement** au modèle suivant (pas de retry inutile) ; sur erreur transitoire (timeout/format), 1 retry/2s sur le même modèle avant bascule. Chaque modèle free tier ≈ 20 req/jour → on cumule leurs quotas. Résolution : `GEMINI_MODEL` (force un seul modèle) > `GEMINI_MODELS` (liste CSV) > cascade par défaut. Écartés du défaut : **toute la famille 2.0** (free tier à limit:0, y compris `gemini-2.0-flash-lite`), `gemini-3-flash-preview` (échecs/latence instables), variantes `*-image`/`*-tts`. NB : `gemini-3.0-flash` et `gemini-3.5-flash-lite` n'existent pas comme IDs — les équivalents v3 réels sont les `gemini-3.1-flash-lite*`. Vérifier les IDs disponibles via `models.list` (aucun quota consommé) avant d'en ajouter. Diagnostic : logs runtime Vercel, route `/api/generate` (`[generate] LLM error: … code 429`) ; en cas de bascule, warn `[gemini] <model> indisponible…`. **Détection avant déploiement** : `GEMINI_API_KEY=… npm run check:gemini` (`lib/gemini.live.test.ts`) fait un VRAI appel Gemini et valide la carte — les autres tests moquent le SDK et ne verraient jamais une panne de quota/modèle. Ce check s'auto-skip sans clé (donc inerte en CI PR, qui n'a pas la clé) ; la détection continue automatique reste le smoke prod (`smoke.yml`, cron + post-déploiement).

**Smoke test prod = modèle Gemini isolé, jamais la cascade normale (issue #58)** — `smoke.yml` tourne à chaque déploiement Production réussi (en plus du cron/manuel) : sans isolation, ses 2 générations réelles par run consommaient en priorité le quota du modèle en tête de cascade (`gemini-3.5-flash`, ~20 req/jour), au détriment des vrais users si plusieurs PR sont déployées le même jour. `e2e/smoke.spec.ts` envoie un header `x-smoke-test-token` (valeur = `SMOKE_TEST_TOKEN`, secret partagé identique en GitHub Secrets ET en env Vercel prod — deux endroits à tenir synchronisés manuellement, ce repo n'a pas d'automatisation pour ça) ; `app/api/generate/route.ts` compare ce header à `process.env.SMOKE_TEST_TOKEN` et, si match, appelle `generateCard(..., [SMOKE_TEST_MODEL])` (`gemini-3.1-flash-lite`, ~500 req/jour) au lieu de laisser la cascade par défaut se résoudre — **cet override ne s'applique qu'à cette requête**, la cascade normale (donc `gemini-3.5-flash` en premier) reste inchangée pour tout le reste du trafic. Fail-closed : `SMOKE_TEST_TOKEN` absent côté serveur → header ignoré quoi qu'il contienne, comportement identique à avant l'issue #58. Ne jamais mettre `GEMINI_MODEL`/`GEMINI_MODELS` dans `smoke.yml` : ces env vars sont lues par le process Vercel qui sert `/api/generate`, pas par le runner GitHub Actions (le smoke pilote un navigateur contre l'app déployée, il n'exécute jamais `lib/gemini.ts` lui-même).

**Illustrations de carte = générées APRÈS la réponse HTTP, via `after()` (issue #94)** — Avant l'issue #94, `app/api/generate/route.ts` attendait (`await`) la génération des 3 stades d'images AVANT de répondre au client, en plus de la cascade LLM déjà potentiellement lente (retries + bascule modèle) — sur un prompt lourd (beaucoup de quêtes/sous-étapes), le cumul pouvait dépasser le timeout de 300s de la fonction Vercel : 504 brut (pas le `503` applicatif prévu), quota LLM/images consommé pour rien, aucune carte sauvegardée malgré le travail effectué. Fix : le bloc de génération d'images (voir entrée ci-dessous) est enveloppé dans `after(async () => { ... })` (`next/server`, Next 16 / Vercel Fluid Compute) juste avant le `return NextResponse.json({ cardId }, { status: 201 })` — la réponse part dès que les données texte (carte/quêtes/sous-étapes/matériaux) sont en base, et la génération d'images tourne en arrière-plan sans bloquer ni risquer le timeout de la requête cliente. Cohérent avec RG-10 (best-effort, non bloquant) : ça ne fait que déplacer QUAND le best-effort s'exécute, pas changer sa nature. **Piège test** : `after()` lève une erreur si appelé hors d'un contexte de requête Next — un appel direct de `POST(req)` en test unitaire (sans passer par le serveur Next) le déclenche. `app/api/generate/route.test.ts` mocke `next/server` (`after: vi.fn()`, spread du reste via `importOriginal`) et expose `runDeferredAfterTask()` pour exécuter/attendre explicitement la tâche capturée quand un test a besoin de vérifier son contenu (update `image_url_*`, absence de rollback, etc.) — ne jamais laisser `after()` s'exécuter automatiquement dans le mock, ça masquerait une régression de timing.

**Illustrations de carte = cascade images gratuite, best-effort, 3 stades seulement (issue #25)** — `lib/image-gen.ts` génère une image par stade (`base`/`nv1`/`nv2`) via une cascade de providers gratuits, sur le même principe de bascule que `lib/gemini.ts` : **Cloudflare Workers AI** (`@cf/black-forest-labs/flux-1-schnell`, 10k neurons/jour, réponse JSON `{result:{image:"<base64>"}}`) → **Hugging Face Inference Providers** (`FLUX.1-schnell` via `router.huggingface.co/hf-inference/models/...`, réponse binaire brute, cold starts fréquents) → **Pollinations.ai** (`gen.pollinations.ai/image/{prompt}`, GET, gratuit et illimité sans clé — filet de sécurité final). Contrat des 3 providers **validé en réel** via `npm run check:image-gen` (voir plus bas) au moment de l'implémentation, pas seulement déduit de la doc. Sur 429/404/503 (ou équivalent détecté dans le corps, ex. Cloudflare qui renvoie parfois son erreur quota en HTTP 200) → bascule immédiate ; sur erreur transitoire → 1 retry/2s même provider. `lib/image-storage.ts` isole tout ce qui touche `supabase.storage` (upload bucket `card-art`, public) pour rester mockable indépendamment de `lib/image-gen.ts` (pur, sans Supabase) dans les tests. **PAS de 4e image "shiny"** : Shiny reste l'habillage CSS de rareté déjà existant (`getShineTier`, `.cardHolo`/`.cardHoloSupreme`), indépendant du stade et appliqué par-dessus l'illustration réelle — ne jamais réintroduire `image_prompt_shiny`/`image_url_shiny`. RG-10 (best-effort — numérotation `SPECS_FONCTIONNELLES.md`, RG-09 étant déjà pris par le référentiel catégories) : un échec image ne déclenche **jamais** le rollback `delete cards` réservé aux échecs de données texte — bloc `try/catch` séparé, après l'insert `materials`. Retry manuel par stade : `regenerateCardImage(cardId, stage)` (`lib/actions.ts`), bouton dans `CardInspector` visible seulement si `isStageUnlocked(stage, questsCompleted)` et l'image de ce stade est encore `null`. **CI e2e** : `IMAGE_GEN_DISABLE=true` (job `e2e` de `ci.yml`) coupe toute génération pour éviter une dépendance réseau réelle à 3 fournisseurs externes non maîtrisés pendant les tests — jamais dans `smoke.yml` (même raison que pour Gemini : le smoke pilote un navigateur contre l'app déployée, il n'exécute jamais `lib/image-gen.ts` côté runner). **Détection avant déploiement** : `npm run check:image-gen` (`lib/image-gen.live.test.ts`) fait un VRAI appel (Cloudflare/HF selon les clés dispo, ou le provider forcé via `IMAGE_PROVIDER`) — s'auto-skip sans `CLOUDFLARE_API_TOKEN`/`HUGGINGFACE_API_TOKEN`.

**Format d'image = toujours recadré côté serveur au ratio de `artZone` via `sharp`, jamais laissé au CSS seul (bug bande verticale)** — `.artZone` (`CardBase.module.css`) a pour ratio réel `5 / (7 × 0.5) = 10/7 ≈ 1.4286` (paysage, dérivé de `aspect-ratio: 5/7` sur `.card` et `flex: 0 0 50%` sur `artZone`). **Cloudflare Workers AI ne fournit AUCUN paramètre width/height** pour `@cf/black-forest-labs/flux-1-schnell` (uniquement `prompt`/`steps`, confirmé sur la doc officielle) et renvoie donc un carré natif quel que soit le prompt ; avant ce fix, `WIDTH`/`HEIGHT` (utilisés seulement par HF/Pollinations) étaient en portrait `768×1024` (3:4), l'exact opposé d'orientation par rapport à `artZone`. Avec `object-fit: cover` sur un tel désaccord (source plus étroite/haute que le conteneur large/bas), le recadrage se fait uniquement en hauteur — **zéro recadrage horizontal** — donc toute marge de fond que le modèle laisse autour d'un sujet centré (composition « single beast, centered, plain simple background » du `STYLE_SUFFIX`) reste visible telle quelle en bandes verticales sur la carte. Fix : `CARD_ART_WIDTH`/`CARD_ART_HEIGHT` (`lib/image-gen.ts`, exportés, `1024×720` ≈ ratio réel de `artZone`) pilotent maintenant HF/Pollinations **et** servent de cible à `normalizeToCardArt` — un recadrage `sharp(...).resize(W, H, { fit: 'cover' })` appliqué systématiquement au résultat final de `generateCardImage`, quel que soit le provider gagnant de la cascade. Ce recadrage serveur est la source de vérité (pas le CSS `object-fit: cover`, qui reste en place comme filet de sécurité si les dimensions ne tombent pas pile) : ça normalise aussi les cas où HF/Pollinations n'honorent pas exactement les dimensions demandées. Best-effort : un buffer non-image (fixtures de test, format exotique non décodable par `sharp`) fait échouer `normalizeToCardArt` silencieusement (`catch` + `console.warn`) → le buffer brut du provider est renvoyé tel quel plutôt que de perdre toute la génération. `sharp` est passé de `devDependencies` à `dependencies` (`package.json`) — il tourne désormais en production (`lib/image-gen.ts`, appelé depuis `app/api/generate/route.ts`), pas seulement dans `scripts/generate-icons.mjs` en dev. Si `CARD_ART_WIDTH`/`HEIGHT` doivent changer un jour, recalculer le ratio depuis `CardBase.module.css` (`aspect-ratio` de `.card` × `flex-basis` de `.artZone`), pas au pif.

**Formulaire avancé = forçage rareté/HP, override AVANT validation (issue #20)** — Le Labo expose une section repliée « Options avancées » (3 champs optionnels : rareté, durée en heures, commentaire). Chaîne : le front n'envoie que les champs renseignés → `app/api/generate/route.ts` valide (400 si rareté hors domaine / durée ≤ 0 / commentaire > 500 car.) **avant** l'appel LLM → `generateCard(title, category, opts)`. Le forçage (`applyOverrides` dans `lib/gemini.ts`) écrase `rarity` et `hp = round(durée × 10)` **après génération mais avant `validateGeneratedCard`** (garantit une carte conforme au schéma même si le LLM dérive) ; `buildPrompt` injecte rareté/durée/commentaire comme *hints* pour la cohérence du lore. Champ vide = LLM décide (RG-04a/RG-05 fallback) — le parcours nominal titre+catégorie reste strictement inchangé. Ne pas déplacer le forçage après la validation ni retirer la validation route (elle évite un appel LLM gaspillé sur entrée invalide). Tests : `lib/gemini.test.ts` (applyOverrides/buildPrompt), `app/api/generate/route.test.ts` (I-48→I-50), `app/lab/lab.test.tsx`, smoke `@smoke` avancé.

**`POST /api/generate` place directement la carte en `HAND` si une place est libre (issue #104)** — `app/api/generate/route.ts` compte les cartes `HAND` de l'utilisateur (même requête que `pickCard`, `lib/actions.ts`) juste avant l'insert : `status = count < 5 ? 'HAND' : 'DECK'` (RG-01a). La réponse JSON porte désormais `{ cardId, status }` (plus seulement `{ cardId }`) — `AtelierForm.tsx` lit ce `status` pour rediriger vers `/exposition` (HAND) ou `/reserve` (DECK) au lieu du `router.push('/reserve')` fixe d'avant. Tout futur consommateur de cette route doit lire `status` dans la réponse plutôt que de supposer `DECK`.

**`'use server'` interdit dans un fichier `'use client'`** — Next.js rejette les fonctions avec directive `'use server'` définies à l'intérieur d'un fichier marqué `'use client'`. Solution : créer un fichier séparé avec `'use server'` au niveau du module (ex: `lib/exposition-actions.ts`), exporter la fonction wrapper depuis là, puis l'importer dans le Client Component. Ne jamais tenter de co-localiser les deux directives dans un même fichier.

**Sous-étapes (`quest_steps`) — dérivées, pas manuelles, quand elles existent** — Depuis la migration `20260703000000_quest_steps.sql` (RG-07), une quête peut avoir 0..N sous-étapes. Si elle en a, `quests.is_completed` n'est **jamais** togglée directement par l'utilisateur : `toggleQuestStep` (`lib/actions.ts`) la recalcule (`every(step => step.is_completed)`) à chaque changement, de façon réversible. La checkbox parente reste visible dans `CardInspector` mais `disabled`. Une quête sans sous-étape garde l'ancien comportement (`toggleQuest` manuel), inchangé. Le bloc d'auto-archivage de carte (total/done sur `quests`) est factorisé dans `maybeArchiveCard`, appelé par les deux actions — ne pas dupliquer sa logique.

**Célébration de complétion finale — la mutation est délibérément retardée de 1.6s (issue #44)** — Dans `CardInspector.tsx`, cocher la quête (ou la dernière sous-étape) qui complète 100% d'une carte ne déclenche **pas** `toggleQuest`/`toggleQuestStep` immédiatement : `handleToggleQuest`/`handleToggleStep` détectent ce cas (`questsCompleted + 1 === questsTotal`), affichent aussitôt la case cochée via un état optimiste local (`optimisticId`, qui alimente aussi `questsCompleted`/`stage`/`progress` pour rester cohérent — sinon le compteur resterait à l'ancienne valeur pendant que les cases semblent cochées), jouent l'animation `celebrateComplete` (`CardInspector.module.css`, sur `.flipScene` — jamais sur `.flipCard` qui porte déjà le `transform: rotateY(...)` du flip, sous peine de conflit), puis appellent la Server Action après `COMPLETE_CELEBRATION_MS` (1600ms) via `setTimeout`. Ce n'est pas de la latence réseau accidentelle à "corriger" : sans ce délai, `revalidatePath('/exposition')` ferait quitter la carte de la liste (archivage) avant que l'animation n'ait pu jouer. Un changement de stade simple (Base→Nv1, Nv1→Nv2, sans complétion totale) est géré séparément par un `useEffect` qui compare `stage` à sa valeur précédente (`prevStageRef`) et joue `celebrateStage` (1400ms) — `suppressStagePulseRef` empêche cet effet d'écraser une célébration `complete` en cours si les deux seuils sont franchis au même clic. Tests : mocker les timers (`vi.useFakeTimers`) et piloter le clic via `fireEvent` (pas `userEvent`, qui hangue avec les fake timers dans ce projet) — voir `CardInspector.test.tsx` (C-27a/C-27b).

**Génération LLM : `quests[].steps` est optionnel, jamais une colonne de `quests`** — `RESPONSE_SCHEMA` et `validateGeneratedCard` (`lib/gemini.ts`) acceptent un tableau `steps` par quête, mais le LLM décide de le peupler ou non (RG-07 — pas de garantie de richesse, c'est le périmètre de l'issue #21). `app/api/generate/route.ts` DOIT retirer `steps` avant d'insérer dans `quests` (colonne inexistante) et insérer un `.select()` sur les quêtes pour récupérer leurs `id` générés avant de mapper les `quest_steps` par `sequence_order`. Un échec d'insert `quest_steps` déclenche le même rollback total (delete carte) que `quests`/`materials`.

**`name_nv1`/`lore_nv1`/`name_nv2`/`lore_nv2`/`image_prompt_nv1`/`image_prompt_nv2` = omis par palier (4 puis 10 quêtes), jamais `null` (issue #89)** — Le `RESPONSE_SCHEMA` Gemini les type en `string` simple (non `nullable`, non `required`), donc le prompt (`buildPrompt`, `lib/gemini.ts`) doit dire d'**omettre** ces champs plutôt que d'y mettre `null` littéralement (violerait le schéma côté API Gemini). Le seuil d'omission **n'est pas un seuil unique à 4 quêtes** : nv1 se débloque à `STAGE_UNLOCK_THRESHOLDS.nv1` (4) quêtes cochées, nv2 à `STAGE_UNLOCK_THRESHOLDS.nv2` (10) — et comme les quêtes cochées sont bornées par le nombre de quêtes total du projet, un projet de 4 à 9 quêtes ne pourra **jamais** débloquer nv2. Avant le fix de l'issue #89, `buildPrompt` n'omettait `name_nv2`/`lore_nv2`/`image_prompt_nv2` que sous 4 quêtes (même seuil que nv1) : tout projet de 4-9 quêtes faisait donc générer par le LLM — et par la cascade image (issue #25, payante en quota providers) — un contenu nv2 qui ne sera jamais affichable. Le prompt applique désormais 3 paliers explicites (< 4 → omet nv1 ET nv2 ; 4 à 9 → génère nv1, omet nv2 ; 10+ → génère les 3 stades), avec les seuils injectés depuis `STAGE_UNLOCK_THRESHOLDS` (`lib/card-evolution.ts`) pour ne pas driver. Le validateur (`validateGeneratedCard`) vérifie leur absence groupée par palier (voir `isStageTripletConsistent`, issue #92 ci-dessous) — leur absence simultanée est un état valide (voir test `U-38b`). **Reprise de l'existant** : les cartes déjà générées en prod avant ce fix peuvent avoir du contenu nv2 mort (texte + illustration Storage `card-art`) sur tout projet de 4-9 quêtes — `scripts/backfill-purge-unreachable-stages.mjs` (dry-run par défaut, `--apply` pour purger réellement) le nettoie ; prérequis de déploiement détaillés dans `ADR.md` (« issue #89 »).

**`name_nvX`/`lore_nvX`/`image_prompt_nvX` doivent être générés en triplet cohérent — jamais l'un sans les autres (issue #92)** — Distinct de l'issue #89 ci-dessus (qui concerne les stades *inatteignables*, < seuil) : ici le stade EST atteignable (projet ≥10 quêtes pour nv2), mais Gemini a été observé en prod (2 générations réelles indépendantes, `gemini-3.1-flash-lite`) renvoyant `name_nv1`/`name_nv2` remplis avec `lore_nv1`/`lore_nv2`/`image_prompt_nv1`/`image_prompt_nv2` à `null` — `RESPONSE_SCHEMA` type ces 6 champs indépendamment, rien ne garantissait côté schéma qu'ils soient générés ensemble. Conséquence visible : `CardBase.getStageContent` retombe sur `lore_nvX ?? lore_base` → le lore de base s'affiche dupliqué au verso pour Nv.1/Nv.2 au lieu du vrai lore, et `image_url_nvX` n'est jamais générée (pas un échec de la cascade providers, issue #25 — `image_prompt_nvX` étant `null`, la génération n'est même pas tentée par `lib/image-storage.ts`). Fix : `validateGeneratedCard` (`lib/gemini.ts`, `isStageTripletConsistent`) rejette désormais toute réponse où `name_nvX`/`lore_nvX`/`image_prompt_nvX` ne sont pas **tous les trois présents ou tous les trois absents**, pour nv1 et nv2 indépendamment — un triplet incohérent est traité comme une réponse invalide, ce qui déclenche le retry existant (1 retry/2s même modèle, puis bascule cascade) sans changer l'architecture retry/cascade. Tests : `lib/gemini.test.ts` (describe « cohérence du triplet… »).

**`isStageUnlocked` (progression actuelle) ≠ `isStageReachable` (mécaniquement possible un jour) — les deux doivent gater séparément le front ET le verso (issue #89)** — `isStageUnlocked(stage, questsCompleted)` répond « pas encore, mais ça viendra peut-être ». `isStageReachable(stage, questsTotal)` (`lib/card-evolution.ts`) répond « jamais, ce projet n'a pas assez de quêtes pour ce stade » — nv1 réclame `questsTotal >= 4`, nv2 `questsTotal >= 10`. Deux endroits confondaient ces deux notions : (1) le **verso** de `CardInspector` (flip recto/verso) vérifiait `card.lore_nv1 == null` au lieu de `isStageUnlocked` pour choisir entre le vrai lore et le message « Verrouillé » — comme le LLM peuple `lore_nv1`/`lore_nv2` dès que le total de quêtes le permet (cf. entrée ci-dessus), indépendamment des quêtes déjà cochées, une carte à 0/9 quêtes affichait déjà son lore Nv1/Nv2 complet au verso ; (2) le **switcher de stade** (`visibleStages`, tabs `role="tablist"`) affichait TOUJOURS les 3 tabs pour une carte non archivée (`isStageUnlocked(s, questsCompleted) || !readOnly` est vrai pour tout `s` dès que `!readOnly`), y compris pour un projet de 3 ou 6 quêtes où nv1 et/ou nv2 sont mécaniquement inatteignables — le tab restait visible+désactivé comme une simple question de temps, jamais retiré. Fix : le verso utilise `isStageUnlocked('nv1'|'nv2', questsCompleted)` (déjà suffisant, car borné par `questsTotal` via `questsCompleted <= questsTotal`) ; `visibleStages` ajoute `isStageReachable(s, questsTotal) && (...)` pour retirer purement et simplement un stade inatteignable de la barre de tabs, plutôt que de l'afficher désactivé. Tests de non-régression : `CardInspector.test.tsx` (describe « lore du verso verrouillé sur la vraie progression », et les 2 tests HAND à 6/3 quêtes du describe « stage switcher »), `lib/card-evolution.test.ts` (describe `isStageReachable`).

**Flip recto/verso de l'Inspector : `aria-pressed`, pas un test de visibilité CSS** — Le flip (`CardInspector.module.css`) utilise `backface-visibility` + `rotateY`, cosmétique et non-interactif au verso (dos thématique + 3 lores). Comme les deux faces restent dans le DOM, tester leur "visibilité" via une lib de test est fragile (le culling 3D n'est pas fiable en jsdom/Playwright). Le déclencheur expose `aria-pressed={flipped}` sur un `role="button"` : c'est CE booléen qu'il faut asserter dans les tests, jamais un `toBeVisible()` sur le verso.

**Vocabulaire produit (issue #34)** — Le vocabulaire "jeu de cartes" (Main/Deck/Laboratoire/Piocher/Mettre en pause) a été remplacé par un vocabulaire temple romain/musée : `Main` → **Exposition** (`/exposition`, `ExpositionClient.tsx`, `lib/exposition-actions.ts`), `Deck` → **Réserve** (`/reserve`), `Laboratoire` → **Atelier** (`/atelier`), "Piocher" → **"Exposer"**, "Mettre en pause" → **"Remiser"**. Restent inchangés : les statuts DB (`HAND`/`DECK`/`ARCHIVED`), les noms des Server Actions dans `lib/actions.ts` (`pickCard`/`pauseCard`/`deleteCard`), les clés du `RESPONSE_SCHEMA` Gemini, et les termes "Supprimer"/"Matériel"/"Quêtes"/"Base"/"Niveau 1"/"Niveau 2". Ne jamais renommer `pickCard`/`pauseCard`/`deleteCard` pour suivre ce vocabulaire — ils sont documentés 1:1 avec RG-01/02/03/06/07.

**Server Actions dans les `<form action>` doivent retourner `void`** — La signature attendue par React pour `action={}` est `(formData: FormData) => void | Promise<void>`. Les Server Actions de `lib/actions.ts` retournent `Promise<{ error?: string }>`, ce qui cause une erreur TypeScript (TS2322). Pattern établi : créer des wrappers void dans un fichier `'use server'` séparé qui appellent l'action et loggent les erreurs via `console.error`.

**Supabase `select('*')` retourne des lignes non typées** — Le client Supabase générique ne connaît pas le schéma, il retourne `any`. Cast explicite obligatoire : `...(row as Card)`. Ce cast est acceptable et volontaire — ne pas chercher à l'éliminer avec `any`.

**Supabase `.delete()` — succès silencieux sur 0 lignes** — Sans option `{ count: 'exact' }`, une suppression qui ne matche aucune ligne renvoie `{ error: null }` — succès apparent. Toujours utiliser `delete({ count: 'exact' })` et vérifier que `count !== null && count > 0` après la requête.

**Erreurs Supabase dans les Server Components — toujours `throw`** — Si `supabase.from(...).select(...)` retourne `{ error }`, il faut `throw new Error(error.message)`. Ne jamais silencieusement retourner `[]` ou `null` — cela produirait un état "vide" trompeur au lieu de déclencher le boundary d'erreur Next.js.

**Auth = middleware obligatoire** — Toute route hors `/login`, `/reset-password`, `/auth/*`, `/manifest.webmanifest`, `/sw.js`, `/offline` exige une session. La décision de routage est une fonction pure testable (`lib/auth-guard.ts` → `guardDecision`), consommée par `lib/supabase/middleware.ts`. Ne pas dupliquer la logique de garde ailleurs. Les routes `/api/*` non authentifiées renvoient 401 (pas de redirect). `/manifest.webmanifest`, `/sw.js` et `/offline` sont publics (issue #68) : ce sont des routes Next (pas des fichiers `public/` statiques comme `icon.png`/`apple-icon.png`, qui échappent déjà au middleware via son `matcher`), donc sans cette exception explicite dans `PUBLIC_PATHS` elles seraient redirigées vers `/login` — cassant le service worker/l'installabilité PWA pour un visiteur non connecté, et pire pour `/offline` : le SW la précache une fois pour toutes (`additionalPrecacheEntries`, revision fixe) au premier chargement, donc si ce premier chargement redirige vers `/login`, c'est le HTML de login qui reste figé comme fallback offline.

**RLS active — user_id jamais optionnel côté insert** — Depuis la migration `20260702120000_auth_rls.sql`, `cards.user_id` est `NOT NULL DEFAULT auth.uid()`. La route `/api/generate` attache explicitement `user_id` et rejette (401) sans session. Le `with check` RLS refuserait un insert scopé sur un autre utilisateur.

**Clé service = tests uniquement, jamais côté client** — `SUPABASE_SECRET_KEY` bypasse RLS. Réservée au seed/cleanup e2e (`e2e/helpers/admin.ts`) et à l'admin. Jamais importée dans un composant ou une route exposée.

**e2e : storageState pour l'auth, seed via clé service** — Le projet Playwright `setup` (`e2e/auth.setup.ts`) se connecte une fois et sauvegarde `e2e/.auth/user.json` (gitignoré). Les données de test sont seedées/nettoyées via la clé service, pas via l'UI. Le smoke prod (`@smoke`) est le seul à générer une vraie carte (Gemini réel) et nettoie en fin de run.

**Reset password = config Supabase obligatoire, sinon cassé silencieusement** — Le flow « mot de passe oublié » appelle `resetPasswordForEmail(email, { redirectTo: '…/auth/confirm?next=/reset-password' })`, et `app/auth/confirm/route.ts` attend les params `token_hash` + `type` pour appeler `verifyOtp`. Le template email **par défaut** de Supabase n'émet PAS `token_hash` (il pointe vers l'endpoint hébergé). Sans personnalisation, le lien de reset atterrit sur `/login` et la feature est cassée. Prérequis de déploiement : (1) personnaliser le template email « Reset Password » sur `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password` ; (2) ajouter `<site>/auth/confirm` à la liste blanche des Redirect URLs Supabase (prod + previews).

**`next` dans `/auth/confirm` = chemin relatif même-origine uniquement** — Le paramètre `next` est passé à `new URL(next, request.url)` puis à `NextResponse.redirect`. Sans garde, `next=//evil.com` ou une URL absolue permettrait un open-redirect. `app/auth/confirm/route.ts` n'accepte que les valeurs commençant par `/` **et** pas par `//` ; sinon fallback `/exposition`. Ne pas retirer cette garde. Test : `app/auth/confirm/route.test.ts` (N-40).

**Tests des Server Actions / routes = mock Supabase partagé** — Le helper `lib/__tests__/supabase-mock.ts` (`makeSupabase`) fournit un client Supabase chaînable **et** thenable : chaque `await` sur le query builder consomme la prochaine réponse de la file `responses` (ordre = ordre des requêtes émises par le code). Utilisé par `lib/actions.test.ts`, `app/api/generate/route.test.ts`, `app/auth/confirm/route.test.ts`. Ce fichier n'est pas une suite (nom hors `*.test.ts`) ; ne pas le renommer en `.test.ts` sinon Vitest le charge comme test vide.

**CI-DB (RLS) = Supabase local éphémère** — Le job `rls-db` de `ci.yml` lance `supabase start` (applique les migrations, dont RLS) et exécute `lib/__tests__/rls.integration.test.ts` avec `SUPABASE_LOCAL_URL/_ANON_KEY/_SERVICE_KEY` exportées depuis `supabase status -o env`. Le test s'auto-skip si ces variables sont vides (dev local sans stack). Le smoke prod (`smoke.yml`) tourne aussi automatiquement après chaque déploiement **Production** réussi (`deployment_status`), en plus du cron et du manuel.

**PWA = Serwist, build de prod forcé en webpack (Next 16 / issue #68)** — `@serwist/next` ne supporte pas Turbopack, qui est pourtant le bundler **par défaut de `next build` en Next 16** (pas seulement `next dev`). Sans intervention, `npm run build` échoue (`ERROR: This build is using Turbopack, with a webpack config and no turbopack config`). `package.json` force donc `"build": "next build --webpack"` — **tout** le build de prod (Vercel + CI) tourne en webpack, pas seulement le service worker ; c'est un compromis assumé (build un peu plus lent) plutôt que d'adopter `@serwist/turbopack` (expérimental, architecture différente : route handler dédié + `SerwistProvider`). `npm run dev` (Turbopack) reste inchangé et n'a pas de SW actif — affiche un warning Serwist inoffensif au démarrage, sans bloquer. Pour tester le offline en local : `npm run dev:pwa` (`next dev --webpack`) ou un build de prod (`npm run build && npm run start`).

**`clientsClaim` du SW volontairement désactivé — race condition avec le login (issue #68)** — `app/sw.ts` n'active PAS `clientsClaim: true`. Avec cette option, le tout premier service worker installé prend le contrôle de la page **déjà ouverte** qui l'a enregistré (ex. `/login`, puisque `UpdateToast` est monté sur toutes les pages, connecté ou non) en pleine session, pile au moment où l'utilisateur peut être en train de soumettre le formulaire — créant une race condition qui casse `signInWithPassword` (`TypeError: Failed to fetch`), observée de façon reproductible en CI (bug réel constaté sur la PR #79, pas une flakiness réseau). Sans `clientsClaim`, une page déjà ouverte reste non-contrôlée par le SW jusqu'à sa prochaine navigation — comportement standard, sans risque. Conséquence : le reload après mise à jour (`UpdateToast`) ne peut plus dépendre de l'event `controlling` (qui ne se déclenche qu'avec `clientsClaim` ou une navigation fraîche) — le clic sur "Rafraîchir" appelle `messageSkipWaiting()` **puis** `window.location.reload()` directement, sans attendre de confirmation ; la nouvelle navigation récupère naturellement le SW actif. Ne jamais réactiver `clientsClaim` sans revalider ce scénario de login en e2e.

**Cache PWA = app shell uniquement, jamais les données Supabase (issue #68)** — `app/sw.ts` force `NetworkOnly` sur `/api/*` et le domaine `NEXT_PUBLIC_SUPABASE_URL`, placé **avant** les règles `defaultCache` de Serwist dans le tableau `runtimeCaching` (premier match gagne — l'ordre compte). Un utilisateur hors-ligne voit le shell précaché + `app/offline/page.tsx` (fallback sur navigation ratée), jamais une carte/quête périmée servie comme si elle était à jour. Ne jamais ajouter de règle de cache pour ces routes.

**Logo = `currentColor` généré, jamais dupliqué à la main (issue #68)** — `components/ui/Logo.tsx` importe `LOGO_PATH` depuis `components/ui/logo-path.ts`, un fichier **généré** (pas à écrire à la main) par `scripts/generate-icons.mjs` à partir de `public/brand/atrium_logo.svg` (source de vérité). Le même script produit aussi les 3 SVG couleur (`public/brand/atrium_logo-{primary,ink,white}.svg`) et toutes les icônes raster (`app/icon.png`, `app/apple-icon.png`, `public/icons/icon-{192,512,maskable-512}.png`). Si le logo change : éditer uniquement `public/brand/atrium_logo.svg`, puis relancer `node scripts/generate-icons.mjs` — ne jamais éditer `logo-path.ts` ou les PNG à la main. Couleurs de recoloration = conversion sRGB exacte des tokens `--color-primary`/`--color-ink` (`#4436c5`/`#0a0b10`) et blanc — à refaire si ces tokens `oklch()` changent dans `app/globals.css`. **`viewBox` recadré sur le contenu réel, pas `0 0 2528 2340`** : le fichier source exporté avait un `viewBox` bien plus grand que la pyramide elle-même (le motif n'occupait qu'environ 40% du cadre), rendant le logo minuscule et mal centré partout où il apparaissait. `logo-path.ts` exporte donc aussi `LOGO_VIEW_BOX` (calculé une fois via un rendu 1:1 + `sharp().trim()` pour trouver la bounding box exacte du tracé, `640 640 1220 1060`), utilisé par `Logo.tsx` — si le logo source est un jour remplacé, recalculer un `viewBox` recadré de la même façon plutôt que de réutiliser tel quel le `viewBox` de l'export d'origine.

**`GENERATE_MOCK_MODE=true` — bypass dev-only de Gemini/image-gen pour tester le reveal sans quota (issue #125)** — Dev local et prod partagent la **même** base Supabase (pas d'instance séparée) : quand le quota Gemini/image-gen réel est épuisé, impossible de tester `RevealOverlay`/l'Atelier normalement. `app/api/generate/route.ts` vérifie `GENERATE_MOCK_MODE === 'true' && NODE_ENV !== 'production'` juste après la garde d'auth (avant la résolution catégorie→élément, donc peu importe la catégorie soumise) : si actif, délègue à `createMockCardRecord` (`lib/mock-generate.ts`) qui pioche au hasard un des 4 fixtures synthétiques (`scripts/dev-mock/mock-cards.json`, une carte par rareté SR/SSR/UR/LR — texte Lorem Ipsum, `image_url_*` pointant sur `/brand/atrium_logo-primary.svg`, aucun appel réseau) et l'insère comme nouvelle carte (`is_completed: false` sur quêtes/sous-étapes — reveal "frais"), avec le même calcul HAND/DECK (RG-01a) que le flux réel. Fail-closed : `NODE_ENV=production` (build de prod, Vercel) désactive le bypass même si la variable traîne dans l'environnement — jamais actif en prod. `npm run seed:mock-cards -- ton@email.com` (`scripts/dev-mock/seed-mock-cards.mjs`) duplique en plus les 4 fixtures **avec leur progression d'origine préservée** (contrairement au mode reveal, qui repart à zéro) directement dans un compte donné, pour évaluer le rendu holo/holo-suprême en grille (Exposition/Réserve) et dans `CardInspector` sans passer par l'Atelier. Ces fixtures sont volontairement génériques (Lorem Ipsum + logo) plutôt que de vraies cartes dupliquées depuis un compte réel — évite de committer des données personnelles et reste pertinent même si le contenu réel change. Pour en ajouter/modifier, éditer directement `mock-cards.json` (garder au moins un fixture avec `steps` non vide pour la couverture de test de `quest_steps`).

**`/dev/card-lab` — grille de preview type/rareté, sans Supabase (distinct de `GENERATE_MOCK_MODE`)** — `app/dev/card-lab/page.tsx` (Server Component, garde `NODE_ENV === 'production' → notFound()`, même pattern fail-closed que `GENERATE_MOCK_MODE`) rend `components/dev/CardLabClient.tsx` : 6 objets `Card` fixtures (Lorem Ipsum) **construits en mémoire, aucun insert Supabase** — un par `CardType`, les 4 `CardRarity` représentées, stades variés (base/nv1/nv2). Complémentaire à `GENERATE_MOCK_MODE`/`seed:mock-cards` (qui, eux, passent par une vraie carte en base et donc par `CardInspector`/Server Actions) : `/dev/card-lab` sert uniquement à itérer sur le rendu visuel de `CardBase` (palette type, habillage rareté) — les 6 cartes n'ont pas d'id réel, `CardInspector` n'y est pas branché (une Server Action dessus échouerait). Deux contrôles globaux (statut HAND/DECK/ARCHIVED, toggle `richEffects`) permettent de comparer tous les états sans re-seed. Toujours derrière le middleware d'auth (pas ajouté à `PUBLIC_PATHS`) — page de dev, pas une route publique.

---

## Règles métier critiques (résumé)

Détail complet dans `SPECS_FONCTIONNELLES.md`.

- **RG-01** : Max 5 cartes en état `HAND` simultanément.
- **RG-02** : Exposition pleine → obligation d'archiver, remiser ou défausser avant d'en activer une nouvelle.
- **RG-03** : Carte en `DECK` → quêtes et matériel gelés, aucune interaction possible.
- **RG-04** : Stade (Base/Nv1/Nv2) calculé sur quêtes cochées (absolu). Pas de 4e stade : 100% déclenche l'archivage, pas un changement de stade.
- **RG-04a** : Rareté = difficulté technique (SR→LR), indépendante du nombre de quêtes. **Overridable** : saisie utilisateur au Labo → valeur forcée, LLM = fallback (issue #20). Pilote aussi l'habillage Holo (UR) / Holo Suprême (LR), indépendant du stade (issue #53).
- **RG-04b** : Nombre de quêtes = granularité du projet (3–15), indépendant de la rareté.
- **RG-05** : HP fixes, indexés sur le temps estimé (10 HP = 1h). **Overridable** : durée saisie au Labo → `hp = round(durée × 10)` forcé, LLM = fallback (issue #20).
- **RG-07** : Une quête peut avoir 0..N sous-étapes (`quest_steps`). Avec sous-étapes → `is_completed` **dérivé** (toutes cochées ⇔ quête complète, réversible). Sans sous-étape → comportement manuel inchangé.
- **RG-04c** : Type (élément) déterminé par la catégorie via le référentiel `categories`, jamais par le LLM.
- **RG-09** : Référentiel des catégories scopé par utilisateur (`public.categories`, RLS propriétaire, seed automatique à l'inscription), géré via la section Catégories de `/profil`.
- **RG-10 à RG-14** : Illustrations de carte (issue #25) — best-effort jamais bloquant, 3 stades (pas de 4e « shiny »), indépendance par stade, retry manuel, style imposé en code.

---

## URL de production

https://atrium-lime.vercel.app/
