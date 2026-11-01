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
  # Gravure (#186), surchargée en nuit aussi : jeton conservé, plus utilisé (ex-filets gravés du Profil)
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
  cover: "6px"
  sheet: "2px"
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
- **Faded Purple** (`oklch(0.58 0.13 350)`, token `primary-dim`): The lighter sibling of `primary`, for glows and fallbacks (type-colour fallback in the inspector, celebration glow). Not a text colour (3.7:1 on `void`).
- **Danger Red** (`oklch(0.5 0.2 27)`, token `danger`): Error text (`role="alert"`) and destructive buttons. ≈ 5.3:1 on `void`, ≈ 6.2:1 on `surface`. Its text pair is **`on-danger`** (`oklch(0.98 0.01 80)`, ≈ 6.3:1) for `bg-danger` (ConfirmDialog). **Danger Red Dim** (`oklch(0.808 0.114 19.571)`, token `danger-dim`) is the hover border on delete affordances. It is never an aplat on a card.

### Fixed tokens (identical in day and night, never overridden)

- **Scrim** (`oklch(0.14 0.015 55)`, token `scrim`) and **On-scrim** (`oklch(0.98 0.01 80)`, token `on-scrim`, ≈ 18.8:1): The veil behind modals, the photo viewer, the fullscreen card and the reveal overlay, and the text on it. They never invert in the night theme: a modal backdrop is dark in both. Used with Tailwind opacity modifiers (`bg-scrim/40`, `text-on-scrim/70`) or `color-mix` in CSS modules.
- **Card paper / ink / muted** (`card-paper` `oklch(0.975 0.01 80)`, `card-ink` `oklch(0.25 0.02 55)`, `card-muted` `oklch(0.44 0.022 58)`): The recto of a card is a physical object, identical in both themes. `CardBase` uses only these three tokens for its paper and its text, never `surface`/`ink`/`muted`. Both text pairs are ≥ 4.5:1 on `card-paper` (14.9:1 and 7.3:1).
- **Card materials** ([issue #153](https://github.com/ouro84/atrium/issues/153), fixed like the rest of the recto, never overridden in night): `card-stone-hi/lo` (SR stone), `card-steel-hi/lo` with their text `card-steel-ink` and `card-steel-muted` (SSR steel), `card-silver-hi/lo` (UR silver wall), `card-lacquer-hi/lo` and `card-gold-hi`, `card-gold`, `card-gold-lo` (LR lacquer and gilt moulding), `card-plaque` (dark plaque of the full art), `card-full-ink` and `card-full-muted` (text on it), `card-glass` (DECK reflection), `card-window` (window background without an illustration) and, for the niche family ([issue #215](https://github.com/ouro84/atrium/issues/215)), `card-oculus` (the oculus light, warm gold) and `card-niche` (the niche's shadow ground). Text pairs checked by `lib/__tests__/design-contrast.test.ts`: `card-ink` and `card-muted` on `card-stone-lo`, `card-steel-ink` and `card-steel-muted` on `card-steel-lo`, `card-full-ink` and `card-full-muted` on `card-plaque` and on `card-niche`, `card-steel-ink` on `card-silver-hi` (UR title), each ≥ 4.5:1.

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

**Lifted rules.** The following rules of the previous system are **abandoned** by the identity rework: *The Gold Scarcity Rule* (the `gold` token is deleted; the celebration glows use `primary-dim`; the reveal halo and its brass literal are gone with the old reveal, #194; gold is back on the cards only as the LR gilt moulding and keystone (`card-gold*` tokens, #153 then #215), nowhere else), *The No-Cream Rule* (a warm stone ground is now the identity), and *The Type Ownership Rule (absolute)*: the type colour still drives the border, the badge and the glow, but it is no longer untouchable — holo and rarity may now dress the frame.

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

### The wall

Issue [#186](https://github.com/ouro84/atrium/issues/186), then the rooms of the "Cabinet des feuilles" (salles 0b, spec `docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md` §6). The photo backdrop of the atrium is gone: every page, **signed in or not** (`/login`, `/reset-password`, `/offline` included), stands in front of the same painted wall. `app/layout.tsx` mounts `<Wall />` (`components/salle/Wall.tsx`, a server component, static markup, `aria-hidden`, `data-testid="salle-wall"`) and `<IdlePause />` for every visitor; `AppNav` and `data-nav="tabbar"` stay signed-in only. `body` keeps `background-color: var(--color-void)`, visible while the textures load (`e2e/theme.spec.ts` checks it, with and without a session).

- **Layers** (`components/salle/Wall.module.css`, `position: fixed; inset: 0; z-index: -1; isolation: isolate; overflow: hidden`): a **badigeon** then a **plaster** grain (`Grain id="wall"`, placed by `lib/salle-grain.ts`; their opacity is already `--mat-badigeon-opacity` / `--mat-plaster-opacity` × the drawn factor, through `--g-op`), then one `::after` that stacks the daylight skylight `var(--mat-sky)` (`none` at night), a radial vignette darkening the edges (`mat-wall-edge`) and a darker floor (`mat-wall-floor`). Text stays legible on the darkened wall: `ink` and `muted` over `void` + floor + vignette at full alpha (the bottom corner, worst case) keep ≥ 4.5:1 in both themes (`design-contrast.test.ts`), hence the day `wall-edge` at `/ 0.14` and `wall-floor` at `/ 0.09` (prototype 0.2 and 0.12, where `muted` fell to 3.96:1; now 4.50:1, `ink` 9.26:1).
- **Static.** The wall never moves: no animation, no filter, no colour literal, no `data-theme` read (`Wall.test.tsx` checks the CSS). The life of the rooms is the **air** (light layers declared by each room, under its content, see `CLAUDE.md` "Mur et air des salles").
- **Theme follows the setting, not the system.** The wall reads only tokens and `--mat-*` variables, switched by the two night blocks of `globals.css` (textually identical, compared by `Wall.test.tsx`), so a forced Day on a phone in dark mode gets the day wall with no script.
- **Textures** (`scripts/gen-textures.mjs`, fixed seed, tileable noise, grey WebP with controlled loss, quality chosen by measurement per texture, #154): `public/textures/stone.webp` and `wood.webp`, 1024². Never edit the WebPs by hand: re-run the script (two runs give identical files). `lib/texture-placement.ts` (`texturePlacement(id)`, FNV-1a then mulberry32) draws position, scale (180–260 %) and rotation from an identifier. The card textures (`brushed`, `hatch`, [#153](https://github.com/ouro84/atrium/issues/153); `etch` and `stars` were removed by #215) come from the same script. The room materials (`public/salles/`) come from `scripts/salles/` (salles 0a).
- **PWA precache.** An explicit allow-list defined in `lib/offline-precache.ts` and read by `next.config.ts` (`PRECACHED_PUBLIC_FILES`, fed to `additionalPrecacheEntries` with the file hash as revision): since the Entrée (salles PR 4, [#197](https://github.com/ouro84/atrium/issues/197)) exactly two files, the paper of the entry ticket (`salles/tex/paper-N.webp`) and the vestibule lamp (`salles/lumiere/lamp.webp`), within a 150 KB budget (`lib/offline-precache.test.ts`). The `/offline` entry carries a revision derived from the build identity (`VERCEL_GIT_COMMIT_SHA`, else the git HEAD, else a random UUID) and the file hashes (`offline-v2-<hash>`): it changes at every deploy, so the precached HTML and its hashed chunks are always renewed together, with no manual bump. Offline, the wall falls back to `void` plus the vignette: the page text must stay readable on `surface` with no image at all. Every listed file must exist (`lib/__tests__/precache-list.test.ts`). (Serwist ignores `globPublicPatterns` as soon as `additionalPrecacheEntries` is set, hence an explicit list.)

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
- **States:** the **unavailable state is drawn, never an opacity** (salles 0b, `components/ui/Button.module.css`): `surface` paper, `muted` text (≥ 4.5:1), a `1px dashed` `border-input` rule, `cursor: not-allowed`, full opacity, hover included. It applies to `disabled` (except `aria-busy="true"`, which keeps its look with `cursor: progress`) and to `aria-disabled="true"` (the "double tap" pattern: the button stays focusable, `aria-disabled` stays `aria-disabled`). The optional `locked` prop adds a decorative 16 px stroked padlock before the label (`data-locked`) and disables nothing: the caller keeps `disabled` or `aria-disabled` and its guard (e.g. "Exposer" while the Exposition is full, room PRs). A `Link` styled by `buttonClasses()` has no unavailable state. `fullWidth` adds `w-full`. `type="button"` is the default, so a button without a `type` inside a form never submits — submit buttons pass `type="submit"` explicitly.
- **Square icon buttons** (trash, close): `variant="quiet"` with `min-w-11 px-0!` (the trailing `!` is Tailwind v4's important modifier: it beats `px-4` without relying on class order).
- **Outside the palette** (kept as is, with a reason): the buttons drawn over a scrim (`PhotoViewer`, the overlay buttons on photo tiles — `on-scrim` colours), the stage and content tabs (`role="tab"`, `min-h-11`), the file-input label of the journal (its disabled state is a class switch) and the `AppNav` / tab-bar chrome.

### Cards / Containers — CardBase (signature component)
The core unit; every other component serves it or references it. Reworked by [issue #153](https://github.com/ouro84/atrium/issues/153), PR a: a TCG template and static materials, then by [issue #215](https://github.com/ouro84/atrium/issues/215), PR a: the **niche family** on the recto (grid state). **The type gives the colour, the rarity gives the material.** The following earlier rules are **undone**: the absolute Type Ownership Rule (the type keeps the chip, the stage diamonds, the progress bar and the decor; since [issue #215](https://github.com/ouro84/atrium/issues/215) it no longer colours the window edge, which has none), the Gold Scarcity Rule (gold is now reserved for the LR: the gilt moulding and keystone, #215), the body tint at 15 % (replaced by the material), the fixed 50 % art zone (replaced by the full art of UR and LR), the rarity and stage badges (the material says the rarity, the diamonds say the stage) and the DECK "milky frost" veil (replaced by a glass layer).

- **Aspect ratio:** 5:7 (`aspect-ratio: 5 / 7`). The `article` is the **container** (`container-type: inline-size`); everything inside is sized in `cqi` (1 % of the card width), so a card scales as one object from a 170 px thumbnail to a 320 px grid card. Corner radius `4.6cqi` on `.face` (`cqi` is not resolved by the container itself).
- **Structure:** one `div.face` of absolutely positioned layers, in this order (the PR b and c contract). SR, SSR: `mat`, `win` (illustration window), `niche` (the alcove moulding and shelf, pure CSS), `shine` (holo layer, SSR only in practice), `title` (name and PV), `origin`, `foot` (type chip and stage diamonds, attacks, lore, progress bar, archive seal), `glass` (DECK), `glare`. UR: `mat` (holding `urSun` then `urRays`), `win`, `urNiche` (SVG door), `nicheLit`, `plaque`, `title`, `origin`, `foot`, `glass`, `glare`; **no `.shine`**. LR: `mat`, `win` (decor only), `lrBeam`, `lrNiche` (SVG architecture), `nicheLit`, `lrKeyLit`, `lrStatueFrame` (only with a cut-out: `lrStatueWrap > img.lrStatue`), `shine` (relighting of the decor), `plaque`, `title`, `origin`, `foot`, `glass`, `glare`. The old corner emblem, `frameGlint` and the top veil of #153 are gone. No 3D transform on `.face` in the grid (one GPU layer per card would be too costly): the tilt exists only under `.holoLive` (see "Holo" below).
- **Two templates.** *Standard* (SR, SSR): an arched alcove window (`border-radius: 43.5cqi 43.5cqi 1.2cqi 1.2cqi`) in a 6.5cqi frame, **with no type-coloured edge** (the type stays readable through the chip, the stage diamonds, the progress bar and the decor); title above, origin, chip, attacks and lore below. *Full art* (UR, LR): the window is a full-height arched **door** (`inset: 24cqi 6cqi 0 6cqi`, radius `44cqi`, open to the bottom edge), the creature is drawn in the arch (UR: 96 % × 64 %) or, on the LR, as a statue outside the window; a dark `card-plaque` plaque sits **inside the niche** (`left/right: 6cqi`, `bottom: 0`, 46 % high, opaque under the foot, present even without an illustration so the text stays legible), the foot is inset to 10cqi, and the text is `card-full-ink` / `card-full-muted`.
- **Materials by rarity** (all tokens `card-*`, fixed in day and night; no grain, no dust). One shared arched niche, one light (the oculus, top left), one sign per tier:

  | Rarity | Template | Material |
  |---|---|---|
  | SR | standard | **stone alcove**: gradient `card-stone-hi` → `card-stone-lo`, `public/textures/stone.webp` multiplied at 32 % (**each card's veining placed by its id**, `--tex-x/y/scale/rotate`, `lib/texture-placement.ts`), inner filet; the window is an arched alcove edged by a one-step moulding made of `box-shadow` spreads (they follow the radius) and a shelf (`.niche::after`) |
  | SSR | standard | **steel door**: brushed steel (`card-steel-hi` → `card-steel-lo`, `brushed.webp` multiplied at 28 %, text in `card-steel-ink` / `card-steel-muted`); the alcove sits inside an engraved door frame running down to the foot (`.niche::before`, 126cqi high) with a pinstriped shelf; the reverse holo (`.shine`) stays on the frame |
  | UR | full art | **silver door with a radiating guilloché**: light silver wall (`card-silver-hi` → `card-silver-lo`), a 2° `repeating-conic-gradient` sunburst centred on the door (no brushing), a light bar (`urSun`) and lit rays (`urRays`) that turn around the door, **frozen in the grid** at −30° (`--lit-turn`) with the rays at 0.35 (`--ur-e: 0`); a silver moulding (`urNiche` SVG: bead, fillet in a gradient, extrados, two ink edges); title and origin engraved in `card-steel-ink` with a light relief |
  | LR | full art | **lacquer, gold, keystone, ray, statue**: polished black lacquer with a fine light edge, a double matt-gold moulding (`lrNiche` SVG, `card-gold` / `card-gold-lo`) with a keystone and its gem, an oculus **ray** (`lrBeam`, a fixed cone) lighting the niche, and the creature as a **statue breaking the frame** (`lrStatueFrame`, outside the window; **one single cut-out image in the grid**); title and origin back on the left (7cqi) |

  **Gold, keystone, ray, statue: LR only.** The geometry is `components/card/niche-geometry.ts` (pure): paths and shape masks in a 100 × 140 viewBox, i.e. **1 unit = 1cqi** because the face is always 5:7. The moulding highlight (`.nicheLit`) and the lit keystone (`.lrKeyLit`) are cut by **shape masks** (SVG data-URIs set as the variables `--niche-mask` / `--lr-key-mask` on the `article`): shapes, not textures, so the "textures in luminance, never `mask-image`" rule stands. Every card that renders `.nicheLit` carries `--niche-mask` (without a valid mask the layer would cover the whole card). Gradient stops go through classes (`urStop0|1|2`, `lrStop0|1|2`) because an attribute `stop-color` does not read `var()`; gradient ids come from `useId`, one per card. **Driver variables** (`--lit-turn`, `--lr-e`, `--ur-e`, `--lr-ox`, `--lr-a`) are declared as **grid constants** on `.rarUR` / `.rarLR`; PR b replaces them with the pointer formulas and adds the live layers. Tokens: `card-oculus` (the oculus light) and `card-niche` (the niche's shadow ground), fixed day and night.
- **Type chip and diamonds:** the chip is a `{type-color}` aplat with `{type-X-ink}` text, never type-coloured text; three diamonds show the stage (`base` 1, `nv1` 2, `nv2` 3 lit in the type colour), decorative (`aria-hidden`). The card `aria-label` keeps the exact format `{name} — {Type}, {rarity}, {hp} PV` (e2e tests depend on it).
- **Type scale (`cqi`, with a floor).** Name `max(13px, 5.7cqi)` with `letter-spacing: 0.05em` and `line-height: 1.2` compensated by `margin-block: -0.08em` (no accent or descender clipped), the same on the four rarities so a long name such as "Coupefer Impérial" fits whole; PV `max(13px, 5.7cqi)` (its "PV" label `max(9px, 3.4cqi)`), origin and lore `max(10px, 3.5cqi)`, chip `max(10px, 3.3cqi)`, attack name `max(10px, 3.9cqi)`, damage `max(12px, 5.4cqi)`. Under 220 px the name is `max(10px, 4.4cqi)`; **under 170 px it is 9 px with no letter-spacing, the PV 10 px and the name/PV gap 4 px**. **No text below 10 px, with one documented exception validated by the owner: the card name under 170 px (9 px)**, nothing else goes below 10 px. A long name still ellipsizes (`title` carries the full name) and the PV never wraps.
- **Small cards (compact mode).** Under **220 px** of card width (container query `max-width: 219.98px`: the 2-column mobile grid, about 170 px, and the conservation sheet's card on a phone, 206 px; 272 px from `md`, standard mode): lore and origin are hidden, **attacks are always shown whole**, and the chip, attacks and progress bar sit in flow at the bottom (`.foot`), never absolutely positioned in `cqi` (the px floors make `cqi` positions too tight at 170 px). Under 320 px the lore is capped at 2 lines; under 300 px the foot gap is `max(3px, 2cqi)` and an ARCHIVED card's lore is 1 line (worst case without overlap: origin, two attacks, seal). `.foot` is a flex column in every mode; `overflow: hidden` never cuts an attack.
- **Without an illustration** (generation failed, RG-10): SR and SSR keep a window gradient derived from the type colour (`color-mix(… {type-color} 55% …, card-window)`); the **LR window is the shadow ground `card-niche`** (the ray stays at 0.4, the keystone and the plaque are there); no `<img>`, and the text stays legible in both templates (the plaque is always there in full art). With only a raw illustration (no cut-out), `object-fit: cover` fills the window, the LR shows no statue (no `lrHasStatue`, ray back to 0.4) and the plaque keeps the text readable.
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
  | `static` (default) | grids (Exposition, Réserve, Panthéon), card-lab by default | no listener, no tilt, no animation. The **niche family in its grid state** on every rarity (SR alcove, SSR door, UR door at its frozen light, LR ray, keystone and statue), plus the SSR reverse holo frozen at the rest opacity; no `.glare` |
  | `demo-repeat` | inspector preview | a demonstration 0.6 s after opening, then another **10 s after the end** of the previous one; no pointer tilt. SSR, UR and LR only (SR: nothing). Suspended while the tab is hidden, the card is flipped or the fullscreen view is open (resumes 10 s later, never a burst); off under `prefers-reduced-motion` |
  | `interactive` | fullscreen view | one demonstration on opening, then the reflection follows the pointer (spring), slow return to rest 500 ms after the pointer leaves. All rarities (SR: a soft glare only). Suspended while the card is flipped |
  | `demo` | Atelier reveal | one demonstration, started at the final state (paused while the card waits behind the engraved plate and while it turns over). See "Atelier reveal" below |

  **No infinite loop in a grid; in the inspector, a demonstration every 10 s, suspended as above.** `prefers-reduced-motion`: no demonstration, no tilt, the card frozen at the rest opacity in every mode.
- **Tilt only when live.** `.holoLive .face { transform: rotateY(var(--rx)) rotateX(var(--ry)); will-change: transform }` (the card keeps its `perspective: 760px`): never in `.holoStatic`, so a grid does not create one GPU layer per card. `.holoInteractive` adds `touch-action: none; cursor: grab; user-select: none`.
- **Textures in luminance, never `mask-image`; no grain.** `public/textures/hatch.webp` (512², fine hatching, SSR) comes from `scripts/gen-textures.mjs` (fixed seed, two runs give identical bytes) with `stone`, `wood` and `brushed` (`etch.png` and `stars.png` of #153 are removed with the UR and LR holos). They sit in `background-blend-mode` / `mix-blend-mode` stacks. The only masks are gradients (SSR frame, UR half-light and rays, LR statue frame fades, held ray cone and haze) and the **shape** masks of the niche moulding and keystone (SVG data-URIs, see "Materials by rarity").
- **Radial gradients in % of the element, never `cqi`** (size or position): a Chrome resolved the `cqi` of a mask `radial-gradient` against the iframe width (the keystone hole slid down onto the creature). `CardBase.module.css.test.ts` fails if a `radial-gradient(` contains `cqi`.
- **Layers by rarity** (colours are the fixed `--color-card-holo-*` tokens, `color-mix` of `card-full-ink` and `scrim` for whites and blacks, no literal):
  - **SR**: no reflection. In the fullscreen view only, a soft `.glare` in `soft-light`.
  - **SSR**: `.shine` limited to the **frame** (a two-layer `mask` in `exclude` removes the illustration window; the mask follows the window height: 66cqi, 69cqi between 220 and 320 px, 72cqi in compact mode): fine hatching, radial and diagonal gradients and a rainbow, `color-dodge` with a `brightness(0.48) contrast(1.35)` filter, plus the `overlay` `.glare` of #153.
  - **UR**: **no `.shine`, no `frameGlint`**. The light bar, the lit rays and the moulding highlight are fixed layers turned by `--lit-turn`. Held (#215, PR b): `--ur-e = clamp(0, (op − 0.28) / 0.72, 1)` (0 in the grid and at rest, 1 when the card is held) lifts the half-light (`0.6 → 1`), the guilloche rays (`0.35 → 1`), the white core of the bar and the moulding highlight (`0.55 → 1`), and `--lit-turn = clamp(−64°, −30° + (rx − ry) × 2, +40°)` swings the bar so it always crosses the top of the arch (sweep −64 / −51 / −30 / −9 / +12°). Masks are fixed and their **children** rotate (squares of 180cqi). The `.glare` is a neutral `soft-light` reflection (`calc(var(--op) * 0.5)`) that only lightens, because the old `overlay` glare with a dark edge dimmed the wall behind the steel-ink title below 4.5:1.
  - **LR**: no star fields, no golden glare. In the grid: a `soft-light` **relighting of the decor** (`.shine`: the ray cone and a floor spot, clipped to the niche), the ray, the statue in frame break; the `.glare` is a neutral `soft-light` at `calc(var(--op) * 0.26)` so the room stays dark around the ray. **Held** (#215, PR b) one driver `--lr-e = clamp(0, (op − 0.28) / 0.72, 1)` and a bounded `--lit-turn = clamp(−58°, −30° + min(0, (rx − ry) × 1.4) + max(0, (rx − ry) × 3.5), +55°)` (gain 1.4 on the left so the highlight never reaches the foot of the pilaster, the beam or a frame-break horn) drive: **the room goes dark** (`.lrHaze`, a 60 % scrim outside the ray cone and a light air inside, **under** the statue; the lacquer outside the arch takes a 34 % scrim × `--lr-e` through `.mat::after`, masked under 19cqi so the title, PV and origin are never darkened; the gilt moulding only drops to 0.9); **the statue in chiaroscuro** (`.lrStatueShade`: `brightness(0.58)` at `--lr-e`; `.lrStatueLit`: `brightness(1.4) contrast(1.08) saturate(1.1)` under a fixed conic cone on `.lrLitPivot`, rotated and opened by `--lr-rot` / `--lr-sx`, the image applying the exact inverse transform to stay registered; a 5 % step forward `scale(1 + --lr-e × 0.05)` and a near parallax); **the ray opens** (`--lr-sx` 1 → 1.7, the beam from 0.6 to 1, the apex follows `--lr-ox = max(2 %, --px × 0.9 − 20 %)`, the axis `--lr-a` is clamped to 120-145°, floor spots follow `--lr-floor-x`); **a 72° highlight runs on the gold** (`.nicheLit::after`, white core of 14°, cross-faded with the grid highlight) with a **bloom** (`.lrBloom`) and the **keystone catches fire** (`.lrKeyLit`: opacity `0.15 + --lr-e × (0.25 + 0.6 × --lr-k)`, `--lr-k = clamp(0, (cos(--lit-turn) − 0.6) × 2.5, 1)` inside `@supports (scale: cos(0deg))`; the fallback without `cos()` is mid-fire when held). **The statue and its two copies, the haze and the bloom are mounted only when `holo !== 'static'`** (one cut-out image per LR in a grid); without a cut-out (RG-10) there is no statue, copy or haze and the ray stays capped at 0.4. The statue fades with the decor during an evolution (same `.artImagePrev` / `.artImageEntering` classes; no fade under reduced motion). Only `transform` (`translate`, `rotate`, `scale`) and `opacity` vary; **no gradient reads the pointer or a driver**; `will-change` only under `.holoLive`.
  - **Reduced motion, held UR and LR**: the hook then writes `holoVars(35, 25, 0.28)`, so `--rx` is −4.29deg and `--ry` 7.14deg (not 0): without the dedicated `@media (prefers-reduced-motion: reduce)` block the highlight would sit at −46° (LR) / −52.9° (UR). The block freezes `--lit-turn: -30deg`, `--lr-e`, `--ur-e` at 0, `--lr-ox: 11.5%` and `--lr-a: 132deg`, removes the parallax of the statue and decor, and sets the lit copy without compensation (it stays mounted at 0.55, as in the prototype). It must stay **after** the rules it overrides (same specificity). In the grid the LR layers whose driver is 0 (`.mat::after`, `.nicheLit::after`, the held relighting) are `display: none`.
- **Text above the effects.** Layer scale: niche 2, mouldings, highlights and the LR bloom 3, statue, LR room haze (just before the statue, which passes in front) and `.shine` of the SSR 4, plaque 5, text (`title`, `origin`, `foot`) 6, glass 9, glare 10. **No coloured layer passes over the text**; the only layer above is `.glare`, in `overlay` / `soft-light` at low opacity. `CardBase.module.css.test.ts` checks the z-index order.
- **Perf note.** `mix-blend-mode` and `filter` on a static `.shine` are painted once per card; the live modes touch only `transform` and the variables. Under 200 px (compact mode) the effects keep the same layers.
- **Reveal.** See "Atelier reveal: the engraver's cabinet" below.

**Rejected earlier (still true).** A WebGL spike (react-three-fiber, a Fresnel-lit plane overlaid on the DOM card, driven by real device tilt) measured 53-54 fps on desktop and 32-33 fps on a 4×-throttled mobile profile, below the 45 fps bar that was the non-negotiable criterion; `three` and `@react-three/fiber` were removed. And a trap kept from that era: `getComputedStyle`, `THREE.Color` and `canvas.fillStyle` do not normalise `oklch()` to `rgb()`; to read a CSS Color 4 value as sRGB, paint a pixel and read it back.

### Card back (CardBack)
- **The back is the recto's niche, turned around** (`components/card/CardBack.tsx`, [issue #153](https://github.com/ouro84/atrium/issues/153) PR c, then [issue #215](https://github.com/ouro84/atrium/issues/215) PR c; class `rarSR|rarSSR|rarUR|rarLR` on `.plate`, placement from `texturePlacementStyle(card.id)`, same veining as the recto). It takes the recto's material by rarity and engraves the recto's round-headed arch full height (bead r 42 and fillet r 44, centre (50, 50), SVG viewBox 100 × 140 = 1 cqi per unit, `components/card/back-geometry.ts`) into it, with a hollowed niche (floor, shadow cast from the top-left edge, light edge at the bottom-right). The Atrium logo stands on the sill as a low relief (light top-left, drop shadow bottom-right), the word ATRIUM engraved under it; the lore sits on an inscribed tablet at the foot. The sill is the tablet's `border-top`; the tablet is sized by its content (floor: sill at y 82, the recto's horizon; worst case: y ≈ 55) and the registers are centred, separated by a short engraved rule. No type colour: the back says nothing about the card but its rarity. It replaces the old verso, which followed the theme (`surface`/`ink`, [issue #55](https://github.com/ouro84/atrium/issues/55)): **the back is a physical object like the recto, identical in day and night** (`card-*` tokens only, no `data-theme` rule; `CardBack.test.tsx` reads the CSS).
- **One sign per rarity.** SR bare arch; SSR arch plus a door jamb (steel band between two grooves, down to the foot); UR guilloché rays around the statue (inline `mask-image`, `BACK_RAYS_MASK`); LR double gold moulding cut by a keystone with a gem, plus a frozen glint (`.keyGlow`). Gold and keystone are LR only.
- **Inks.** SR and SSR in their material's own ink, no purple anywhere (the back's purple token is deleted); UR word ATRIUM in `steel-ink` on a polished-silver niche floor; LR `card-full-ink` / `card-full-muted` / `card-gold-hi`.
- **Lore:** Base always; Nv. 1 and Nv. 2 only when reachable (`isStageReachable`), real text when unlocked (`isStageUnlocked`), else "Verrouillé — atteins le niveau 1." / "… niveau 2." Each paragraph starts with its stage label (small caps). The lore is clamped visually (3 lines, 2 in compact mode under 220 px) with `-webkit-line-clamp`; an inscription is never cut mid-line, a long lore makes the sill rise instead; the full text stays in the DOM.
- **Material variables** on `.plate` (`--back-ink`, `--back-muted`, `--back-accent`, `--back-word`, `--back-rule-color`, `--back-hi`, `--back-shade`, `--back-floor`, `--back-recess`, `--back-sill-hi`, `--back-sill`, `--back-sill-lo`, `--back-cartouche-bg`, `--back-tablet-lip`) are set per rarity. **Composition variables** at the top of `.back` (`--back-logo-size` 30 cqi, 32 cqi in SR and SSR, 18 cqi in compact mode; `--back-cartouche-side` and `--back-cartouche-bottom`; `--back-sill-h` 2.2 cqi, 1.8 cqi in LR; `--back-tablet-min`): iterate on the look by changing these, not the rules.
- **Rules.** Radial gradients use `%` of the element, never `cqi` (test); the back is static (no animation or transition, test); text contrasts are composed over the translucent tablet and niche layers in `design-contrast.test.ts`. Check the look on `/dev/card-lab` ("Montrer le dos", then "Dos : pire cas").
- **Flip mechanic:** `rotateY(180deg)` on a `perspective: 1200px` scene, 500ms `cubic-bezier(0.16, 1, 0.3, 1)`. Assert on `aria-pressed`, never on visibility — `backface-visibility` is unreliable in jsdom/Playwright (see `CLAUDE.md`).
- **Measurement hooks.** `data-part` attributes (`plate` with `data-rarity`, `arch`, `logo`, `wordmark`, `cartouche`, `label`, `lore`, `keyGlow`) let the Atelier reveal engrave the real back where it stands. They carry no style.

### Atelier workbench: the engraver's desk

The Atelier page ([issue #194](https://github.com/ouro84/atrium/issues/194), PR c) is no longer a form: it is the **workbench** (`components/atelier/etabli/`, `Etabli`) where the card to come is set up on a **witness plate** (`EtabliPlate`, the future card's back, which fills in as the user answers: type badge, HP, rarity bevel and "◇ LR ◇") and an **engraving order** sheet (`EtabliSheet`, a real `<form>`: title, category, rarity, exact hours, creature family and register, "Consignes au graveur"). Submitting ("Graver la carte") hands the witness plate off to the engraver's scene, so the cabinet never changes between the two.

- **Same room as the reveal.** The cabinet (`CabinetWall`) is shared with `RevealScene`: lime plaster, festoon, lamp. It is **dark in both themes**, so the room title is an `<h1>` + subtitle `<p>` in `on-scrim`, not `RoomTitle` (whose theme tokens would put dark ink on a dark wall).
- **Desk tokens** (`app/globals.css`, `@theme static`, **fixed day and night, never in the night blocks**; pairs in `design-contrast.test.ts`): `--color-reveal-desk` (top of the sheet), `-desk-mid`, `-desk-dim` (middle and bottom of the sheet gradient), `-desk-2` (option hover), `-desk-field` (field ground), `-desk-rule` (rules), `-desk-muted` (secondary text); `--color-reveal-mark` and `-mark-hi` (the gold lozenge of the chosen option, the error rule). The submit button uses `--color-reveal-press` / `--color-reveal-on-press`, the **day** values of `primary` / `on-primary`: the button is identical day and night.
- **Layout** (`EtabliLayout.module.css`; height of the room = `100dvh` minus `--app-bottom-inset` and `--etabli-nav-h`, 65 px = the top bar's `h-16` + 1 px rule, to change together with `AppNav`). From 768 px the fixed cabinet starts under the top bar (`inset: var(--etabli-nav-h) 0 0`): the bar is not positioned since salles 0b, so a full-screen cabinet in the isolated root would paint over it. Its `CabinetWall` is pulled up by the same height, so the decor keeps the full-screen framing of the scene. The page's and the handoff's walls are `still` (no breathing, rest frame = the first keyframe), so the scene's wall, which starts its breathing at that frame, replaces them without a jump.
  - *Phone (< 768 px):* title, plate, sheet below; the sheet scrolls alone. The plate is large while the title is written; as soon as the user works in the sheet (focus, pick, tap) it shrinks to a **vignette** (`data-compact`) at the top right next to the title (badge, HP, rarity and title stay readable) and the sheet moves up. Tapping the vignette ("Agrandir la plaque pour modifier le titre") enlarges it and focuses the title. The shrink waits for the end of a pointer gesture (the click, or 400 ms after `pointerup` as a safety net), otherwise the click would land on whatever slid under the finger.
  - *Tablet (768 to 1279 px):* title above, plate left, sheet right; the plate is bounded by the remaining width. (The prototype put the title left of the plate; it did not fit.)
  - *Desktop (>= 1280 px):* title left, plate at the centre of the screen, sheet right; about 90 px stay free under the plate for the cartel hint.
- **Controls** are native controls dressed (radios, `range` + `number`, `textarea`), outside the `Field` primitives; targets >= 44 px, 16 px text below `md`. Rarity tiles are radios covered by their sigil (click the visible text).
- **Cartel hint.** Before the card exists, the reveal's cartel shows the hint built from the answers (`etabliHint`: type, and the forced rarity when there is one) in neutral ink, without seal; it cross-fades into the real cartel when the card arrives and is hidden on every step except composing.
- **Handoff** (`EtabliHandoff`). On a valid submit, a fixed `aria-hidden` layer at `--z-modal` + 1 (it takes pointer events and joins the dialog stack, so nothing else on the page, top bar and tab bar included, is reachable during the glide; back to `pointer-events: none` on arrival, so it never takes « Passer » from the overlay underneath) carries the wall, the witness plate and the cartel; the plate glides (FLIP, `transform` only, `cubic-bezier(.4, 0, .2, 1)`, 920 ms on phone, 950 ms on desktop) onto a ghost that has exactly the scene's geometry, then the engraver's plate fades in (360 ms) while the witness plate's marks fade out, and the layer removes itself. Reduced motion: no path, a 200 ms cross-fade.

### Atelier reveal: the engraver's cabinet

Chosen by the reveal contest ([issue #194](https://github.com/ouro84/atrium/issues/194), PR b; prototype rated 9/10, grooves narrowed by 30 % afterwards). The card is not summoned: it is **engraved, then turned over**. `RevealOverlay` keeps the container logic (wait for the decoded base illustration, 45 s ceiling); `RevealScene` stages it.

- **Story.**
  1. *Waiting, rarity unknown.* A dark cabinet: lime plaster, the festoon of a workshop lamp, the blurred print shop behind. A varnished, brushed copper plate. A pounced dotted pattern transfers the back's drawing, and the drypoint scratches the outline (V grooves, burr, an anisotropic lamp highlight). Status line: "L’Atelier compose ta carte…".
  2. *Rarity known.* The varnish clears in about 400 ms (the transfer first, then the rarity's material, with no moving front). The burin engraves the **real back** of that rarity (arch, logo, ATRIUM, cartouche, lettering, LR keystone). Then come inking, wiping and a raking light, while the plate sways under the lamp. Status line: "L’illustration de {name} est peinte…" (the card is named; never HP). When the Atelier workbench hands off (`entrance="continuous"`), the plate, shadow, festoon and chalk guide are already in place and do not fade in again, and the optional hint (type, forced rarity) shown in the cartel cross-fades into the real one. The **cartel** is inscribed under the plate: "{rarity} · {type}", with `SR — Facile`, `SSR — Technique`, `UR — Expert`, `LR — Maîtrise rare`. A seal is pressed for SSR, UR and LR.
  3. *Unveiling.* The current engraving finishes, a raking light passes (not on SR), and the plate (the back) turns over. The recto takes exactly its place. LR also gets a gold sweep, and the lamp rises one step for UR and LR. Click, tap or Escape jumps to the final state.
  4. *Final.* The card alone, flat, with the holo `demo` started once. Under the cartel: "Entrée au musée le {d}" (`toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })`). The status becomes screen-reader only: "Carte dévoilée : {name}". The WebGL context is released, and no loop or animation keeps running.
- **Durations** (`PLAN` in `lib/engraving/timeline.ts`, unveil start to end, ms):

  | Rarity | Finish engraving | Raking light | Turn over | Seal | Gold sweep | Date | End |
  |---|---|---|---|---|---|---|---|
  | SR | 0 + 320 | none | 740 + 620 | none | none | 1200 + 420 | **1640** |
  | SSR | 0 + 540 | 160 + 640 | 560 + 700 | 1180 + 340 | none | 1180 + 420 | **1620** |
  | UR | 0 + 640 | 180 + 760 | 700 + 760 | 1380 + 360 | none | 1380 + 440 | **1840** |
  | LR | 0 + 760 | 160 + 900 | 840 + 860 | 2200 + 420 | 1600 + 900 | 2200 + 460 | **2660** |

  SR finishes its cut fast and holds the inked back face-on for 420 ms before turning (the cut ends at 320 ms, the flip starts at 740 ms), so the finished back is actually read. Under reduced motion nothing turns: the back cross-fades to the recto in 360 ms (the reveal resolves at about 420 ms), and the plate is a still image computed once (`cpuRender`, same light).
- **Materials.** The plate takes the back's material by rarity (`MAT`): SR stone, SSR brushed steel, UR silver, LR lacquer with gold inking. The grooves are 70 % of the prototype's initial width (`SILLON_W = 0.7`). Wall, lamp, copper and inks are the fixed `--color-reveal-*` tokens, derived from `scrim`, `on-scrim`, `card-*` and `type-fire`. They are **identical in day and night**: the cabinet is always in shadow, like `scrim`. The status, date and cartel text pairs on `reveal-wall` are checked in `design-contrast.test.ts`.
- **Images.** `public/reveal/`: `plaster-hi.webp`, `plaster-lo.webp` and `feston.webp` are alpha masks from `scripts/gen-reveal-wall.mjs` (fixed seed; colour comes from the tokens). `atelier.webp` is a frozen Cloudflare image from the contest. None of them is precached.
- **Motion rules.** Outside the plate, only `transform` and `opacity` animate. The ambient breathing (the print shop at 47 s × 2, the festoon at 9.7 s × 9, both `alternate`) has finite iterations that cover the 45 s ceiling and is never `infinite`. It stops at the final state and under reduced motion.
- **Layout.** The column is the 5:7 plate plus the cartel, `--reveal-cw: min(320px, 90vw)`, scaled 1.06, then 1.24 from 900 × 760 and 1.36 from 900 × 860. On short screens the scale drops to 0.87 (height ≤ 640 px), 0.7 (≤ 540 px) and 0.58 (≤ 445 px, landscape phone), so the whole card and the button fit. "Passer" and "Continuer" sit centred under the cartel, clamped to `100% − 3.5rem` so they never leave the screen (on touch they are the only way out). Check it on `/dev/reveal-lab` and judge the material on a real GPU (see `CLAUDE.md`).

### Entrée: the ticket, the vestibule and the closed museum (`/login`, `/reset-password`, `/offline`, issue [#197](https://github.com/ouro84/atrium/issues/197))

The way in is a **perforated entry ticket** in front of a **vestibule**: one sheet hung in its light (the real `CardBack` of an LR card in a mat, never a screenshot), the word ATRIUM and the motto. On a phone the vestibule is on top and the ticket sits at the bottom, under the thumb; from 768 px they are two columns. The ticket is two pieces of paper joined by a line of perforations: a **stub** (decorative, `aria-hidden`: label, a constant number `N° 000417`, a pencil note, a stamp) and the **body** that carries the form. The stub **changes with the state**: `COMPOSTÉ` and a torn stub while signing in, `ENVOYÉ` once the reset link is sent, `DUPLICATA` on the reset page, `FERMÉ` offline. **Stamps are decorative** (`aria-hidden`, ink mask `--mat-ink`, colour `--color-mat-stamp`): the real state is always said by text in the body. The number is constant and never a date (the offline HTML is precached). Offline ("Le musée est fermé") the sheet is **off** (dark mat, no crown) and the lamp drops to 0.44 on desktop; the museum is dark, not broken. Light: one crown per sheet that breathes in `opacity` only (day sun square, night spotlight crown, the image comes from `--mat-crown-img`), plus the leaves (day) or the lamp and dust (night) in the margins of the wall, never under the text on the wall (at night the lamp falls from above, its box centred on the top edge and clipped there); reduced motion freezes the crown lit. Mobile-first, `min-height` never `height`, and nothing clipped around the form so a focused field stays reachable above the virtual keyboard.

### Exposition: the hung sheets (`/exposition`, issue #190)
- **Idea:** the show room of a drawing cabinet. Five sheets (the real `CardBase`, never redrawn) hang in a **cardboard mat** under their own ceiling spotlight; under each, a **paper cartel**, written in pencil, carries the next quest.
- **Mat** (`Mount`): board `mat-board` with two shadows (the spot's, sharp and short; the room's, wide and soft), a bevelled window (lit bottom and right, shaded top and left), 44 px of chrome in all. UR: pearl board and a dark fillet; LR: lacquer board with a light core. All tokens, so day and night come from their values.
- **Light:** pre-rendered images with alpha, never a polygon or a gradient. Night: the spotlight's **scallop** on the wall; day: a **sun pane** of the skylight. One **crown** per sheet breathes in opacity (night: also a slow drift); by day it is a second, leafy pane, a cloud passing in front of the sun. The aim of each lamp (offset, size, power) is drawn from the card id and moves the geometry, never a transform. Desktop night: three crowns (0, 2, 4); phone: only the current card's crown runs.
- **Dormant:** the lamp is out, the board falls into shadow, and a **slip** « Assoupie · N j » is taped to the top edge by a cloth hinge. Nothing touches the card: no veil, blur or desaturation.
- **Cartel:** project (two lines at most), a pencil line (« Prochaine quête » or « Lampe éteinte · une quête la rallume »), the quest (two lines), a 44 px round check in the type colour and one tick per quest. A check fills the ticks at once; the type colour pulses around the window and a toast names the quest once the server answers.
- **Layout:** one DOM. Phone: a snapping carousel, the neighbour peeking, arrows and one dot per card (a small disc of the type colour filled to the share of quests done, the current one ringed). From 768 px: columns driven by the container (2 from 600 px, 3 from 904 px, 5 from 1448 px), the last row centred, five slots always shown; a card is never under 220 px wide.
- **Drawer:** on a phone the « Prochaines quêtes » button opens a bottom sheet (`Dialog`, `void` background, rounded top corners) that stays open after a check.
- **Motion rules:** only `opacity`, `translate`, `rotate`, `scale` animate, keyframes in literals; reduced motion freezes the light at about 85 % of its crest (never off) and removes the pulse; the room pauses when the tab is hidden.

### Réserve: the folders (`/reserve`, issue #191)
- **Idea:** the consultation table of the cabinet. One **board-paper folder** per category (`mat-folder`, edge `mat-folder-edge`, a thinner sheet peeking out below for thickness), its tab sticking out above and carrying the category (`h2`) and a decorative count; the cards lie flat inside, each in a **crystal-paper sleeve** (`mat-tissue*`, a milky veil on the corners, static) with the project, a progress bar in the type colour, « n quêtes sur m » and the stage strip. A phone folder is a row you flick through (230 px sleeves, the next card peeks); from `lg` the folders sit side by side and their sleeves wrap.
- **Radii, deliberately outside `radius-sm`/`md`** (prototype `d/boucle-11`, folder grammar like the Profil notebook): **3 px** sleeve veil, **4 px** sort-menu entries, **6 px** folder body, sort menu and tab corner, **10 px** the tab's sloped corner (`6px 10px 0 0`). They belong to the folder, not to the UI scale.
- **Filters:** one row, phone included: the categories are the tabs of a binder (`radiogroup`, the chosen one raised to 48 px with a 3 px primary rule on top), the sort is a 44 px button with a menu (`menuitemradio`). Under 48rem the row scrolls with a fade on the right and reserves 44 px of end padding so the last tab stops short of the fade.
- **Light:** `RESERVE_AIR`, kept in the wall band to the right of the head, never on a card, a tab or the room line; no zone on a day phone. The intro is capped at 52ch so its text ends before the light.

### Panthéon: plates and plaques (`/pantheon`, issue [#193](https://github.com/ouro84/atrium/issues/193))
- **Idea:** the catalogue of a drawing cabinet. Each finished project has its own **plate**: the card (the real `CardBase`) on a sheet of paper, a printed **plaque** under it, a collection **stamp** in the corner. Nothing is redrawn and nothing moves inside a plate.
- **Paper:** four light papers `mat-sheet-1` to `mat-sheet-4`, drawn from the card id; text is `ink` and `muted` (pairs tested on all four in `design-contrast.test.ts`, both themes).
- **Out-of-text plates (UR, LR):** a dark paper (`mat-plate` or `mat-plate-2`, drawn from the id), text in `mat-plate-ink` / `mat-plate-muted`, rules in `mat-plate-rule`, a light inner rule and a faint outer one that lift the plate off the night wall. A pre-rendered **halo** (`halo.webp`, opacity `--mat-plate-glow`, a number) sits behind the card and a soft **raking light** (`mat-rake`, a radial gradient in `%`, top left) falls on the card area. Both are **static**; the gold of the LR is the card's own.
- **Plaque:** « N° n du catalogue · rarity » (the number is the **archive rank** over the whole collection, 1 = the oldest, independent of the sort and the filter), the project (`origin_title`, **omitted** when missing), « Achevé le » and « Durée » (omitted when a date is missing or inconsistent), the stages reached (Base, Nv. 1, Nv. 2: a `role="group"`, the last one current), and the only action: « Ouvrir la fiche ». Deleting lives in the inspector only.
- **Stamp:** « ATRIUM · CATALOGUE » round the ring and the year in the middle (`—` without a date), ink `mat-stamp` (`mat-stamp-ht` on dark paper) under the `--mat-ink` mask, rotated −12°. It is **not** the « Achevée » seal of the card. No `opacity` on the rule: the mask carries a 70 % solid layer, which is the floor the contrast test composes.
- **Grid:** one column on a phone, two from 48 rem, three from 64 rem, four from 88 rem. A card is never under 250 px wide on a phone, and the first plate's date and duration stay above the tab bar on a 390 × 844 screen.
- **Air:** none on a phone. On desktop, in the strip of wall to the right of the head and never over a plate, a text or the navigation bar: the linden sun (day, two draws that take turns in opacity) or, when the list shows only UR and LR, the leaf shadow; the lamp and its dust at night. At most six layers; lengths in `%` and `rem`.

### Inspecteur: the conservation sheet (`CardInspector`, issue [#195](https://github.com/ouro84/atrium/issues/195))

- **Drawer:** full-screen sheet on a phone, 740 px drawer on the right from `md` (`mat-rule-strong` rule, `mat-shadow-deep` cast shadow), `void` background; the backdrop is `scrim` at 40 % **without blur**.
- **Lapidary head:** overline « Fiche de conservation » (italic, `muted`), the name of the card's **real stage** in Cinzel 600 (`text-2xl`, `md:text-4xl`, tracking 0.08em, wraps anywhere), the project line (omitted when missing), then « ⋯ » and « × » at 44 px. No light ever sits behind the head.
- **Card and stages:** card 206 px (phone, compact) / 272 px (desktop) with a laid-sheet shadow; « Retourner » and « Agrandir » as quiet buttons; quests count « n / N quêtes cochées » with one tick per quest in the type colour; quiet stage tabs (`surface`, selected = `ink` + a `primary` bar, never a filled button); the stage note always says when the stage comes, what changes (name, illustration, legend), why an unreachable stage has no tab, and that HP and attacks never change.
- **One main action per state:** « Cocher la prochaine quête » (Exposition; sticky bar at the bottom on a phone), « Exposer » (Réserve), catalogue stamp and achievement line (Panthéon, read only). Dormant cards add the « Assoupie · N j » slip and a secondary « Remiser la carte ».
- **Quests:** open quests first, completed ones folded under « n quêtes terminées » (open by default in the Panthéon); the partition is frozen when the sheet opens.
- **Journal and viewers:** « Ajouter des photos » is secondary; thumbnails are dated prints. The photo viewer and the full-screen card sit on an **opaque** `scrim` (night whatever the theme); the full-screen card is sized on the free height (`min(100cqw, 100cqh × 5/7)`), commands never overlap it.
- **Light:** the study-table light lives under the card (Air, `INSPECTOR_AIR`): the linden sun on desktop by day, the lamp by night; nothing on a phone by day. The room's own air pauses behind any open dialog (`html[data-modal-open]`).

### Inputs / Fields
- **One primitive set:** `components/ui/Field.tsx` — `Field` (label, hint and error wired with `aria-describedby` / `aria-invalid`, ids from `useId`), `Input`, `Select`, `Textarea` and `CheckboxField`. A field-level error is `text-danger text-sm` with `role="alert"`; form-level messages (login failure, server error) stay a separate `role="alert"` paragraph.
- **One density:** `min-h-11`, `w-full`, `rounded-md`, `border border-border-input` (≥ 3:1, WCAG 1.4.11), `bg-surface`, `text-ink`, `px-3`; `Textarea` adds `py-2`. **`text-base md:text-sm`: 16 px below `md`**, so iOS Safari never zooms on focus. The compact 30 px filters are gone; to shrink a select inside a flex row use `w-auto!`.
- **Tones:** `surface` (default) and `inline` (`bg-void`, for in-place editing in `QuestEditor` / `QuestSplitPanel`, where the field sits on a `surface` row).
- **Focus:** `border-primary`, `outline: none` — a border-color shift, not a ring or glow. **Disabled:** `opacity-50`; **read-only:** `opacity-60`.
- **Label:** `font-display`, `text-xs uppercase tracking-wider text-muted`, always above the field (`Field`'s default `labelClassName`).
- **Checkbox:** `CheckboxField` keeps the 16 px box (`h-4 w-4`, `accent-primary`) and gives its `label` a 44 px tap zone (`inline-flex min-h-11 cursor-pointer items-center gap-3`). Where the row has its own layout (quests and sub-steps in the inspector) the enclosing `<label>` carries `min-h-11` instead, and the box is drawn at 22 px on tokens (`.check` in `CardInspector.module.css`: `border-input`, `primary`, `on-primary`; a quest with sub-steps keeps a real disabled `<input>`, dashed, with a padlock).
- **Destructive actions:** `Button variant="quiet" tone="danger"` (see Buttons); there is no raw `text-red-*` anywhere.

### Room head (RoomHead, RoomTitle)
- **Role:** the head of Exposition, Réserve and Panthéon (salles 0b, prototype `d/boucle-11` §9); the Profil's head is a `RoomHead` aligned on the notebook (`mb-6`, `md:px-[22px]`). `components/salle/RoomHead.tsx` (`RoomHead({ title, meta?, children?, className? })`, a `<header>`, not a `banner` landmark inside `<main>`) renders `components/ui/RoomTitle.tsx` then, when given, `children` in a side block (a status, an intro). The Atelier keeps its own heading ([#194](https://github.com/ouro84/atrium/issues/194)).
- **Style:** **wall text**, no plaque, no texture, no blend: the room line (`meta`, a `<p>` in italic `ink`, 13 px then 15 px from `48rem`) sits **above** the title (Cinzel 600, `letter-spacing: 0.08em`, `line-height: 1.05`, 28 px then 52 px from `48rem`, `ink` on the wall). From `48rem` the head is a row aligned at the bottom (`gap: 2.5rem`) and the side block takes the rest, after a `1px` `mat-rule-strong` rule on its left (`padding-left: 1.5rem`). Counters: Exposition "n/5 cartes actives", Réserve "n carte(s)", Panthéon "n carte(s) terminée(s)"; empty and error states show the title alone.
- **Rule:** the `h1` text is exactly the room name (`Exposition`, `Réserve`, `Panthéon`, `Profil`), one per page: the e2e specs find it by role and name. Static: no animation.

### Navigation
- **Desktop (`md` and up) — top bar:** laid on the wall (salles 0b), **neither sticky nor blurred** (a `backdrop-filter` over animated air layers would recompose every frame), `border-b border-mat-rule`, `h-16`, `px-8`, `gap-7`, hidden below `md`. Wordmark, the three rooms (Exposition, Réserve, Panthéon), the "Atelier" CTA and the profile avatar. **No sign-out here** — it lives in `/profil` (section « Session »). Every target is ≥ 44px tall (`min-h-11`, avatar `h-11 w-11`).
- **Mobile (below `md`) — tab bar:** no header at all. A fixed bottom bar (`nav` « Onglets »), `h-16` (4rem) plus `env(safe-area-inset-bottom)`, opaque `bg-surface` with a `border-t border-mat-rule-strong` rule, no blur. Five columns: Exposition, Réserve, **Atelier** (centre), Panthéon, Profil. Line icons (24px, `currentColor`, `components/ui/nav-icons.tsx`) above a `text-[0.8125rem]` bold label (`tracking-[0.02em]`). Atelier is a raised `bg-primary` / `text-on-primary` disc (`54 px`, `-mt-[22px]`, ringed by a 4 px `surface` halo and a `mat-shadow-deep` drop — a floating element, the one allowed shadow in the nav) with a `text-primary` semibold label. The body reserves the bar's height through `--app-bottom-inset` (see `CLAUDE.md`).
- **Active state:** top bar room link `text-ink` underlined by a 2 px `primary` bar (`after:` pseudo-element, inset 14 px, 6 px from the bottom), no fill; Atelier and the avatar get a `ring-2 ring-primary ring-offset-2 ring-offset-void`. Tab bar: active tab `text-ink` with its icon in `text-primary`, inactive `text-muted`. Never a color-coded fill on a room link — `primary` stays reserved for the CTA, the active underline, the active tab icon and focus.
- **Inactive:** `text-muted`, hover `text-ink`. Room links are Cinzel 600, `text-sm`, `tracking-[0.08em]`.
- **Wordmark:** a 26 px logo in `text-primary`, then « Atrium » in Cinzel 700, `text-ink`, `tracking-[0.22em]`.
- **Logo / app icons:** the impossible-triangle logo is drawn in `currentColor` (`components/ui/Logo.tsx`), so it follows the surrounding text color (`text-primary` where it is standalone). Generated assets (brand SVGs, favicon, PWA icons) are imperial-purple `#7d1453` on a solid stone `#eee5d8` ground — never transparent — and the PWA manifest `theme_color`/`background_color` is that same stone. See `CLAUDE.md` ("Logo = `currentColor` généré…") for the regeneration workflow.
- **CTA:** the "Atelier" link uses `button-primary`, the only saturated-violet surface in the nav.

### Toasts and state pages
- **Toast region:** one permanent `role="status"` live region (`aria-label="Notifications"`, `aria-live="polite"`) mounted by `ToastProvider` in a portal on `body`, empty when there is no toast. Full width with `inset-x-4` margins on mobile, centred `max-w-md` from `md`. It sits at `bottom: calc(var(--app-bottom-inset, 0px) + 1rem)` so it clears the mobile tab bar (the variable is 0 until that bar exists), on the `--z-toast` layer.
- **Behaviour:** the timer (3 s by default) is suspended while the toast is hovered or holds focus (e.g. its « Annuler » button) and resumes with the remaining time. The zone is exempt from the `inert` that open dialogs put on the rest of the app, so « Annuler » stays clickable and Tab-reachable with the inspector open. The update notice (`UpdateToast`) stacks at the top of the same zone, outside the live region.
- **Card:** an **inverted ink tile** (salles 0b, prototype `d/boucle-11` §14): `bg-ink text-void`, `rounded-md`, `min-h-[52px]`, message on the left (`flex-1 text-left`), a soft `mat-shadow-deep` drop; it enters with `toast-in` (opacity + translation, 0.3 s, `ToastProvider.module.css`, none under reduced motion). The action stays a `quiet` `Button` (44 px), underlined in `void` (`text-void!`, purple would be unreadable on ink). `void` on `ink` is the symmetric of the `ink`/`void` pair, ≥ 4.5:1 in both themes. `UpdateToast` keeps its own look.
- **State pages:** `loading.tsx` (`RouteLoading`: pulsing logo in `text-primary` and « Chargement… », `motion-safe` only), `error.tsx` (`RouteError`: « Cette salle n'a pas pu s'ouvrir » and a primary « Réessayer »), `not-found.tsx` (« Salle introuvable », link back to the Exposition) and `global-error.tsx` (own `<html>`, day theme, « Atrium est indisponible »). All use the `font-display` heading + `text-muted` paragraph + one primary button pattern.

### Profil (`/profil`, issue #196): the member's notebook
- **Structure:** `RoomShell salle="profil"` + `RoomHead` (title `Profil`, room line « Le carnet du membre »), then a notebook: a cloth cover (`--color-mat-cover`, `Grain kind="cloth"`, `max-w-[1080px]`, radius `cover` 6 px, `overflow-x: clip` because `hidden` would break the sticky contents) holding six sheets of paper in a fixed order: Identité, Statistiques, Apparence, Catégories, Dodojo, Session. `components/profil/profil-sections.ts` (`PROFIL_SECTIONS`) is the single source of order, titles, heading ids, Roman numerals, one-sentence intros and anchors. The accessible region names « Identité », « Statistiques », « Apparence », « Catégories », « Dodojo » and « Session » are exact (e2e find them by name).
- **A sheet** (`ProfilSection`, radius `sheet` 2 px; `cover` and `sheet` are notebook-only radii from the prototype, deliberately outside `radius-sm`/`md`): paper `--color-mat-sheet-1…4` picked by a hash of its id, a paper grain, a ring and a soft shadow; the title is Cinzel with a `3px double` rule under it (`mat-rule-strong`); the Roman numeral is a folio in the top-right corner on phones and sits left of the title from `md` (decorative, outside the `h2`); an italic one-line intro follows. Body text on a sheet is `ink` / `muted` / `danger` / `primary`, checked on the four papers in `lib/__tests__/design-contrast.test.ts`.
- **Contents:** a tab-like row on the cloth, sticky at `top: 1rem` from `md` (the top bar is neither sticky nor blurred), hidden below `md` (the sheets simply follow each other). Links are 44 px tall; the numeral is `aria-hidden`, so the link name is the title alone.
- **Light:** `PROFIL_AIR`, under the content (§2 air rule). Day: two lime-tree sun patches in the margins on desktop, **no zone at all on phones** (we remove light there, we never add motion); night: the lamp beside the notebook and drifting dust (phones: smaller, over the head). Never more than two layers visible per theme on desktop, three on phones. The window halo of the prototype is not ported (the wall already carries the skylight).
- **One primary per section:** at most one `Button variant="primary"` visible per sheet and per state. Identité: « Enregistrer »; the password change is a `<details>` « Changer le mot de passe » with a `secondary` button, **closed on phones and open on desktop** (second column). Catégories: « Ajouter ». Dodojo: « Connecter Dodojo » or « Synchroniser maintenant » (« Déconnecter » is `quiet` `danger`). Session: `secondary`.
- **Avatar:** always purple (`AVATAR_CLASSES` = `bg-primary text-on-primary`, `lib/profile.ts`), on the profile and in `AppNav`; never a type colour.
- **Apparence:** a three-column group « Thème »; the active choice is `border-ink bg-surface` with a tick (never a primary: a theme is a setting, not an action), the others `border-border-input text-muted`.
- **Statistiques:** a single view, no tabs. Three key figures on `bg-surface` cards (cartes créées, cartes archivées, h investies; a left column of 220 px from `md`), then thin HTML bars (`StatBars`) by rarity (SR→LR) and by category: name on the left, value in mono on the right, a 6 px track (`mat-rule`) filled with `ink` on its own line, so it reads at 320 px. The bar is decorative (`aria-hidden`, 2 % minimum when non-zero, 0 without a maximum: never `NaN%`), the value is always text. No archived card: the figures show 0 and a sentence replaces the bars.
- **Catégories:** one responsive list (no table); empty account: « Aucune catégorie pour l'instant. » instead of the counter and the list, the add form stays. Row = name (`min-w-0 break-words`, bold; `text-muted` when inactive), type chip, « active » switch (`role="switch"`, 44 × 44 px target, outside `Button`), a `quiet` `danger` icon button named « Supprimer <nom> » (`min-h-11 min-w-11`). The add form follows the list (name, element, « Ajouter »; one column on phones, `1fr 180px auto` from `md`).
- **Loading and error:** `ProfilSkeleton` (the cloth, four empty sheets with breathing blocks, `role="status"` « Chargement du profil… », `aria-busy`) and `ProfilError` (a `role="alert"` paper « Le carnet n'a pas pu s'ouvrir », one « Réessayer »). Neither mounts any air: no light passes over a message.

## 6. Do's and Don'ts

### Do:
- **Do** stand every page, signed in or not, in front of the wall (§2 "The wall"): badigeon and plaster, the skylight by day, a vignette; `void` stays the flat ground of `body` underneath. Panels (`bg-surface`) stay opaque on the wall, and no texture ever goes on an interface panel: textures are for room objects (mats, folders, plates…).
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
