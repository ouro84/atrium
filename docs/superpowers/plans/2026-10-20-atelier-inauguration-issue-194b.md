# Reveal de l'Atelier, « l'Atelier du graveur » (#194, PR b) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Porter le prototype « Atelier du graveur » (9/10) dans `RevealScene`, en TypeScript strict, sans changer ses props.

**Architecture:** React rend le DOM statique de la scène (mur, colonne, plaque à deux faces, cartel) ; un moteur impératif (`EngravingEngine`) reçoit des refs, anime en Web Animations API et dessine la plaque (canvas WebGL écrit à la main, repli canvas 2D). La logique pure (géométrie, durées, textes) vit dans `lib/engraving/`.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, CSS Modules, Tailwind v4 (`@theme static`), Vitest + jsdom, Playwright.

**Spec:** `docs/superpowers/specs/2026-10-20-atelier-inauguration-issue-194b-design.md`

**Source à porter (fait foi pour le rendu)** : `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/194-reveal-graveur/` — `artist/reveal.js` (1 631 lignes, IIFE `window.ArtistReveal`), `artist/reveal.css`, `artist/assets/`, `NOTES.md` (pourquoi de chaque réglage), `harness.js` (contrat d'appel), `index.html` (banc jouable en file://). Porter **fidèlement** : mêmes valeurs numériques, même shader GLSL, mêmes durées ; ne rien « améliorer » au passage.

## Global Constraints

- Props de `RevealScene` inchangées : `card: Card | null`, `phase: RevealPhase`, `reducedMotion?: boolean`, `onUnveilEnd: () => void`, `onSkipToEnd: () => void`.
- TypeScript strict, aucun `any`, aucun `@ts-ignore` ; jamais de `try/catch` vide (logger `console.warn('[engraving] …')`).
- Couleurs : jetons uniquement ; aucun hex, `oklch(`, `rgb(`, `white`/`black` dans les CSS Modules de la scène. Les jetons `--color-reveal-*` sont fixes (non surchargés en nuit).
- Animations hors plaque : `transform` et `opacity` seulement ; aucune animation `infinite` ; `prefers-reduced-motion` coupe le mouvement (fondus seuls).
- Textes affichés exacts : « L’Atelier compose ta carte… », « L’illustration est peinte… », « Carte dévoilée : {name_base} » (sr-only après dévoilement), cartel « {RARITY_LABELS[r]} · {TYPE_LABELS[type]} » avec `RARITY_LABELS = { SR: 'SR — Facile', SSR: 'SSR — Technique', UR: 'UR — Expert', LR: 'LR — Maîtrise rare' }`, date « Entrée au musée le {d} » où `d = date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })`.
- `SILLON_W = 0.7` (largeur des sillons, hors hachures du champlevé `o.clip`).
- Contexte WebGL libéré à `final()` et à `destroy()` (`WEBGL_lose_context`) ; boucle rAF seulement pendant l'attente et le dévoilement.
- Images dans `public/reveal/` ; aucun ajout à `PRECACHED_PUBLIC_FILES`.
- Commits : `feat:`/`test:`/`docs:` + fin du message `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` ; aucun commit sur `main` (branche `feat/atelier-inauguration-194b`).

## Review Focus

1. **Carte déjà prête au premier rendu** (`card` non nul et `phase = 'unveiling'` dès le montage) : le moteur doit faire `cardKnown` puis `unveil`, et `onUnveilEnd` part une seule fois. → test dans Task 5.
2. **Démontage en plein travail** (« Passer » pendant l'attente, fermeture pendant le dévoilement) : `destroy()` annule timers, rAF et animations, libère le contexte WebGL, et aucun callback (`onUnveilEnd`) ne part après. → test dans Task 4 et Task 5.
3. **StrictMode** (montage, démontage, remontage de l'effet en dev) : un seul moteur vivant, aucun contexte WebGL orphelin. → test dans Task 5 (rendu dans `<StrictMode>`).
4. **Saut pendant le dévoilement** : clic → `onSkipToEnd` → `phase = 'revealed'` → `skipToEnd()` puis `final()` une seule fois ; `onUnveilEnd` ne doit pas partir ensuite. → test dans Task 5.
5. **Pas de WebGL ni de canvas 2D** (jsdom, navigateur sans GPU) : la scène déroule ses phases sans erreur, statut et cartel justes. → tests Task 4 et Task 5 (jsdom n'a ni l'un ni l'autre).

---

## File Structure

- Create `lib/engraving/geometry.ts` — repère du dos 100 × 140 (`ARCH`, `EP`, `LOGO_VB`), polylignes (`poly`, `pointAt`, `subPts`, `flatten`, `resample`, `samplePath`, `logoMap`). Pur.
- Create `lib/engraving/timeline.ts` — `PLAN` (durées du dévoilement), `MAT` (matières par rareté), `RARITY_LABELS`, `STATUS_COPY`, `cartelText`, `dateText`. Pur.
- Create `components/atelier/engraving/heightmap.ts` — carte de hauteur canvas 2D : `makeMap`, `groove`, `burr`, `scribe`, `planish`, `drawPiece`, `cutPieces`, `textPieces`, `hatch`.
- Create `components/atelier/engraving/shader.ts` — `VS`, `FS` (copie exacte du GLSL), `initGL`, `upload`, `GLState`.
- Create `components/atelier/engraving/cpu-render.ts` — `cpuRender` (repli).
- Create `components/atelier/engraving/engine.ts` — `EngravingEngine` (état, file de travail, tweens, boucle, plans `epurePlan`/`gravurePlan`, `measureBack`, séquence).
- Modify `components/card/CardBack.tsx` — attributs `data-part` (et `data-rarity` sur la plaque).
- Modify `app/globals.css` — jetons `--color-reveal-*`.
- Create `public/reveal/{atelier,plaster-hi,plaster-lo,feston}.webp`, `scripts/gen-reveal-wall.mjs`.
- Rewrite `components/atelier/RevealScene.tsx`, `RevealScene.module.css` ; modify `RevealOverlay.module.css`.
- Modify tests : `RevealScene.test.tsx`, `RevealScene.module.css.test.ts`, `RevealOverlay.test.tsx`, `components/dev/RevealLabClient.test.tsx`, `lib/__tests__/design-contrast.test.ts`, `components/card/CardBack.test.tsx`.
- Docs : `CLAUDE.md` (entrée « Reveal de l'Atelier »), `DESIGN.md` (section reveal), `components/card/CLAUDE.md` (holo du reveal, `data-part` de `CardBack`).

---

### Task 1: Logique pure du graveur (`lib/engraving/`)

**Files:**
- Create: `lib/engraving/geometry.ts`, `lib/engraving/timeline.ts`
- Test: `lib/engraving/geometry.test.ts`, `lib/engraving/timeline.test.ts`

**Interfaces:**
- Produces:
  - `type Pt = [number, number]`; `interface Polyline { pts: Pt[]; cum: number[]; len: number }`
  - `poly(pts: Pt[]): Polyline`, `pointAt(pl: Polyline, s: number): { x: number; y: number; a: number }`, `subPts(pl: Polyline, s0: number, s1: number): Pt[]`
  - `flatten(d: string): Pt[][]` (aplatisseur de tracé SVG maison du prototype, M/L/H/V/C/Q/A/Z absolus et relatifs tels que le prototype les gère), `samplePath(d: string, map: LogoMap | null, step: number): Polyline[]`, `logoMap(r: Rect): LogoMap`
  - `ARCH: Record<'guide'|'bead'|'fillet'|'jambOut'|'jambIn'|'key'|'gem', string>`, `EP`, `LOGO_VB` (valeurs du prototype)
  - `type EngravingRarity = 'SR'|'SSR'|'UR'|'LR'`; `interface UnveilPlan { ff: [number, number]; rake: [number, number] | null; flip: [number, number]; lift: number; seal: [number, number] | null; sweep: [number, number] | null; date: [number, number]; end: number }`; `PLAN: Record<EngravingRarity, UnveilPlan>`
  - `interface Material { kd; ks; shin; micro; aniso; metal; chip; depth: number; alb; spec; fresh; inkA; inkB; chipC: string /* nom de jeton --color-… */ }`; `MAT: Record<EngravingRarity, Material>` — noms de jetons `--color-gv-*` du prototype renommés `--color-reveal-*`
  - `RARITY_LABELS`, `STATUS_COPY: { composing: string; painting: string }`, `cartelText(rarity, typeLabel): string`, `dateText(date: Date): string`

- [ ] **Step 1: Write the failing tests**

```ts
// timeline.test.ts
expect(PLAN.SR).toEqual({ ff: [0, 320], rake: null, flip: [740, 620], lift: 0, seal: null, sweep: null, date: [1200, 420], end: 1640 });
expect(PLAN.SSR.end).toBe(1620);
for (const r of ['SR','SSR','UR','LR'] as const) expect(PLAN[r].end).toBeGreaterThanOrEqual(PLAN[r].flip[0] + PLAN[r].flip[1]);
expect(cartelText('LR', 'Feu')).toBe('LR — Maîtrise rare · Feu');
expect(dateText(new Date(2026, 9, 19))).toBe('Entrée au musée le 19 octobre 2026');
expect(STATUS_COPY).toEqual({ composing: 'L’Atelier compose ta carte…', painting: 'L’illustration est peinte…' });
expect(MAT.LR.fresh).toBe('--color-card-gold');
// geometry.test.ts
const pl = poly([[0, 0], [3, 4], [3, 10]]);
expect(pl.len).toBe(11);
expect(pointAt(pl, 5)).toMatchObject({ x: 3, y: 4 });
expect(subPts(pl, 1, 6)[0]).toEqual([0.6, 0.8]);
const sub = flatten('M0 0H10V10Z');
expect(sub).toHaveLength(1);
expect(sub[0][0]).toEqual([0, 0]);
expect(sub[0]).toContainEqual([10, 10]);
const arch = samplePath(ARCH.bead, null, 0.4);
expect(arch.length).toBeGreaterThan(0);
for (const p of arch) expect(p.len).toBeGreaterThan(0);
```

- [ ] **Step 2: Run** `npx vitest run lib/engraving` — FAIL (modules absents).
- [ ] **Step 3: Port** les sections « Géométrie du dos », « Polylignes », `MAT`, `PLAN`, `RARITY_LABELS`, `dateText` du prototype (`reveal.js` l. 13-60, 106-220, 1509-1511) en TS typé, sans DOM.
- [ ] **Step 4: Run** `npx vitest run lib/engraving` — PASS ; `npx tsc --noEmit` — 0 erreur.
- [ ] **Step 5: Commit** `feat: logique pure du graveur, géométrie et durées (#194)`

### Task 2: Points de mesure du dos (`CardBack`)

**Files:**
- Modify: `components/card/CardBack.tsx`
- Test: `components/card/CardBack.test.tsx`

**Interfaces:**
- Produces: dans le DOM de `CardBack`, `[data-part="plate"][data-rarity="SR|SSR|UR|LR"]`, `[data-part="arch"]` (le `<svg>` de `BackArch`), `[data-part="logo"]` (le `<svg>` du logo), `[data-part="wordmark"]`, `[data-part="cartouche"]`, `[data-part="label"]`, `[data-part="lore"]`, `[data-part="keyGlow"]`. Le moteur (Task 4) les lit, et le CSS de la scène (Task 5) les masque sous la plaque gravée.

- [ ] **Step 1: Test** `it('expose ses points de mesure par data-part (moteur du reveal, #194)')` : pour chaque rareté, `container.querySelector('[data-part="plate"]')?.getAttribute('data-rarity')` vaut la rareté, et `logo`, `wordmark`, `cartouche`, `label`, `lore`, `arch` existent (`keyGlow` en LR seulement).
- [ ] **Step 2: Run** `npx vitest run components/card/CardBack.test.tsx` — FAIL.
- [ ] **Step 3: Implement** — ajouter les attributs (aucune autre modification).
- [ ] **Step 4: Run** — PASS (tous les tests existants de `CardBack` aussi).
- [ ] **Step 5: Commit** `feat: dos de carte, points de mesure data-part (#194)`

### Task 3: Jetons, images et générateur du cabinet

**Files:**
- Modify: `app/globals.css` (bloc `@theme static`, groupe « Reveal de l'Atelier »)
- Create: `public/reveal/atelier.webp`, `public/reveal/plaster-hi.webp`, `public/reveal/plaster-lo.webp`, `public/reveal/feston.webp`, `scripts/gen-reveal-wall.mjs`
- Test: `lib/__tests__/design-contrast.test.ts`

**Interfaces:**
- Produces: jetons `--color-reveal-guide`, `-status`, `-date`, `-crop`, `-wall`, `-plaster-hi`, `-plaster-lo`, `-vignette`, `-room-core`, `-room-veil`, `-room-edge`, `-feston`, `-shadow`, `-shade`, `-sweep`, `-ground`, `-copper`, `-scribe`, `-lamp`, `-ink-stone` (mêmes formules que `--color-gv-*` de `artist/reveal.css` l. 4-25) ; les images aux chemins ci-dessus.

- [ ] **Step 1: Test** dans `design-contrast.test.ts` : paires ≥ 4,5:1 `reveal-status` sur `reveal-wall`, `reveal-date` sur `reveal-wall`, et le cartel : `card-gold-hi`, `card-stone-hi`, `card-steel-hi`, `card-silver-hi` sur `reveal-wall` (composer les jetons translucides avec `compositeOver`, comme pour le dos). Vérifier aussi qu'aucun `--color-reveal-*` n'apparaît dans les deux blocs nuit (fixes).
- [ ] **Step 2: Run** `npx vitest run lib/__tests__/design-contrast.test.ts` — FAIL.
- [ ] **Step 3: Implement** les jetons ; copier `atelier.webp`, `feston.webp`, `plaster-*.webp` depuis `artist/assets/` ; porter `artist/assets/gen-wall.cjs` en `scripts/gen-reveal-wall.mjs` (ESM, sortie `public/reveal/`, graine fixe : relancer redonne les mêmes octets) et vérifier qu'il régénère des fichiers identiques (`cmp`) ; si les octets diffèrent (version de `sharp`), garder les fichiers du prototype, régénérer avec le script et comparer visuellement (même rendu), puis committer la sortie du script. Si une paire de contraste échoue, ajuster la teinte du jeton et le noter dans le commit.
- [ ] **Step 4: Run** le test de contraste — PASS ; `node scripts/gen-reveal-wall.mjs` puis `git status --short public/reveal` — aucun changement.
- [ ] **Step 5: Commit** `feat: jetons et images du cabinet du graveur (#194)`

### Task 4: Moteur de la plaque (`components/atelier/engraving/`)

**Files:**
- Create: `components/atelier/engraving/heightmap.ts`, `shader.ts`, `cpu-render.ts`, `engine.ts`
- Test: `components/atelier/engraving/engine.test.ts`

**Interfaces:**
- Consumes: Task 1 (géométrie, `PLAN`, `MAT`), Task 2 (`data-part`), Task 3 (jetons, lus par `getComputedStyle` comme `readColor` du prototype).
- Produces:
```ts
export interface EngravingRefs {
  root: HTMLElement; feston: HTMLElement; festonIn: HTMLElement; shadow: HTMLElement;
  slot: HTMLElement; crop: HTMLElement; flip: HTMLElement; back: HTMLElement; backDom: HTMLElement;
  front: HTMLElement; iGuide: HTMLElement; iRule: HTMLElement; seal: HTMLElement; iText: HTMLElement;
  date: HTMLElement; sweep: HTMLElement | null; shade: HTMLElement;
}
export interface EngravingInfo { rarity: EngravingRarity; typeLabel: string; name: string }
export class EngravingEngine {
  constructor(refs: EngravingRefs, opts: { reduced: boolean });
  waiting(step: 'composing' | 'painting'): void;
  cardKnown(info: EngravingInfo): void;            // CardBack déjà rendu dans refs.backDom
  unveil(info: EngravingInfo): Promise<void>;      // résout à PLAN[r].end (ou fondu réduit de 360 ms)
  skipToEnd(): void;
  final(): void;                                   // une seule fois ; libère le contexte WebGL
  destroy(): void;                                 // idempotent ; annule timers, rAF, animations ; libère le GL
}
```
  Le moteur pose sur `refs.root` : `data-step="composing|painting|unveiling|final"`, `data-rar`, `data-static` (repli), `data-reduced`, `data-turning`. Il crée lui-même le `<canvas>` dans `refs.back` et le retire au repli.

- [ ] **Step 1: Tests (jsdom : ni WebGL, ni canvas 2D, ni `Element.animate`)**
  - `it('déroule attente, carte connue, dévoilement et final sans WebGL ni canvas')` : monter un DOM minimal avec les refs et un `CardBack` rendu ; `waiting('composing')`, `cardKnown(info)`, `waiting('painting')` ; `await unveil(info)` résout ; `final()` ; `root.dataset.step === 'final'`, `root.dataset.static === 'true'`.
  - `it('unveil résout après PLAN[r].end avec Element.animate simulé')` : stub `Element.prototype.animate` renvoyant une animation dont `finished` résout à `delay + duration` sous horloge simulée ; SR résout à 1 640 ms, pas avant.
  - `it('destroy pendant le dévoilement : plus aucun timer, la promesse ne résout pas après')`.
  - `it('final libère le contexte WebGL')` : `HTMLCanvasElement.prototype.getContext` simulé renvoyant un faux contexte WebGL dont `getExtension('WEBGL_lose_context').loseContext` est un `vi.fn()` ; appelé une fois au `final`, une fois au plus au `destroy`.
- [ ] **Step 2: Run** `npx vitest run components/atelier/engraving` — FAIL.
- [ ] **Step 3: Port** : `heightmap.ts` (l. 221-470 du prototype, `SILLON_W` compris), `shader.ts` (l. 473-800, GLSL copié **à l'identique**), `cpu-render.ts` (l. 909-1020), `engine.ts` (le reste : file de travail, tweens, boucle, plans, `measureBack` via `[data-part]` au lieu de `.bk-*`, séquence `mount/waiting/cardKnown/unveil/skipToEnd/final`). Écarts imposés : pas de construction de DOM (refs), pas d'`isolateIds`, pas de `setStatus` (React rend le statut), `S.logoD` = `LOGO_PATH` de `components/ui/logo-path.ts`, `ctx.copy` supprimé. Gardes : `typeof el.animate === 'function'` (sinon fin immédiate), `getContext('2d')` nul → pas de plaque dessinée (repli DOM seul), `initGL` nul → `cpuRender` ; `measureBack` attend `document.fonts.ready` s'il existe (sinon mesure immédiate) avant de bâtir le plan de gravure.
- [ ] **Step 4: Run** `npx vitest run components/atelier/engraving` — PASS ; `npx tsc --noEmit` et `npm run lint` — 0 erreur.
- [ ] **Step 5: Commit** `feat: moteur de la plaque gravée, WebGL et repli (#194)`

### Task 5: Scène React et mise en page

**Files:**
- Rewrite: `components/atelier/RevealScene.tsx`, `components/atelier/RevealScene.module.css`
- Modify: `components/atelier/RevealOverlay.module.css` (bouton sous la colonne), `components/dev/RevealLabClient.tsx` (si `UNVEIL_MS` y est lu)
- Test: `RevealScene.test.tsx`, `RevealScene.module.css.test.ts`, `RevealOverlay.test.tsx`, `components/dev/RevealLabClient.test.tsx`

**Interfaces:**
- Consumes: Task 4 (`EngravingEngine`, `EngravingRefs`), Task 1 (`STATUS_COPY`, `cartelText`, `dateText`), `TYPE_LABELS`.
- Produces: `RevealScene` aux props inchangées ; les exports `UNVEIL_MS` / `UNVEIL_REDUCED_MS` sont **supprimés** (la durée vient de `PLAN`) ; les tests qui les lisaient attendent la résolution de l'`unveil` (jsdom : immédiate, voir Task 4).

- [ ] **Step 1: Tests**
  - Statut : `card = null` → « L’Atelier compose ta carte… » ; `card` non nul en `waiting` → « L’illustration est peinte… » ; `unveiling`/`revealed` → texte sr-only « Carte dévoilée : {name_base} ».
  - Cartel : en `waiting` avec carte, `getByText('LR — Maîtrise rare · Feu')` ; date « Entrée au musée le … » présente en `revealed` seulement.
  - `onUnveilEnd` appelé une fois après `phase = 'unveiling'` (Review Focus 1 : monter directement avec `card` et `phase = 'unveiling'`).
  - Clic pendant `unveiling` → `onSkipToEnd` ; rerender `revealed` → `onUnveilEnd` jamais appelé ensuite (Review Focus 4).
  - Démontage pendant `unveiling` → aucun appel d'`onUnveilEnd` après (Review Focus 2).
  - Rendu dans `<StrictMode>` : un seul `EngravingEngine` vivant (espionner le constructeur et `destroy`) (Review Focus 3).
  - `RevealScene.module.css.test.ts` : garder les règles (jetons, keyframes `opacity`/`transform`, aucun `infinite`) ; remplacer l'assertion `unveilFade` par : le bloc `prefers-reduced-motion` coupe les animations d'ambiance (`animation: none`).
  - `RevealOverlay.test.tsx`, `RevealLabClient.test.tsx` : remplacer les avances `UNVEIL_MS` par l'attente de l'état final (`await waitFor(...)`), textes de statut mis à jour.
- [ ] **Step 2: Run** `npx vitest run components/atelier components/dev` — FAIL.
- [ ] **Step 3: Implement** — JSX = l'arbre de `mount()` du prototype (mur : `plaster-lo`, `plaster-hi`, `room`, `vignette` ; colonne : `feston > festonIn`, `shadow`, `slot > crop (8 traits de coupe) + flip > (back > backDom [CardBack si carte] , front > CardBase + shade + sweep (LR))`, cartel `insc > iGuide, iRule, row > seal, iText`, `date`, statut `role="status"`) ; CSS = `artist/reveal.css` converti : sélecteurs `.gv-*` → classes du module, états par `[data-step=…]`/`[data-rar=…]`, `.bk-*` → `[data-part=…]`, images `url('/reveal/…')`, `--color-gv-*` → `--color-reveal-*`, respirations en nombre d'itérations fini (≥ 45 s), `@media` de taille gardés. Le moteur est créé dans un `useLayoutEffect` (refs prêtes), détruit au nettoyage ; `cardKnown` dans un `useLayoutEffect` déclenché par `card?.id` (le `CardBack` est alors dans le DOM) ; `unveil` sur `phase === 'unveiling'`, son résultat appelle `onUnveilEnd` via une ref si le moteur n'a pas été détruit ; `phase === 'revealed'` → `skipToEnd()` si l'unveil court encore, puis `final()`. Mouvement réduit : `reducedMotion ?? systemPrefersReducedMotion()` (garde `matchMedia`). Le bouton de `RevealOverlay` se place sous la colonne (variables `--gv-*` de `.overlay:has(.gv)` du prototype, posées sur `.overlay`).
- [ ] **Step 4: Run** `npx vitest run` (toute la suite) — PASS ; `npx tsc --noEmit`, `npm run lint`, `npm run build` — OK.
- [ ] **Step 5: Commit** `feat: Atelier, reveal du graveur (#194, PR b)`

### Task 6: Vérification visuelle, e2e et documentation

**Files:**
- Modify: `e2e/reveal-overlay.spec.ts` (textes, sélecteurs), `CLAUDE.md`, `DESIGN.md`, `components/card/CLAUDE.md`, `app/api/generate/CLAUDE.md` si le reveal y est décrit

- [ ] **Step 1: Contrôle sur GPU réel** : `npm run dev`, se connecter (compte `E2E_USER_EMAIL` de `.env.local`), ouvrir `/dev/reveal-lab` ; Playwright lancé avec `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`, `deviceScaleFactor: 2`, 390 × 844 : captures SR et LR à 2 s, 3,6 s (attente), 8 s (dos gravé), état final ; comparer à `docs/superpowers/prototypes/194-reveal-graveur/planches/gpu/` (même rendu attendu, sillons à 70 %). Vérifier le bureau (1440 × 900) et le mouvement réduit. 0 erreur console.
- [ ] **Step 2: e2e** : `e2e/reveal-overlay.spec.ts` (local, `GENERATE_MOCK_MODE=true`) à jour et vert.
- [ ] **Step 3: Docs** : entrée « Reveal de l'Atelier » du `CLAUDE.md` racine (moteur, refs, `data-part`, jetons `reveal-*`, `public/reveal/` et générateur, repli, pièges : `fract(sin)` sur D3D, banc logiciel non fiable pour la matière, contexte WebGL libéré) ; `DESIGN.md` (section reveal : récit, durées, cartel) ; `components/card/CLAUDE.md` (`data-part` de `CardBack`).
- [ ] **Step 4: Run** `npx vitest run`, `npx tsc --noEmit`, `npm run lint` — verts.
- [ ] **Step 5: Commit** `docs: reveal du graveur, pièges et décisions (#194)`
