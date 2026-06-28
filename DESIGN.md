<!-- SEED: re-run /impeccable document once there's code to capture the actual tokens and components. -->

---
name: Atrium
description: Gestionnaire de projets gamifié — cartes TCG générées par LLM qui évoluent avec tes quêtes
colors:
  bg-void: "oklch(0.08 0.015 270)"
  surface: "oklch(0.12 0.018 270)"
  surface-raised: "oklch(0.16 0.020 270)"
  ink: "oklch(0.92 0.008 270)"
  muted: "oklch(0.55 0.012 270)"
  primary-violet: "oklch(0.58 0.210 278)"
  primary-violet-dim: "oklch(0.38 0.180 278)"
  accent-gold: "oklch(0.75 0.175 55)"
  type-metal: "oklch(0.72 0.018 220)"
  type-earth: "oklch(0.62 0.120 62)"
  type-plant: "oklch(0.55 0.145 145)"
  type-fire: "oklch(0.58 0.185 35)"
  type-water: "oklch(0.48 0.125 210)"
  type-lightning: "oklch(0.78 0.175 90)"
typography:
  display:
    fontFamily: "Chakra Petch, system-ui, sans-serif"
    fontSize: "clamp(1.5rem, 4vw, 3rem)"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Chakra Petch, system-ui, sans-serif"
    fontSize: "clamp(1.125rem, 2.5vw, 1.75rem)"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "clamp(0.875rem, 1.5vw, 1rem)"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "0"
  label:
    fontFamily: "Chakra Petch, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0.06em"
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
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "40px"
  2xl: "64px"
---

# Design System: Atrium

## 1. Overview

**Creative North Star: "The Aurora Reliquary"**

Atrium is a cabinet of precious, living things. The interface is a void — deep, near-black, with just enough violet breath to feel inhabited. Against this void, cards are not displayed; they are revealed. Each one catches light differently depending on its rarity and state. The Shiny card is not a badge; it is an aurora event. The void makes the light possible.

The references are Pokémon TCG Pocket (card-art as the product), Diablo IV (dark-world UI where every element earns its presence through material and glow), and Criterion Collection (editorial restraint in service of precious content — packaging that knows when to disappear). The system rejects the SaaS dark mode aesthetic of slate-gray surfaces and violet accent buttons that reads as "Linear with the theme changed." The UI chrome must become invisible. Only the cards speak.

The full palette exists for one reason: each card type (METAL, EARTH, PLANT, FIRE, WATER, LIGHTNING) has its own identity. The type color is the card's soul. The UI system — primary violet and gold — is the reliquary. The type colors are what's inside.

**Key Characteristics:**
- Near-void dark background that recedes completely
- Cards as the only light source — every glow, shimmer, and color belongs to the card
- Choreographed transitions: state changes are moments, Shiny is a ceremony
- Full type color system: card type determines the card's chromatic identity
- Chakra Petch for display and labels: arcane, condensed, legible at small sizes
- Mobile-first proportions: touch targets ≥ 44px, one-hand reachability on key actions

## 2. Colors: The Reliquary Palette

The palette has three layers: the void (structural), the reliquary system (UI), and the type spectrum (card identity).

### Primary (Reliquary System)

- **Void** (`oklch(0.08 0.015 270)`): The app background. Near-black with the barest violet hint — enough to feel like a material, not a void. Used everywhere as the base surface.
- **Surface** (`oklch(0.12 0.018 270)`): Panels, drawers, card backs before reveal. Slightly lifted from void.
- **Surface Raised** (`oklch(0.16 0.020 270)`): Interactive containers on hover, active states. The highest structural layer.
- **Primary Violet** (`oklch(0.58 0.210 278)`): The UI's active signal. CTAs, active navigation, progress fills, quest checkmarks. Luminous, not bruising.
- **Primary Violet Dim** (`oklch(0.38 0.180 278)`): Inactive states, disabled UI, borders on structural elements.

### Secondary (Gold — The Holographic Signal)

- **Accent Gold** (`oklch(0.75 0.175 55)`): Reserved for rarity signals. The Shiny shimmer, LR card borders, holographic overlay tints. Also used for the single XP/progress accent. Its rarity on screen is the point — the moment gold appears, something precious is happening.

### Neutral

- **Ink** (`oklch(0.92 0.008 270)`): All body text. Near-white with a sub-perceptual violet tint. Contrast ≥ 13:1 against void.
- **Muted** (`oklch(0.55 0.012 270)`): Metadata, secondary labels, caption text. Contrast ≥ 4.5:1 against void.

### Tertiary (Type Spectrum)

Each card type has one color. The type color is used for the card's accent border, type badge, and evolved glow. It is never used for UI chrome.

- **METAL** (`oklch(0.72 0.018 220)`): Steel-cool silver
- **EARTH** (`oklch(0.62 0.120 62)`): Warm ochre
- **PLANT** (`oklch(0.55 0.145 145)`): Verdant green
- **FIRE** (`oklch(0.58 0.185 35)`): Ember orange-red
- **WATER** (`oklch(0.48 0.125 210)`): Deep teal
- **LIGHTNING** (`oklch(0.78 0.175 90)`): Electric amber

### Named Rules

**The Gold Scarcity Rule.** Accent gold appears on ≤ 5% of any screen. It signals only rarity (LR border, Shiny glow, gold HP pip at 100%). Never use it for decoration, hover states, or any structural UI element. If gold appears for an ordinary reason, it stops meaning anything.

**The Type Ownership Rule.** Type colors belong to cards, not to the UI. A FIRE card may have ember borders and a warm glow. The navigation bar, modal backdrop, and progress bar are never ember. The reliquary does not take on the color of what it holds.

**The Void Rule.** The background is `bg-void`. It does not shift color per screen, per card, or per state. The UI chrome is one material. Cards are a different material placed on top.

## 3. Typography

**Display Font:** Chakra Petch (Google Fonts, `condensed` axis available)
**Body Font:** Onest (Google Fonts)
**Mono/Stats Font:** Geist Mono (already in project)

**Character:** Chakra Petch is arcane-geometric — the name text on a foil card from a game that takes itself seriously. It is condensed enough to stack card names at large sizes without overflowing mobile viewports. Onest is humanist and warm; it keeps quest instructions readable in white-on-dark at small sizes without feeling clinical. The pairing is contrast-axis: geometric-condensed display vs. humanist-open body.

### Hierarchy

- **Display** (700, `clamp(1.5rem, 4vw, 3rem)`, lh 1.05, ls -0.02em): Card names at large size in CardInspector, screen titles. Chakra Petch caps or mixed case.
- **Headline** (600, `clamp(1.125rem, 2.5vw, 1.75rem)`, lh 1.15, ls -0.01em): Section headers, card name on CardBase. Chakra Petch.
- **Body** (400, `clamp(0.875rem, 1.5vw, 1rem)`, lh 1.65): Quest instructions, lore text, all prose. Onest. Max 65ch line length.
- **Label** (500, 0.6875rem, lh 1.2, ls 0.06em): Type badge, rarity badge, HP label, stage indicator. Chakra Petch uppercase. Never used for body copy.
- **Mono** (400, 0.875rem, lh 1.4): HP values, attack damage numbers, progression counts. Geist Mono. Numbers only — not for prose.

### Named Rules

**The Chakra Ceiling Rule.** Chakra Petch is used only for display, headlines, and short labels. Never for quest instructions, lore paragraphs, or any body text longer than three words. Mixing it into prose makes the UI feel like a game manual, not a reliquary.

**The Number Rule.** HP, attack damage, and progression stats use Geist Mono exclusively. These are the "foil stat block" — they must look stamped and precise.

## 4. Elevation

Atrium uses **glow-based depth**, not shadow-based depth. On a near-void background, traditional box shadows are invisible and pointless. Depth is communicated through luminance differentials and card glow.

### Shadow Vocabulary

- **Card hover glow**: `0 0 20px 0 {type-color at 30% opacity}` — the card's type color bleeds onto the void when hovered or active. State-only, never at rest.
- **Shiny card aura**: `0 0 40px 8px {accent-gold at 25% opacity}, 0 0 80px 20px {primary-violet at 15% opacity}` — layered aurora effect on ARCHIVED/Shiny state. Ceremony, not decoration.
- **Modal elevation**: `0 0 0 1px {surface-raised}, 0 24px 48px {bg-void at 80% opacity}` — subtle border lift, not a shadow.

### Named Rules

**The Flat-By-Default Rule.** All UI elements (buttons, nav, panels) are flat at rest. No shadows on structural chrome. Glow appears only on cards, and only in response to state (hover, Shiny, evolution). If the glow is everywhere, it means nothing.

## 5. Components

No components implemented yet. See `<!-- SEED -->` marker above — re-run `/impeccable document` after first components are built to capture real tokens.

### Signature Component Preview: CardBase

The core unit. Every other component serves it or references it.

- **Aspect ratio**: 2.5:3.5 (standard TCG card ratio, ~63×88mm proportionally)
- **Corner style**: Gently curved (10px, `rounded.card`)
- **Background**: `surface` — the card back. The front background is determined by card type + stage.
- **Border**: 1px solid `primary-violet-dim` at rest; 1px solid `{type-color}` when in HAND state; `accent-gold` shimmer border on Shiny/ARCHIVED
- **Internal structure**: card art zone (top 55%), stat strip (HP, type badge, rarity), name (Chakra Petch display), lore (Onest body, 3 lines max on CardBase), attack block at bottom
- **Mobile size**: fills viewport width minus 2× `spacing.lg` padding; max-width 320px
- **Desktop size**: fixed 240px width in Hand grid; expanded in CardInspector overlay

### Navigation

- **Style**: Bottom tab bar on mobile (Home/Hand, Deck, Panthéon, Lab — 4 tabs, no label truncation). Top nav on desktop.
- **Active state**: `primary-violet` icon + label. Inactive: `muted`.
- **Background**: `bg-void` with `backdrop-filter: blur(12px)` on mobile (floats over content).
- **Typography**: Chakra Petch label at 10px, uppercase, `letter-spacing: 0.06em`.

## 6. Do's and Don'ts

### Do:
- **Do** use `bg-void` (`oklch(0.08 0.015 270)`) as the one and only background. No per-screen backgrounds.
- **Do** let card type color own the card's chromatic identity — border, badge, hover glow.
- **Do** reserve `accent-gold` for rarity signals only: LR border, Shiny state, gold HP pips at 100%.
- **Do** use Chakra Petch for card names, screen titles, and short labels. Use Onest for all prose.
- **Do** treat every state transition as a moment: quest completion, stage evolution, Shiny trigger are choreographed, not instant.
- **Do** ensure touch targets ≥ 44px on all interactive elements — 80% of usage is mobile, one-handed.
- **Do** respect `prefers-reduced-motion` on every animation — crossfade or instant alternative for every glow, shimmer, and entrance.
- **Do** compute card progression at render time from `quests` — never store `current_progression` in state.
- **Do** verify WCAG AA: body text `ink` on `bg-void` ≥ 4.5:1 (actual ratio ~13:1 ✓). `muted` on `bg-void` ≥ 4.5:1 — confirm at implementation.

### Don't:
- **Don't** use a slate-gray background (`oklch(0.15–0.25 0 0)`) or accent violet/indigo buttons that look like Linear, Vercel, or Notion dark. Atrium does not resemble any productivity tool.
- **Don't** use a mobile UI style that resembles Clash of Clans, PTCGP's battle screen, or any app with flashing buttons and HUD overlays. Mobile-first does not mean game-mobile.
- **Don't** use kanban columns, gray ticket-cards, or any list-based layout. Cards are objects, not tasks.
- **Don't** use `accent-gold` for hover states, active nav, or any UI that is not a rarity signal. Gold's scarcity is its meaning.
- **Don't** use Chakra Petch for quest instructions, lore paragraphs, or any prose body copy.
- **Don't** use `border-left` greater than 1px as a colored stripe on any UI element. Full borders or none.
- **Don't** use `background-clip: text` with gradients. Card names use a single solid color.
- **Don't** apply the same entrance animation to every section. Section grammar is AI scaffolding. Each screen has one deliberate reveal; not every element stagger-fades in.
- **Don't** write quest progression or card stage inline in components. `lib/card-evolution.ts` is the single source of truth for stage calculation.
