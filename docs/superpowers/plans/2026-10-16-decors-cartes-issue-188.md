# Décors des cartes : détourage et 30 décors par type (issue #188) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Poser chaque monstre détouré sur un décor de son type dans la fenêtre d'illustration de la carte, avec un détourage par clé chroma dès la génération, un lot BiRefNet local pour l'existant et les échecs, 30 décors versionnés, et un repli « illustration brute » qui ne bloque jamais rien (RG-10).

**Architecture:** Trois colonnes `cutout_url_{base,nv1,nv2}` stockent l'URL d'un WebP avec alpha (`card-art/{card_id}/{stage}-cutout.webp`). `lib/chroma-key.ts` (Node, sharp) détoure une illustration sur fond chroma et refuse si le fond n'est pas uni. Les deux chemins qui écrivent une illustration (`generateAndStoreCardImages`, `renderAndStoreStageImage`) écrivent **ensemble** `image_url_<stade>` et `cutout_url_<stade>` (URL ou `null`), ce qui invalide d'office un détourage périmé. `lib/card-decor.ts` (pur) choisit le décor par hash de `card.id`. `CardBase` rend décor + créature quand le détourage existe, l'illustration brute sinon. `scripts/cutout/` (Python, local) détoure par lot avec BiRefNet. `scripts/gen-decors.mjs` génère les décors manquants.

**Tech Stack:** Next.js 16, TypeScript strict, Supabase (Postgres + Storage, RLS), sharp, Vitest ; Python 3 + `rembg` (BiRefNet lite, MIT) pour le lot ; API Cloudflare Workers AI (`@cf/black-forest-labs/flux-2-klein-4b`) pour les décors.

**Spec:** issue #188 · `SPECS_FONCTIONNELLES.md` RG-10 à RG-15 (l.112-120) · `app/api/generate/CLAUDE.md`, `lib/CLAUDE.md`, `components/card/CLAUDE.md` · audit #152 (page « Faisabilité testée » de l'artefact https://claude.ai/artifact/P7mG5KoRtaJEvk4TKgkRt9 : BiRefNet 10/12, ISNet 7/12, décors propres dès le premier lot). Fichiers de l'artefact copiés en local : `C:\Users\Arnaud\AppData\Local\Temp\claude\C--Users-Arnaud-Documents-Claude-Projects-Atrium\ac03f2d1-200b-451f-b9e4-0dbfff404730\scratchpad\artifact-files\b31aca0d-fe9a-423c-816d-6035c33d895e\` — y sont déjà : `decor/{metal,earth,plant,fire,water,lightning}.webp` (6 décors), `art/{12 noms}-src.webp` (12 illustrations source) et `cartes.html` (maquette, donne le type de chaque illustration). S'il manque un fichier, le signaler au coordinateur. Scripts d'origine du seed : commentaire n°1 de l'issue #153 (`gh issue view 153 --json comments -q '.comments[0].body'`).

**Décisions prises avant le plan (grilling validé par l'utilisateur le 2026-10-16) :**
- **Rendu minimal ici** : décor de type en fond de la **fenêtre actuelle** de `CardBase`, créature détourée par-dessus ; repli = illustration brute si le détourage manque. Le full art UR/LR et le cadrage fin restent à #153.
- **Stockage** : colonnes `cutout_url_base`, `cutout_url_nv1`, `cutout_url_nv2` dans `cards`, bucket public existant `card-art`, chemin `{card_id}/{stage}-cutout.webp` (WebP avec alpha plutôt que PNG : un PNG 1024×720 transparent pèse plusieurs centaines de Ko). `null` = repli. **Toute réécriture de `image_url_<stade>` (création, retry RG-13, backfill RG-20, régénération complète) écrit aussi `cutout_url_<stade>`** (nouvelle URL ou `null`).
- **Clé chroma à la génération** : le prompt demande un fond chroma uni, ni sol ni ombre ; vert pour tous les types, **magenta pour PLANT**. La clé tourne en Node juste après la génération, en best-effort, avec un contrôle heuristique du fond ; si elle échoue, `cutout_url` reste `null` et le lot BiRefNet prendra le relais.
- **Lot BiRefNet en local uniquement** (pas de GitHub Actions) : `scripts/cutout/` avec `requirements.txt` épinglé, venv, `--dry-run` qui liste les stades en attente, rapport des échecs. **Le sous-agent l'écrit et le teste sur les fixtures, ne le lance jamais sur la base.**
- **Décors** : les 6 de l'artefact deviennent `public/decors/{type}-1.webp` ; les 24 manquants (`-2` à `-5`) sont produits par `scripts/gen-decors.mjs` (24 appels Cloudflare). **Le sous-agent écrit le script et ne le lance pas** : la génération se fait avec l'utilisateur avant le merge. Tirage `hash(card.id) % 5`, même décor pour les 3 stades. **Pas de variante nuit ici** (décision du 2026-10-16 : le recto reste fixe quel que soit le thème, règle #185 ; une éventuelle variante nuit sera décidée par #153).
- **Seed d'audit versionné** : `scripts/dev-mock/seed-audit-cards.mjs` et `cleanup-audit-cards.mjs` ; l'`art-pool.json` (URL des vraies cartes) est remplacé par les **12 illustrations source de l'artefact**, commitées en fixtures et uploadées dans `card-art` sous les ids seedés. Ces 12 images servent aussi de jeu de contrôle sur fond magenta.
- **Migration à appliquer en prod avant de pousser la branche** (base partagée avec les previews) : c'est le coordinateur qui le fait, avec l'accord de l'utilisateur.

## Global Constraints

- Branche `feat/decors-cartes-188` depuis `main` à jour ; jamais de commit sur `main`. **Ne pas pousser.** Copier ce plan dans le worktree et le commiter avec la Task 1. `npm ci` si `node_modules` est absent.
- Commits `type: description courte`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- TypeScript strict, jamais `any` ; cast `as` accepté sur une ligne Supabase (convention `lib/CLAUDE.md`). Jamais de `try/catch` vide.
- **Interdits** : aucun appel Cloudflare, Pollinations ou LLM (`npm run check:*` interdits) ; **aucune écriture dans la base ou le Storage** (pas de `supabase db push`, pas de lancement du seed, du lot ni de `gen-decors`) ; aucune clé ni secret dans le code ou les logs.
- `SUPABASE_SECRET_KEY` : uniquement dans `scripts/` (hors `app/`, `lib/`, `components/`, vérifié par `lib/__tests__/service-key-usage.test.ts`).
- Couleurs : jetons uniquement dans les composants. `components/card/` : le recto ne lit que `card-*`, `type-*`, `scrim` ; **aucun composant ne lit `data-theme` ni `prefers-color-scheme`** ; le décor est identique jour et nuit. `app/globals.css` n'est pas modifié par cette PR.
- `STYLE_BASE` : garder l'ordre (schnell tronque la fin à 256 tokens), garder les clauses « generous headroom above the head » et « subject never touching the frame edges » (`app/api/generate/CLAUDE.md`), longueur du suffixe ≤ 900 (test U-142-19).
- Ne pas toucher : nav (#189), toasts/dialogues (#187), `h1` des salles et `globals.css` (#186).
- Vérifications locales : `npx vitest run <fichier>`, `npm run test:run`, `npm run lint`, `npx tsc --noEmit`. **Pas de Playwright en local.**

## Review Focus

- **Illustration régénérée (retry RG-13, backfill RG-20, régénération complète) alors qu'un ancien détourage existe** : l'utilisateur doit voir la nouvelle créature, jamais l'ancienne détourée → écriture conjointe `image_url`/`cutout_url` (tests Task 3).
- **Créature Plante verte sur fond vert, ou créature qui contient la couleur clé** : pas de trous dans la créature → magenta pour PLANT, seuils de distance, refus si la part de premier plan sort des bornes (tests Task 2).
- **Fond non uni (dégradé, sol, ombre) malgré le prompt** : la clé refuse plutôt que de produire une découpe sale, la carte reste en repli (test Task 2).
- **Lot relancé pendant qu'une illustration est régénérée** : le lot ne doit pas écrire un détourage de l'ancienne image → mise à jour conditionnelle sur `image_url_<stade>` inchangée (Task 5).
- **Décor manquant** (`-2` à `-5` pas encore générés, fichier absent) : la carte ne montre pas d'image cassée → `onError` du décor qui retombe sur l'illustration brute (test Task 4).

---

### Task 1: Migration, type `Card`, module des décors

**Files:**
- Create: `supabase/migrations/20261016120000_card_cutouts.sql`
- Modify: `types/index.ts:17-22` (champs image du type `Card`)
- Create: `lib/card-decor.ts`
- Test: `lib/card-decor.test.ts`

**Interfaces:**
- Produces:
  - SQL : `alter table public.cards add column cutout_url_base text, add column cutout_url_nv1 text, add column cutout_url_nv2 text;` avec un en-tête au format de `20261013120000_cards_last_activity_at.sql` (chemin, issue #188, « URL du WebP détouré, null = repli illustration brute, RG-10 »). Aucune policy : celles de `card-art` contrôlent le seul 1er segment (`{card_id}`), `{stage}-cutout.webp` passe.
  - `Card` : `cutout_url_base?: string | null; cutout_url_nv1?: string | null; cutout_url_nv2?: string | null;`
  - `DECORS_PER_TYPE = 5`
  - `decorIndexFor(cardId: string): 1 | 2 | 3 | 4 | 5` — FNV-1a 32 bits de `cardId`, `% 5 + 1`.
  - `decorUrlFor(card: Pick<Card, 'id' | 'type'>): string` — `/decors/${card.type.toLowerCase()}-${n}.webp`.

- [ ] **Step 1: Write the failing test** `lib/card-decor.test.ts` : `decorIndexFor` déterministe ; résultat dans `1..5` pour 200 UUID aléatoires, et chaque valeur 1 à 5 atteinte au moins une fois ; `decorUrlFor({ id, type: 'LIGHTNING' })` commence par `/decors/lightning-` et finit par `.webp` ; même URL quel que soit le stade (la fonction ne prend pas de stade).
- [ ] **Step 2: Run** `npx vitest run lib/card-decor.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** la migration, le type et `lib/card-decor.ts` (pur).
- [ ] **Step 4: Run** le test puis `npx tsc --noEmit` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat: cutout columns and deterministic type decor (#188)` (avec le plan copié).

---

### Task 2: Clé chroma et prompt sur fond chroma

**Files:**
- Create: `lib/chroma-key.ts`
- Modify: `lib/image-gen.ts:25-29` (`StyleContext`), `:44-54` (`STYLE_BASE` clause 6), `:102-106` (`buildStyleSuffix`)
- Test: `lib/chroma-key.test.ts`, `lib/image-gen.test.ts`

**Interfaces:**
- Consumes: `CardType` (`types/index.ts`).
- Produces:
  - `type ChromaKey = 'green' | 'magenta'` ; `chromaKeyFor(type: CardType): ChromaKey` → `'magenta'` pour `PLANT`, `'green'` sinon.
  - `StyleContext` gagne `type: CardType`. La clause 6 de `STYLE_BASE` devient dynamique, à la **même position** : `'solid uniform pure chroma green (#00FF00) background, no ground, no floor, no cast shadow, no scenery'` ou `'solid uniform pure magenta (#FF00FF) background, no ground, no floor, no cast shadow, no scenery'`.
  - `type CutoutResult = { ok: true; buffer: Buffer } | { ok: false; reason: 'background' | 'coverage' | 'decode' }`
  - `cutoutFromChroma(image: Buffer): Promise<CutoutResult>` — algorithme (valeurs de départ, constantes nommées exportées pour les tests) :
    1. Décoder en RGBA (`sharp(image).ensureAlpha().raw()`) ; échec → `decode`.
    2. Couleur clé = médiane par canal des pixels du cadre extérieur (bande de 2 % de chaque bord).
    3. Fond uni : au moins `BORDER_UNIFORM_MIN = 0.85` des pixels du cadre à une distance RVB euclidienne ≤ `BORDER_DISTANCE_MAX = 60` de la clé, sinon `background`.
    4. Alpha par pixel : distance `d` à la clé ; `d ≤ ALPHA_T0 = 40` → 0, `d ≥ ALPHA_T1 = 90` → 255, linéaire entre les deux.
    5. Dé-débordement sur les pixels d'alpha < 255 : le ou les canaux dominants de la clé (G pour le vert, R et B pour le magenta) sont plafonnés au maximum des autres canaux.
    6. Part de premier plan (alpha > 128) dans `[COVERAGE_MIN = 0.04, COVERAGE_MAX = 0.8]`, sinon `coverage`.
    7. Sortie : mêmes dimensions, `webp({ quality: 90, alphaQuality: 100 })`.
  - La fonction ne dépend pas du type : elle détecte la clé dans l'image.

- [ ] **Step 1: Write the failing tests.**
  - `lib/chroma-key.test.ts` (images synthétiques construites avec sharp, 320×224) : fond `#00FF00` + disque rouge plein → `ok`, alpha 0 dans un coin, 255 au centre ; fond `#FF00FF` + disque **vert** → `ok`, centre opaque (cas Plante) ; fond en dégradé gris → `background` ; fond vert uni sans sujet → `coverage` ; sujet qui remplit 95 % → `coverage` ; buffer invalide → `decode` ; liseré vert résiduel sur un pixel semi-transparent → canal G ≤ max(R, B) après traitement ; `chromaKeyFor('PLANT') === 'magenta'`, `chromaKeyFor('FIRE') === 'green'`.
  - `lib/image-gen.test.ts` : `buildStyleSuffix({ stage: 'base', register, family, type: 'FIRE' })` contient `chroma green (#00FF00)` et `no cast shadow`, ne contient plus `plain flat background` ; avec `type: 'PLANT'` contient `magenta (#FF00FF)` ; adapter U-142-19 pour boucler aussi sur les 6 types (longueur ≤ 900) ; les assertions U-142-14 restent.
- [ ] **Step 2: Run** `npx vitest run lib/chroma-key.test.ts lib/image-gen.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `lib/chroma-key.ts` (boucle sur `Uint8Array` issue de `raw()`, pas sur des `Array` : 737 k pixels par stade) et le nouveau `StyleContext`. `type` est **requis** : le compilateur liste les appels à mettre à jour (`lib/stage-image.ts`, `lib/image-storage.ts`, `lib/image-gen.test.ts:72,87,98`, `lib/image-gen.live.test.ts:28`) ; ils sont traités en Task 3.
- [ ] **Step 4: Run** `npx vitest run lib/chroma-key.test.ts lib/image-gen.test.ts` — Expected: PASS. **Pas de commit à la fin de cette tâche** : `tsc` ne passe qu'une fois la Task 3 faite ; les Tasks 2 et 3 forment **un seul commit**, en fin de Task 3.

---

### Task 3: Écriture conjointe illustration + détourage

**Files:**
- Modify: `lib/image-storage.ts` (`uploadCardCutout`, `generateAndStoreCardImages`), `lib/stage-image.ts` (`renderAndStoreStageImage`), `lib/card-creation.ts:144-170` (`scheduleCardImages`), `:300-312` (`replaceCardContent`), `lib/actions.ts:146-175` (`regenerateCardImage`), `lib/stage-backfill.ts:45,102`
- Test: `lib/image-storage.test.ts`, `lib/stage-image.test.ts`, `lib/card-creation.test.ts`, `lib/actions.test.ts`, `lib/stage-backfill.test.ts`

**Interfaces:**
- Consumes: `cutoutFromChroma` (Task 2), `StyleContext.type`.
- Produces:
  - `uploadCardCutout(supabase: SupabaseClient, cardId: string, stage: ImageStage, buffer: Buffer): Promise<string | null>` — chemin `${cardId}/${stage}-cutout.webp`, `contentType: 'image/webp'`, `upsert: true`, retourne l'URL publique suffixée `?v=${Date.now()}` comme `uploadCardImage`.
  - `generateAndStoreCardImages(supabase, cardId, prompts, design: { family; register; type: CardType }, run)` — pour chaque stade **réussi**, l'objet retourné contient `image_url_<stade>` **et** `cutout_url_<stade>` (URL si la clé et l'upload ont réussi, `null` sinon). Un stade échoué n'apparaît pas (comportement actuel).
  - `renderAndStoreStageImage(supabase, cardId, stage, prompt, design: CreatureDesign & { type: CardType }, startedAt)` — un seul `update({ image_url_<stade>: url, cutout_url_<stade>: cutoutUrl | null })`.
  - `replaceCardContent` met aussi les 3 `cutout_url_*` à `null`.
  - Un échec de la clé ou de l'upload du détourage n'est **jamais** une erreur de la génération : `console.warn('[image-storage] détourage ${stage} : ${reason}')` et `cutout_url_<stade>: null`.
  - Les appelants passent le type : `scheduleCardImages(…, element)` depuis `createCardRecord`/`replaceCardContent` ; `regenerateCardImage` et `stage-backfill` lisent déjà `type` dans leur `select`.

- [ ] **Step 1: Write the failing tests.**
  - `image-storage.test.ts` : clé réussie → retour avec `image_url_base` et `cutout_url_base` (URL contenant `base-cutout.webp`) ; clé en échec (`cutoutFromChroma` mocké à `{ ok: false, reason: 'background' }`) → `cutout_url_base: null` présent et `image_url_base` présent ; upload du détourage en échec → `cutout_url_base: null`.
  - `stage-image.test.ts` : l'`update` reçoit les deux clés en un seul appel ; clé en échec → `cutout_url_nv1: null` (invalide un ancien détourage).
  - `card-creation.test.ts` : `replaceCardContent` remet les 3 `cutout_url_*` à `null` ; `scheduleCardImages` transmet le type de la carte.
  - `actions.test.ts` / `stage-backfill.test.ts` : le type lu en base est transmis à `renderAndStoreStageImage`.
- [ ] **Step 2: Run** les cinq fichiers — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** puis `npm run test:run` et `npx tsc --noEmit` — Expected: PASS (dont `lib/image-gen.live.test.ts` qui compile, sans être lancé).
- [ ] **Step 5: Commit** (Tasks 2 et 3 ensemble) — `feat: chroma key cutout stored alongside each illustration (#188)`.

---

### Task 4: Rendu décor + créature dans `CardBase`, décors versionnés

**Files:**
- Modify: `components/card/CardBase.tsx:150-160` (`getStageImageUrl` → `getStageArt`), `:216-235` (fondu), `:298-321` (fenêtre)
- Modify: `components/card/CardBase.module.css` (`.artDecor`, `.artCutout`)
- Create: `public/decors/{metal,earth,plant,fire,water,lightning}-1.webp` (les 6 décors de l'artefact, renommés : `decor/{type}.webp` → `decors/{type}-1.webp`)
- Create: `scripts/gen-decors.mjs`
- Test: `components/card/CardBase.test.tsx`

**Interfaces:**
- Consumes: `decorUrlFor` (Task 1), colonnes `cutout_url_*`.
- Produces:
  - `getStageArt(card: Card, stage: CardStage): { imageUrl: string | null; cutoutUrl: string | null }` — même chaîne de repli que l'actuel `getStageImageUrl` (nv2 → nv1 → base) ; `cutoutUrl` est le détourage **du stade dont vient `imageUrl`**, jamais celui d'un autre stade.
  - Fenêtre : si `cutoutUrl` existe et que ni le décor ni le détourage ne sont en erreur → `<img className={styles.artDecor} src={decorUrlFor(card)} alt="" aria-hidden="true" onError={…}>` puis `<img className={styles.artCutout} src={cutoutUrl} alt={…alt actuel…} onError={…}>` ; un `onError` sur **l'une ou l'autre** des deux images bascule sur l'`<img className={styles.artImage}>` actuel (repli), état remis à zéro quand `cutoutUrl` change. Le fondu d'évolution se cale sur l'URL affichée (`cutoutUrl ?? imageUrl`).
  - CSS : `.artDecor { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: saturate(0.92) contrast(0.96); }` ; `.artCutout { position: absolute; inset: 4% 6% 0; width: 88%; height: 96%; object-fit: contain; object-position: center bottom; }`. Les effets holo existants restent au-dessus (`z-index` inchangés).
  - `scripts/gen-decors.mjs` : `node --env-file=.env.local scripts/gen-decors.mjs [--type fire] [--only 3] [--force] [--dry-run]` ; pour chaque type × n ∈ 2..5 dont le fichier manque (ou `--force`), appelle Cloudflare flux-2-klein (même requête multipart que `callCloudflareKlein` dans `lib/image-gen.ts:192-212`, `width=720`, `height=1008`), convertit en `webp({ quality: 82 })` avec sharp et écrit `public/decors/{type}-{n}.webp`. Prompt commun : décor peint, doux, **sans créature ni personnage**, centre dégagé, profondeur légère, palette du type, portrait ; une scène par type (Plante : forêt et sous-bois ; Feu : forge volcanique ; Eau : grotte marine ; Terre : canyon ; Métal : fonderie de bronze ; Foudre : plateau sous l'orage) et une variation par indice (moment, angle, éléments). `--dry-run` affiche les prompts et les fichiers cibles sans appel. Erreurs HTTP loggées avec le statut, sans la clé.

- [ ] **Step 1: Write the failing tests** `CardBase.test.tsx` : carte avec `image_url_base` et `cutout_url_base` → deux images, le décor a un `src` en `/decors/{type}-` ; carte sans détourage → une seule image (l'illustration) ; carte en nv2 sans image nv2 mais avec `image_url_nv1` et `cutout_url_base` seulement → l'illustration nv1 brute, **pas** le détourage de base ; `fireEvent.error` sur le décor → repli sur l'illustration brute ; `fireEvent.error` sur le détourage → même repli ; carte sans aucune image → rendu actuel (pas de régression de `PendingCardArt`).
- [ ] **Step 2: Run** `npx vitest run components/card/CardBase.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** le rendu, le CSS et copier les 6 décors ; écrire `gen-decors.mjs` et le valider **uniquement** avec `--dry-run`.
- [ ] **Step 4: Run** `npm run test:run`, `npm run lint`, `npx tsc --noEmit` ; `node scripts/gen-decors.mjs --dry-run` — Expected: vert ; 24 fichiers cibles listés (`-2` à `-5` pour 6 types), aucun appel réseau.
- [ ] **Step 5: Commit** — `feat: render cutout creatures on type decors (#188)`.

---

### Task 5: Lot BiRefNet local

**Files:**
- Create: `scripts/cutout/cutout.py`, `scripts/cutout/requirements.txt`, `scripts/cutout/README.md`
- Modify: `.gitignore` (`scripts/cutout/.venv/`, `scripts/cutout/out/`)
- Test: `scripts/cutout/test_cutout.py` (fonctions pures : courbe d'alpha, sélection des stades en attente)

**Interfaces:**
- `requirements.txt` épinglé : `rembg[cpu]`, `pillow`, `numpy`, `requests` (versions exactes). Vérifier l'installation sous **Python 3.14** (`python -m venv scripts/cutout/.venv` puis `pip install -r …`) ; si `onnxruntime` ou `rembg` n'a pas de roue 3.14, documenter dans le README l'usage de `py -3.12 -m venv` et le noter dans le rapport.
- CLI : `python scripts/cutout/cutout.py [--dry-run] [--preview DIR] [--fixtures DIR --out DIR] [--card ID] [--stage base|nv1|nv2] [--limit N] [--force] [--alpha-low 0.2] [--alpha-high 0.8]`
  - Variables lues dans `.env.local` (parse simple `KEY=VALUE`, sans dépendance) : `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`. Jamais affichées.
  - Sélection : `GET /rest/v1/cards?select=id,type,image_url_base,image_url_nv1,image_url_nv2,cutout_url_base,cutout_url_nv1,cutout_url_nv2` (tous les comptes : la clé service contourne RLS) ; un stade est en attente si `image_url_<stade>` non nul et `cutout_url_<stade>` nul (ou `--force`).
  - `--dry-run` : liste `card_id stage image_url` des stades en attente, n'écrit rien.
  - `--fixtures DIR --out DIR` : aucune base ; détoure chaque image du dossier et écrit `{nom}-cutout.webp` **et** `{nom}-magenta.png` (composite sur `#FF00FF`, taille réelle) pour le contrôle visuel.
  - `--preview DIR` : comme le mode normal mais écrit cutouts et composites magenta dans `DIR` sans rien uploader.
  - Mode normal : `rembg` session `birefnet-general-lite` → courbe d'alpha (smoothstep entre `alpha-low` et `alpha-high`, sous `low` → 0, au-dessus de `high` → 1, supprime les voiles résiduels) → WebP qualité 90 avec alpha → upload `POST /storage/v1/object/card-art/{id}/{stage}-cutout.webp` (`x-upsert: true`) → `PATCH /rest/v1/cards?id=eq.{id}&image_url_{stage}=eq.{url lue}` avec `cutout_url_{stage}` = URL publique `?v=<timestamp>` (**mise à jour conditionnelle** : la valeur du filtre contient `?`, `:` et `/`, elle est passée **encodée** via `params=` de `requests` ; en-tête `Prefer: return=representation` ; une réponse `[]` = l'illustration a changé entre-temps, le stade est noté « périmé » dans le rapport).
  - Rapport JSON `scripts/cutout/out/report-<AAAAMMJJ-HHMMSS>.json` : traités, échecs (avec raison), périmés.
- README : installation du venv, téléchargement du modèle au premier lancement (~224 Mo), durée (~2 min par image sur processeur), les quatre modes, et la procédure de contrôle magenta (ouvrir les composites en taille réelle, jamais une planche réduite).

- [ ] **Step 1: Write the failing test** `test_cutout.py` (pytest ou `unittest`, sans modèle ni réseau) : la courbe d'alpha envoie 0.1 → 0, 0.9 → 1, 0.5 → 0.5 (bornes 0.2/0.8) ; la sélection retient `(id, 'nv1')` quand `image_url_nv1` est rempli et `cutout_url_nv1` vide, ignore un stade sans image, retient tout avec `force`.
- [ ] **Step 2: Run** `scripts/cutout/.venv/Scripts/python -m pytest scripts/cutout/test_cutout.py` (ou `-m unittest`) — Expected: FAIL.
- [ ] **Step 3: Implement** `cutout.py` (fonctions pures séparées de l'I/O pour les tests).
- [ ] **Step 4: Run** le test — Expected: PASS. Puis, **si l'installation de rembg a réussi**, `python scripts/cutout/cutout.py --fixtures scripts/dev-mock/fixtures/art --out scripts/cutout/out/fixtures` sur 2 fixtures (`--limit 2`) pour vérifier que la chaîne tourne (pas de base, pas de réseau hors téléchargement du modèle). Noter la durée dans le rapport.
- [ ] **Step 5: Commit** — `feat: local BiRefNet batch cutout script (#188)`.

---

### Task 6: Seed d'audit, fixtures et documentation

**Files:**
- Create: `scripts/dev-mock/fixtures/art/{bitronce,braisillon,caillouc,etincelle,feuillot,germelin,gouttelin,lamette,levainou,pistonnet,pixelin,volticule}.webp` (les `art/*-src.webp` de l'artefact, renommés sans `-src`) et `scripts/dev-mock/fixtures/art/manifest.json` (`{ "germelin": "PLANT", … }`, types tirés de `cartes.html` de l'artefact et du `PLAN` du seed)
- Create: `scripts/dev-mock/seed-audit-cards.mjs`, `scripts/dev-mock/cleanup-audit-cards.mjs`
- Modify: `.gitignore` (`scripts/dev-mock/seeded-ids.json`)
- Modify: `SPECS_FONCTIONNELLES.md` (RG-10, RG-14, RG-15), `app/api/generate/CLAUDE.md`, `lib/CLAUDE.md`, `components/card/CLAUDE.md`, `CLAUDE.md`, `ADR.md` (prérequis de déploiement : migration `20261016120000_card_cutouts.sql`)

**Interfaces:**
- `seed-audit-cards.mjs` : reprendre le seed du commentaire de #153 au patron de `scripts/dev-mock/seed-mock-cards.mjs` (`import { createClient } from '@supabase/supabase-js'`, chemins relatifs, `main().catch(…)`) ; usage `node --env-file=.env.local scripts/dev-mock/seed-audit-cards.mjs [--dry-run]` ; compte `E2E_USER_EMAIL` **uniquement** ; refuse de tourner si `seeded-ids.json` existe ; pour chaque carte, uploade la fixture de son type dans `card-art/{card_id}/base.webp` (`image/webp`) et pose `image_url_base` (nv1/nv2 à `null`, la chaîne de repli affiche la base) ; écrit `seeded-ids.json` = `{ userId, cards, photos, art }` (`art` = chemins `card-art` uploadés).
- `cleanup-audit-cards.mjs` : supprime dans l'ordre les photos `card-journal`, les fichiers `card-art` listés **et** tout `card-art/{card_id}/*` des cartes seedées (détourages produits entre-temps par le lot), puis les cartes (`.in('id', cards).eq('user_id', userId)`), puis `seeded-ids.json`.
- Docs :
  - `SPECS_FONCTIONNELLES.md` RG-15 : le fond de la charte devient « fond chroma uni (vert, magenta pour Plante), ni sol ni ombre » ; RG-10 : le détourage est best-effort, `cutout_url_<stade>` nul = illustration brute dans sa fenêtre ; nouvelle mention : décor de type tiré par `card.id`, même décor pour les 3 stades.
  - `app/api/generate/CLAUDE.md` / `lib/CLAUDE.md` : clé chroma, écriture conjointe `image_url`/`cutout_url` (ne jamais écrire l'un sans l'autre), `{stage}-cutout.webp`.
  - `components/card/CLAUDE.md` : `getStageArt`, couche décor + créature, décor identique jour et nuit (recto fixe), repli `onError`.
  - `CLAUDE.md` : entrée « Détourage et décors (issue #188) » : lot local `scripts/cutout/` (jamais dans Vercel), `gen-decors.mjs`, décors `public/decors/` hors précache, seed d'audit et son nettoyage (les e2e vident le compte e2e : seeder seulement pour une session de travail).
- [ ] **Step 1: Implement** fixtures, scripts et docs. Valider le seed **uniquement** avec `--dry-run` (aucune écriture). Le nettoyage n'est pas lancé.
- [ ] **Step 2: Run** `npm run test:run`, `npm run lint`, `npx tsc --noEmit` — Expected: vert (dont `service-key-usage.test.ts`).
- [ ] **Step 3: Commit** — `chore: versioned audit seed with art fixtures (#188)` puis `docs: document cutouts and type decors (#188)`.

---

## Étapes réservées au coordinateur (avec l'utilisateur)

0. **Avant de pousser la branche** (et non au merge) : appliquer la migration en prod, avec l'accord explicite de l'utilisateur. La base est partagée entre preview et prod : dès que la preview tourne, elle écrit `cutout_url_*` dans le même `update` que `image_url_*` ; sans colonne, l'update échoue et l'illustration elle-même n'est plus enregistrée. La migration est additive, sans effet sur le code actuel de `main`.
1. Récupérer de l'artefact les fichiers manquants si le sous-agent n'a pas pu.
2. `node --env-file=.env.local scripts/gen-decors.mjs` (24 appels Cloudflare), contrôle visuel des 24 décors, commit dans la branche.
3. `python scripts/cutout/cutout.py --fixtures …` sur les 12 fixtures, contrôle magenta en taille réelle avec l'utilisateur.
4. Essai réel de la clé chroma avant le merge (décision utilisateur en attente) : une génération par type (6 appels Cloudflare) passée dans `cutoutFromChroma`, contrôle magenta ; ajuster les seuils si besoin. **Repli décidé** : si la clé échoue trop souvent, remettre la clause « plain flat background contrasting with the creature, no scenery » à la position 6 de `STYLE_BASE`, désactiver l'appel à `cutoutFromChroma` (garder le module et ses tests) et s'appuyer sur le lot BiRefNet pour tout détourer.
5. Après le merge et le déploiement : `--dry-run`, puis `--preview`, contrôle magenta, puis le lot réel.
