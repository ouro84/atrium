# Design — Logo SVG + PWA (issue #68)

> Date : 2026-07-08
> Issue : #68 — « Ajouter le logo svg au design de l'app + implémenter le côté PWA »

## Contexte

Aucun logo custom aujourd'hui : `AppNav` et `/login` affichent le mot "Atrium" en texte brut, le favicon est celui par défaut de Next.js. Aucune infrastructure PWA (pas de `manifest.json`, pas de service worker). Un fichier `atrium_logo.svg` existe déjà à la racine du repo : un unique `<path>` plein en violet (`#6c4fb7`), proche de `--color-primary` (oklch violet, hue 278) déjà défini dans `app/globals.css`. L'app n'a pas de dark mode.

Deux volets indépendants mais qui partagent un besoin commun (des icônes dérivées du logo) : intégration visuelle du logo, et transformation en PWA installable avec cache offline de l'app shell (pas des données).

## Portée retenue

- **Logo** : composant réutilisable dans l'UI (navbar + login) + déclinaisons statiques pour favicon/icônes PWA.
- **PWA** : installable desktop et mobile à parts égales (icônes standard + maskable), avec cache offline de l'app shell uniquement. Aucune donnée Supabase (cartes, quêtes, session) n'est mise en cache — un utilisateur hors-ligne voit le shell de l'app et une page de fallback, jamais de données périmées.
- **Hors périmètre** : offline complet avec synchronisation des données, dark mode.

## 1. Composant Logo

- `components/ui/Logo.tsx` : SVG inline reprenant le `<path>` d'`atrium_logo.svg`, nettoyé (`fill="currentColor"`, suppression des couleurs hardcodées et du `style` inline). Props : `size` (px) et `className`. La couleur est pilotée par les classes Tailwind existantes (`text-primary`, `text-ink`, `text-white`) — un seul composant source, pas de duplication par couleur.
- `<svg role="img" aria-label="Atrium">` pour rester testable/accessible sans dépendre du culling 3D ou d'un test de visibilité CSS (cohérent avec le pattern déjà utilisé pour le flip de `CardInspector`).
- Intégration :
  - `components/ui/AppNav.tsx` : `<Logo className="text-primary" />` avant le texte "Atrium", visible desktop et drawer mobile.
  - `app/login/page.tsx` : `<Logo className="text-primary" />` au-dessus du `<h1>Atrium</h1>`.
- `atrium_logo.svg` déplacé de la racine du repo vers `public/brand/atrium_logo.svg` (source pour le script de génération d'icônes, section 3) — la racine du repo n'est pas un dossier d'assets.

## 2. Manifest et service worker (Serwist)

- **Manifest** : `app/manifest.ts` (convention Next.js `MetadataRoute.Manifest`, pas de `manifest.json` statique). `name`/`short_name: "Atrium"`, `start_url: "/"`, `display: "standalone"`, `background_color` = valeur hex de `--color-void`, `theme_color` = valeur hex de `--color-primary`, `icons` référençant les fichiers de la section 3 (192, 512, 512 maskable).
- `app/layout.tsx` : `metadata.manifest`, `metadata.appleWebApp` (titre, `statusBarStyle: 'default'`), `viewport.themeColor`.
- **Service worker** via `@serwist/next` (choisi plutôt que `next-pwa`/`@ducanh2912/next-pwa` : ces derniers exigent un build webpack, en conflit avec Turbopack, défaut de Next 16 ; Serwist est conçu pour Turbopack et activement maintenu) :
  - Dépendances : `serwist`, `@serwist/next`, `@serwist/window` (ajoutées à `dependencies`, utilisées à la fois côté build et côté client).
  - `app/sw.ts` : source du service worker. Precache de l'app shell (JS/CSS/polices/logo), généré automatiquement par Serwist depuis le manifeste de build. Stratégie `NetworkOnly` explicite pour toute requête vers `/api/*` et vers le domaine Supabase — jamais de cache sur les routes de données.
  - `next.config.ts` : wrap de la config existante avec `withSerwistInit({ swSrc: 'app/sw.ts', swDest: 'public/sw.js' })`.
  - Enregistrement du SW délégué au plugin Serwist (pas de `navigator.serviceWorker.register` manuel).
- `app/offline/page.tsx` : page de fallback minimaliste (logo + "Pas de connexion — réessaie plus tard"), servie par le SW quand une navigation échoue hors-ligne.

**Piège à documenter dans `CLAUDE.md`** : Serwist ne construit/active le service worker qu'en build de production (`next build && next start`) ou en dev avec `next dev --webpack` — `npm run dev` normal (Turbopack) n'a pas de SW actif. Le test manuel du offline se fait via `npm run build && npm run start`. La CI Playwright (`ci.yml`, job `e2e`) tourne déjà contre `npm run start` après `npm run build`, donc le SW y sera actif ; en local, `npm run test:e2e` utilise `npm run dev` (voir `playwright.config.ts`, `isLocal`) donc `e2e/pwa.spec.ts` (section 5) ne verra un SW qu'en environnement CI ou en lançant explicitement contre un build de prod.

## 3. Pipeline de génération des icônes

- Script ponctuel `scripts/generate-icons.mjs` (Node, `sharp` en devDependency), exécuté manuellement en dev quand le logo change — pas une étape de build CI, pas une dépendance runtime.
- Étape 1 — génération de 3 SVG source par recoloration automatique du `<path>` (fill uni, pas de dégradé à préserver), écrits dans `public/brand/` : `atrium_logo-primary.svg` (`--color-primary`), `atrium_logo-ink.svg` (`--color-ink`), `atrium_logo-white.svg` (blanc). Gardés comme sources réutilisables (usages futurs, dark mode éventuel).
- Étape 2 — rasterisation via `sharp` en `public/icons/`, à partir de la variante `primary` :
  - `favicon.ico` (multi-résolution 16/32/48) → remplace `app/favicon.ico`.
  - `apple-touch-icon.png` (180×180, fond plein — iOS n'accepte pas la transparence).
  - `icon-192.png`, `icon-512.png` (fond transparent).
  - `icon-maskable-512.png` : logo centré dans une zone de sécurité de 80 %, fond en aplat (`--color-void` ou `--color-primary`) occupant tout le canvas — nécessaire pour l'affichage correct sur Android (icônes adaptatives).
- Tous les fichiers générés sont commités (assets statiques versionnés comme le reste de `public/`).

## 4. UX offline et mise à jour

- Navigation hors-ligne vers une route non précachée → Serwist sert `app/offline/page.tsx`.
- Assets déjà précachés (JS/CSS/police/logo/shell) → servis instantanément même hors-ligne.
- **Toast nouvelle version** : `components/ui/UpdateToast.tsx` (Client Component), utilise `@serwist/window` pour détecter un SW en attente (event `waiting`). Affiche un toast discret ("Nouvelle version disponible" + bouton "Rafraîchir"). Clic → `messageSkipWaiting()` puis rechargement de la page une fois le nouveau SW actif (event `controlling`). Monté une fois dans `app/layout.tsx`, rendu conditionnel (invisible tant qu'aucune mise à jour n'est détectée). Pas de lib de toast externe — un seul type d'événement, pas de pile de toasts à gérer.

## 5. Tests

- `Logo.test.tsx` : rendu du SVG, `role="img"`/`aria-label` présents, `className`/`size` appliqués.
- `AppNav.test.tsx` et tests de `/login` existants : présence du logo (`getByRole('img', { name: 'Atrium' })`).
- `UpdateToast.test.tsx` : mock `@serwist/window`, simulation de l'event `waiting` → toast visible ; clic bouton → `messageSkipWaiting` appelé puis reload après `controlling`.
- `e2e/pwa.spec.ts` (nouveau) : build+start, navigation, `context.setOffline(true)`, vérifie que le shell reste servi et que la navigation vers une route non précachée tombe sur `/offline`. S'appuie sur le fait que la CI (`ci.yml`, job `e2e`) tourne déjà contre `npm run start`.
- Pas de test unitaire pour `app/sw.ts`/la config Serwist elle-même (déclaratif) — vérification manuelle complémentaire via DevTools Application tab (installer la PWA, couper le réseau).

## Mise à jour de `CLAUDE.md`

À ajouter dans les "Pièges et décisions non-évidentes" au moment de l'implémentation :
- Choix Serwist vs next-pwa (compatibilité Turbopack) et limitation dev (`next dev --webpack` ou build de prod requis pour un SW actif).
- Scope PWA volontairement limité au shell (pas de cache de données Supabase) — ne jamais mettre en cache `/api/*` ni les appels Supabase dans `app/sw.ts`.
- Logo = `currentColor` dans `components/ui/Logo.tsx`, jamais de couleur hardcodée dans ce fichier ; icônes statiques régénérées via `scripts/generate-icons.mjs` (pas à la main).
