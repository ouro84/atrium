---
name: Atrium
description: Gestionnaire de projets gamifié — cartes TCG générées par LLM qui évoluent avec tes quêtes
colors:
  # Valeurs JOUR. Le thème nuit surcharge void…on-danger (voir §2) ; scrim, card-*
  # et type-* sont identiques dans les deux thèmes.
  void: "oklch(0.925 0.02 78)"
  surface: "oklch(0.975 0.01 80)"
  surface-raised: "oklch(0.86 0.026 72)"
  ink: "oklch(0.25 0.02 55)"
  muted: "oklch(0.44 0.022 58)"
  border-input: "oklch(0.58 0.025 70)"
  primary: "oklch(0.4 0.15 350)"
  primary-dim: "oklch(0.58 0.13 350)"
  on-primary: "oklch(0.98 0.01 80)"
  danger: "oklch(0.5 0.2 27)"
  danger-dim: "oklch(0.808 0.114 19.571)"
  on-danger: "oklch(0.98 0.01 80)"
  # Décor de l'atrium (#186), surchargés en nuit aussi (voir §2 « The atrium decor »)
  veil: "oklch(0.93 0.02 78 / 0.62)"
  stone-hi: "oklch(0.95 0.015 80)"
  stone-mid: "oklch(0.86 0.02 76)"
  stone-lo: "oklch(0.7 0.025 70)"
  engrave: "oklch(0.3 0.03 55)"
  scrim: "oklch(0.14 0.015 55)"
  on-scrim: "oklch(0.98 0.01 80)"
  card-paper: "oklch(0.975 0.01 80)"
  card-ink: "oklch(0.25 0.02 55)"
  card-muted: "oklch(0.44 0.022 58)"
  type-metal: "oklch(0.54 0.035 240)"
  type-metal-ink: "oklch(0.98 0 0)"
  type-earth: "oklch(0.52 0.1 62)"
  type-earth-ink: "oklch(0.98 0 0)"
  type-plant: "oklch(0.52 0.14 150)"
  type-plant-ink: "oklch(0.98 0 0)"
  type-fire: "oklch(0.56 0.19 32)"
  type-fire-ink: "oklch(0.98 0 0)"
  type-water: "oklch(0.52 0.13 238)"
  type-water-ink: "oklch(0.98 0 0)"
  type-lightning: "oklch(0.83 0.16 92)"
  type-lightning-ink: "oklch(0.22 0.03 80)"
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
    textColor: "{colors.on-primary}"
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

Atrium is a Roman atrium seen under two lights, day and night ([issue #185](https://github.com/ouro84/atrium/issues/185)): a cabinet of precious, living things, by daylight (a warm travertine ground, `oklch(0.925 0.02 78)`) or by lamplight (a warm umber ground, `oklch(0.205 0.012 60)`). Both themes ship. The user picks Auto (follows the device), Day or Night in `/profil` → Apparence; the palettes are specified in §2. The reliquary doctrine survives the pivot from the original dark concept intact: cards are still revealed against a chrome that recedes, type color still carries a card's soul. (The gold rationing rule was lifted in #185.) What changes between the themes is the light the room is lit with, not the doctrine of what deserves to glow in it — and a card is a physical object, so its recto looks the same in both.

**This file previously described "The Aurora Reliquary" — a near-black void.** That version was written before any code existed (`<!-- SEED -->`) and was never resynchronized once the team shipped a light theme instead. [Issue #39](https://github.com/ouro84/atrium/issues/39) tracked the drift. The first dark counterpart specified here failed WCAG AA and was never wired; the night theme of #185 replaces it with measured values.

The references remain Pokémon TCG Pocket (card-art as the product) and Criterion Collection (editorial restraint in service of precious content — packaging that knows when to disappear), swapping Diablo IV's dark-world glow for a museum-vitrine reading: precious objects under gallery light, glass and paper rather than shadow. The system still rejects generic SaaS chrome — but on a light ground, that means resisting the cream/sand "AI default" (see Named Rules) as hard as the old spec resisted slate-gray dark mode.

**Key Characteristics:**
- Warm stone ground and imperial-purple action colour; every colour is a token
- Cards as the chromatic event: glows, tints and border-colors come from the card's type, never from the chrome; a type colour is never text on the interface
- Every interface surface follows the active theme's tokens — no surface is hardcoded dark (fixed in [issue #55](https://github.com/ouro84/atrium/issues/55); a prior draft of this file briefly miscategorized the bug as a deliberate exception). The card itself, recto and engraved back (§5), is a physical object and is the one exception: fixed `card-*` tokens.
- One type palette for both themes, with an `-ink` twin per type for text on the aplat
- Cinzel (lapidary capitals) for titles, card names and short labels; Alegreya Sans for prose
- Two themes from one token set: day and night differ only by overriding the "theme" tokens; the card recto, scrim and type palette never change. Auto / Day / Night is remembered per device in a cookie and applied before first paint

## 2. Colors: The Atrium Palette

> Identity ([issue #185](https://github.com/ouro84/atrium/issues/185)): a Roman atrium under two lights, day and night. Every colour is a token declared in the `@theme static` block of `app/globals.css` (day values). The night theme only **overrides the tokens of the "theme" group** below, in `:root[data-theme="dark"]`; the type, scrim and card tokens are identical in both themes. The names and descriptions in this section are day values; the night values are in the table of "The night theme".

The palette has four layers: the ground (structural), the action colours, the fixed tokens (scrim, card, types), and the type spectrum (card identity). All values, in both themes, are checked by `lib/__tests__/design-contrast.test.ts`, which reads `app/globals.css` and fails CI if a text pair drops under 4.5:1 or a field border under 3:1.

### Theme tokens (these switch with the theme)

- **Warm Travertine** (`oklch(0.925 0.02 78)`, token `void`): The app background, a warm stone. Used everywhere as the base surface; never per-screen.
- **Plaster White** (`oklch(0.975 0.01 80)`, token `surface`): Panels, drawers, input fills.
- **Worn Marble** (`oklch(0.86 0.026 72)`, token `surface-raised`): Dividers, skeleton fill, inactive track backgrounds. The highest structural layer.
- **Umber Ink** (`oklch(0.25 0.02 55)`, token `ink`): All body text. Contrast against `void` ≈ 12.9:1, against `surface` ≈ 14.9:1.
- **Clay Gray** (`oklch(0.44 0.022 58)`, token `muted`): Metadata, secondary labels. ≈ 6.3:1 on `void`, ≈ 5.1:1 on `surface-raised` — it passes AA on every structural surface.
- **Field Edge** (`oklch(0.58 0.025 70)`, token `border-input`): The border of every `input`, `select` and `textarea` (and checkbox). ≥ 3:1 on `void` (3.4:1) and on `surface` (4.0:1), per WCAG 1.4.11. Decorative rules (panel borders, dividers) keep `surface-raised`.
- **Imperial Purple** (`oklch(0.4 0.15 350)`, token `primary`, ≈ #7d1453): The UI's active signal. CTAs, active tab underline, focus border. ≈ 8.0:1 on `void`. Its text pair is **`on-primary`** (`oklch(0.98 0.01 80)`, ≈ 9.4:1): every `bg-primary` button uses `text-on-primary`, never `text-white`.
- **Faded Purple** (`oklch(0.58 0.13 350)`, token `primary-dim`): The lighter sibling of `primary`, for glows and fallbacks (type-colour fallback in the inspector, celebration glow, the LR halo in the reveal overlay). Not a text colour (3.7:1 on `void`).
- **Danger Red** (`oklch(0.5 0.2 27)`, token `danger`): Error text (`role="alert"`) and destructive buttons. ≈ 5.3:1 on `void`, ≈ 6.2:1 on `surface`. Its text pair is **`on-danger`** (`oklch(0.98 0.01 80)`, ≈ 6.3:1) for `bg-danger` (ConfirmDialog). **Danger Red Dim** (`oklch(0.808 0.114 19.571)`, token `danger-dim`) is the hover border on delete affordances. It is never an aplat on a card.

### Fixed tokens (identical in day and night, never overridden)

- **Scrim** (`oklch(0.14 0.015 55)`, token `scrim`) and **On-scrim** (`oklch(0.98 0.01 80)`, token `on-scrim`, ≈ 18.8:1): The veil behind modals, the photo viewer, the fullscreen card and the reveal overlay, and the text on it. They never invert in the night theme: a modal backdrop is dark in both. Used with Tailwind opacity modifiers (`bg-scrim/40`, `text-on-scrim/70`) or `color-mix` in CSS modules.
- **Card paper / ink / muted** (`card-paper` `oklch(0.975 0.01 80)`, `card-ink` `oklch(0.25 0.02 55)`, `card-muted` `oklch(0.44 0.022 58)`): The recto of a card is a physical object, identical in both themes. `CardBase` uses only these three tokens for its paper and its text, never `surface`/`ink`/`muted`. Both text pairs are ≥ 4.5:1 on `card-paper` (14.9:1 and 7.3:1).
- **Card materials** ([issue #153](https://github.com/ouro84/atrium/issues/153), fixed like the rest of the recto, never overridden in night): `card-stone-hi/lo` (SR stone), `card-steel-hi/lo` with their text `card-steel-ink` and `card-steel-muted` (SSR steel), `card-silver-hi/lo` (UR frame), `card-lacquer-hi/lo` and `card-gold-hi`, `card-gold`, `card-gold-lo` (LR lacquer and gilt), `card-plaque` (dark plaque of the full art), `card-full-ink` and `card-full-muted` (text on it), `card-glass` (DECK reflection) and `card-window` (window background without an illustration). Text pairs checked by `lib/__tests__/design-contrast.test.ts`: `card-ink` and `card-muted` on `card-stone-lo`, `card-steel-ink` and `card-steel-muted` on `card-steel-lo`, `card-full-ink` and `card-full-muted` on `card-plaque`, each ≥ 4.5:1.

### Type spectrum (one palette, both themes)

Each card type owns one colour, used as a flat fill, a border or a glow — **never as text on the interface background**. Text laid *on* the fill takes the twin token `type-X-ink`, so each pair clears 4.5:1 (checked by the contrast test). One palette serves both themes: the aplats are mid-lightness (L ≈ 0.52–0.56), readable as borders on stone and on a dark ground alike; Lightning is a true electric yellow (L 0.83), usable only as an aplat precisely because its `-ink` is dark.

| Type | Token | Value | `-ink` | Contrast |
|---|---|---|---|---|
| Metal | `type-metal` | `oklch(0.54 0.035 240)` | `oklch(0.98 0 0)` | 4.75:1 |
| Earth | `type-earth` | `oklch(0.52 0.1 62)` | `oklch(0.98 0 0)` | 5.35:1 |
| Plant | `type-plant` | `oklch(0.52 0.14 150)` | `oklch(0.98 0 0)` | 4.88:1 |
| Fire | `type-fire` | `oklch(0.56 0.19 32)` | `oklch(0.98 0 0)` | 4.82:1 |
| Water | `type-water` | `oklch(0.52 0.13 238)` | `oklch(0.98 0 0)` | 5.02:1 |
| Lightning | `type-lightning` | `oklch(0.83 0.16 92)` | `oklch(0.22 0.03 80)` | 10.25:1 |

Metal sits at L 0.54 (not 0.56): at 0.56 white on it only reached 4.36:1, so the lightness was lowered, keeping hue and chroma, until it cleared 4.5:1. In code the palette is exposed as `TYPE_COLOR_VAR` / `TYPE_INK_VAR` (`components/card/CardBase.tsx`): they hold `var(--color-type-…)` references, never a colour value; `RevealOverlay` derives its neon glow from the same token with `color-mix` toward white. The 36° minimum hue spacing between neighbours and the SVG glyph per type (`TYPE_ICONS`, **filled silhouettes, not thin strokes** — strokes were illegible at 10-11px) still back the colour as a second, non-colour channel; the glyph is decorative (`aria-hidden`), the text label remains the accessibility carrier.

### Named Rules

**The Type Is Never Text Rule.** A type colour is an aplat, a border or a glow. It is never the colour of text on `void`, `surface` or `surface-raised` (Lightning would be unreadable, and the others only borderline). Text on a type aplat uses `type-X-ink` (the type badge on a card, the avatar chip). Other chrome text is `ink` or `muted`.

**The Fixed Card Rule.** The card recto depends on no token that changes with the theme: paper, text and muted are `card-*`, the veil is derived from `scrim`. The card back (`CardBack`, §5) obeys the same rule; only the interface panels follow `surface`/`ink`.

**The Token-Only Rule.** No `text-white`, `bg-white`, hex or `oklch()` literal in a component; `CardBase.module.css` itself no longer holds any (the card materials are `card-*` tokens, [issue #153](https://github.com/ouro84/atrium/issues/153), checked by `CardBase.module.css.test.ts`); the holo layers (rainbow, metallic ridges) are the fixed `card-holo-*` tokens too, with `color-mix` of `card-full-ink` / `scrim` for whites and blacks (PR b of #153). Everything is declared in an `@theme static` block so that the variables read from CSS modules (`var(--color-…)`) are emitted — a plain `@theme` lets Tailwind v4 prune variables no utility class uses.

**Lifted rules.** The following rules of the previous system are **abandoned** by the identity rework: *The Gold Scarcity Rule* (the `gold` token is deleted; the UR/LR halo in the reveal overlay now uses a local brass literal, `oklch(0.72 0.11 80)`, and the celebration glows use `primary-dim`; gold is back on the cards only as the LR gilt (`card-gold*` tokens, #153), nowhere else), *The No-Cream Rule* (a warm stone ground is now the identity), and *The Type Ownership Rule (absolute)*: the type colour still drives the border, the badge and the glow, but it is no longer untouchable — holo and rarity may now dress the frame.

### The night theme

The night is the same room by lamplight: the same hues, a warm umber ground instead of stone, and a pink-shifted purple that stays the one saturated signal. The values below are the **only** tokens the night overrides. Everything else (`scrim`, `on-scrim`, `card-*`, `type-*`, `type-*-ink`) keeps its day value, so the card recto, the veils and the type palette look the same in both themes.

| Token | Day | Night | Night role and measured contrast |
|---|---|---|---|
| `void` | `oklch(0.925 0.02 78)` | `oklch(0.205 0.012 60)` | App ground, `#1b1612`. `ink` on it 14.6:1 |
| `surface` | `oklch(0.975 0.01 80)` | `oklch(0.225 0.013 60)` | Panels, drawers, fields. `ink` 13.9:1 |
| `surface-raised` | `oklch(0.86 0.026 72)` | `oklch(0.27 0.014 62)` | Dividers, skeletons. `ink` 12.3:1, `muted` 6.5:1 |
| `ink` | `oklch(0.25 0.02 55)` | `oklch(0.93 0.015 80)` | Body text, a warm off-white (never pure white) |
| `muted` | `oklch(0.44 0.022 58)` | `oklch(0.74 0.02 72)` | Secondary text. 7.8:1 on `void`, 7.4:1 on `surface` |
| `border-input` | `oklch(0.58 0.025 70)` | `oklch(0.6 0.015 62)` | Field edge. 4.5:1 on `void`, 4.3:1 on `surface` (≥ 3:1 required) |
| `primary` | `oklch(0.4 0.15 350)` | `oklch(0.68 0.15 350)` | ≈ `#db6ea5`. 5.8:1 on `void`, 5.5:1 on `surface`, 4.9:1 on `surface-raised` |
| `primary-dim` | `oklch(0.58 0.13 350)` | `oklch(0.5 0.12 350)` | Glows only (celebration, LR halo, fallback type colour). Not a text colour |
| `on-primary` | `oklch(0.98 0.01 80)` | `oklch(0.18 0.02 350)` | Text on a `primary` aplat: **dark** in night (6.1:1). `bg-primary text-on-primary` flips for free |
| `danger` | `oklch(0.5 0.2 27)` | `oklch(0.72 0.17 25)` | Error text. 6.7:1 on `void`, 6.4:1 on `surface` |
| `danger-dim` | `oklch(0.808 0.114 19.571)` | `oklch(0.52 0.14 25)` | Hover border of destructive buttons (non-text) |
| `on-danger` | `oklch(0.98 0.01 80)` | `oklch(0.18 0.02 25)` | Text on a `danger` aplat. 7.1:1 |

The night ground is deliberately **not** near-black (`L = 0.205`, where the abandoned first draft had `L = 0.08`): it leaves room for three distinct structural layers (`void` < `surface` < `surface-raised`) and keeps the card recto, which stays a light paper, from glaring. The warm hue (60°) keeps it a lamp-lit stone rather than a neutral grey. The values come from the mock-up validated in the #152 audit; all of them clear AA as drawn, so none was adjusted, and `lib/__tests__/design-contrast.test.ts` keeps them there.

**The Same-Tokens, Two-Values Rule.** A component never branches on the theme: it uses `bg-void`, `text-ink`, `border-surface-raised`, `text-on-primary`… and the token carries the theme. A new colour that is not a token (a hex, an `oklch()` literal, `bg-white`, `ring-offset` left on its default white) is a night bug waiting to happen. Card materials and holo layers are fixed `card-*` / `card-holo-*` tokens (issue #153).

### How the theme is chosen and applied

- **Setting.** Three values: **Auto** (follows `prefers-color-scheme`), **Day**, **Night**. Stored in the cookie `atrium-theme` (`auto` | `light` | `dark`, one year, `path=/`, `SameSite=Lax`), per device — never synced through Supabase. Absent cookie = Auto. The control is `components/profil/ThemeSetting.tsx` (section "Apparence" of `/profil`): a segmented group of three `min-h-11` buttons with `aria-pressed` and a check mark on the active one; it applies the theme immediately (no reload) and then writes the cookie through the Server Action `setTheme` (`lib/theme-actions.ts`, strict allow-list, independent of the session). On failure it reverts and shows a `role="alert"` message.
- **No flash, no inline script.** `app/layout.tsx` reads the cookie on the server and sets `data-theme="light"` or `data-theme="dark"` on `<html>` for an explicit choice; in Auto it sets nothing and the CSS switches by itself.
- **CSS.** In `app/globals.css`, after the `@theme static` block and **outside any `@layer`** (an unlayered rule beats the `@layer theme` declarations whatever the specificity): `:root[data-theme="dark"] { …night tokens…; color-scheme: dark }` and `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { …the same tokens… } }`. The duplication is deliberate (CSS cannot share a block between an attribute selector and a media query without a preprocessor); `design-contrast.test.ts` fails if the two blocks diverge. `html { color-scheme: light }` stays the day default.
- **`theme-color` and `color-scheme`.** `generateViewport()` in `app/layout.tsx` reads the same cookie: `colorScheme` is `light dark` (Auto), `light` or `dark`; `themeColor` is the theme's ground — day `#eee5d8`, night `#1b1612` (both = `--color-void`, checked by `lib/theme.test.ts`) — or, in Auto, two entries with `(prefers-color-scheme: light|dark)` media queries.
- **Manifest.** `app/manifest.ts` is static and stays on the day stone (`#eee5d8`): a PWA splash or title bar that is light on a phone in dark mode is an accepted trade-off.

### The atrium decor

Issue [#186](https://github.com/ouro84/atrium/issues/186). A fixed backdrop behind every signed-in page: the real atrium, in a day and a night image, under a veil, with a slow idle life. It is mounted by `app/layout.tsx` under the same `user` condition as `AppNav`: `<AtriumBackdrop />` (a server component, static markup, `aria-hidden`) and `<IdlePause />` (a client component with no render). `body` keeps `background-color: var(--color-void)`, which stays visible while the image loads (`e2e/theme.spec.ts` checks it).

- **Layers** (`components/ui/AtriumBackdrop.module.css`, `position: fixed; inset: 0; z-index: -1; overflow: hidden`): the image (`public/atrium/day.webp` / `night.webp`, 1344×768, `cover`, `center 40%`, 1.5 px blur) with the `veil` gradient on top; day-only **leaf shadows** and a **sunbeam**; night-only **water reflections** and **spots**. Panels stay opaque, so only text laid directly on the backdrop depends on the veil.
- **Idle.** CSS only, on `transform` (`translate`, `rotate`, `scale`) and `opacity`: no `mix-blend-mode`, no `filter` on an animated layer, no JS clock. Durations are prime numbers so the cycles never realign and the eye finds no loop: leaves 17 s (drift) + 23 s (turn), sunbeam 13 s, water 7 s, spots 11 s + 13 s. `IdlePause` sets `data-idle="paused"` on `<html>` while `document.hidden` and removes it on return and on unmount; the CSS turns that into `animation-play-state: paused`. `prefers-reduced-motion: reduce` removes every animation (the backdrop stays, still).
- **Tokens** (declared in `@theme static`, overridden in both night blocks): `veil` (day `oklch(0.93 0.02 78 / 0.62)`, night `oklch(0.13 0.012 60 / 0.55)`), `stone-hi` / `stone-mid` / `stone-lo` (the plaque of the room title; day `0.95 0.015 80` / `0.86 0.02 76` / `0.7 0.025 70`, night `0.5 0.015 65` / `0.4 0.014 62` / `0.24 0.012 60`) and `engrave` (the carved text on the plaque; day `oklch(0.3 0.03 55)`, night `oklch(0.97 0.012 80)`). Measured contrast (`design-contrast.test.ts`): `engrave` on `stone-hi` / `stone-mid` 11.9:1 / 9.0:1 day, 5.5:1 / 8.5:1 night; `ink` and `muted` on the opaque `veil` 13.1:1 and 6.4:1 day, 16.4:1 and 8.7:1 night. The `veil` pairs are a **floor**: the parser ignores alpha and measures the opaque colour. Real legibility of text laid on image + veil (notably "Ton exposition est vide." in `muted`) is checked on a screenshot in preview.
- **Non-colour variables**, read only by the backdrop CSS and never by a component: `--atrium-image` (`url('/atrium/day.webp')` or `night.webp`), `--atrium-leaf` (opacity, day 0.34 / night 0), `--atrium-sun` (beam colour, night transparent), `--atrium-moon` (reflection colour, day transparent), `--atrium-spot` (opacity, day 0 / night 1). The day values sit in a plain `:root` block after `@theme static`; the night values are inside **both** night blocks, which must stay textually identical (`lib/__tests__/atrium-decor.test.ts` compares them, since `extractColorTokens` only sees `--color-*`). They may hold `oklch()` literals: the Token-Only Rule below targets components, not these variables.
- **Theme follows the setting, not the system.** The images and intensities live in the night blocks, so a forced Day on a phone in dark mode (and the reverse) gets the right backdrop with no script.
- **Textures** (`scripts/gen-textures.mjs`, fixed seed, tileable noise, 1-channel PNG): `public/textures/stone.png` and `wood.png`, 1024². Never edit the PNGs by hand: re-run the script (two runs give identical files). `lib/texture-placement.ts` (`texturePlacement(id)`, FNV-1a then mulberry32) draws position, scale (180–260 %) and rotation from an identifier, so two plaques never show the same piece of stone. Only the room title uses stone here; wood is for the shelves of [#191](https://github.com/ouro84/atrium/issues/191); the card textures (`brushed`, `etch`, `hatch`, `stars`, [#153](https://github.com/ouro84/atrium/issues/153)) come from the same script.
- **PWA precache.** An explicit allow-list in `next.config.ts` (`PRECACHED_PUBLIC_FILES`, fed to `additionalPrecacheEntries` with the file hash as revision): the two backdrops are precached for the offline shell; the textures (PNG 1024², holo included) and the future card decors (`public/decors/`, #188) are served normally but stay out of the precache. (Serwist ignores `globPublicPatterns` as soon as `additionalPrecacheEntries` is set, hence an explicit list.)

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

**The Number Rule.** PV (displayed name of the `hp` column) and attack damage use Geist Mono exclusively — the "stat block" look. **Superseded on the card recto by [issue #153](https://github.com/ouro84/atrium/issues/153):** the validated mock-up sets PV and damage in Cinzel (`font-display`) like the name, PV in an exergue next to it; Geist Mono stays for numbers elsewhere in the interface.

## 4. Elevation

Atrium uses a **hybrid of soft ambient shadow and card-type glow**, not the flat/glow-only model the original dark spec called for. On a near-white ground, a pure colored glow doesn't read as depth the way it did against near-black — `CardBase.module.css` layers a neutral ambient shadow (`scrim` at 10% opacity, for the lift) underneath a colored tint (`{type-color}` at 14–30% opacity, for identity). Structural chrome (nav, buttons, inputs) stays flat at rest, same as before. In the night theme the ambient shadow nearly disappears against the dark ground (it is `scrim`, which never changes) while the type-coloured tint carries the lift — which is the intended reading: a lamp-lit card glows rather than casts a shadow. Panels, toasts and menus separate from the ground by their `surface-raised` border, never by their shadow.

### Shadow Vocabulary

- **Card face** (`0 1.5cqi 4cqi {scrim} 35%`, plus a `.5cqi` ring of `{scrim}` at 35 %): the resting shadow of a card, on `.face`, in `cqi` so it scales with the card.
- **Card hover lift** (HAND and ARCHIVED, hover and focus): `translateY(-2px)` and a stronger shadow (`0 2.5cqi 5.5cqi {scrim} 40%`), a transition and not an animation, off under `prefers-reduced-motion` (a type-coloured outline replaces it).
- The former **holo accent** and **Holo Suprême aura** (gold `box-shadow` halos on UR and LR) are gone with [issue #153](https://github.com/ouro84/atrium/issues/153): rarity is now read in the material (§5), not in a glow.

### Named Rules

**The Flat-By-Default Rule.** Buttons, nav, and panels are flat at rest; no shadow on structural chrome. Shadow and glow appear only on cards, and only in response to state (hover, rarity tier). If it glowed everywhere, it would mean nothing — this rule is the one part of the elevation model the pivot didn't touch.

## 5. Components

### Buttons
- **One primitive:** `components/ui/Button.tsx` (`Button`, and the pure `buttonClasses()` for a `Link` styled as a button). Every new button goes through it; no recopied `bg-primary` class strings.
- **One size:** `min-h-11` (44 px) at every screen width, `rounded-md` (8px), `px-4`, `text-sm font-semibold`, `inline-flex` with `gap-2` for an icon. Focus: `focus-visible:outline-2 outline-offset-2 outline-primary`.
- **Variants:** `primary` (`bg-primary` / `text-on-primary`, hover `opacity-90`), `secondary` (`border border-surface-raised`, `text-ink`, hover `bg-surface-raised`), `danger` (`bg-danger` / `text-on-danger`, hover `opacity-90`), `quiet` (no border, no fill at rest). `quiet` takes a `tone`: `neutral` (`text-muted`, hover `surface-raised` + `text-ink`, the old text buttons), `primary` (`text-primary`, hover `bg-primary/10`) and `danger` (`text-muted`, hover `bg-danger/10` + `text-danger`, the old "danger ghost").
- **States:** `disabled` is `opacity-50` + `cursor-not-allowed`; `fullWidth` adds `w-full`. `type="button"` is the default, so a button without a `type` inside a form never submits — submit buttons pass `type="submit"` explicitly.
- **Square icon buttons** (trash, close): `variant="quiet"` with `min-w-11 px-0!` (the trailing `!` is Tailwind v4's important modifier: it beats `px-4` without relying on class order).
- **Outside the palette** (kept as is, with a reason): the buttons drawn over a scrim (`PhotoViewer`, the overlay buttons on photo tiles — `on-scrim` colours), the stage and content tabs (`role="tab"`, `min-h-11`), the file-input label of the journal (its disabled state is a class switch) and the `AppNav` / tab-bar chrome.

### Cards / Containers — CardBase (signature component)
The core unit; every other component serves it or references it. Reworked by [issue #153](https://github.com/ouro84/atrium/issues/153), PR a: a TCG template and static materials. **The type gives the colour, the rarity gives the material.** The following earlier rules are **undone**: the absolute Type Ownership Rule (the type keeps the window edge, the chip, the stage diamonds and the decor; it no longer owns a border, there is none), the Gold Scarcity Rule (gold is now reserved for the LR: gilt filet and emblem), the body tint at 15 % (replaced by the material), the fixed 50 % art zone (replaced by the full art of UR and LR), the rarity and stage badges (the material says the rarity, the diamonds say the stage) and the DECK "milky frost" veil (replaced by a glass layer).

- **Aspect ratio:** 5:7 (`aspect-ratio: 5 / 7`). The `article` is the **container** (`container-type: inline-size`); everything inside is sized in `cqi` (1 % of the card width), so a card scales as one object from a 170 px thumbnail to a 320 px grid card. Corner radius `4.6cqi` on `.face` (`cqi` is not resolved by the container itself).
- **Structure:** one `div.face` of absolutely positioned layers, in this order: `mat` (material), `win` (illustration window), `shine` (holo layer, see "Holo" below), `plaque` (full art only), `plaqueTop` (full art only: a top veil of about 26 % of the window, `card-plaque` fading to transparent, under the text so the name and PV stay readable on a light illustration), `title` (name and PV), `origin`, `foot` (type chip and stage diamonds, attacks, lore, progress bar, archive seal), `frameGlint` (UR), `emblem` (LR), `glass` (DECK), `glare` (reflection above the text, soft blend). No 3D transform on `.face` in the grid (one GPU layer per card would be too costly): the tilt exists only under `.holoLive` (see "Holo" below).
- **Two templates.** *Standard* (SR, SSR): illustration window in a 6.5cqi frame, edged by a `{type-color}` outline (`max(2px, .9cqi)`); title above, origin, chip, attacks and lore below. *Full art* (UR, LR): the window fills the card (inset 2.4cqi, 2.6cqi on LR), the creature is drawn larger (96 % × 70 %), a dark `card-plaque` fades in from the bottom edge (present even without an illustration so the text stays legible), and the text is `card-full-ink` / `card-full-muted` with a `scrim` text shadow.
- **Materials by rarity** (all tokens `card-*`, fixed in day and night; no grain, no dust):

  | Rarity | Template | Material |
  |---|---|---|
  | SR | standard | polished stone: gradient `card-stone-hi` → `card-stone-lo`, `public/textures/stone.png` multiplied at 32 %, **each card's veining placed by its id** (`--tex-x/y/scale/rotate`, `lib/texture-placement.ts`), inner filet |
  | SSR | standard | brushed steel: gradient `card-steel-hi` → `card-steel-lo`, `public/textures/brushed.png` multiplied at 28 %, text in `card-steel-ink` / `card-steel-muted` |
  | UR | full art | thin silver frame: gradient `card-silver-hi` → `card-silver-lo` over brushed steel, a rainbow `conic-gradient` filet (`frameGlint`) on the frame, frozen in a grid |
  | LR | full art | black lacquer: gradient `card-lacquer-hi` → `card-lacquer-lo`, gilt filet (`card-gold`, `card-gold-lo`), the **Atrium logo in gold, engraved deep** in the top-left corner straddling frame and illustration (`.emblem`, see below; title and origin shift to `left: 23cqi`) |

  The LR emblem is positioned by three variables only (`--emblem-x: -8cqi`, `--emblem-y: -7cqi`, `--emblem-size: 28cqi`, set on `.rarLR`), so visual iteration touches nothing else. **Engraved deep, no drop shadow** (a shadow made it look "set on top"): the logo is a line drawing, so every "band" is `LOGO_PATH` both filled and stroked at 34 viewBox units (`stroke-linejoin: round`). Layers, bottom to top: the **plate** (`LOGO_OUTER_PATH`, the first sub-path of the logo up to its first `z`, computed once at module load; flat `card-lacquer-lo`, no brushing, a 14-unit `card-gold` filet); a pale **lip** (band offset by `translate(3 4)`, `card-full-ink` at 45 %); the **groove** (band in `scrim`); then the gold sunk in the groove, a group masked by the band shape (`<mask>`, black rect and white band, ids from `useId`) containing the band offset by `translate(7.2 9)` filled with a `card-gold-hi` / `card-gold` / `card-gold-lo` gradient (stops at 0, .55, 1) and a soft shade along the upper wall (same path at `translate(2.25 2.7)`, no fill, 12-unit `scrim` 55 % stroke). The original `LOGO_PATH` is no longer drawn alone. **LR holo on the gold**: `span.emblemHolo` (same box and variables as `.emblem`) carries the same backgrounds as `.rarLR .shine` in `color-dodge` at `opacity: calc(var(--op) * 0.35)` and is cut by the band shape through an inline `mask-image` (an SVG data-URI of the logo stroked at 34, built once in `CardBase.tsx`). That is a **shape** mask, not a texture: the "textures in luminance, never `mask-image`" rule stands. Live in `holoLive`, frozen at the rest opacity in `holoStatic`, like the rest of the LR holo. Textures are generated by `scripts/gen-textures.mjs` (fixed seed: two runs give identical bytes), never edited by hand.
- **Type chip and diamonds:** the chip is a `{type-color}` aplat with `{type-X-ink}` text, never type-coloured text; three diamonds show the stage (`base` 1, `nv1` 2, `nv2` 3 lit in the type colour), decorative (`aria-hidden`). The card `aria-label` keeps the exact format `{name} — {Type}, {rarity}, {hp} PV` (e2e tests depend on it).
- **Type scale (`cqi`, with a floor).** Name `max(13px, 6.6cqi)`, PV `max(13px, 6.2cqi)` (its "PV" label `max(9px, 3.4cqi)`), origin and lore `max(10px, 3.5cqi)`, chip `max(10px, 3.3cqi)`, attack name `max(10px, 3.9cqi)`, damage `max(12px, 5.4cqi)`. **No text below 10 px.** A long name ellipsizes (`title` carries the full name) and the PV never wraps.
- **Small cards (compact mode).** Under **220 px** of card width (container query `max-width: 219.98px`: the 2-column mobile grid, about 170 px, and the inspector preview, 200 px): lore and origin are hidden, **attacks are always shown whole**, and the chip, attacks and progress bar sit in flow at the bottom (`.foot`), never absolutely positioned in `cqi` (the px floors make `cqi` positions too tight at 170 px). Under 320 px the lore is capped at 2 lines; under 300 px the foot gap is `max(3px, 2cqi)` and an ARCHIVED card's lore is 1 line (worst case without overlap: origin, two attacks, seal). `.foot` is a flex column in every mode; `overflow: hidden` never cuts an attack.
- **Without an illustration** (generation failed, RG-10): the window is a gradient derived from the type colour (`color-mix(… {type-color} 55% …, card-window)`), no `<img>`, and the text stays legible in both templates (the plaque is always there in full art). With only a raw illustration (no cut-out), `object-fit: cover` fills the window and the plaque keeps the text readable.
- **Status.** *HAND*: pointer cursor, hover/focus lift (`translateY(-2px)` and a stronger shadow, a transition, never an animation), a `{type-color}` focus ring on `.face`. *DECK*: a single static `.glass` layer (diagonal reflection, `card-glass`) and `saturate(0.85)`, not clickable (RG-03), never a veil built from a theme token. *ARCHIVED*: the full progress bar is replaced visually by an engraved seal "Achevée" between two laurel branches; the `role="progressbar"` stays in the DOM, visually hidden (`.srOnlyTrack`), for accessibility.
- **No infinite decorative animation in the grid.** Only the loading indicators (`.artPending`, `.skeleton`) keep their pulse. `prefers-reduced-motion` turns off the hover lift and every transition.
- **Fixed recto and decor.** The recto is identical in day and night (materials, text and the type decor are the same: no night variant of the decor, decided by #153); only the room's lighting changes. The card-lab (`/dev/card-lab`) shows the full matrix in both lightings.

### Holo (dynamic rendering of the recto)

Reworked by [issue #153](https://github.com/ouro84/atrium/issues/153), PR b. The earlier holo (a foil clipped by a texture, a tilt component with gyroscope, ambient sweeps and an endless reveal glide) is gone, with its dependency and its texture script. The technique that stays is the one of [`simeydotme/pokemon-cards-css`](https://github.com/simeydotme/pokemon-cards-css) (blend modes driven by the pointer); the application is new: a home-made spring, derived variables, three to five layers per rarity, procedural textures used as **luminance** in the blends, and one short demonstration instead of a loop.

- **Nothing is animated in CSS.** `components/card/useHoloMotion.ts` (pure core in `lib/holo-motion.ts`) writes eight variables on the `article` (`--px --py` reflection position, `--bx --by` compressed parallax of the backgrounds, `--fc` distance to the centre capped at 1, `--op` effect opacity, `--rx --ry` tilt, about ±14° in a corner). An rAF loop runs only during a demonstration or while a spring is moving, and stops as soon as the three springs are stable. `CardBase.module.css` only *reads* the variables; their defaults on `.card` (`--px: 35%; --py: 25%; --bx: 45%; --by: 42%; --fc: 0.4; --op: 0.28`) are the frozen reflection of the grid.
- **Spring** (`Spring`, `(velocity + (target − value) × k) × (1 − d)`): following the pointer `k 0.066 / d 0.25`, return to rest `0.01 / 0.06` (slow), demonstration `0.08 / 0.3`. No gyroscope, ever. Pointer events only (mouse and finger drag, with `setPointerCapture`); the hook **never calls `preventDefault`**, so the fast horizontal swipe that flips the fullscreen card stays free (`touch-action: none` is set only in `interactive` mode).
- **Demonstration**: a Lissajous path of 3.2 s that leaves the centre and returns to it (`x = 50 + 38·env·sin(3πt)`, `y = 50 + 30·env·sin(2πt + 0.6)`, `env = sin(πt)`, opacity `0.25 + 0.75·env`), then back to the rest opacity `0.28`.
- **Four modes** (`CardBase` prop `holo`; it replaces `richEffects`, which only clamped the lore, and the click pulse is gone):

  | Mode | Where | Behaviour |
  |---|---|---|
  | `static` (default) | grids (Exposition, Réserve, Panthéon), card-lab by default | no listener, no tilt, no animation. **One** frozen reflection at the rest opacity on SSR, UR and LR (`.shine` alone; `::after` and `.glare` are `display: none`); SR has none |
  | `demo-repeat` | inspector preview | a demonstration 0.6 s after opening, then another **10 s after the end** of the previous one; no pointer tilt. SSR, UR and LR only (SR: nothing). Suspended while the tab is hidden, the card is flipped or the fullscreen view is open (resumes 10 s later, never a burst); off under `prefers-reduced-motion` |
  | `interactive` | fullscreen view | one demonstration on opening, then the reflection follows the pointer (spring), slow return to rest 500 ms after the pointer leaves. All rarities (SR: a soft glare only). Suspended while the card is flipped |
  | `demo` | Atelier reveal | one demonstration, started when the card becomes visible (paused during the sequence: the face is pre-rotated and hidden until the flip). The reveal itself stays to be redone by #194 |

  **No infinite loop in a grid; in the inspector, a demonstration every 10 s, suspended as above.** `prefers-reduced-motion`: no demonstration, no tilt, the card frozen at the rest opacity in every mode.
- **Tilt only when live.** `.holoLive .face { transform: rotateY(var(--rx)) rotateX(var(--ry)); will-change: transform }` (the card keeps its `perspective: 760px`): never in `.holoStatic`, so a grid does not create one GPU layer per card. `.holoInteractive` adds `touch-action: none; cursor: grab; user-select: none`.
- **Textures in luminance, never `mask-image`; no grain.** `public/textures/etch.png` (1024², fluid engraving, UR), `hatch.png` (512², fine hatching, SSR) and `stars.png` (1024², star field, LR) come from `scripts/gen-textures.mjs` (fixed seed, two runs give identical bytes) with `stone`, `wood` and `brushed`. They sit in `background-blend-mode` / `mix-blend-mode` stacks (`soft-light`, `hue`, `hard-light`, `screen`, `color-dodge`, `exclusion`). The only masks are gradients (SSR frame, UR frame ring).
- **Layers by rarity** (colours are the fixed `--color-card-holo-*` tokens, `color-mix` of `card-full-ink` and `scrim` for whites and blacks, no literal):
  - **SR**: no `.shine`. In the fullscreen view only, a soft `.glare` in `soft-light`.
  - **SSR**: `.shine` limited to the **frame** (a two-layer `mask` in `exclude` removes the illustration window; the mask follows the window height in compact mode): fine hatching, radial and diagonal gradients and a rainbow, `color-dodge` with a `brightness(0.48) contrast(1.35)` filter.
  - **UR**: `.shine` on the illustration (etched fluid + a vertical rainbow + metallic ridges, `hue` and `hard-light` blends, `color-dodge`) and `.shine::after` in the **opposite direction** (`calc(100% − var(--by))`, `exclusion`), plus `.frameGlint`, a rainbow `conic-gradient` that follows `--px/--py` on the frame ring.
  - **LR**: two staggered star fields (placement from `texturePlacement(id)`, so no two LR cards share a layout), a `conic-gradient` that follows the parallax, and a golden `.glare` in `hard-light`.
- **Text above the effects.** Effect layers sit under the text: `.shine` and `.shine::after` at `z-index: 4`, `.plaque` and `.plaqueTop` at 5, text (`title`, `origin`, `foot`) at 6, `.frameGlint` at 7 (a ring on the frame, never over text), emblem at 8. **No coloured layer passes over the text**; the only layer above is `.glare` (10), in `overlay` / `soft-light` / `hard-light` at low opacity. `CardBase.module.css.test.ts` checks the z-index order.
- **Perf note.** `mix-blend-mode` and `filter` on a static `.shine` are painted once per card; the live modes touch only `transform` and the variables. Under 200 px (compact mode) the effects keep the same layers.
- **Reveal and aura.** The aura glow around the skeleton fades in (`auraIntro`) and its breathing (`auraBreathe`) is phase-aligned to **start at the peak (1)**, matching the fade-in's end, so fade-to-pulse is seamless.

**Rejected earlier (still true).** A WebGL spike (react-three-fiber, a Fresnel-lit plane overlaid on the DOM card, driven by real device tilt) measured 53-54 fps on desktop and 32-33 fps on a 4×-throttled mobile profile, below the 45 fps bar that was the non-negotiable criterion; `three` and `@react-three/fiber` were removed. And a trap kept from that era: `getComputedStyle`, `THREE.Color` and `canvas.fillStyle` do not normalise `oklch()` to `rgb()`; to read a CSS Color 4 value as sRGB, paint a pixel and read it back.

### Card back (CardBack)
- **The back takes the recto's material by rarity** (`components/card/CardBack.tsx`, [issue #153](https://github.com/ouro84/atrium/issues/153), PR c; class `rarSR|rarSSR|rarUR|rarLR` on `.plate`, placement from `texturePlacementStyle(card.id)`, same veining as the recto). Common layout: a double fine rule with a light engraving edge, the Atrium logo engraved at the top with the word ATRIUM spaced under it (Cinzel, `letter-spacing: 0.42em`), and a hollowed cartouche (inset shadow) holding the lore. **SR** polished stone (`card-stone-*`, `stone.png`), purple rule `card-back-accent` (`oklch(0.4 0.15 350)`, the day purple, frozen), purple logo; **SSR** brushed steel (`card-steel-*`, `brushed.png`), same purple rule and logo, ATRIUM in `steel-ink`; **UR** brushed silver (`card-silver-*`), dark silver rule, `steel-ink` logo, ATRIUM in `lacquer-lo`, cartouche filled with `steel-hi` at 92 % so the text keeps 4.5:1 on any part of the plate; **LR** black lacquer (`card-lacquer-*`), `card-gold` rule, logo filled with a gold gradient (`logoGold`, same stops as the recto emblem), dark cartouche, text `card-full-ink`/`card-full-muted`. No type colour: the back says nothing about the card but its rarity. It replaces the old verso, which followed the theme (`surface`/`ink`, [issue #55](https://github.com/ouro84/atrium/issues/55)): **the back is now a physical object like the recto, identical in day and night** (`card-*` tokens only, no `data-theme` rule; `CardBack.test.tsx` reads the CSS).
- **Lore:** Base always; Nv. 1 and Nv. 2 only when reachable (`isStageReachable`), real text when unlocked (`isStageUnlocked`), else "Verrouillé — atteins le niveau 1." / "… niveau 2." Each paragraph starts with its stage label (small caps). The lore is clamped visually (4 lines from 260 px, 3 below, 2 in compact mode under 220 px) with `-webkit-line-clamp`; the full text stays in the DOM.
- **Material variables** on `.plate` (`--back-ink`, `--back-muted`, `--back-accent`, `--back-word`, `--back-rule-color`, `--back-hi`, `--back-shade`, `--back-cartouche-bg`) are set per rarity; the contrast pairs are in `design-contrast.test.ts`.
- **Composition variables** at the top of `.back` (`--back-logo-size`, `--back-logo-top`, `--back-cartouche-top`, `--back-cartouche-side`, `--back-rule`, `--back-rule-inset`, `--back-rule-gap`): iterate on the look by changing these, not the rules. First proposal, to be refined after visual review (`/dev/card-lab`, "Montrer le dos").
- **Flip mechanic:** `rotateY(180deg)` on a `perspective: 1200px` scene, 500ms `cubic-bezier(0.16, 1, 0.3, 1)`. Assert on `aria-pressed`, never on visibility — `backface-visibility` is unreliable in jsdom/Playwright (see `CLAUDE.md`).

### Inputs / Fields
- **One primitive set:** `components/ui/Field.tsx` — `Field` (label, hint and error wired with `aria-describedby` / `aria-invalid`, ids from `useId`), `Input`, `Select`, `Textarea` and `CheckboxField`. A field-level error is `text-danger text-sm` with `role="alert"`; form-level messages (login failure, server error) stay a separate `role="alert"` paragraph.
- **One density:** `min-h-11`, `w-full`, `rounded-md`, `border border-border-input` (≥ 3:1, WCAG 1.4.11), `bg-surface`, `text-ink`, `px-3`; `Textarea` adds `py-2`. **`text-base md:text-sm`: 16 px below `md`**, so iOS Safari never zooms on focus. The compact 30 px filters are gone; to shrink a select inside a flex row use `w-auto!`.
- **Tones:** `surface` (default) and `inline` (`bg-void`, for in-place editing in `QuestEditor` / `QuestSplitPanel`, where the field sits on a `surface` row).
- **Focus:** `border-primary`, `outline: none` — a border-color shift, not a ring or glow. **Disabled:** `opacity-50`; **read-only:** `opacity-60`.
- **Label:** `font-display`, `text-xs uppercase tracking-wider text-muted`, always above the field (`Field`'s default `labelClassName`).
- **Checkbox:** `CheckboxField` keeps the 16 px box (`h-4 w-4`, `accent-primary`) and gives its `label` a 44 px tap zone (`inline-flex min-h-11 cursor-pointer items-center gap-3`). Where the row has its own layout (quests and sub-steps in the inspector) the enclosing `<label>` carries `min-h-11` instead.
- **Destructive actions:** `Button variant="quiet" tone="danger"` (see Buttons); there is no raw `text-red-*` anywhere.

### Room title (RoomTitle)
- **Role:** the `h1` of Exposition, Réserve, Panthéon and Profil, carved on a veined stone plaque (`components/ui/RoomTitle.tsx`, issue #186). The Atelier keeps its own heading until [#194](https://github.com/ouro84/atrium/issues/194); on the Panthéon only the title changes, the gradient hero stays ([#193](https://github.com/ouro84/atrium/issues/193)).
- **Style:** `fit-content` plaque, centred, `max-width: 100%`, `stone-hi` → `stone-mid` gradient with the stone texture multiplied on top (opacity 0.3, placed by `texturePlacementStyle(title)`). Title in Cinzel 700, `letter-spacing: 0.3em`, colour `engrave`; the text wraps without overflow down to 320 px. Optional subtitle (`<p>`, Geist Mono, uppercase) for the counter: Exposition "n/5 cartes actives", Réserve "n carte(s)", Panthéon "n carte(s) terminée(s)". Empty and error states show the plaque without subtitle.
- **Rule:** the `h1` text is exactly the room name (`Exposition`, `Réserve`, `Panthéon`, `Profil`): the e2e specs find it by role and name. Static: no animation, one blend.

### Navigation
- **Desktop (`md` and up) — top bar:** sticky header, `border-b border-surface-raised`, `bg-void/90` with `backdrop-blur-sm`, hidden below `md`. Wordmark, the three rooms (Exposition, Réserve, Panthéon), the "Atelier" CTA and the profile avatar. **No sign-out here** — it lives in `/profil` (section « Session »). Every target is ≥ 44px tall (`min-h-11`, avatar `h-11 w-11`).
- **Mobile (below `md`) — tab bar:** no header at all. A fixed bottom bar (`nav` « Onglets »), `h-16` (4rem) plus `env(safe-area-inset-bottom)`, `border-t border-surface-raised`, `bg-void/95` with `backdrop-blur-sm`. Five columns: Exposition, Réserve, **Atelier** (centre), Panthéon, Profil. Line icons (24px, `currentColor`, `components/ui/nav-icons.tsx`) above a `text-xs` label. Atelier is a raised `bg-primary` / `text-on-primary` disc (`h-14 w-14 -mt-6`, `shadow-md` — a floating element, the one allowed shadow in the nav) with a `text-primary` bold label. The body reserves the bar's height through `--app-bottom-inset` (see `CLAUDE.md`).
- **Active state:** top bar room link `bg-surface text-ink`; Atelier and the avatar get a `ring-2 ring-primary ring-offset-2 ring-offset-void`. Tab bar: active tab `text-primary font-semibold`, inactive `text-muted`. Never a color-coded fill on a room link — `primary` stays reserved for the CTA, the active tab label and focus.
- **Inactive:** `text-muted`, hover `text-ink`.
- **Wordmark:** Cinzel, `text-primary`, uppercase, `tracking-widest`.
- **Logo / app icons:** the impossible-triangle logo is drawn in `currentColor` (`components/ui/Logo.tsx`), so it follows the surrounding text color (`text-primary` where it is standalone). Generated assets (brand SVGs, favicon, PWA icons) are imperial-purple `#7d1453` on a solid stone `#eee5d8` ground — never transparent — and the PWA manifest `theme_color`/`background_color` is that same stone. See `CLAUDE.md` ("Logo = `currentColor` généré…") for the regeneration workflow.
- **CTA:** the "Atelier" link uses `button-primary`, the only saturated-violet surface in the nav.

### Toasts and state pages
- **Toast region:** one permanent `role="status"` live region (`aria-label="Notifications"`, `aria-live="polite"`) mounted by `ToastProvider` in a portal on `body`, empty when there is no toast. Full width with `inset-x-4` margins on mobile, centred `max-w-md` from `md`. It sits at `bottom: calc(var(--app-bottom-inset, 0px) + 1rem)` so it clears the mobile tab bar (the variable is 0 until that bar exists), on the `--z-toast` layer.
- **Behaviour:** the timer (3 s by default) is suspended while the toast is hovered or holds focus (e.g. its « Annuler » button) and resumes with the remaining time. The zone is exempt from the `inert` that open dialogs put on the rest of the app, so « Annuler » stays clickable and Tab-reachable with the inspector open. The update notice (`UpdateToast`) stacks at the top of the same zone, outside the live region.
- **Card:** `rounded-md border border-surface-raised bg-surface px-4 py-2 text-sm text-ink shadow-lg` — same tokens in day and night.
- **State pages:** `loading.tsx` (`RouteLoading`: pulsing logo in `text-primary` and « Chargement… », `motion-safe` only), `error.tsx` (`RouteError`: « Cette salle n'a pas pu s'ouvrir » and a primary « Réessayer »), `not-found.tsx` (« Salle introuvable », link back to the Exposition) and `global-error.tsx` (own `<html>`, day theme, « Atrium est indisponible »). All use the `font-display` heading + `text-muted` paragraph + one primary button pattern.

### Profil (`/profil`, issue #196)
- **Structure:** under the `RoomTitle` plaque, one column (`max-w-3xl`) of six titled sections in a fixed order: Identité, Statistiques, Apparence, Catégories, Dodojo, Session. Each is a `ProfilSection` (`components/profil/ProfilSection.tsx`): `<section aria-labelledby>` + `h2` in Cinzel; the page layout is `ProfilLayout`. The accessible names « Statistiques », « Apparence » and « Dodojo » are exact (e2e find the regions by name).
- **No panel:** content sits straight on the atrium veil; a thin engraved rule (`border-t border-engrave/25`) opens each section, with generous spacing (`gap-10`, `pt-8`). A translucent sheet behind the column is added only if captures show a legibility defect.
- **One primary per section:** at most one `Button variant="primary"` visible per section and per state. Identité: « Enregistrer » is the primary, the password change is folded in a `<details>` « Changer le mot de passe » with a `secondary` button. Catégories: « Ajouter ». Dodojo: « Connecter Dodojo » or « Synchroniser maintenant ». Session: `secondary`.
- **Avatar:** always purple (`AVATAR_CLASSES` = `bg-primary text-on-primary`, `lib/profile.ts`), on the profile and in `AppNav`; never a type colour.
- **Statistiques:** a single view, no tabs. Three key figures in Cinzel (cartes créées, cartes archivées, h investies), then HTML horizontal bars (`StatBars`) by rarity (SR→LR) and by category. The bar is decorative (`aria-hidden`, `bg-primary` on a `bg-primary/15` track), the value is always written as text at the end of the row. No archived card: the figures show 0 and a sentence replaces the bars.
- **Catégories:** one responsive list, mobile and desktop (no table). Row = name (`min-w-0 break-words`, `text-muted` when inactive), type chip (`bg-type-x` fill + `text-type-x-ink` + `TYPE_ICONS` icon), « active » switch, « Supprimer » (`quiet` `danger`). The switch is a `role="switch"` button, a 44 × 44 px target outside the `Button` primitive (it is a state control, not an action).

## 6. Do's and Don'ts

### Do:
- **Do** give every signed-in page the atrium backdrop (day or night image under the `veil`, [issue #186](https://github.com/ouro84/atrium/issues/186), §2 "The atrium decor"), and keep `void` as the flat ground of the entry pages (login, reset, `/offline`) until [#197](https://github.com/ouro84/atrium/issues/197) redoes them. Panels (`bg-surface`) stay opaque on the backdrop, and no texture ever goes on an interface panel: textures are for the room title plaque and, later, objects (shelves, #191).
- **Do** let the card type give the colour (window edge, chip, stage diamonds, decor) and the rarity give the material (stone, steel, silver, lacquer): the material says the rarity, so no rarity or stage badge. Gold only on the LR (§5).
- **Do** size card text in `cqi` with a floor (no text under 10 px, 13 px for name and PV), and keep attacks whole on small cards (compact mode under 220 px, §5).
- **Do** put text on a type aplat in its `type-X-ink` twin, and keep every colour behind a token (Token-Only Rule, §2).
- **Do** use Cinzel for card names, screen titles, and short labels; Alegreya Sans for all prose.
- **Do** render the card back with the fixed `card-*` tokens, like the recto: an engraved back in the card's rarity material, identical in day and night (§5, [issue #153](https://github.com/ouro84/atrium/issues/153)).
- **Do** ensure touch targets ≥ 44px — 80% of usage is mobile, one-handed (per `PRODUCT.md`).
- **Do** respect `prefers-reduced-motion` on every animation — crossfade or instant alternative, already implemented for card hover and the skeleton pulse (the holo, PR b of #153, is frozen at its rest opacity: no demonstration, no tilt). No infinite decorative animation in a card grid: only loading indicators pulse.
- **Do** compute card progression at render time from `quests` — never store `current_progression`.
- **Do** keep the card recto on the fixed `card-*` tokens and the interface on the theme tokens (Fixed Card Rule, §2).

### Don't:
- **Don't** colour text with a type colour on `void`/`surface` (The Type Is Never Text Rule, §2), and don't write `text-white`, hex or `oklch()` literals in components.
- **Don't** use a mobile UI style that resembles Clash of Clans, PTCGP's battle screen, or any app with flashing buttons and HUD overlays.
- **Don't** use kanban columns, gray ticket-cards, or any list-based layout. Cards are objects, not tasks.
- **Don't** use Cinzel for quest instructions, lore paragraphs, or prose body copy.
- **Don't** use `border-left` greater than 1px as a colored stripe on any UI element.
- **Don't** use `background-clip: text` with gradients. Card names use a single solid color.
- **Don't** apply the same entrance animation to every section.
- **Don't** write quest progression or card stage inline in components — `lib/card-evolution.ts` is the single source of truth.
- **Don't** read `data-theme` or `prefers-color-scheme` in a component, and don't add a `dark:` variant: the theme lives only in the token values (`globals.css`). A component that needs a different look in night needs a new token, not a branch.
- **Don't** override `scrim`, `card-*` or `type-*` in the night theme, and don't build a veil on the card recto from a theme token (`surface`, `ink`).
