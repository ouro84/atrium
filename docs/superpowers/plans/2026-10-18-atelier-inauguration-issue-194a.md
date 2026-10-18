# Atelier : inauguration, PR a (technique) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current reveal plumbing (13 s imposed wait, dev jokes, arcade banner, neon palette, card revealed without its creature, lost form input) with a clean data/scene split, per-stage image writes, a 45 s wait for the decoded base illustration, a provisional fade, and a `/dev/reveal-lab` bench — so PR b can drop the contest winner into the scene.

**Architecture:** Server: `scheduleCardImages` writes each stage as soon as it is ready through `renderAndStoreStageImage`. Client: pure phase logic in `lib/reveal.ts`; a hook `useRevealArt` (poll + preload/decode, 45 s ceiling); a presentational `RevealScene` (provisional fade, no network); `RevealOverlay` becomes the container (request, phases, gestures, focus). `AtelierForm` keeps the form mounted under the overlay.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, CSS Modules, Vitest + Testing Library (jsdom), Playwright.

**Spec:** `docs/superpowers/specs/2026-10-18-atelier-inauguration-issue-194a-design.md` (§4 = this PR).

## Global Constraints

- Branch `feat/atelier-reveal-194`; commit messages `type: description` in French (repo convention, see `git log`), code and identifiers in English; end every commit with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- TypeScript strict, no `any`, no empty `catch` (log or surface).
- Colours: tokens only (`scrim`, `on-scrim`, `type-*`, `card-*`); no hex, no `oklch()` literal, no `white`/`black` in the new CSS. `neonTypeColor`, `NEON_MIX_PERCENT`, `HALO_COLOR` must not survive.
- Animate `transform` and `opacity` only; no `filter`, `box-shadow`, blur or `mix-blend-mode` animation; no infinite animation once the card is revealed.
- No new dependency.
- `image_url_<stage>` and `cutout_url_<stage>` are always written together (invariant #188).
- Reveal art ceiling: **45 000 ms**, counted from the moment `cardId` is known. Exposition (`PendingCardArt`) keeps **25 000 ms**.
- User-facing copy (exact): dialog label `Révélation de ta carte`; waiting status `L'Atelier façonne ta carte…`; buttons `Passer`, `Continuer`. No `RARE !` text anywhere.
- Every interactive target ≥ 44 px (`min-height: 2.75rem`).
- Do not modify `CardBase` or `CardBack`.
- Local test commands: `npx vitest run <path>`; full gate before the last commit: `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build`.

## Review Focus

- Base illustration URL arrives but the file 404s or fails to decode → the card must be revealed at once (fallback handled by `CardBase`), not after 45 s. Test in Task 3.
- No illustration within 45 s → reveal anyway with the RG-10 fallback, never hang. Test in Task 3.
- User clicks « Passer » (router push, overlay unmounts) while a preload or the unveil timer is pending → no state update after unmount, no console error. Test in Task 3 and Task 5.
- Two quick Échap presses during the unveil → first jumps to the final state, second continues; never calls `onComplete` twice. Test in Task 5.
- Generation fails after advanced options were filled → every field, advanced ones included, comes back as typed. Test in Task 6.

---

### Task 1: Server — write illustrations stage by stage

**Files:**
- Modify: `lib/card-creation.ts:141-175` (`scheduleCardImages`)
- Modify: `lib/stage-image.ts` (`startedAt` becomes optional)
- Modify: `lib/image-storage.ts` (delete `generateAndStoreCardImages` and the `ImageUrlUpdates` type)
- Test: `lib/card-creation.test.ts`, `lib/image-storage.test.ts`, `lib/stage-image.test.ts`
- Doc: `lib/CLAUDE.md` (entry « Détourage et écriture conjointe image/détourage »: per-stage writes, `generateAndStoreCardImages` removed)

**Interfaces:**
- Consumes: `renderAndStoreStageImage(supabase, cardId, stage, prompt, design: CreatureDesign & { type: CardType }, startedAt?: number): Promise<StageImageResult>` from `lib/stage-image.ts`.
- Produces: nothing new for later tasks (DB behaviour only: `image_url_base` + `cutout_url_base` appear as soon as the base stage is done).

- [ ] **Step 1: Rewrite the `scheduleCardImages` tests in `lib/card-creation.test.ts`**

Replace the `vi.mock('@/lib/image-storage', …generateAndStoreCardImages…)` with `vi.mock('@/lib/stage-image', () => ({ renderAndStoreStageImage: vi.fn() }))`, default `mockResolvedValue({ ok: true })`. Update the existing tests that asserted `generateAndStoreCardImages` / a single `update({ image_url_base })`:
- `différé (issue #94)`: `renderAndStoreStageImage` not called before the `after()` task runs.
- new `écrit chaque stade séparément`: after running the task, `renderAndStoreStageImage` called 3 times with `(client, cardId, 'base', image_prompt_base, { family, register, type: element }, startedAt)`, then `'nv1'`, `'nv2'`; and the card-level `update` of image columns is **not** called by `card-creation` itself.
- new `un stade en échec n'empêche pas les autres`: base resolves `{ ok: false, reason: 'generation' }`, nv1 rejects → the other calls still happen, a `console.warn` mentions the stage, no throw.
- the `replaceCardContent` test that expected `generateAndStoreCardImages` → same 3 calls.
- a stage whose prompt is empty/null (`image_prompt_nv1: null`) → not called for that stage.

- [ ] **Step 2: Run them, expect FAIL**

Run: `npx vitest run lib/card-creation.test.ts`
Expected: FAIL (still calls `generateAndStoreCardImages`).

- [ ] **Step 3: Implement**

`scheduleCardImages` keeps its signature; inside `after()`, `Promise.allSettled` over `['base','nv1','nv2']` with their prompts, skipping empty prompts, each calling `renderAndStoreStageImage(supabase, cardId, stage, prompt, { ...design, type: element }, startedAt)`; log `console.warn('[card-creation] illustration <stage> : <reason>')` for `{ ok: false }` and `console.error` for a rejection. In `lib/stage-image.ts`, make `startedAt?: number` and pass `{ startedAt }` through. Delete `generateAndStoreCardImages` + `ImageUrlUpdates` from `lib/image-storage.ts` and their tests from `lib/image-storage.test.ts` (keep `uploadCardImage`, `cutoutAndStore`, `uploadCardCutout` tests). Add one test to `lib/stage-image.test.ts`: called without `startedAt` → `generateCardImage` receives `{ startedAt: undefined }`.

- [ ] **Step 4: Run, expect PASS**

Run: `npx vitest run lib/card-creation.test.ts lib/image-storage.test.ts lib/stage-image.test.ts`
Expected: PASS. Then `grep -rn generateAndStoreCardImages lib app scripts components` → no match.

- [ ] **Step 5: Update `lib/CLAUDE.md`, commit**

```bash
git add lib/ && git commit -m "feat: illustrations écrites stade par stade (#194, PR a)"
```

---

### Task 2: Pure reveal logic

**Files:**
- Create: `lib/reveal.ts`
- Test: `lib/reveal.test.ts`

**Interfaces:**
- Produces:
  - `export const REVEAL_ART_TIMEOUT_MS = 45_000`
  - `export type RevealPhase = 'waiting' | 'unveiling' | 'revealed'`
  - `export type RevealEvent = 'ready' | 'unveilEnd' | 'skipToEnd'`
  - `export function revealReducer(phase: RevealPhase, event: RevealEvent): RevealPhase`
  - `export type EscapeAction = 'none' | 'skip' | 'toEnd' | 'continue'`
  - `export function escapeAction(phase: RevealPhase, hasResult: boolean): EscapeAction`
  - `export function revealArtUrls(card: Pick<Card, 'id' | 'type' | 'image_url_base' | 'cutout_url_base'>): string[]`

- [ ] **Step 1: Write the failing tests**

```ts
describe('revealReducer', () => {
  it.each([
    ['waiting', 'ready', 'unveiling'],
    ['waiting', 'unveilEnd', 'waiting'],
    ['waiting', 'skipToEnd', 'waiting'],
    ['unveiling', 'unveilEnd', 'revealed'],
    ['unveiling', 'skipToEnd', 'revealed'],
    ['unveiling', 'ready', 'unveiling'],
    ['revealed', 'ready', 'revealed'],
    ['revealed', 'skipToEnd', 'revealed'],
  ])('%s + %s → %s', (from, ev, to) => expect(revealReducer(from as RevealPhase, ev as RevealEvent)).toBe(to));
});
describe('escapeAction', () => {
  it('attente sans résultat → none', () => expect(escapeAction('waiting', false)).toBe('none'));
  it('attente avec résultat → skip', () => expect(escapeAction('waiting', true)).toBe('skip'));
  it('dévoilement → toEnd', () => expect(escapeAction('unveiling', true)).toBe('toEnd'));
  it('état final → continue', () => expect(escapeAction('revealed', true)).toBe('continue'));
});
describe('revealArtUrls', () => {
  it('détourage → [détourage, décor de type]', () =>
    expect(revealArtUrls({ id: 'c1', type: 'FIRE', image_url_base: 'i.png', cutout_url_base: 'c.webp' }))
      .toEqual(['c.webp', decorUrlFor({ id: 'c1', type: 'FIRE' })]));
  it('illustration brute seule → [image]', () =>
    expect(revealArtUrls({ id: 'c1', type: 'FIRE', image_url_base: 'i.png', cutout_url_base: null })).toEqual(['i.png']));
  it('aucune illustration → []', () =>
    expect(revealArtUrls({ id: 'c1', type: 'FIRE', image_url_base: null, cutout_url_base: null })).toEqual([]));
});
```

- [ ] **Step 2: Run, expect FAIL** — `npx vitest run lib/reveal.test.ts` (module not found).

- [ ] **Step 3: Implement `lib/reveal.ts`** (pure, imports `decorUrlFor` from `lib/card-decor.ts`; header comment citing #194).

- [ ] **Step 4: Run, expect PASS** — `npx vitest run lib/reveal.test.ts`.

- [ ] **Step 5: Commit** — `git add lib/reveal.ts lib/reveal.test.ts && git commit -m "feat: logique pure des phases du reveal (#194, PR a)"`

---

### Task 3: `useRevealArt` — poll + preload with a 45 s ceiling

**Files:**
- Modify: `components/card/useCardImagePoll.ts` (optional `timeoutMs`)
- Create: `components/atelier/useRevealArt.ts`
- Test: `components/card/useCardImagePoll.test.ts`, `components/atelier/useRevealArt.test.ts`

**Interfaces:**
- Consumes: `REVEAL_ART_TIMEOUT_MS`, `revealArtUrls` (Task 2).
- Produces:
  - `useCardImagePoll(cardId: string | null, opts?: { timeoutMs?: number }): CardImagePoll` (default `IMAGE_POLL_TIMEOUT_MS` = 25 000, unchanged for `PendingCardArt`).
  - `export function preloadImages(urls: string[], timeoutMs: number): Promise<void>` — resolves when every image has loaded+decoded **or failed**, or when `timeoutMs` elapses; never rejects.
  - `export function useRevealArt(cardId: string | null): { card: Card | null; artReady: boolean }`

- [ ] **Step 1: Failing tests**

`useCardImagePoll.test.ts`: `respecte timeoutMs passé en option` — with `{ timeoutMs: 45_000 }`, `ready` is still false at 25 000 + interval and true after 45 000 + interval (no image).

`useRevealArt.test.ts` (mock `@/components/card/useCardImagePoll`; stub `globalThis.Image` with a class whose `decode` returns a controllable promise; fake timers):
- `pas de cardId → card null, artReady false`
- `carte sans illustration et poll ready (plafond) → artReady true sans préchargement`
- `URL arrivée → précharge revealArtUrls(card) puis artReady true après decode` (assert the stub saw `src` = each URL)
- `decode rejeté (404) → artReady true aussitôt` (Review Focus 1)
- `decode qui ne finit jamais → artReady true au plus tard REVEAL_ART_TIMEOUT_MS après l'arrivée du cardId` (advance to 45 000 counted from first render with the cardId, not from URL arrival) (Review Focus 2)
- `démontage pendant le préchargement → aucune erreur ni mise à jour` (spy `console.error`, unmount, resolve decode, expect no call) (Review Focus 3)
- `Image sans decode (jsdom) → considérée prête après onload/onerror`

- [ ] **Step 2: Run, expect FAIL** — `npx vitest run components/card/useCardImagePoll.test.ts components/atelier/useRevealArt.test.ts`

- [ ] **Step 3: Implement**

`useCardImagePoll`: read `opts?.timeoutMs ?? IMAGE_POLL_TIMEOUT_MS` for the deadline. `preloadImages`: one `new Image()` per URL; per image, `decode()` if it is a function, else wait for `onload`/`onerror`; `Promise.allSettled`, raced against a `setTimeout(timeoutMs)`. `useRevealArt`: `useCardImagePoll(cardId, { timeoutMs: REVEAL_ART_TIMEOUT_MS })`; record the time the `cardId` was first seen (reset when it changes, same render-time pattern as the poll's `trackedCardId`); when `poll.card?.image_url_base` is set, call `preloadImages(revealArtUrls(card), deadline - now)` once per URL set, then `artReady = true`; when `poll.ready` and no `image_url_base`, `artReady = true`. Guard every async continuation with a cancelled flag.

- [ ] **Step 4: Run, expect PASS** (same command; plus `npx vitest run components/card/PendingCardArt.test.tsx` still green).

- [ ] **Step 5: Commit** — `git commit -m "feat: attente de l'illustration décodée, plafond 45 s (#194, PR a)"`

---

### Task 4: `RevealScene` — presentational scene with the provisional fade

**Files:**
- Create: `components/atelier/RevealScene.tsx`, `components/atelier/RevealScene.module.css`
- Test: `components/atelier/RevealScene.test.tsx`, `components/atelier/RevealScene.module.css.test.ts`

**Interfaces:**
- Consumes: `RevealPhase` (Task 2), `CardBase` (unchanged), `getStage` from `lib/card-evolution`.
- Produces:
  - `export const UNVEIL_MS = 700`, `export const UNVEIL_REDUCED_MS = 300`
  - `export interface RevealSceneProps { card: Card | null; phase: RevealPhase; reducedMotion?: boolean; onUnveilEnd: () => void; onSkipToEnd: () => void }`
  - `export function RevealScene(props: RevealSceneProps): JSX.Element` — root element fills its positioned parent (`position: absolute; inset: 0`), carries `data-phase={phase}`. PR b replaces the inside of this component; the props stay.

- [ ] **Step 1: Failing tests** (`RevealScene.test.tsx`, fake timers, `matchMedia` absent unless stubbed)
- `attente : statut « L'Atelier façonne ta carte… » (role status), aucune carte`
- `dévoilement : la carte est rendue (article avec l'aria-label de CardBase), holo en pause` (article has `holoLive`, `useHoloMotion` paused: assert via `data-phase="unveiling"` and that CardBase got `holoPaused` — check the article does not start its demo, e.g. class presence as in the old test « holo vivant… suspendue avant le flip »)
- `appelle onUnveilEnd après UNVEIL_MS` and `après UNVEIL_REDUCED_MS quand reducedMotion` and `quand matchMedia('(prefers-reduced-motion: reduce)') correspond`
- `un clic pendant le dévoilement appelle onSkipToEnd ; aucun effet en attente ni à l'état final`
- `état final : carte visible, holo démarré (holoPaused false), aucun texte « RARE »`
- `changer de phase avant la fin annule le minuteur` (rerender to `revealed` before 700 ms → `onUnveilEnd` never called)

`RevealScene.module.css.test.ts` (strip comments first, as in `CardBase.module.css.test.ts`): no hex/`oklch(`/`rgb(`/`white`/`black`(not `white-space`); every `@keyframes` block only sets `opacity` and/or `transform`; no `infinite`; a `@media (prefers-reduced-motion: reduce)` block exists and removes `transform` from the unveil.

- [ ] **Step 2: Run, expect FAIL** — `npx vitest run components/atelier/RevealScene.test.tsx components/atelier/RevealScene.module.css.test.ts`

- [ ] **Step 3: Implement**

Waiting: centred status text (`font-display`, uppercase not required; colour `on-scrim`). Card slot `width: min(320px, 90vw)`, `CardBase` with `holo="demo"`, `holoPaused={phase !== 'revealed'}`, `questsCompleted={0}`, `questsTotal={0}`, `stage={getStage(0, 0)}`. Unveil animation: opacity 0→1 + `scale(0.96)`→1 over `var(--unveil-ms)` (set inline from `UNVEIL_MS`/`UNVEIL_REDUCED_MS`), `both` fill; reduced (prop or media query): opacity only. Timer in an effect keyed on `phase` + resolved reduced flag. `reducedMotion === undefined` → `typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches`. Root `onClick` → `onSkipToEnd()` only when `phase === 'unveiling'` (keyboard path = Échap in the container).

- [ ] **Step 4: Run, expect PASS** (same command).

- [ ] **Step 5: Commit** — `git commit -m "feat: scène du reveal, fondu provisoire (#194, PR a)"`

---

### Task 5: `RevealOverlay` becomes the container; old reveal removed

**Files:**
- Rewrite: `components/atelier/RevealOverlay.tsx`, `components/atelier/RevealOverlay.module.css`, `components/atelier/RevealOverlay.test.tsx`
- Delete: `components/atelier/reveal-messages.ts`, `components/atelier/reveal-messages.test.ts`, `components/atelier/RevealOverlay.module.css.test.ts` (replaced by Task 4's CSS test)
- Modify: `components/card/CardBase.module.css.test.ts:163` (retitle to `classes du squelette (CardBaseSkeleton) conservées`; assertions unchanged)

**Interfaces:**
- Consumes: `useRevealArt` (Task 3), `RevealScene`, `UNVEIL_MS` (Task 4), `revealReducer`, `escapeAction` (Task 2), `Dialog` (`components/ui/Dialog.tsx`).
- Produces (unchanged public API for `AtelierForm`): `export type GenerateResponse`, `export interface RevealOverlayProps { request; onComplete; onError; onSkip }`, `export function RevealOverlay`. Removed exports: `MESSAGE_STEP_MIN_MS`, `MESSAGE_STEP_MAX_MS`, `SKELETON_AT_MS`, `BANNER_AT_MS`, `FLIP_MS`, `NEON_MIX_PERCENT`, `neonTypeColor`, `RARITY_BANNER_LABEL`.

- [ ] **Step 1: Rewrite `RevealOverlay.test.tsx`** (mock `./useRevealArt` with a mutable `{ card, artReady }`; fake timers)
- `dialogue nommé « Révélation de ta carte », aria-modal`
- `« Passer » absent avant le cardId ; présent et focalisé après ; clic → onSkip(status)`
- `Échap avant le cardId → rien ; après → onSkip(status)`
- `erreur → onError(message) immédiatement` (no timer advance needed)
- `carte connue mais artReady false → reste en attente (statut visible, ni carte ni « Continuer »)`
- `carte + artReady → dévoilement, puis après UNVEIL_MS « Continuer » focalisé ; clic → onComplete(status)`
- `Échap pendant le dévoilement → état final immédiat sans onComplete ; second Échap → onComplete une seule fois` (Review Focus 4)
- `clic dans la scène pendant le dévoilement → état final`
- `clic sur le voile → rien`
- `démontage pendant le dévoilement → aucune erreur console` (Review Focus 3)
- `aucun texte « RARE » ni « ... » de boutade dans le dialogue`

- [ ] **Step 2: Run, expect FAIL** — `npx vitest run components/atelier/RevealOverlay.test.tsx`

- [ ] **Step 3: Implement**

State: `result` (from `request.then`, cancelled flag), `phase` via `useReducer(revealReducer, 'waiting')`; dispatch `'ready'` when `result && card && artReady`. `Dialog`: `open`, `layer="modal"`, `label="Révélation de ta carte"`, `closeOnBackdrop={false}`, `backdropClassName="bg-transparent"`, `panelClassName={styles.overlay}`, `initialFocusRef={skipButtonRef}`, `onClose` mapped from `escapeAction(phase, result !== null)` (`skip` → `onSkip(status)`, `toEnd` → dispatch `'skipToEnd'`, `continue` → `onComplete(status)`, `none` → nothing). Guard `onComplete` with a ref so it fires once. Render `<RevealScene card={card} phase={phase} onUnveilEnd={() => dispatch('unveilEnd')} onSkipToEnd={() => dispatch('skipToEnd')} />`, then « Passer » (`phase === 'waiting' && result`) or « Continuer » (`phase === 'revealed'`), focus moved as today. `RevealOverlay.module.css`: `.overlay` (fixed, inset 0, `color-mix(in oklch, var(--color-scrim) 96%, transparent)`, `color: var(--color-on-scrim)`) and `.actionButton` (bottom-right as today, `min-height: 2.75rem`, border from `on-scrim`). Delete the files listed above.

- [ ] **Step 4: Run, expect PASS**

Run: `npx vitest run components/atelier components/card/CardBase.module.css.test.ts`
Expected: PASS; `grep -rn "BANNER_AT_MS\|neonTypeColor\|reveal-messages\|RARITY_BANNER_LABEL" app components lib e2e` → only `e2e/reveal-overlay.spec.ts` (rewritten in Task 8).

- [ ] **Step 5: Commit** — `git commit -m "feat: reveal sans attente imposée ni bandeau, conteneur et scène séparés (#194, PR a)"`

---

### Task 6: `AtelierForm` keeps the input when generation fails

**Files:**
- Modify: `components/atelier/AtelierForm.tsx:88-98` and the root wrapper
- Test: `components/atelier/AtelierForm.test.tsx`

**Interfaces:**
- Consumes: `RevealOverlay` (Task 5, same props).

- [ ] **Step 1: Failing tests**
- `échec de génération : toute la saisie revient, options avancées comprises` (Review Focus 5) — fill title, category, open « Options avancées », set rarity `LR`, duration `3`, comment, family, register; submit with `fetch` resolving `{ ok: false, json: { error: 'Quota épuisé' } }`; trigger the overlay's `onError` (mock `./RevealOverlay` to call `onError` from props, as the existing delegation tests do); expect every field `toHaveValue(...)` as typed and `role="alert"` with `Quota épuisé`.
- update `onError démonte RevealOverlay et réaffiche le formulaire avec le message` to also assert the title value is kept.
- `pendant la génération, le formulaire est masqué` — after submit, the form container has the `hidden` attribute.

- [ ] **Step 2: Run, expect FAIL** — `npx vitest run components/atelier/AtelierForm.test.tsx`

- [ ] **Step 3: Implement** — render the form container always, with `hidden={request !== null}`; render `RevealOverlay` next to it when `request` is set (remove the early `return`). The `Dialog` already makes the rest of `body` inert.

- [ ] **Step 4: Run, expect PASS** (same command).

- [ ] **Step 5: Commit** — `git commit -m "fix: la saisie de l'Atelier survit à un échec de génération (#194, PR a)"`

---

### Task 7: `/dev/reveal-lab`

**Files:**
- Create: `app/dev/reveal-lab/page.tsx` (copy of `app/dev/card-lab/page.tsx` pattern: `metadata.title = 'Reveal Lab'`, `NODE_ENV === 'production'` → `notFound()`)
- Create: `components/dev/RevealLabClient.tsx`
- Modify: `components/dev/CardLabClient.tsx` (export `labCard` and `type Illustration`; no behaviour change)
- Test: `components/dev/RevealLabClient.test.tsx`, `app/metadata.test.ts` if it lists dev routes (check; add `Reveal Lab` only if card-lab is there)

**Interfaces:**
- Consumes: `RevealScene`, `UNVEIL_MS` (Task 4), `revealReducer`, `RevealPhase` (Task 2), `labCard(type, rarity, status, illustration): Card`.

- [ ] **Step 1: Failing tests** (fake timers, `matchMedia` stubbed `{ matches: false }`)
- `rend la scène dans un cadre de la largeur choisie (390 px par défaut sur « Mobile », 100 % sur « Bureau »)`
- `scénario par défaut : attente puis dévoilement puis état final` (advance data delay + art delay + `UNVEIL_MS`, assert `data-phase` sequence `waiting` → `unveiling` → `revealed`)
- `« Rejouer » repart de l'attente`
- `rareté et type choisis → article data-rarity / aria-label du type attendu`
- `illustration « aucune » → dévoilement sans image (repli)`
- `« Mouvement réduit : forcé » passe reducedMotion à la scène (dévoilement en UNVEIL_REDUCED_MS)`
- `délai d'illustration « Plafond » → dévoilement à REVEAL_ART_TIMEOUT_MS sans illustration`

- [ ] **Step 2: Run, expect FAIL** — `npx vitest run components/dev/RevealLabClient.test.tsx`

- [ ] **Step 3: Implement**

Controls (fieldsets of radio buttons, ≥ 44 px targets): Rareté (SR/SSR/UR/LR), Type (6), Illustration (détourée/brute/aucune), Délai des données (0 s, 3 s, 10 s), Délai de l'illustration (0 s, 5 s, Plafond = `REVEAL_ART_TIMEOUT_MS` then no image), Mouvement réduit (auto/forcé), Largeur (Mobile 390 px / Bureau), button « Rejouer ». The lab simulates the container: after the data delay it has a `card` (from `labCard(type, rarity, 'HAND', illustration)`), after the art delay it dispatches `'ready'` into its own `useReducer(revealReducer)`. The scene sits in a `position: relative` frame (height `min(80vh, 760px)`) with the overlay's scrim background token.

- [ ] **Step 4: Run, expect PASS** — `npx vitest run components/dev`

- [ ] **Step 5: Commit** — `git commit -m "feat: banc /dev/reveal-lab (#194, PR a)"`

---

### Task 8: e2e, docs, full gate

**Files:**
- Rewrite: `e2e/reveal-overlay.spec.ts` (still `test.skip(!!process.env.CI, …)`, needs `GENERATE_MOCK_MODE=true` locally)
- Modify: `CLAUDE.md` (root: add `/dev/reveal-lab` entry next to `/dev/card-lab`; update the `@theme`/halo mention if any), `components/card/CLAUDE.md` (mentions of `RevealOverlay`: reveal = `demo` paused until `revealed`, scene/container split, `data-*` read by `RevealOverlay.module.css` → no longer true, remove), `DESIGN.md` (§2 primary-dim « LR halo in the reveal overlay », Lifted rules brass halo, §5 holo table row « reveal … stays to be redone by #194 », « Reveal and aura » bullet → describe the provisional fade and the 45 s wait), `app/api/generate/CLAUDE.md` (mock runs **after** the category → element lookup; reveal e2e wording)

- [ ] **Step 1: Rewrite the e2e spec** with two tests: `la carte est dévoilée puis « Continuer » mène à la salle` (submit, dialog visible, `article` visible, click « Continuer », URL matches `/exposition|/reserve`) and `aucun bandeau arcade` (dialog text never matches `/RARE !/` during the sequence). Remove the skeleton-width and aura-floor tests.

- [ ] **Step 2: Run it locally if a dev server with `GENERATE_MOCK_MODE=true` is available** (`npx next dev --webpack -p 3100` from the worktree with `.env.local` sourced — Turbopack breaks `next/font` in worktrees). If not available, say so in the PR body; CI skips it anyway.

- [ ] **Step 3: Update the four docs** as listed (French, accents, one entry each; root `CLAUDE.md` is a merge criterion).

- [ ] **Step 4: Full gate**

Run: `npm run lint && npx tsc --noEmit && npx vitest run && npm run build`
Expected: all green. `grep -rn "SUPER RARE\|BANNER_AT_MS\|neonTypeColor\|reveal-messages" --include=*.ts --include=*.tsx --include=*.css --include=*.md . | grep -v node_modules | grep -v docs/superpowers` → no match outside history docs.

- [ ] **Step 5: Commit** — `git commit -m "docs: reveal provisoire et banc reveal-lab (#194, PR a)"`
