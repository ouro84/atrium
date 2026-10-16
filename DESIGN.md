---
name: Atrium
description: Gestionnaire de projets gamifié — cartes TCG générées par LLM qui évoluent avec tes quêtes
colors:
  void: "oklch(0.965 0.006 278)"
  surface: "oklch(0.990 0.004 278)"
  surface-raised: "oklch(0.935 0.008 278)"
  ink: "oklch(0.15 0.012 278)"
  muted: "oklch(0.48 0.010 278)"
  primary: "oklch(0.45 0.210 278)"
  primary-dim: "oklch(0.60 0.150 278)"
  gold: "oklch(0.55 0.180 55)"
  type-metal: "oklch(0.4 0.035 250)"
  type-earth: "oklch(0.4 0.1 75)"
  type-plant: "oklch(0.38 0.165 152)"
  type-fire: "oklch(0.42 0.205 22)"
  type-water: "oklch(0.38 0.155 200)"
  type-lightning: "oklch(0.44 0.19 330)"
typography:
  display:
    fontFamily: "Cinzel, Trajan Pro, Georgia, serif"
    fontSize: "clamp(1.5rem, 4vw, 3rem)"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "0.06em"
  headline:
    fontFamily: "Cinzel, Trajan Pro, Georgia, serif"
    fontSize: "clamp(1.125rem, 2.5vw, 1.75rem)"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.06em"
  body:
    fontFamily: "Alegreya Sans, Gill Sans, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0"
  label:
    fontFamily: "Cinzel, Trajan Pro, Georgia, serif"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0.08em"
  mono:
    fontFamily: "var(--font-geist-mono), ui-monospace, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0"
rounded:
  sm: "4px"
  md: "8px"
  card: "10px"
  pill: "9999px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  button-primary-hover:
    backgroundColor: "{colors.primary}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  button-ghost-hover:
    textColor: "{colors.ink}"
  input-text:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  nav-link-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
  nav-link-inactive:
    textColor: "{colors.muted}"
---

# Design System: Atrium

## 1. Overview

**Creative North Star: "The Sunlit Reliquary"**

Atrium is a cabinet of precious, living things, seen by daylight rather than by candlelight. `app/globals.css` ships `color-scheme: light` with a near-white, faintly violet-tinted ground (`oklch(0.965 0.006 278)`) — this is the real, current, shipped identity, not an aspiration. The reliquary doctrine survives the pivot from the original dark concept intact: cards are still revealed against a chrome that recedes, type color still carries a card's soul, gold is still rationed to moments of rarity. What changed is the light the room is lit with, not the doctrine of what deserves to glow in it.

**This file previously described "The Aurora Reliquary" — a near-black void.** That version was written before any code existed (`<!-- SEED -->`) and was never resynchronized once the team shipped a light theme instead. [Issue #39](https://github.com/ouro84/atrium/issues/39) tracked the drift; this rewrite closes it by documenting the light system that is actually running, and by formally specifying — not yet implementing — a dark counterpart so a future theme toggle has a real target instead of a guess.

The references remain Pokémon TCG Pocket (card-art as the product) and Criterion Collection (editorial restraint in service of precious content — packaging that knows when to disappear), swapping Diablo IV's dark-world glow for a museum-vitrine reading: precious objects under gallery light, glass and paper rather than shadow. The system still rejects generic SaaS chrome — but on a light ground, that means resisting the cream/sand "AI default" (see Named Rules) as hard as the old spec resisted slate-gray dark mode.

**Key Characteristics:**
- Near-white ground with a barely-perceptible violet tint — never a warm cream/sand default
- Cards as the chromatic event: every glow, tint, and border-color belongs to the card's type, never to the chrome
- Every surface, including the card's verso, follows the active theme's tokens — no surface is hardcoded dark (fixed in [issue #55](https://github.com/ouro84/atrium/issues/55); a prior draft of this file briefly miscategorized the bug as a deliberate exception)
- Full type color system carried over unchanged in role, re-tuned darker for contrast on a light ground
- Cinzel (lapidary capitals) for titles, card names and short labels; Alegreya Sans for prose
- A full dark counterpart is now specified (same hues, inverted lightness ramp) as the target for a future theme toggle — not yet wired into any component

## 2. Colors: The Sunlit Reliquary Palette

The palette has three layers: the ground (structural), the reliquary system (UI), and the type spectrum (card identity). Every token below is normative for the **light theme, which is what ships today**. A **dark theme** is specified in parallel at the end of this section as the target for a future toggle: same hue and chroma per token, inverted lightness — nothing here was invented for this rewrite; the dark values are the ones this file originally committed to before the pivot, now correctly labeled as a future variant rather than a stale default.

### Primary (Reliquary System)

- **Alabaster Mist** (`oklch(0.965 0.006 278)`, token `void`): The app background. Near-white with the barest violet hint — the same restraint the original dark spec applied to its near-black, inverted. Used everywhere as the base surface; never per-screen.
- **Paper White** (`oklch(0.990 0.004 278)`, token `surface`): Card backs, panels, drawers, input fills. Marginally lighter than `void` — a sheet of paper laid on the gallery wall.
- **Soft Stone** (`oklch(0.935 0.008 278)`, token `surface-raised`): Dividers, skeleton fill, inactive track backgrounds, the DECK frost scrim. The highest structural layer.
- **Vitrine Violet** (`oklch(0.45 0.210 278)`, token `primary`): The UI's active signal. CTAs, active navigation, focus rings. Saturated enough to read as intentional on a near-white ground without shouting.
- **Pale Violet Rule** (`oklch(0.60 0.150 278)`, token `primary-dim`): Resting card borders (HAND default before type takes over is not used — see Named Rules), DECK borders, structural dividers.

### Secondary (Gold — The Holographic Signal)

- **Reliquary Gold** (`oklch(0.55 0.180 55)`, token `gold`): Reserved for rarity signals only. LR border and Holo Suprême aura/shimmer, UR border and Holo shimmer, the Holo Suprême progress fill — all driven by `card.rarity`, never by stage or completion. Its scarcity is unchanged by the [issue #53](https://github.com/ouro84/atrium/issues/53) rework that decoupled it from the old "Shiny" completion stage — the rule that gold means something because it rarely appears matters exactly as much tied to rarity as it did tied to completion.

### Neutral

- **Deep Slate Ink** (`oklch(0.15 0.012 278)`, token `ink`): All body text, card names, PV and damage numbers. Contrast against `void` ≈ 14.7:1 — comfortably above the 4.5:1 floor.
- **Dusty Violet Gray** (`oklch(0.48 0.010 278)`, token `muted`): Metadata, lore text, secondary labels, attack names. Contrast against `void` ≈ 4.6:1 — passes AA for normal text but with little headroom; don't drop it further without rechecking.
- **Danger Red** (`oklch(0.577 0.245 27.325)`, token `danger`): Error text (`role="alert"` messages) and destructive-action hover states (delete/supprimer buttons). Bit-identical to Tailwind's `red-600` — already AA on `surface` — tokenized rather than re-tuned, since the existing value already worked. Paired with **Danger Red Dim** (`oklch(0.808 0.114 19.571)`, token `danger-dim`, ≡ `red-300`) for the hover border on delete affordances. Distinct hue (27°) from `type-fire` (22°) so a danger state never reads as a FIRE-type card.
### Tertiary (Type Spectrum)

Each card type still owns one color, unchanged in role from the original spec: it drives the card's **border unconditionally** (see Named Rules — no status or rarity may ever override it), the type badge, art-zone gradient, and evolved glow, and is never used for UI chrome. Re-tuned twice this cycle: first pass widened hue spacing (previous FIRE/EARTH pair sat only 27° apart at near-identical lightness — indistinguishable at a glance and fragile for colorblind users) to ≥36° between any two neighbors, EARTH pulled well away from `gold` in chroma (not just hue) so it never reads as a doré liseré. Second pass recolored LIGHTNING: a yellow-green attempt at h116° (chosen to fit the AA-safe lightness band for badge text) read as a "muddy olive-green" rather than electric yellow — dark-enough-for-AA yellows always drift toward olive, never toward a clean yellow. Moved to violet-magenta (h330°) instead, which sidesteps that contrast trap entirely and stays a clear 52° away from `primary` (h278°) so it never reads as UI chrome. A small SVG glyph per type (`TYPE_ICONS`, `CardBase.tsx`) backs the color as a second, non-color channel — **filled silhouettes, not thin strokes** (a first attempt used 2.4px stroke outlines on detailed shapes, illegible at 10-11px — FIRE and METAL in particular read as unrecognizable blobs; solid single-shape fills hold up at small size), decorative (`aria-hidden`), the text label remains the only accessibility carrier.

- **Steel Shadow** (`oklch(0.4 0.035 250)`, `type-metal`) — shield glyph
- **Baked Ochre** (`oklch(0.4 0.1 75)`, `type-earth`) — mountain glyph
- **Deep Verdant** (`oklch(0.38 0.165 152)`, `type-plant`) — leaf glyph
- **Ember Red** (`oklch(0.42 0.205 22)`, `type-fire`) — flame glyph
- **Deep Teal** (`oklch(0.38 0.155 200)`, `type-water`) — droplet glyph
- **Charged Violet** (`oklch(0.44 0.19 330)`, `type-lightning`) — bolt glyph

### Named Rules

**The Gold Scarcity Rule.** `gold` never appears on a card's border, on any status or rarity — it only shows up as an accent layered *on top of* the type-colored border: a subtle ambient shadow for UR, and an aura + the progress-bar fill for LR ([issue #53](https://github.com/ouro84/atrium/issues/53), refined further after feedback that a gold *border* on UR/LR made every rare card's type unreadable — e.g. a PLANT card in UR read as having an orange border). The former gold inset rim (`.lrGoldRing`) was removed entirely (feedback), and LR's holographic stars are now metallic rainbow, not gold — so gold on LR is down to the aura + progress fill. Never on hover states, active nav, or any structural UI element, and never on the ARCHIVED status either. If gold appears for an ordinary reason, it stops meaning anything.

**The Type Ownership Rule (absolute).** The card border is *always* `{type-color}` — full stop, on every status (HAND/DECK/ARCHIVED) and every rarity (SR/SSR/UR/LR). Nothing is allowed to override it; rarity and status are communicated entirely through layers *on top of* the border (texture, foil sweep, aura, gold rim), never by recoloring it. A FIRE card's border is Ember Red whether it's a fresh SR pickup or an archived LR — the type is the one constant identity signal on every card, every screen. The navigation bar, modal backdrop, and progress track are never tinted by a card's type either — ownership runs one way.

**The No-Cream Rule.** `void` is a near-white *violet-tinted* neutral (`oklch(0.965 0.006 278)`), not a warm sand/cream. Do not nudge its hue toward 40–100° (the warm band) even for "elegance" — that drifts straight into the saturated 2026 AI-generic-landing-page default this system needs to avoid on a light ground just as hard as the original spec avoided generic SaaS dark mode.

**The Same-Hue, Inverted-Light Rule (dark theme spec, not yet shipped).** A dark counterpart exists as a specification target, reusing the exact hue/chroma pairs above with lightness inverted:

| Token | Light (shipped) | Dark (spec'd, unshipped) |
|---|---|---|
| `void` | `oklch(0.965 0.006 278)` | `oklch(0.08 0.015 270)` |
| `surface` | `oklch(0.990 0.004 278)` | `oklch(0.12 0.018 270)` |
| `surface-raised` | `oklch(0.935 0.008 278)` | `oklch(0.16 0.020 270)` |
| `ink` | `oklch(0.15 0.012 278)` | `oklch(0.92 0.008 270)` |
| `muted` | `oklch(0.48 0.010 278)` | `oklch(0.55 0.012 270)` |
| `primary` | `oklch(0.45 0.210 278)` | `oklch(0.58 0.210 278)` |
| `primary-dim` | `oklch(0.60 0.150 278)` | `oklch(0.38 0.180 278)` |
| `gold` | `oklch(0.55 0.180 55)` | `oklch(0.75 0.175 55)` |
| `type-metal` | `oklch(0.4 0.035 250)` | `oklch(0.72 0.03 250)` |
| `type-earth` | `oklch(0.4 0.1 75)` | `oklch(0.62 0.085 75)` |
| `type-plant` | `oklch(0.38 0.165 152)` | `oklch(0.58 0.155 152)` |
| `type-fire` | `oklch(0.42 0.205 22)` | `oklch(0.6 0.195 22)` |
| `type-water` | `oklch(0.38 0.155 200)` | `oklch(0.51 0.135 200)` |
| `type-lightning` | `oklch(0.44 0.19 330)` | `oklch(0.62 0.175 330)` |

**Implementation path (not yet built).** Every token above is already declared as a Tailwind v4 `@theme` custom property in `app/globals.css:5-16` (e.g. `--color-void`), so Tailwind utilities like `bg-void` already resolve through `var(--color-void)` rather than a baked literal. A toggle can therefore be added without touching a single component class: define a `:root[data-theme='dark'] { --color-void: oklch(0.08 0.015 270); ... }` override block (redeclaring the same custom properties from the table above), flip `html[data-theme]` client-side, and every existing `bg-void`/`text-ink`/`border-surface-raised` usage repaints for free. `html { color-scheme: light }` (`app/globals.css:60`) becomes `color-scheme: light dark` driven by the same attribute. This is a specification, not a task in flight — no component currently reads `data-theme`.

## 3. Typography

**Display Font:** Cinzel (Google Fonts, self-hosted via next/font)
**Body Font:** Alegreya Sans (Google Fonts, self-hosted via next/font)
**Mono/Stats Font:** Geist Mono

**Character:** Cinzel is lapidary — Roman inscription capitals, the engraved plaque of a museum rather than the foil of a game. Its lowercase letters render as small capitals, which is intended for titles and card names and must never be used for running text. Alegreya Sans is humanist and calligraphic, warm without being clinical, keeping lore and quest text readable at small sizes. The pairing is contrast-axis: stone-cut capitals vs. hand-drawn humanist body. Alegreya Sans has a smaller x-height than the former body face, hence the base size of 1.0625rem.

### Hierarchy

- **Display** (Cinzel 700, `clamp(1.5rem, 4vw, 3rem)`, lh 1.05, ls 0.06em): Card names at large size in CardInspector, screen titles.
- **Headline** (Cinzel 600, `clamp(1.125rem, 2.5vw, 1.75rem)`, lh 1.2, ls 0.06em): Section headers, card name on CardBase. Base `h1…h6` rule: weight 600, lh 1.2, ls 0.06em.
- **Body** (Alegreya Sans 400/500/700 + italic 400, `1.0625rem`, lh 1.6): Quest instructions, lore text, all prose. Max 65ch (enforced globally via `app/globals.css` `p, li { max-width: 65ch }`).
- **Label** (Cinzel 500, 0.6875rem, lh 1.2, ls 0.08em, uppercase): Type badge, rarity badge, PV label, stage badge, nav wordmark, form labels (`tracking-wider` on `text-xs` form labels).
- **Mono** (Geist Mono 400, 0.875rem, lh 1.4): PV values, attack damage numbers. Numbers only.

### Named Rules

**The Cinzel Ceiling Rule.** Cinzel is used only for display, headlines, card names and short labels. Never in a paragraph: quest instructions, lore and any body text longer than three words use Alegreya Sans. (Replaces the former "Chakra Ceiling Rule"; Chakra Petch and Onest are removed everywhere.)

**The Number Rule.** PV (displayed name of the `hp` column) and attack damage use Geist Mono exclusively — the "stat block" look.

## 4. Elevation

Atrium uses a **hybrid of soft ambient shadow and card-type glow**, not the flat/glow-only model the original dark spec called for. On a near-white ground, a pure colored glow doesn't read as depth the way it did against near-black — `CardBase.module.css` layers a neutral ambient shadow (`ink` at 8–10% opacity, for the lift) underneath a colored tint (`{type-color}` at 14–30% opacity, for identity). Structural chrome (nav, buttons, inputs) stays flat at rest, same as before.

### Shadow Vocabulary

- **Card hover lift** (`0 4px 16px 0 oklch(0.15 0.012 278 / 0.10), 0 2px 8px 0 color-mix(in oklch, {type-color} 18%, transparent)`): HAND-state cards on hover/focus. Ambient shadow for lift, type-color tint for identity.
- **Holo card accent** (`0 2px 10px 0 color-mix(in oklch, {gold} 18%, transparent)`), intensifying on hover to the standard hover lift tinted gold: UR rarity, `.cardHolo`. Subtle, always-on, independent of stage/status — distinguishes UR from SR/SSR at rest without a border color change.
- **Holo Suprême card aura** (`0 0 40px 8px color-mix(in oklch, {gold} 25%, transparent), 0 0 80px 20px color-mix(in oklch, {type-color} 15%, transparent)`), intensifying on hover to `0 0 48px 10px … {gold} 30%, 0 0 90px 24px … {type-color} 18%`: LR rarity, `.cardHoloSupreme`. Ceremony, not decoration — the one place gold owns a shadow, driven purely by rarity ([issue #53](https://github.com/ouro84/atrium/issues/53) — no longer tied to 100% completion). The second layer used to be a fixed `primary` violet regardless of the card's type — replaced by `{type-color}` so every LR card has its own gold+type signature instead of a shared gold+violet one (rarity refonte). The pointer-tracked parallax tilt (`perspective(900px) rotateX/rotateY`) has been removed entirely — gadget-feeling and non-functional on touch, where 80% of usage happens; the aura alone now carries the preciousness, with no JS and nothing to fall back from under `prefers-reduced-motion`.

### Named Rules

**The Flat-By-Default Rule.** Buttons, nav, and panels are flat at rest; no shadow on structural chrome. Shadow and glow appear only on cards, and only in response to state (hover, rarity tier). If it glowed everywhere, it would mean nothing — this rule is the one part of the elevation model the pivot didn't touch.

## 5. Components

### Buttons
- **Shape:** `rounded-md` (8px).
- **Primary** (`button-primary`): `bg-primary` / white text, `px-3 py-1.5` (nav) to `px-4 py-2.5` (forms), `font-semibold`. Hover: `opacity-90`. Disabled: `opacity-50`, `cursor-not-allowed`.
- **Ghost** (`button-ghost`, e.g. "Déconnexion"): transparent background, `border border-surface-raised`, `text-muted`. Hover: `text-ink`. No background change on hover — chrome stays flat per the Flat-By-Default Rule.

### Cards / Containers — CardBase (signature component)
The core unit; every other component serves it or references it.
- **Aspect ratio:** 5:7 (`aspect-ratio: 5 / 7`), standard TCG proportions.
- **Corner style:** Gently curved (`radius.card`, 10px).
- **Border:** 2px solid, always `{type-color}` — on every status (HAND/DECK/ARCHIVED) and every rarity (SR/SSR/UR/LR), no exception (Type Ownership Rule, absolute). Earlier iterations let `gold` override the border for UR/LR, which made a card's type unreadable at the tiers where it matters most (a PLANT card in UR rendered with an orange border) — corrected: rarity is now communicated entirely through layers on top of the border, never by recoloring it.
- **Art zone:** top 50%, a radial `{type-color}`-tinted gradient (16% opacity at Base, 24% at Nv1, 32% at Nv2) over `surface`.
- **Body tint (all rarities, everywhere):** `.content` carries a light `color-mix(… {type-color} 15% …)` background on **every** rarity, in the grid and in rich rendering alike — so a card visibly "carries its type color" on Exposition/Réserve/Panthéon, not only when holo (user feedback: cards should feel homogeneous on this axis). SSR in rich pushes it a touch further (26%) since its frame *is* the effect. Lore stays legible at these opacities.
- **Stage badge:** top-right, `ink` at 82% opacity pill with near-white text — purely `base | nv1 | nv2`, never altered by rarity. **This is a color wash, not illustration** — there is no generated card art yet ([issue #25](https://github.com/ouro84/atrium/issues/25) tracks LLM-generated monster art as a separate, coordinated piece of this same "no reliquary atmosphere" gap).
- **Rarity dressing in the grid, 4 tiers, all layered on top of the type-colored border:**
  - **SR** — barely-there matte texture (`.cardMatteSR`, `feTurbulence` noise at 5% opacity, `mix-blend-mode: multiply`), clipped to the name/badges band. Static, no color.
  - **SSR** — **no light effect in the grid** (feedback: the earlier satin sheen and the large type-icon watermark were both removed). SSR reads as SSR in the grid purely through the type-tinted body + type-colored border; `.cardSatinSSR` survives only as a tier *marker* class (a lone custom property keeps the CSS-module key alive). Its full "Reverse Holo" treatment is reserved for rich rendering (below).
  - **UR** — an ambient foil sweep (`.holoShimmer`, `.cardHolo`) over the **art zone**: a repeating rainbow gradient masked by the `glitter.webp` starfield texture, travelling once then resting (`urFoilSweep`). Reads as coloured sparkles drifting across the illustration.
  - **LR** — the same ambient sweep over the **whole card**, masked by `fingerprint.webp` (whorl ridges), plus a small ambient `gold`+`{type-color}` aura (`box-shadow`) and **metallic rainbow stars** (`.lrStars`, see below) scattered on the art zone. The old gold corner-glints (`.lrGoldRing`) were **removed** (feedback: "affreux" in the grid); the stars are the always-visible-at-rest LR cue now.
  - Replaces the previous always-on 4s hue-rotating shimmer and the never-quite-working sparkle particles, both removed.
  - `prefers-reduced-motion` freezes each sweep at a flattering position rather than collapsing to nothing.
  - **In rich rendering (`richEffects`), the grid ambient sweep is superseded** by the interactive shine (see "CardInspector rich rendering" below) — they never stack together (would double-tint the card).

### CardInspector rich rendering (UR/LR only)

A WebGL feasibility spike (react-three-fiber, a Fresnel-lit plane overlaid on the DOM card, driven by real device tilt) was built and measured before committing to a direction — not guessed. On a production build, isolated (no surrounding `CardInspector` chrome), after an optimization pass (fixed `dpr`, no antialiasing): desktop 53-54fps (just under the 55fps bar), mobile-emulated 4×-throttled 32-33fps (well under the 45fps bar), 6×-throttled ~5fps (near-frozen) — stable across repeated runs, confirmed on a real phone. **Rejected**: the mobile fluidity bar was the non-negotiable #1 criterion, and optimization didn't close the gap. `three`/`@react-three/fiber` were removed after the spike concluded.

**Shipped instead**: the method behind [`simeydotme/pokemon-cards-css`](https://github.com/simeydotme/pokemon-cards-css) (explicitly the reference the user wants, live demo `poke-holo.simey.me`) — a real, physical tilt (mouse + gyroscope, `react-parallax-tilt` via `HoloTilt.tsx`, ~5KB) driving genuine rainbow-diffraction shine layers, not a fixed hue tied to the card's type or to `gold` — real foil diffracts light independent of the artwork's own pigment, so a true rainbow reads as more authentic "foil" than the type/gold-tinted sweep used everywhere else in the app.

**Where the tilt lives — `CardFullscreen.tsx`, not `CardInspector`'s drawer preview.** A tilt gesture inside a 200px-wide drawer is awkward on a thumb (80% of usage is mobile) — so `HoloTilt` was moved out of the drawer entirely into a new full-viewport overlay (`CardFullscreen.tsx`), opened by tapping the card in the drawer, closed by a "← Retour" button, sitting *on top of* the drawer (which stays open behind it, dimmed — quests/materials still one tap away on close). The drawer's own preview reverts to the plain, static `CardBase` (no `HoloTilt`) — same as the grid. Flip state is independent between the drawer and the fullscreen view (two separate `useState`, not shared): the drawer keeps its existing "Retourner" button; the fullscreen view adds a swipe gesture (left/right) on top of its own "Retourner" button, with the rotation modeled as an unbounded number (`rotation += ±180` per swipe/click, not a boolean) so consecutive same-direction swipes keep "spinning" rather than snapping back — the swipe's *direction* is felt in the animation, not just a generic toggle.

**The core technique — a foil masked by a texture, not a flat wash.** The premium holographic look does *not* come from a rainbow gradient smeared flat over the card (that read as a garish "wash", user feedback) — it comes from a foil **clipped by a texture via `mask-image`**, so colour only appears through thousands of small shapes (sparkles, whorl ridges, tiled symbols). Each tier is two layers on a dedicated child/pseudo:
- `::before` = the foil (rainbow, or grayscale metal for SSR) **masked by the tier's texture**, its position driven by the pointer (`--pointer-x`/`--pointer-y`, set inline by `HoloTilt`). Its opacity is gated by `--holo-interact` (`calc(peak * var(--holo-interact, 0))`): **0 at rest, 1 while tilting**. This is why the drawer's static preview (no `HoloTilt` mounted → var never set → 0) stays clean instead of showing the whole pattern flat — an earlier version showed every pattern at full opacity at rest and read as "n'importe quoi" (feedback).
- `::after` = a narrow diagonal light band, masked by the *same* texture, looping on `holoSweep` (traverse ~3.5s, ~1.5s pause per 5s cycle). This is the "reveal at rest" the user liked: with no tilt, the sweep alone lights up the pattern as it passes.

Shared CSS vars factor the structure (`--holo-mask` / `--holo-mask-size` / `--holo-clip`); only the foil *material* really differs per tier. `--pointer-x`/`--pointer-y` are registered via `@property` (typed `<length-percentage>`, `inherits: true`) — **required** so an animation can *interpolate* them (an unregistered custom property jumps instead of tweening); the reveal relies on this.

**Per-rarity art direction — real code read from the reference repo, not guessed**, three tiers, three named treatments, distinguished by *which* physical material each imitates:

- **SSR — "Reverse Holo"**: the *frame* is holographic, the illustration stays flat — `.richSatinSSR` clipped to the frame, foil masked by a **tiled type-symbol lattice** (`--type-pattern`, a per-type data-URI SVG `<pattern>` built in `CardBase.tsx` from `TYPE_SILHOUETTE_PATHS`). The foil itself is a grayscale metal gradient in `mix-blend-mode: hard-light` (not `color-dodge`, which blew out to flat white on the light frame — feedback: "augmenter l'intensité du métal"). Result: engraved silver type-symbols that catch a moving highlight. The frame's type-tint (26%) gives the colour the source card carries. (The single large type watermark was removed — feedback.)
- **UR — "Cosmos/Galaxy Holo"**: art zone only. Rainbow foil (`mix-blend-mode: color-dodge`, `filter: saturate(1.4) brightness(1.15)`) masked by `glitter.webp` (a starfield of small 4-point sparkles) → coloured sparkles twinkling over the illustration, shifting colour with the pointer.
- **LR — "Shiny Vault"**: whole card (no clip). Rainbow foil masked by `fingerprint.webp` (concentric whorl ridges) → rainbow reflections following the fingerprint, **plus `.lrStars`**: metallic rainbow stars (masked by `stars.webp`) on the art zone, **randomized per card** via `--lr-stars-pos` (a deterministic mask offset hashed from `card.id`, so no two LR cards share a star layout) and *always visible* (grid + rich + reveal + fullscreen). The stars use the **same** rainbow metal foil as UR (not the earlier flat gold — feedback). LR was chosen over Radiant/VSTAR after reading all three source techniques (Radiant is a different family; VSTAR needs precomputed art silhouettes we don't have).

**Textures are procedural** (`scripts/dev-mock/generate-holo-textures.mjs`, `sharp` rasterizing SVG — never externally sourced, licence-safe): `glitter.webp`, `fingerprint.webp`, `stars.webp`, all white-on-transparent so they double as both a background *and* a `mask-image` (alpha channel). Earlier `ur-foil`/`lr-cosmos`/`crosshatch` textures were removed once superseded; the grid `.holoShimmer` was repointed onto `glitter`/`fingerprint` for grid↔rich consistency.

**Reveal (`RevealOverlay`) — the "wow" moment.** The freshly-generated card renders with `richEffects` + a `revealHolo` class that (a) forces `--holo-interact: 1` so the foil shows without any tilt, and (b) animates `--pointer-x`/`--pointer-y` (`revealPointer`, diagonal glide) so the reflection *slides* across on its own — the card looks turned in the light. `HoloTilt` is deliberately **not** used here: the reveal card sits inside a face pre-rotated `rotateY(180deg)` for the flip, and a nested tilt transform would mirror the tilt direction. The aura glow around the skeleton fades in (`auraIntro`) and its breathing (`auraBreathe`) is phase-aligned to **start at the peak (1)**, matching the fade-in's end — so fade→pulse is seamless, no 1→0.4 jump (feedback: "impression de latence").

**One bug worth remembering (WebGL spike era, still true)**: `THREE.Color`/`getComputedStyle`/`canvas.fillStyle` do **not** normalize `oklch()` to `rgb()` — all keep the original serialization; to read a CSS Color 4 value as sRGB you must *paint a pixel and read it back* (`canvas.getImageData`). The other implementation trap — a foil pseudo painted *under* the absolutely-positioned `.artImage` (invisible on the art zone) — is fixed by `z-index: 2` on the rich pseudos, lifting them above image and content.

The grid's ambient sweep (`.holoShimmer`) is suppressed when `richEffects` is active (`CardBase.tsx`: `(isHolo || isHoloSupreme) && !richEffects`) — it existed for the grid where no tilt input is available; the interactive shine replaces it rather than stacking (two colored blend-mode layers at once was an illegibility bug). `.lrStars` is the exception rendered in **both** grid and rich (`isHoloSupreme`), since the user asked for the stars everywhere.
- **Progress bar:** 3px track at the card's bottom edge, `surface-raised` empty / `{type-color}` fill, `gold` fill on LR (`.progressHoloSupreme`).
- **DECK scrim:** `surface-raised` at 75% opacity over the whole card — a "milky frost" rather than a darkening overlay, consistent with a light ground.
- **Mobile size:** fills width minus padding, `max-width: 320px`. **Desktop:** fixed width in grid contexts, expanded in `CardInspector`.

### CardInspector verso
- **Fixed in [issue #55](https://github.com/ouro84/atrium/issues/55):** `CardInspector.module.css` `.back` previously hardcoded `oklch(0.15 0.012 278)` (dark ink) with near-white text, regardless of app theme — a residue of the pre-pivot "Aurora Reliquary" concept never updated when the rest of the app moved to light. It now follows the same theme tokens as every other surface: `surface`/`ink`. The radial `{type-color}` gradient at 28% opacity is unchanged.
- **Flip mechanic (unaffected by the fix):** `rotateY(180deg)` on a `perspective: 1200px` scene, 500ms `cubic-bezier(0.16, 1, 0.3, 1)`. Assert on `aria-pressed`, never on visibility — `backface-visibility` is unreliable in jsdom/Playwright (see `CLAUDE.md`).

### Inputs / Fields
- **Style:** `rounded-md`, `border border-surface-raised`, `bg-surface`, `text-ink`, `px-3 py-2`.
- **Focus:** `border-primary`, `outline: none` — a border-color shift, not a ring or glow.
- **Disabled:** `opacity-50`.
- **Label:** Cinzel, `text-xs uppercase tracking-wider text-muted`, always paired above the field.
- **Error state:** `text-danger`, with `hover:border-danger-dim hover:text-danger` on destructive-action buttons (see Colors §2). Previously raw, ungoverned `text-red-600`/`hover:border-red-300` spread across 7 files (login, reset-password, AtelierForm, ReferentielsClient, Réserve, Panthéon, Référentiels) — now a token, fixed as part of a polish pass.

### Navigation
- **Style:** Sticky header, `border-b border-surface-raised`, `bg-void/90` with `backdrop-blur-sm`. Horizontal link row on desktop (`md:flex`); a hamburger-triggered drawer below `md` (see `CLAUDE.md` — assert `aria-expanded`, never CSS visibility).
- **Active state:** `bg-surface text-ink`. **Inactive:** `text-muted`, hover `text-ink`. No color-coded "active violet" — active state is a surface lift, not a hue change, keeping `primary` reserved for true CTAs.
- **Wordmark:** Cinzel, `text-primary`, uppercase, `tracking-widest`.
- **Logo / app icons:** the impossible-triangle logo is drawn in `currentColor` (`components/ui/Logo.tsx`), so it follows the surrounding text color (`text-primary` where it is standalone). Generated assets (brand SVGs, favicon, PWA icons) are imperial-purple `#7d1453` on a solid stone `#eee5d8` ground — never transparent — and the PWA manifest `theme_color`/`background_color` is that same stone. See `CLAUDE.md` ("Logo = `currentColor` généré…") for the regeneration workflow.
- **CTA:** the "Atelier" link uses `button-primary`, the only saturated-violet surface in the nav.

## 6. Do's and Don'ts

### Do:
- **Do** use `void` (`oklch(0.965 0.006 278)`) as the one and only app background. No per-screen backgrounds.
- **Do** let card type color own the card's chromatic identity — border, badge, art-zone tint, hover glow.
- **Do** reserve `gold` for rarity signals only: UR/LR border and Holo/Holo Suprême dressing (`getShineTier`), never tied to stage or completion.
- **Do** use Cinzel for card names, screen titles, and short labels; Alegreya Sans for all prose.
- **Do** render the CardInspector verso with the active theme's `surface`/`ink` tokens, same as every other surface — fixed in [issue #55](https://github.com/ouro84/atrium/issues/55).
- **Do** ensure touch targets ≥ 44px — 80% of usage is mobile, one-handed (per `PRODUCT.md`).
- **Do** respect `prefers-reduced-motion` on every animation — crossfade or instant alternative, already implemented for the Holo/Holo Suprême foil sweep (frozen mid-sweep, not a flat wash), card hover, and skeleton pulse.
- **Do** compute card progression at render time from `quests` — never store `current_progression`.
- **Do** treat the dual-theme table in §2 as the normative dark spec if a toggle is ever built — don't re-derive dark values from scratch.

### Don't:
- **Don't** let `void` drift toward a warm cream/sand hue "for elegance" (The No-Cream Rule, §2) — that's the 2026 AI-generic-landing-page default, on light exactly as the old spec rejected slate-gray on dark.
- **Don't** use a mobile UI style that resembles Clash of Clans, PTCGP's battle screen, or any app with flashing buttons and HUD overlays.
- **Don't** use kanban columns, gray ticket-cards, or any list-based layout. Cards are objects, not tasks.
- **Don't** use `gold` for hover states, active nav, or any UI that isn't a rarity signal.
- **Don't** use Cinzel for quest instructions, lore paragraphs, or prose body copy.
- **Don't** use `border-left` greater than 1px as a colored stripe on any UI element.
- **Don't** use `background-clip: text` with gradients. Card names use a single solid color.
- **Don't** apply the same entrance animation to every section.
- **Don't** write quest progression or card stage inline in components — `lib/card-evolution.ts` is the single source of truth.
- **Don't** wire `data-theme` into components speculatively before a toggle is actually scoped — the dual-theme table is a specification for when that work is picked up, not a green light to start it unprompted.
