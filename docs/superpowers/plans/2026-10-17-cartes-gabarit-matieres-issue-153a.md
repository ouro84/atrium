# Cartes : gabarit TCG et matières statiques (issue #153, PR a) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Réécrire le recto de `CardBase` selon la maquette v3 : gabarit standard (SR, SSR) et full art (UR, LR), typographie en `cqi`, PV en exergue, losanges de stade, matières pierre/acier/argent/laque en jetons, emblème LR, statuts DECK et ARCHIVED lisibles, attaques jamais coupées, et un card-lab qui montre toutes les combinaisons en jour et en nuit.

**Architecture:** `CardBase` garde sa signature et sa logique (stades, illustration, repli détourage, flash d'évolution, clic/clavier) ; seul le DOM du recto et `CardBase.module.css` sont refaits. Le recto devient un empilement de calques absolus dans une `.face` (matière, fenêtre d'illustration, calques holo vides réservés à la PR b, plaque, textes, emblème, verre), dimensionnés en `cqi` (l'`article` est le conteneur). Toutes les couleurs de matière deviennent des jetons fixes `--color-card-*` de `app/globals.css`, jamais surchargés en nuit. Cette PR **retire tout l'ancien holo** (balayages, étoiles, rendu enrichi) : la PR b le remplace. Entre les deux merges, inspecteur, plein écran et reveal n'ont pas de holo : c'est accepté.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, CSS Modules + Tailwind CSS v4 (`@theme static`), container queries (`cqi`, `@container`), sharp (textures), Vitest + Testing Library, Playwright (CI seulement).

**Spec:** issue #153 (`gh issue view 153 --comments` : corps + deux commentaires) · maquette validée v3 : `C:\Users\Arnaud\AppData\Local\Temp\claude\C--Users-Arnaud-Documents-Claude-Projects-Atrium\4af68a33-dde6-411a-a6e3-7483c4d8b07d\scratchpad\maquette\cartes.html` (CSS lignes 106-270 = la référence de cette PR : `.card`, `.face`, `.mat`, `.win`, `.title`, `.pv`, `.origin`, `.strip`, `.type`, `.stages`, `.attacks`, `.lore`, `.progress`, gabarits `.std`/`.full`, `.r-sr`, `.r-ssr`, `.r-ur .mat`, `.r-lr .mat`, `.emblem`, `.plaque`) · images de la maquette dans le même dossier (`art/*.webp` = créatures détourées, `art/*-src.webp` = illustrations brutes, `tex/brushed.png` = référence visuelle) · `CLAUDE.md` racine (« Couleurs : tout est jeton… », « Thème jour/nuit… », « `/dev/card-lab` ») · `components/card/CLAUDE.md` · `DESIGN.md` §2 et §5.

**Décisions prises avant le plan (grilling validé par l'utilisateur le 2026-10-17) :**
- **Le type donne la couleur** (liseré de la fenêtre en standard, pastille de type, losanges de stade allumés, décor), **la rareté donne la matière** : SR pierre polie (veinage propre à chaque carte), SSR acier brossé, UR full art + cadre fin argent, LR full art + laque noire + filet or + logo Atrium en or **dans le coin supérieur gauche**, à cheval sur cadre et illustration, **même rayon de coin** que les autres. Aucun grain, aucune poussière.
- **Recto fixe jour/nuit** : la carte est un objet physique. Matières, textes et **décor de type identiques en jour et en nuit** (pas de variante nuit du décor : tranché ici). Jetons `card-*` jamais surchargés en nuit.
- **Plus de badge de rareté ni de badge de stade** sur le recto : la matière dit la rareté, les losanges disent le stade. L'`aria-label` de la carte garde le format exact `${name} — ${TYPE_LABELS[type]}, ${rarity}, ${hp} PV` (e2e et tests en dépendent). Le badge de stade à `backdrop-filter` disparaît avec.
- **Petites cartes** (grille mobile 2 colonnes, ~170 px) : mode compact par container query sous **220 px** de largeur de carte : lore et titre d'origine masqués, **attaques toujours entières**. Plancher de texte : 10 px (`max(10px, …cqi)`).
- **Statuts** : DECK = un calque de verre statique (reflet diagonal, un seul calque) + légère désaturation, non cliquable. ARCHIVED = la barre de progression (pleine) est remplacée visuellement par un sceau gravé « Achevée » avec deux branches de laurier ; le `role="progressbar"` reste dans le DOM (visuellement masqué) pour l'accessibilité.
- **Aucune animation infinie décorative en grille** (seuls les indicateurs de chargement `.artPending` et `.skeleton` gardent leur pulse). Le survol garde le léger soulèvement (`translateY(-2px)`, transition, pas une animation) ; `prefers-reduced-motion` le coupe.
- **Hors périmètre** : holo dynamique, glare, textures etch/hatch/stars (PR b) ; dos de carte (PR c) ; `next/image`, polling, mesures (#154) ; vitrines/socles (#190, #191) ; mise en page de l'inspecteur et taille du plein écran (#195).
- L'emblème LR sera itéré après revue visuelle (le coordinateur prépare des variantes) : l'implémenter proprement dans un élément `.emblem` isolé, positionné par trois variables (`--emblem-x`, `--emblem-y`, `--emblem-size`) pour que l'itération ne touche qu'à du CSS.

## Global Constraints

- Branche `feat/cartes-153a` depuis `main` à jour ; jamais de commit sur `main`. **Ne pas pousser.**
- Copier ce plan dans le worktree (`docs/superpowers/plans/2026-10-17-cartes-gabarit-matieres-issue-153a.md`) et le commiter avec la Task 1. `npm ci` si `node_modules` est absent.
- Commits `type: description courte`, terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- TypeScript strict, jamais `any`, jamais de `try/catch` vide.
- **Couleurs : jetons uniquement.** Après cette PR, `components/card/CardBase.module.css` ne contient **aucun** `oklch(`, hex, `rgb(` ni `white`/`black` littéral (test textuel, Task 4) : uniquement `var(--color-…)` et `color-mix(in oklch, var(--color-…) N%, transparent|var(--color-…))`. Nouveaux jetons en `oklch(L C H)` ou `oklch(L C H / a)` sans zéro superflu, dans le bloc `@theme static` de `app/globals.css`, groupe des jetons fixes, préfixe `card-` (le test de contraste interdit déjà toute surcharge nuit de `card-*`).
- **Exports de `CardBase.tsx` intacts** : `TYPE_COLOR_VAR`, `TYPE_INK_VAR`, `TYPE_LABELS`, `STAGE_LABELS`, `TYPE_ICONS`, `CardBase`, `CardBaseSkeleton`, `CardBaseProps` (consommés par `RevealOverlay`, `CardInspector`, `ExpositionClient`, `useExpositionChecks`, `PendingCardArt`, `ReferentielsClient` — ce dernier est modifié en parallèle par #196). Ne pas les déplacer.
- **Classes conservées** dans `CardBase.module.css` (importées par `components/atelier/RevealOverlay.tsx:214-220`) : `skeleton`, `skeletonArt`, `skeletonContent`, `skeletonLine`. Garder aussi `data-status`, `data-stage`, `data-rarity`, `data-shine` sur l'`article` (`RevealOverlay.module.css` et e2e les lisent) et `getShineTier` inchangé.
- **Props de `CardBase` inchangées** (`card`, `questsCompleted`, `questsTotal`, `stage`, `onClick`, `className`, `richEffects`, `artPending`) : `richEffects` ne pilote plus que le clamp du lore (`--lore-lines` 2 vs 3) et le pulse au clic, comme aujourd'hui. La PR b la remplacera.
- **Ne pas toucher** : `components/profil/**` (#196 en parallèle), `CardInspector.tsx`/`CardFullscreen.tsx`/`HoloTilt.tsx` (PR b/c), `components/atelier/**` (sauf si un test casse à cause d'une classe supprimée : le signaler, ne pas refondre le reveal).
- Vérifications locales : `npx vitest run <fichier>`, `npm run test:run`, `npm run lint`, `npx tsc --noEmit`, et en fin de PR `NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=dummy npm run build`. **Pas de Playwright en local** (les specs e2e modifiées tournent en CI). Aucune écriture en base, aucun appel payant. Ne jamais copier `.env.local` dans le worktree.

## Review Focus

- **Carte sans illustration** (génération en échec, cartes anciennes, RG-10) : la fenêtre montre un aplat dégradé dérivé de la couleur du type, aucun `<img>`, et les textes restent lisibles, en standard comme en full art (plaque sombre présente même sans image) → test dans Task 3.
- **Illustration brute non détourée sur fond chroma vif** (vert ou magenta) en full art UR/LR : `object-fit: cover`, la plaque basse garde le texte lisible ; repli testé dans Task 3 (une seule image, classe brute), rendu contrôlé sur capture par le coordinateur.
- **Nom long** (« Chromarque Suprême du Garage ») et **PV à 3 chiffres** (`400`) dans le bandeau-titre d'une carte de 170 px : le nom s'ellipse (`text-overflow: ellipsis`, `title` = nom complet), le PV ne passe jamais à la ligne → test `title` dans Task 3, rendu sur capture.
- **Carte DECK** : jamais cliquable même avec `onClick`, verre visible, aucune interaction (RG-03) → tests existants C-11b gardés + test du calque verre dans Task 4.
- **Thème nuit** : le recto ne change pas d'un pixel → test textuel (aucune règle `data-theme`/`prefers-color-scheme` dans `CardBase.module.css`) dans Task 4 + jetons `card-*` protégés par le test de contraste existant.

---

### Task 1: Jetons de matière (fixes) et paires de contraste

**Files:**
- Modify: `app/globals.css` (bloc `@theme static`, groupe des jetons fixes, après `--color-card-muted`)
- Modify: `lib/__tests__/design-contrast.test.ts` (`FIXED_TEXT_PAIRS`)

**Interfaces:**
- Produces (valeurs exactes, reprises de la maquette) :

| Jeton | Valeur | Usage |
|---|---|---|
| `--color-card-stone-hi` | `oklch(0.93 0.02 78)` | SR, haut du dégradé |
| `--color-card-stone-lo` | `oklch(0.85 0.028 72)` | SR, bas du dégradé |
| `--color-card-steel-hi` | `oklch(0.86 0.008 250)` | SSR |
| `--color-card-steel-lo` | `oklch(0.72 0.01 250)` | SSR |
| `--color-card-steel-ink` | `oklch(0.17 0.01 250)` | texte SSR |
| `--color-card-steel-muted` | `oklch(0.3 0.015 250)` | texte secondaire SSR |
| `--color-card-silver-hi` | `oklch(0.9 0.01 250)` | cadre UR |
| `--color-card-silver-lo` | `oklch(0.58 0.015 250)` | cadre UR |
| `--color-card-lacquer-hi` | `oklch(0.3 0.01 60)` | cadre LR |
| `--color-card-lacquer-lo` | `oklch(0.13 0.008 60)` | cadre LR |
| `--color-card-gold-hi` | `oklch(0.95 0.08 95)` | emblème, reflet |
| `--color-card-gold` | `oklch(0.78 0.11 85)` | filet or LR |
| `--color-card-gold-lo` | `oklch(0.45 0.08 70)` | filet or, ombre |
| `--color-card-plaque` | `oklch(0.14 0.02 60 / 0.92)` | plaque basse du full art |
| `--color-card-full-ink` | `oklch(0.97 0.01 85)` | texte full art |
| `--color-card-full-muted` | `oklch(0.86 0.02 80)` | texte secondaire full art |
| `--color-card-glass` | `oklch(1 0 0 / 0.28)` | reflet de verre DECK |
| `--color-card-window` | `oklch(0.5 0.02 70)` | fond de fenêtre sans image |

Texte SR = `card-ink` / `card-muted` existants.

- [ ] **Step 1 : test** — ajouter à `FIXED_TEXT_PAIRS` : `['card-ink', 'card-stone-lo']`, `['card-muted', 'card-stone-lo']`, `['card-steel-ink', 'card-steel-lo']`, `['card-steel-muted', 'card-steel-lo']`, `['card-full-ink', 'card-plaque']`, `['card-full-muted', 'card-plaque']`.
- [ ] **Step 2 : lancer** `npx vitest run lib/__tests__/design-contrast.test.ts` → FAIL (jetons absents).
- [ ] **Step 3 : implémenter** — ajouter les jetons, avec un commentaire d'une ligne par groupe (« matière SR », « matière SSR »…) et la mention « fixes : jamais surchargés en nuit ». Si une paire passe sous 4,5:1, ajuster la **luminance du texte** (jamais celle de la matière) et noter l'écart dans le rapport.
- [ ] **Step 4 : lancer** le même test → PASS (les deux thèmes ; `card-*` absent des blocs nuit).
- [ ] **Step 5 : commit** `feat: jetons de matière des cartes (#153)`.

### Task 2: Texture acier brossé

**Files:**
- Modify: `scripts/gen-textures.mjs` (ajouter un bloc « Métal brossé » après le bois ; mettre à jour le commentaire d'en-tête)
- Create: `public/textures/brushed.png` (généré)

**Interfaces:**
- Produces: `public/textures/brushed.png`, 1024², gris 1 canal, raccordable, moyenne ≈ 0.55. Algorithme : bloc `// 4. Métal brossé` du script de l'issue #153, commentaire n°1 (`gh issue view 153 --json comments -q '.comments[0].body'`), adapté aux helpers déjà présents (`makeNoise`, `fbm`, `save`, `mulberry32`).

- [ ] **Step 1 :** ajouter le bloc, lancer `node scripts/gen-textures.mjs`.
- [ ] **Step 2 : vérifier** — `git status --short public/textures` ne montre **que** `brushed.png` (stone et wood identiques octet pour octet) ; relancer une seconde fois : `brushed.png` inchangé (`git diff --stat` vide après `git add`). `node -e "require('sharp')('public/textures/brushed.png').metadata().then(m=>console.log(m.width,m.height,m.channels))"` → `1024 1024 1`.
- [ ] **Step 3 : commit** `feat: texture acier brossé procédurale (#153)`.

### Task 3: Nouveau DOM du recto

**Files:**
- Modify: `components/card/CardBase.tsx`
- Modify: `components/card/CardBase.test.tsx` (supprimer les tests de l'ancien habillage : `holoShimmer`, `lrStars`, `lrGoldRing`, `--type-pattern`, `--lr-stars-pos`, `cardMatteSR`/`cardSatinSSR`, « Gold Scarcity », `richHolo*` ; garder tous les autres)
- Test: `components/card/a11y.test.tsx` (doit rester vert sans modification)

**Interfaces:**
- Consumes: `texturePlacementStyle(id)` de `lib/texture-placement.ts` (pose `--tex-x`, `--tex-y`, `--tex-scale`, `--tex-rotate`), `decorUrlFor`, `getShineTier`, `LOGO_PATH`/`LOGO_VIEW_BOX` de `components/ui/logo-path.ts`.
- Produces (contrat pour la PR b et la PR c, à respecter tel quel) :
  - `article.card` + classe de gabarit `layoutStd` (SR, SSR) ou `layoutFull` (UR, LR) + classe de matière `rarSR` | `rarSSR` | `rarUR` | `rarLR` + `statusHand` | `statusDeck` | `statusArchived`. L'`article` porte `container-type: inline-size`, les `data-*` existants, le style inline (`--card-type-color`, `--card-type-ink`, `--progress-scale`, `--lore-lines`, variables de `texturePlacementStyle(card.id)`).
  - Enfant unique `div.face` (calques en `position: absolute`), dans cet ordre : `div.mat` → `div.win` (illustration) → `div.shine` (vide, `aria-hidden`, **masqué en PR a**) → `div.plaque` (full art seulement) → `div.title` (`h2.name` + `span.pv`) → `p.origin` (si `origin_title`) → `div.foot` contenant, dans cet ordre, `div.strip` (`span.typeChip` + `span.stages`), `div.attacks` (`aria-label="Attaques"`), `p.lore`, `div.progressTrack` (`role="progressbar"`), `span.seal` (ARCHIVED) → `span.frameGlint` (UR, statique) → `span.emblem` (LR) → `span.glass` (DECK) → `div.glare` (vide, `aria-hidden`, **masqué en PR a**).
  - **Pas** de `transform` 3D sur `.face` dans cette PR (un calque GPU par carte en grille) : la PR b l'ajoutera sous `.holoLive .face` seulement.
  - **Classes en test** : Vitest 4 rend une classe CSS Module sous la forme `_<nom>_<hash>` et le proxy répond à **n'importe quelle** clé ; cibler donc `[class*="_pv_"]`, `[class*="_emblem_"]`, etc. (avec les soulignés, pour ne pas matcher un autre nom qui contient la sous-chaîne), et ne jamais conclure qu'une classe existe en CSS parce qu'un test JS passe.

- [ ] **Step 1 : tests** (ajouter dans `CardBase.test.tsx`) :

```ts
describe('CardBase — gabarit TCG (#153)', () => {
  it('SR et SSR → gabarit standard, UR et LR → full art', () => {
    for (const [rarity, layout] of [['SR', 'layoutStd'], ['SSR', 'layoutStd'], ['UR', 'layoutFull'], ['LR', 'layoutFull']] as const) {
      const { container, unmount } = render(<CardBase card={makeCard({ rarity })} questsCompleted={0} questsTotal={3} stage="base" />);
      expect(container.querySelector('article')!.className).toContain(layout);
      unmount();
    }
  });

  it('PV en exergue : « PV » puis la valeur, jamais « HP »', () => {
    render(<CardBase card={makeCard({ hp: 400 })} questsCompleted={0} questsTotal={3} stage="base" />);
    const pv = document.querySelector('[class*="pv"]')!;
    expect(pv.textContent).toBe('PV400');
    expect(document.body.textContent).not.toMatch(/\bHP\b/);
  });

  it('trois losanges de stade, autant d’allumés que le stade (base=1, nv1=2, nv2=3), décoratifs', () => {
    render(<CardBase card={makeCard({})} questsCompleted={5} questsTotal={10} stage="nv1" />);
    const stages = document.querySelector('[class*="stages"]')!;
    expect(stages).toHaveAttribute('aria-hidden', 'true');
    expect(stages.children).toHaveLength(3);
    expect(stages.querySelectorAll('[data-on="true"]')).toHaveLength(2);
  });

  it('plus de badge de rareté ni de badge de stade visibles', () => {
    render(<CardBase card={makeCard({ rarity: 'UR', name_base: 'Ronceval' })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(screen.queryByText('UR')).not.toBeInTheDocument();
    expect(screen.queryByText('Base')).not.toBeInTheDocument();
  });

  it('le nom porte un title (ellipse sur les petites cartes)', () => {
    render(<CardBase card={makeCard({ name_base: 'Chromarque Suprême du Garage' })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(screen.getByRole('heading', { name: 'Chromarque Suprême du Garage' })).toHaveAttribute('title', 'Chromarque Suprême du Garage');
  });

  it('veinage propre à la carte : variables de placement de texture sur l’article', () => {
    const { container } = render(<CardBase card={makeCard({ id: 'abc' })} questsCompleted={0} questsTotal={3} stage="base" />);
    const style = container.querySelector('article')!.getAttribute('style')!;
    expect(style).toContain(`--tex-x: ${texturePlacement('abc').x}%`);
  });

  it('emblème LR seulement, décoratif', () => {
    const { container, rerender } = render(<CardBase card={makeCard({ rarity: 'LR' })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(container.querySelector('[class*="emblem"]')).toHaveAttribute('aria-hidden', 'true');
    rerender(<CardBase card={makeCard({ rarity: 'UR' })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(container.querySelector('[class*="emblem"]')).toBeNull();
  });

  it('sans illustration, en full art : aucun <img>, plaque présente', () => {
    const { container } = render(<CardBase card={makeCard({ rarity: 'UR', image_url_base: null })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[class*="plaque"]')).not.toBeNull();
  });

  it('exports conservés pour les consommateurs (#196, reveal, inspecteur)', () => {
    expect(TYPE_LABELS.EARTH).toBe('Terre');
    expect(Object.keys(TYPE_ICONS)).toHaveLength(6);
    expect(TYPE_COLOR_VAR.FIRE).toBe('var(--color-type-fire)');
  });
});
```

(`makeCard` = helper existant du fichier (`name_base: 'Base'` par défaut, d'où `Ronceval` dans le test des badges). Compléter l'import d'en-tête (`CardBase.test.tsx:10` n'importe que `CardBase`, `CardBaseSkeleton`, `TYPE_COLOR_VAR`, `TYPE_INK_VAR`) avec `TYPE_LABELS`, `TYPE_ICONS`, et `texturePlacement` depuis `@/lib/texture-placement`. Sélecteurs : `[class*="_pv_"]`, `[class*="_stages_"]`, `[class*="_emblem_"]`, `[class*="_plaque_"]` (voir la note sur les classes en test dans **Interfaces**).)

**Test existant hors de ce fichier qui casse** : `components/card/CardInspector.test.tsx:752-761` attend `/_richHolo_/` sur le recto UR. Modifier ce **test** (pas `CardInspector.tsx`) : remplacer l'assertion par `expect(article.style.getPropertyValue('--lore-lines')).toBe('2')` (le rendu enrichi ne pilote plus que le clamp du lore).

- [ ] **Step 2 : lancer** `npx vitest run components/card/CardBase.test.tsx` → FAIL.
- [ ] **Step 3 : implémenter le DOM** décrit dans **Interfaces**. L'illustration (`ArtLayer`, flash d'évolution, `artPending` + `span.sr-only role="status"`, repli `failedCutoutUrl`) est déplacée telle quelle dans `div.win`. `span.typeChip` = `TypeIcon` + `TYPE_LABELS[type]`. Losanges : trois `i` avec `data-on`. `span.seal` (ARCHIVED) : texte « Achevée » + deux branches de laurier en SVG inline `aria-hidden` (tracés simples, `fill="currentColor"`). Le `progressTrack` reste rendu pour tous les statuts (classe `srOnlyTrack` ajoutée en ARCHIVED). `span.emblem` : `<svg viewBox={LOGO_VIEW_BOX}>` avec `<path d={LOGO_PATH}>` rempli par un `linearGradient` dont les `stop` ont des classes CSS (`stop-color: var(--color-card-gold-hi)` etc., un attribut `stop-color` ne lit pas `var()`), id de gradient unique par `useId()`. Supprimer `buildTypePatternUri`, `TYPE_SILHOUETTE_PATHS`, `starsOffset`, `lrStars`, le badge de stade et le badge de rareté.
- [ ] **Step 4 : lancer** `npx vitest run components/card/CardBase.test.tsx components/card/a11y.test.tsx components/card/PendingCardArt.test.tsx` → PASS.
- [ ] **Step 5 : commit** `feat: nouveau gabarit TCG du recto (#153)`.

### Task 4: CSS du recto — gabarits, matières, statuts

**Files:**
- Modify: `components/card/CardBase.module.css` (réécriture ; garder les blocs `skeleton*`, `artPending`, flash d'évolution, `pulse`)
- Create: `components/card/CardBase.module.css.test.ts` (tests textuels, modèle : `components/atelier/RevealOverlay.module.css.test.ts`)

**Interfaces:**
- Consumes: jetons de Task 1, `public/textures/stone.png`, `public/textures/brushed.png`, classes de Task 3.
- Produces: rendu statique complet ; `.shine` et `.glare` en `display: none` (la PR b les active).

- [ ] **Step 1 : tests textuels** :

```ts
const raw = readFileSync(path.resolve(__dirname, './CardBase.module.css'), 'utf-8');
// Commentaires retirés : « #109 », « #188 » ou « ne lit jamais data-theme » ne doivent pas faire échouer les regex.
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
// Règles d'un sélecteur donné (toutes ses occurrences).
const rulesOf = (cls: string) => [...css.matchAll(new RegExp(`\\.${cls}[^{,]*\\{([^}]*)\\}`, 'g'))].map(m => m[1]);
// Les indicateurs de chargement (.artPending, .skeleton) sont les seuls autorisés à pulser en boucle.
const withoutLoaders = css.replace(/\.(artPending|skeleton)\s*\{[^}]*\}/g, '');

it('aucune couleur littérale : jetons uniquement (#153)', () => {
  expect(css).not.toMatch(/oklch\(|#[0-9a-f]{3,8}\b|rgba?\(|\bwhite\b|\bblack\b/i);
});
it('aucune animation infinie décorative (seuls les indicateurs de chargement pulsent)', () => {
  expect(withoutLoaders).not.toMatch(/infinite/);
});
it('recto fixe : aucune règle de thème', () => {
  expect(css).not.toMatch(/data-theme|prefers-color-scheme/);
});
it('mode compact sous 220 px : lore et origine masqués', () => {
  const block = css.match(/@container\s*\(max-width:\s*219\.98px\)\s*\{([\s\S]*?)\n\}/);
  expect(block?.[1]).toMatch(/\.lore/);
  expect(block?.[1]).toMatch(/\.origin/);
  expect(block?.[1]).not.toMatch(/\.attacks[^{]*\{[^}]*display:\s*none/);
});
it('plus de backdrop-filter sur le recto (badge de stade supprimé)', () => {
  expect(css).not.toMatch(/backdrop-filter/);
});
it('plancher de lisibilité : les petits textes utilisent max(10px, …cqi)', () => {
  for (const cls of ['origin', 'lore', 'typeChip', 'attackName']) {
    expect(rulesOf(cls).some(body => /font-size:\s*max\(10px,/.test(body))).toBe(true);
  }
});
it('DECK : calque de verre présent', () => {
  expect(css).toMatch(/\.statusDeck\s+\.glass|\.glass\s*\{/);
});
```

- [ ] **Step 2 : lancer** `npx vitest run components/card/CardBase.module.css.test.ts` → FAIL.
- [ ] **Step 3 : implémenter** en transposant la maquette (`cartes.html` lignes 106-265) :
  - `.card` : `position: relative; width: 100%; max-width: 320px; aspect-ratio: 5 / 7; container-type: inline-size; perspective: 760px; border-radius: 4.6cqi` est sur `.face` (`cqi` n'est pas résolu par le conteneur lui-même). Ombre portée de `.face` : `color-mix(in oklch, var(--color-scrim) 35%, transparent)`.
  - Tailles de la maquette, avec plancher : nom `max(13px, 6.6cqi)`, PV `max(13px, 6.2cqi)` (`small` à `max(9px, 3.4cqi)`), origine `max(10px, 3.5cqi)`, pastille `max(10px, 3.3cqi)`, attaque `max(10px, 3.9cqi)` / dégâts `max(12px, 5.4cqi)`, lore `max(10px, 3.5cqi)` clampé à `var(--lore-lines)` lignes.
  - Positions de la maquette (`.std .title { top: 5.4cqi }`, fenêtre `top: 14cqi; height: 66cqi`, etc.). En mode compact (`@container (max-width: 219.98px)`) : `.lore`, `.origin` en `display: none` ; **pastille, attaques et progression passent en flux** dans un bloc ancré en bas (`display: flex; flex-direction: column; justify-content: flex-end`, plus de `top` absolus : les planchers en px rendent les positions en `cqi` trop justes à 173 px), et la fenêtre se raccourcit pour leur laisser la place ; jamais d'`overflow: hidden` qui coupe les attaques. Pour que le passage en flux soit possible, envelopper `.strip`, `.attacks`, `.lore`, `.progressTrack` et `.seal` dans un `div.foot` dans le DOM de la Task 3 (positionné en absolu en mode normal, en flux en compact). L'aperçu de l'inspecteur (200 px, `CardInspector.tsx:436`) tombe aussi en mode compact : accepté jusqu'à #195, à documenter.
  - Matières : SR = dégradé `card-stone-hi → card-stone-lo` + `stone.png` en `multiply` sur un pseudo-élément positionné par `--tex-x/--tex-y/--tex-scale` et tourné de `--tex-rotate` ; SSR = dégradé acier + `brushed.png` ; UR = dégradé argent + `brushed.png` ; LR = dégradé laque + filet or (`box-shadow` en `card-gold`/`card-gold-lo`). Liseré de fenêtre en standard : `outline: max(2px, .9cqi) solid var(--card-type-color)`.
  - Full art : fenêtre `inset: 2.4cqi` (2.6cqi en LR), créature détourée `width: 96%; height: 70%; bottom: 31%`, plaque basse `card-plaque` dégradée vers le transparent, textes `card-full-ink`/`card-full-muted`, ombre de texte en `color-mix` de `scrim`.
  - Sans illustration : fond de `.win` = `linear-gradient(160deg, color-mix(in oklch, var(--card-type-color) 55%, var(--color-card-window)), var(--color-card-window))`.
  - `.frameGlint` (UR) : liseré statique fin en dégradé `card-silver-hi`/`card-gold-hi` sur le cadre (masque `content-box exclude`), sans animation.
  - `.emblem` (LR) : `left: var(--emblem-x, -1cqi); top: var(--emblem-y, -1.5cqi); width: var(--emblem-size, 30cqi)`, ombre portée ; titre et origine décalés à `left: 24cqi` en LR.
  - DECK : `.glass` = `linear-gradient(115deg, transparent 30%, var(--color-card-glass) 45%, transparent 60%)` + `.statusDeck .face { filter: saturate(0.85) }` ; `cursor: default`.
  - ARCHIVED : `.seal` centré à la place de la barre, couleur `card-muted` (standard) / `card-full-muted` (full art), texte en Cinzel majuscules espacées ; `.srOnlyTrack` = motif sr-only.
  - HAND/ARCHIVED au survol/focus : `translateY(-2px)` + ombre, `outline: 2px solid var(--card-type-color)` au focus, coupés sous `prefers-reduced-motion`.
  - Supprimer tout l'ancien holo (`holoShimmer`, `rich*`, `lrStars`, `@keyframes` de balayage, `--holo-mask`, références à `/textures/holo/`). Garder les `@property --pointer-x/--pointer-y` (encore lus par `RevealOverlay.module.css` jusqu'à la PR b). **Ne pas toucher** à la règle `.cardFace article:not(...) { border-color }` de `RevealOverlay.module.css` : `e2e/reveal-overlay.spec.ts:167-210` et `RevealOverlay.module.css.test.ts:108-119` en dépendent encore (la PR b les réécrit).
- [ ] **Step 4 : lancer** `npx vitest run components/card/` puis `npm run test:run` → PASS. Si un test de `components/atelier/` casse à cause d'une classe supprimée, garder la classe en coquille vide plutôt que de toucher au reveal, et le noter.
- [ ] **Step 5 : commit** `feat: matières statiques et statuts des cartes (#153)`.

### Task 5: Card-lab — toutes les combinaisons, jour et nuit

**Files:**
- Modify: `components/dev/CardLabClient.tsx` (réécriture), `app/dev/card-lab/page.tsx` (commentaire)
- Create: `public/dev/card-lab/` : copier depuis le dossier de la maquette (`…\scratchpad\maquette\art\`) les créatures `bitronce.webp` (LIGHTNING), `levainou.webp` (FIRE), `lamette.webp` (METAL), `germelin.webp` (PLANT), `gouttelin.webp` (WATER), `caillouc.webp` (EARTH) et les illustrations brutes `feuillot-src.webp`, `caillouc-src.webp` (renommées `plant-raw.webp`, `earth-raw.webp`)
- Create: `components/dev/CardLabClient.test.tsx`

**Interfaces:**
- Consumes: `CardBase`, `decorUrlFor`, `Select`/`CheckboxField` de `components/ui/Field.tsx`.
- Produces: `/dev/card-lab` (garde `NODE_ENV === 'production' → notFound()` inchangée) avec ces contrôles : **Éclairage** Auto/Jour/Nuit (pose ou retire `data-theme` sur `document.documentElement`, restaure la valeur initiale au démontage, n'écrit **aucun** cookie), **Stade** Base/Nv. 1/Nv. 2, **Statut** HAND/DECK/ARCHIVED, **Illustration** Détourée/Brute/Aucune, case **Rendu enrichi** (`richEffects`). Matrice : une ligne par type (6), une colonne par rareté (4) = 24 cartes, avec une seconde rangée « petites cartes » à 170 px de large pour le mode compact. Fixtures avec noms et attaques réalistes (pas de Lorem) : une carte = `id` stable `lab-{type}-{rarity}`, `image_url_*` = brute (si disponible pour le type, sinon le décor du type), `cutout_url_*` = créature du type.

- [ ] **Step 1 : tests** — `CardLabClient.test.tsx` : rend 24 `article` + 6 petites ; choisir « Nuit » pose `data-theme="dark"` sur `<html>`, le démontage le retire ; « Aucune » → aucun `<img>` dans la matrice ; « ARCHIVED » → chaque carte a `data-status="archived"`.
- [ ] **Step 2 : lancer** `npx vitest run components/dev/CardLabClient.test.tsx` → FAIL.
- [ ] **Step 3 : implémenter.**
- [ ] **Step 4 : lancer** → PASS.
- [ ] **Step 5 : commit** `feat: card-lab en matrice type × rareté, jour et nuit (#153)`.

### Task 6: e2e et documentation

**Files:**
- Modify: `e2e/card-rarity-visuals.spec.ts` (réécriture des **trois** tests ; le troisième, `:81-94` Panthéon, s'appuie sur `cardArchived`/`cardHolo`/`cardHoloSupreme` : le réécrire avec `statusArchived`, sceau présent sur chaque carte archivée, emblème sur la LR seulement)
- Modify: `lib/image-gen.ts:123-127` (commentaire qui cite le ratio 10/7 « de `.artZone` », classe supprimée : le reformuler sans changer le ratio de génération) et la mention équivalente de `lib/CLAUDE.md` si elle existe
- Modify: `e2e/responsive.spec.ts` (ajout d'un test mobile)
- Modify: `DESIGN.md` §5 « Cards / Containers — CardBase », §6 Do's/Don'ts ; `components/card/CLAUDE.md` (remplacer l'entrée « Refonte visuelle types/rareté — la bordure appartient TOUJOURS au type… » et l'entrée « Recto de carte = objet physique » par l'état réel) ; `CLAUDE.md` racine (paragraphe « Couleurs » : matière migrée en jetons `card-*`, liste des nouveaux jetons ; paragraphe `/dev/card-lab` : nouvelle matrice et contrôles ; paragraphe « Détourage et décors » : décor identique jour/nuit tranché par #153)

- [ ] **Step 1 : e2e rareté** — test 1 : pour 4 cartes HAND seedées (SR, SSR, UR, LR) sur `/exposition`, `data-rarity`/`data-shine` comme aujourd'hui, classes `layoutStd` (SR, SSR) / `layoutFull` (UR, LR), emblème présent sur LR seulement (`locator('[class*="emblem"]')`). Test 2 (remplace le test des `clip-path`) : `Aucune animation infinie en grille` — 

```ts
const infinite = await page.evaluate(() =>
  document.getAnimations().filter(a => {
    const t = (a.effect as KeyframeEffect | null)?.target;
    // seedCard ne pose pas d'illustration : PendingCardArt pose .artPending, dont le pulse de chargement est autorisé.
    const name = (a as CSSAnimation).animationName ?? '';
    return t instanceof Element && t.closest('main article') && a.effect?.getTiming().iterations === Infinity && !/skeletonPulse/.test(name);
  }).length,
);
expect(infinite).toBe(0);
```

(Le nom d'animation est haché par CSS Modules, d'où la regex ; vérifier dans le CSS généré que le pulse de `.artPending` s'appelle bien `skeletonPulse`, sinon ajuster la regex au vrai nom.)

- [ ] **Step 2 : e2e responsive** — dans le `describe` mobile (390 px), seeder une carte HAND avec deux attaques, puis vérifier que la boîte de la seconde attaque (`getByText(<nom attaque 2>)`) est entièrement contenue dans la boîte de l'`article` (comparaison des `boundingBox()`), et visible.
- [ ] **Step 3 : docs** — `DESIGN.md` annonce explicitement les règles défaites (Type Ownership absolue → le type garde liseré/pastille/losanges/décor, la rareté la matière ; Gold Scarcity → or réservé au LR ; corps teinté à 15 % → matière ; art zone fixe à 50 % → full art UR/LR ; badges rareté/stade → matière et losanges ; voile DECK « milky frost » → verre), la table des matières par rareté, la règle `cqi` + plancher 10 px + compact < 220 px, le recto fixe et le décor identique jour/nuit. Les règles holo (textures en luminance, ressort, démonstration) sont laissées en « à venir (PR b) ».
- [ ] **Step 4 : vérifications** — `npm run test:run`, `npm run lint`, `npx tsc --noEmit`, build avec variables factices (voir Global Constraints) → verts.
- [ ] **Step 5 : commit** `test: e2e cartes adaptées au nouveau gabarit (#153)` puis `docs: gabarit et matières des cartes (#153)`.

## Rapport final attendu

Commits (hash + message), résultats tests/lint/tsc/build, écarts au plan et pourquoi (en particulier toute valeur de jeton ajustée pour le contraste et toute position `cqi` modifiée pour le mode compact), et la liste des points à vérifier sur capture : chaque rareté en jour et en nuit, mode compact à 170 px (attaques entières), carte sans illustration, illustration brute en full art, nom long, DECK et ARCHIVED.
