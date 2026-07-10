# Reveal gacha v2 + holo/holo-suprême v2 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enrich the Atelier reveal sequence (looping messages incl. dev-humor, timed skeleton→aura→rarity-banner→flip milestones, immediate "Passer" that hands off to a live-updating skeleton in the destination grid) and push the holo (UR) / holo-suprême (LR) visual dressing further (whole-card metallic/prismatic sweep, richer Inspector-only effects, click pulse).

**Architecture:** No new dependencies — CSS-only animations (`@keyframes`, CSS custom properties driven from JS) plus `setTimeout`/`setInterval`, consistent with the rest of the codebase. `useCardImagePoll` (Supabase browser-client polling) becomes a shared primitive consumed both by the Atelier reveal and by a new `PendingCardArt` wrapper used in the Exposition/Réserve grids, so a skipped reveal and a slow background image generation are handled by the exact same mechanism.

**Tech Stack:** Next.js App Router, TypeScript strict, Tailwind v4 (grid pages only — reveal/card visuals are CSS Modules), Vitest + Testing Library, Supabase browser client.

## Global Constraints

- TypeScript strict — no `any`; cast Supabase rows as documented (`as Card`) only where the existing codebase already does.
- No new npm dependency (no animation library, no sound) — CSS `@keyframes`/`transition` + `setTimeout`/`setInterval` only.
- `prefers-reduced-motion: reduce` must neutralize every continuous/looping animation added in this plan; a static aura/box-shadow may remain (motion is removed, not the dressing itself).
- French copy strings (reveal messages, rarity banner labels) must match the spec verbatim — do not paraphrase.
- Tests: Vitest + `@testing-library/react`. When a test uses `vi.useFakeTimers()`, drive interactions with `fireEvent` — this codebase's convention notes `userEvent` hangs with fake timers (see existing `CardInspector.test.tsx`).
- Commit format `type: description courte` (`feat:`, `fix:`, `test:`, …), one commit per task, never `--no-verify`.
- `getShineTier`/rarity calculation must not change — only rendering.

---

## File Structure Overview

| File | Status | Responsibility |
|---|---|---|
| `components/atelier/reveal-messages.ts` | Modified | Message pool (~30, thematic + dev-humor) + infinite shuffle-bag cycler |
| `components/atelier/reveal-messages.test.ts` | Modified | Tests for the above |
| `components/card/useCardImagePoll.ts` | **Moved** from `components/atelier/` | Shared Supabase image-poll hook (Atelier reveal + grids) |
| `components/card/useCardImagePoll.test.ts` | **Moved** from `components/atelier/` | Tests for the above (unchanged logic) |
| `components/atelier/RevealOverlay.tsx` | Modified | Reveal timeline: looping messages, skeleton/aura/banner milestones, flip, immediate skip |
| `components/atelier/RevealOverlay.module.css` | Modified | New animations for the above |
| `components/atelier/RevealOverlay.test.tsx` | Modified | Rewritten for the new timeline/props |
| `components/atelier/AtelierForm.tsx` | Modified | Wires the new `onSkip` prop |
| `components/atelier/AtelierForm.test.tsx` | Modified | Tests for `onSkip` |
| `components/card/PendingCardArt.tsx` | New | `CardBase`/`CardBaseSkeleton` switcher driven by the shared poll hook |
| `components/card/PendingCardArt.test.tsx` | New | Tests for the above |
| `components/card/ExpositionClient.tsx` | Modified | Uses `PendingCardArt` instead of `CardBase` |
| `components/card/ExpositionClient.test.tsx` | Modified | Mocks the poll hook so existing assertions are unaffected |
| `components/card/ReserveClient.tsx` | Modified | Uses `PendingCardArt` instead of `CardBase` |
| `components/card/ReserveClient.test.tsx` | Modified | Mocks the poll hook |
| `components/card/CardBase.tsx` | Modified | `.holoShimmer` moved to the whole card; pointer-driven foil var (LR); click-pulse state |
| `components/card/CardBase.module.css` | Modified | Tier-tinted whole-card sweep; richer `richHolo`/`richHoloSupreme`; click-pulse keyframes |
| `components/card/CardBase.test.tsx` | Modified | New assertions for the above |
| `e2e/smoke.spec.ts` | Modified | "Passer" now redirects immediately (no more "Continuer" after it) |
| `e2e/helpers/admin.ts` | Modified | New `setCardImageUrl` helper (simulate the background image arriving) |
| `e2e/pending-card-art.spec.ts` | New | Real-browser proof that a card without an image shows a skeleton in Exposition, then switches to the real illustration once it lands in DB — deterministic, no Gemini/image-gen call |

---

### Task 1: Message pool + infinite shuffle-bag cycler

**Files:**
- Modify: `components/atelier/reveal-messages.ts`
- Modify: `components/atelier/reveal-messages.test.ts`

**Interfaces:**
- Produces: `REVEAL_MESSAGES: readonly string[]` (unchanged export name, now ~30 entries), `createRevealCycle(random?: () => number): () => string` (**replaces** `pickRevealSteps`, which is deleted).

- [ ] **Step 1: Write the failing tests**

Replace the full contents of `components/atelier/reveal-messages.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { REVEAL_MESSAGES, createRevealCycle } from './reveal-messages';

describe('REVEAL_MESSAGES', () => {
  it('contient au moins 25 messages uniques', () => {
    expect(REVEAL_MESSAGES.length).toBeGreaterThanOrEqual(25);
    expect(new Set(REVEAL_MESSAGES).size).toBe(REVEAL_MESSAGES.length);
  });

  it('tous les messages se terminent par "..."', () => {
    for (const m of REVEAL_MESSAGES) {
      expect(m.endsWith('...')).toBe(true);
    }
  });
});

describe('createRevealCycle', () => {
  it('ne répète jamais deux messages consécutifs, sur plusieurs tours complets du pool', () => {
    const next = createRevealCycle();
    let previous: string | null = null;
    for (let i = 0; i < REVEAL_MESSAGES.length * 4; i++) {
      const message = next();
      expect(message).not.toBe(previous);
      previous = message;
    }
  });

  it('chaque tour complet (longueur du pool) contient chaque message exactement une fois', () => {
    const next = createRevealCycle();
    const firstPass = new Set(Array.from({ length: REVEAL_MESSAGES.length }, () => next()));
    expect(firstPass.size).toBe(REVEAL_MESSAGES.length);
  });

  it('est déterministe avec un random injecté (deux cycleurs, même seed → même séquence)', () => {
    const seed = () => 0;
    const a = createRevealCycle(seed);
    const b = createRevealCycle(seed);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).toEqual(seqB);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- reveal-messages`
Expected: FAIL — `pickRevealSteps`/`createRevealCycle` mismatch (module doesn't export `createRevealCycle` yet).

- [ ] **Step 3: Replace the implementation**

Replace the full contents of `components/atelier/reveal-messages.ts`:

```ts
export const REVEAL_MESSAGES = [
  // -- thématique (lore / attaques / illustration) --
  'Détermination de la rareté...',
  'Construction des quêtes...',
  'Découverte du lieu de naissance...',
  'Examen du lore...',
  'Forge du matériel...',
  'Calcul de la difficulté...',
  'Invocation des attaques...',
  'Consultation des astres...',
  'Choix du type élémentaire...',
  'Calibrage des points de vie...',
  "Tissage de l'histoire...",
  "Recherche d'inspiration...",
  'Alignement des sous-étapes...',
  'Éveil du monstre...',
  'Polissage des détails...',
  // -- boutades côté dev --
  'Si ça avait été mieux pensé, ce serait plus rapide...',
  "Le développeur était en manque d'inspiration ce jour-là...",
  "Un café de plus n'aurait pas fait de mal...",
  "Ce commentaire de code n'aide vraiment personne...",
  "Débogage d'un bug qui n'existe que le vendredi...",
  "Le README ment un peu, comme d'habitude...",
  'Ça marchait en local, promis...',
  'Renommage de variable pour la troisième fois...',
  "Une dépendance vient de se mettre à jour toute seule...",
  'Un test qui passe... parfois...',
  "Relecture d'un vieux commit, avec effroi...",
  'Ajout d\'un TODO qui ne sera jamais fait...',
  'Négociation avec le linter...',
  "Une variable nommée 'toto' traîne encore quelque part...",
  'Explication du bug au canard en plastique...',
] as const;

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Cycleur "sac mélangé" : consomme le pool dans un ordre aléatoire, le
 * reconstitue une fois épuisé, et garantit qu'aucun message ne se répète
 * d'affilée — y compris à la jonction entre deux mélanges successifs.
 */
export function createRevealCycle(random: () => number = Math.random): () => string {
  let queue: string[] = [];
  let last: string | null = null;

  return function next(): string {
    if (queue.length === 0) {
      queue = shuffle(REVEAL_MESSAGES, random);
      if (last !== null && queue[0] === last && queue.length > 1) {
        [queue[0], queue[1]] = [queue[1], queue[0]];
      }
    }
    const message = queue.shift()!;
    last = message;
    return message;
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test:run -- reveal-messages`
Expected: PASS (all 4 tests)

- [ ] **Step 5: Commit**

```bash
git add components/atelier/reveal-messages.ts components/atelier/reveal-messages.test.ts
git commit -m "feat: pool de messages du reveal étendu (boutades dev) + cycle sans fin"
```

---

### Task 2: Relocate `useCardImagePoll` to `components/card/`

**Files:**
- Create: `components/card/useCardImagePoll.ts` (move from `components/atelier/useCardImagePoll.ts`)
- Create: `components/card/useCardImagePoll.test.ts` (move from `components/atelier/useCardImagePoll.test.ts`)
- Delete: `components/atelier/useCardImagePoll.ts`, `components/atelier/useCardImagePoll.test.ts`

**Interfaces:**
- Produces: `useCardImagePoll(cardId: string | null): CardImagePoll` at `@/components/card/useCardImagePoll` — same signature/behavior as before, just a new home (becomes shared by the Atelier reveal *and* the grid components in Task 5/6).

- [ ] **Step 1: Move the hook file (content unchanged)**

Create `components/card/useCardImagePoll.ts` with the exact current content of `components/atelier/useCardImagePoll.ts`:

```ts
'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { Card } from '@/types';

export const IMAGE_POLL_INTERVAL_MS = 1800;
export const IMAGE_POLL_TIMEOUT_MS = 25000;

export interface CardImagePoll {
  card: Card | null;
  ready: boolean;
  skip: () => void;
}

export function useCardImagePoll(cardId: string | null): CardImagePoll {
  const [card, setCard] = useState<Card | null>(null);
  const [ready, setReady] = useState(false);
  const [trackedCardId, setTrackedCardId] = useState(cardId);
  const skippedRef = useRef(false);

  // Reset synchrone pendant le rendu (pas dans l'effet, qui déclencherait des
  // renders en cascade — même pattern que viewStage dans CardInspector.tsx).
  if (cardId !== trackedCardId) {
    setTrackedCardId(cardId);
    setCard(null);
    setReady(false);
  }

  useEffect(() => {
    if (!cardId) return;

    skippedRef.current = false;
    let cancelled = false;
    const supabase = createClient();
    const deadline = Date.now() + IMAGE_POLL_TIMEOUT_MS;

    async function tick(): Promise<void> {
      if (cancelled || skippedRef.current) return;
      const { data } = await supabase.from('cards').select('*').eq('id', cardId).single();
      if (cancelled || skippedRef.current) return;

      const fetched = (data as Card | null) ?? null;
      setCard(fetched);

      if (fetched?.image_url_base || Date.now() >= deadline) {
        setReady(true);
        return;
      }
      setTimeout(tick, IMAGE_POLL_INTERVAL_MS);
    }

    tick();

    return () => {
      cancelled = true;
    };
  }, [cardId]);

  function skip() {
    skippedRef.current = true;
    setReady(true);
  }

  return { card, ready, skip };
}
```

Delete `components/atelier/useCardImagePoll.ts`.

- [ ] **Step 2: Move the test file (content unchanged)**

Create `components/card/useCardImagePoll.test.ts` with the exact current content of `components/atelier/useCardImagePoll.test.ts` (only the relative import stays `./useCardImagePoll` since the test moves alongside the hook):

```ts
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useCardImagePoll, IMAGE_POLL_INTERVAL_MS, IMAGE_POLL_TIMEOUT_MS } from './useCardImagePoll';

const mockSingle = vi.fn();
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: mockSingle,
        }),
      }),
    }),
  }),
}));

function makeCard(overrides: Partial<{ image_url_base: string | null }> = {}) {
  return { id: 'card-1', image_url_base: null, rarity: 'SR', ...overrides };
}

describe('useCardImagePoll', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockSingle.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ne poll pas tant que cardId est null', () => {
    renderHook(() => useCardImagePoll(null));
    expect(mockSingle).not.toHaveBeenCalled();
  });

  it("passe ready=true dès que l'image est trouvée", async () => {
    mockSingle.mockResolvedValueOnce({ data: makeCard({ image_url_base: 'https://img/base.png' }) });
    const { result } = renderHook(() => useCardImagePoll('card-1'));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.ready).toBe(true);
    expect(result.current.card?.image_url_base).toBe('https://img/base.png');
  });

  it("continue de poller tant que l'image est absente, jusqu'au timeout", async () => {
    mockSingle.mockResolvedValue({ data: makeCard() });
    const { result } = renderHook(() => useCardImagePoll('card-1'));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(mockSingle).toHaveBeenCalledTimes(1);
    expect(result.current.ready).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(IMAGE_POLL_TIMEOUT_MS + IMAGE_POLL_INTERVAL_MS);
    });

    expect(result.current.ready).toBe(true);
  });

  it('skip() force ready=true immédiatement', async () => {
    mockSingle.mockResolvedValueOnce({ data: makeCard() });
    const { result } = renderHook(() => useCardImagePoll('card-1'));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(mockSingle).toHaveBeenCalledTimes(1);

    act(() => result.current.skip());

    expect(result.current.ready).toBe(true);
  });
});
```

Delete `components/atelier/useCardImagePoll.test.ts`.

- [ ] **Step 3: Run the moved tests**

Run: `npm run test:run -- components/card/useCardImagePoll`
Expected: PASS (all 4 tests, identical to before the move)

- [ ] **Step 4: Commit**

```bash
git add components/card/useCardImagePoll.ts components/card/useCardImagePoll.test.ts
git rm components/atelier/useCardImagePoll.ts components/atelier/useCardImagePoll.test.ts
git commit -m "refactor: déplace useCardImagePoll vers components/card (partagé Atelier + grilles)"
```

---

### Task 3: `RevealOverlay` timeline rewrite

**Files:**
- Modify: `components/atelier/RevealOverlay.tsx`
- Modify: `components/atelier/RevealOverlay.module.css`
- Modify: `components/atelier/RevealOverlay.test.tsx`

**Interfaces:**
- Consumes: `createRevealCycle` from `./reveal-messages` (Task 1); `useCardImagePoll` from `@/components/card/useCardImagePoll` (Task 2); `CardBase`, `CardBaseSkeleton`, `TYPE_COLORS` from `@/components/card/CardBase` (all already exported); `getStage` from `@/lib/card-evolution`.
- Produces: `RevealOverlayProps` gains a new **required** prop `onSkip: (status: 'HAND' | 'DECK') => void`. Exported constants change: `STEP_MS`/`SUSPENSE_MS` are **removed**, replaced by `MESSAGE_STEP_MIN_MS`, `MESSAGE_STEP_MAX_MS`, `SKELETON_AT_MS`, `AURA_AT_MS`, `BANNER_AT_MS`, `FLIP_MS`, `RARITY_BANNER_LABEL`. `GenerateResponse` type unchanged.

- [ ] **Step 1: Write the failing tests**

Replace the full contents of `components/atelier/RevealOverlay.test.tsx`:

```tsx
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import {
  RevealOverlay,
  MESSAGE_STEP_MAX_MS,
  SKELETON_AT_MS,
  AURA_AT_MS,
  BANNER_AT_MS,
  FLIP_MS,
} from './RevealOverlay';

const pollState: { ready: boolean; card: unknown; skip: ReturnType<typeof vi.fn> } = {
  ready: false,
  card: null,
  skip: vi.fn(),
};

vi.mock('@/components/card/useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ...pollState }),
}));

afterEach(() => cleanup());

function pending<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
}

function makeCard(rarity: 'SR' | 'SSR' | 'UR' | 'LR') {
  return {
    id: 'card-1', status: 'HAND', type: 'FIRE', rarity, hp: 40,
    image_prompt_base: 'x', name_base: 'Test', lore_base: 'Lore',
    attack_1_name: 'Coup', attack_1_dmg: 10,
  };
}

describe('RevealOverlay — messages en boucle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pollState.ready = false;
    pollState.card = null;
  });
  afterEach(() => vi.useRealTimers());

  it('affiche un premier message au montage', () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent(/\.\.\.$/);
  });

  it('change de message après MESSAGE_STEP_MAX_MS, sans jamais afficher deux fois le même de suite', () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);
    const first = screen.getByRole('status').textContent;

    act(() => {
      vi.advanceTimersByTime(MESSAGE_STEP_MAX_MS);
    });

    expect(screen.getByRole('status').textContent).not.toBe(first);
  });

  it("termine l'étape en cours puis remonte l'erreur (ne coupe pas en plein milieu)", async () => {
    const { promise, resolve } = pending<{ error: string }>();
    const onError = vi.fn();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={onError} onSkip={vi.fn()} />);

    act(() => {
      vi.advanceTimersByTime(500); // en plein milieu du 1er message
    });
    resolve({ error: 'Quota dépassé' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(onError).not.toHaveBeenCalled(); // pas encore, le message n'est pas fini

    await act(async () => {
      await vi.advanceTimersByTimeAsync(MESSAGE_STEP_MAX_MS);
    });

    expect(onError).toHaveBeenCalledWith('Quota dépassé');
  });
});

describe('RevealOverlay — paliers skeleton/aura/bandeau', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pollState.ready = false;
    pollState.card = null;
  });
  afterEach(() => vi.useRealTimers());

  it('skeleton absent avant SKELETON_AT_MS, présent après (aria-hidden, décoratif)', async () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    const { container } = render(
      <RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />
    );
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SKELETON_AT_MS);
    });
    expect(container.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
  });

  it("aura/bandeau attendent la rareté si le fetch n'a pas encore résolu, même après AURA_AT_MS/BANNER_AT_MS", async () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS);
    });
    expect(screen.queryByText(/RARE|LÉGENDAIRE/)).not.toBeInTheDocument();
  });

  it('bandeau affiche le bon libellé une fois la rareté connue et BANNER_AT_MS écoulé', async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);

    resolve({ cardId: 'card-1', status: 'HAND' });
    pollState.card = makeCard('UR');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS);
    });

    expect(screen.getByText('ULTRA RARE !')).toBeInTheDocument();
  });

  it('bouton Passer absent avant que cardId soit connu', () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Passer' })).not.toBeInTheDocument();
  });

  it('bouton Passer présent dès que cardId connu, appelle onSkip avec le bon status', async () => {
    const onSkip = vi.fn();
    const { promise, resolve } = pending<{ cardId: string; status: 'DECK' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={onSkip} />);

    resolve({ cardId: 'card-1', status: 'DECK' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    const button = screen.getByRole('button', { name: 'Passer' });
    act(() => button.click());
    expect(onSkip).toHaveBeenCalledWith('DECK');
  });
});

describe('RevealOverlay — flip et reveal final', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pollState.ready = false;
    pollState.card = null;
  });
  afterEach(() => vi.useRealTimers());

  it("ne bascule pas en reveal tant que le bandeau n'a pas eu son palier, même si l'image est prête", async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);

    resolve({ cardId: 'card-1', status: 'HAND' });
    pollState.card = makeCard('SR');
    pollState.ready = true;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS - 1000);
    });

    expect(screen.queryByRole('button', { name: 'Continuer' })).not.toBeInTheDocument();
  });

  it('bascule en reveal (bouton Continuer) une fois image prête ET bandeau affiché, après FLIP_MS', async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);

    resolve({ cardId: 'card-1', status: 'HAND' });
    pollState.card = makeCard('LR');
    pollState.ready = true;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS + FLIP_MS);
    });

    expect(screen.getByRole('button', { name: 'Continuer' })).toBeInTheDocument();
  });

  it('le clic sur Continuer appelle onComplete avec le bon status', async () => {
    const onComplete = vi.fn();
    const { promise, resolve } = pending<{ cardId: string; status: 'DECK' }>();
    render(<RevealOverlay request={promise} onComplete={onComplete} onError={vi.fn()} onSkip={vi.fn()} />);

    resolve({ cardId: 'card-1', status: 'DECK' });
    pollState.card = makeCard('SR');
    pollState.ready = true;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS + FLIP_MS);
    });

    screen.getByRole('button', { name: 'Continuer' }).click();
    expect(onComplete).toHaveBeenCalledWith('DECK');
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- RevealOverlay`
Expected: FAIL — old exports (`STEP_MS`/`SUSPENSE_MS`) don't match, `onSkip` prop missing, mock path `@/components/card/useCardImagePoll` not yet wired.

- [ ] **Step 3: Replace `components/atelier/RevealOverlay.tsx`**

```tsx
'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CardBase, TYPE_COLORS } from '@/components/card/CardBase';
import cardStyles from '@/components/card/CardBase.module.css';
import { getStage } from '@/lib/card-evolution';
import { createRevealCycle } from './reveal-messages';
import { useCardImagePoll } from '@/components/card/useCardImagePoll';
import type { CardRarity } from '@/types';
import styles from './RevealOverlay.module.css';

export const MESSAGE_STEP_MIN_MS = 3000;
export const MESSAGE_STEP_MAX_MS = 4000;
export const SKELETON_AT_MS = 3000;
export const AURA_AT_MS = 8000;
export const BANNER_AT_MS = 13000;
export const FLIP_MS = 900;

export type GenerateResponse =
  | { cardId: string; status: 'HAND' | 'DECK' }
  | { error: string };

type Phase = 'sequence' | 'reveal';

const SHAKE_AMPLITUDE_PX: Record<CardRarity, number> = { SR: 0, SSR: 1, UR: 3, LR: 6 };
const HALO_COLOR: Record<CardRarity, string> = {
  SR: 'transparent',
  SSR: 'transparent',
  UR: 'color-mix(in oklch, oklch(0.55 0.180 55) 45%, transparent)',
  LR: 'color-mix(in oklch, oklch(0.45 0.210 278) 45%, transparent)',
};
export const RARITY_BANNER_LABEL: Record<CardRarity, string> = {
  SR: 'SUPER RARE !',
  SSR: 'SUPER SUPER RARE !',
  UR: 'ULTRA RARE !',
  LR: 'LÉGENDAIRE !',
};

export interface RevealOverlayProps {
  request: Promise<GenerateResponse>;
  onComplete: (status: 'HAND' | 'DECK') => void;
  onError: (message: string) => void;
  /** Skip immédiat (redirect), distinct de onComplete : n'attend ni l'image ni le reveal. */
  onSkip: (status: 'HAND' | 'DECK') => void;
}

export function RevealOverlay({ request, onComplete, onError, onSkip }: RevealOverlayProps) {
  const [phase, setPhase] = useState<Phase>('sequence');
  const cycleRef = useRef(createRevealCycle());
  const [message, setMessage] = useState(() => cycleRef.current());
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [auraTimerDone, setAuraTimerDone] = useState(false);
  const [bannerTimerDone, setBannerTimerDone] = useState(false);
  const [generateResult, setGenerateResult] = useState<{ cardId: string; status: 'HAND' | 'DECK' } | null>(null);
  const stepEndAtRef = useRef(Date.now() + MESSAGE_STEP_MIN_MS);

  const poll = useCardImagePoll(generateResult?.cardId ?? null);

  const showAura = auraTimerDone && poll.card != null;
  const showBanner = bannerTimerDone && poll.card != null;

  // Boucle de messages — tourne tant que la phase est 'sequence', s'arrête d'elle-même
  // (via le `return` en tête d'effet) une fois passé en 'reveal'.
  useEffect(() => {
    if (phase !== 'sequence') return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    function scheduleNext() {
      const delay = MESSAGE_STEP_MIN_MS + Math.random() * (MESSAGE_STEP_MAX_MS - MESSAGE_STEP_MIN_MS);
      stepEndAtRef.current = Date.now() + delay;
      timer = setTimeout(() => {
        if (cancelled) return;
        setMessage(cycleRef.current());
        scheduleNext();
      }, delay);
    }
    scheduleNext();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phase]);

  // Résolution du fetch /api/generate — indépendante des paliers cosmétiques.
  useEffect(() => {
    let cancelled = false;
    request.then(result => {
      if (cancelled) return;
      if ('error' in result) {
        const remaining = Math.max(0, stepEndAtRef.current - Date.now());
        setTimeout(() => {
          if (!cancelled) onError(result.error);
        }, remaining);
        return;
      }
      setGenerateResult(result);
    });
    return () => {
      cancelled = true;
    };
  }, [request, onError]);

  // Paliers fixes, ancrés sur le montage (indépendants de la latence réseau).
  useEffect(() => {
    const t = setTimeout(() => setShowSkeleton(true), SKELETON_AT_MS);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setAuraTimerDone(true), AURA_AT_MS);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setBannerTimerDone(true), BANNER_AT_MS);
    return () => clearTimeout(t);
  }, []);

  // Flip vers le reveal final : image prête ET bandeau déjà affiché.
  const flipTriggeredRef = useRef(false);
  useEffect(() => {
    if (phase !== 'sequence' || flipTriggeredRef.current) return;
    if (!poll.ready || !showBanner) return;
    flipTriggeredRef.current = true;
    const t = setTimeout(() => setPhase('reveal'), FLIP_MS);
    return () => clearTimeout(t);
  }, [phase, poll.ready, showBanner]);

  function handleSkip() {
    if (!generateResult) return;
    onSkip(generateResult.status);
  }

  if (phase === 'sequence') {
    const rarity = poll.card?.rarity;
    const auraStyle = poll.card
      ? ({ '--card-type-color': TYPE_COLORS[poll.card.type] } as CSSProperties)
      : undefined;

    return (
      <div className={styles.overlay}>
        <p role="status" aria-live="polite" className={styles.stepText}>
          {message}
        </p>

        {showSkeleton && (
          // Skeleton décoratif dédié (pas CardBaseSkeleton, dont le role="status"
          // entrerait en conflit avec le message ci-dessus qui porte déjà ce rôle).
          <div
            aria-hidden="true"
            style={auraStyle}
            className={[styles.cardSlot, showAura ? styles.cardSlotAura : ''].filter(Boolean).join(' ')}
          >
            <div className={cardStyles.skeleton}>
              <div className={cardStyles.skeletonArt} />
              <div className={cardStyles.skeletonContent}>
                <div className={cardStyles.skeletonLine} style={{ width: '55%' }} />
                <div className={cardStyles.skeletonLine} style={{ width: '88%' }} />
                <div className={cardStyles.skeletonLine} style={{ width: '70%' }} />
                <div className={cardStyles.skeletonLine} style={{ width: '45%' }} />
              </div>
            </div>
          </div>
        )}

        {showBanner && rarity && <p className={styles.rarityBanner}>{RARITY_BANNER_LABEL[rarity]}</p>}

        {generateResult && (
          <button type="button" className={styles.skipButton} onClick={handleSkip}>
            Passer
          </button>
        )}
      </div>
    );
  }

  if (!generateResult) return null; // ne devrait pas arriver (reveal ⇒ generateResult défini)

  const rarity = poll.card?.rarity ?? 'SR';
  const shakeStyle = {
    '--shake-amplitude': `${SHAKE_AMPLITUDE_PX[rarity]}px`,
    '--halo-color': HALO_COLOR[rarity],
  } as CSSProperties;

  return (
    <div className={styles.overlay}>
      <div className={`${styles.flip} ${styles.flipHalo}`} style={shakeStyle}>
        {poll.card && (
          <CardBase card={poll.card} questsCompleted={0} questsTotal={0} stage={getStage(0, 0)} />
        )}
      </div>
      <button
        type="button"
        className={styles.skipButton}
        onClick={() => onComplete(generateResult.status)}
      >
        Continuer
      </button>
    </div>
  );
}
```

- [ ] **Step 4: Replace `components/atelier/RevealOverlay.module.css`**

```css
.overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.5rem;
  background: oklch(0.15 0.012 278 / 0.96);
  color: oklch(0.98 0.004 278);
}

.stepText {
  font-size: 0.95rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  opacity: 0.9;
  text-align: center;
  max-width: 32rem;
  padding: 0 1.5rem;
}

.skipButton {
  position: absolute;
  bottom: 2rem;
  right: 2rem;
  border: 1px solid oklch(0.98 0.004 278 / 0.35);
  border-radius: 10px;
  padding: 0.5rem 1rem;
  font-size: 0.8rem;
  color: inherit;
  background: transparent;
}

/* ── Card slot (skeleton + aura, phase "sequence") ───────────────────────── */

.cardSlot {
  position: relative;
  width: 220px;
  max-width: 60vw;
  opacity: 0;
  animation: skeletonFadeIn 400ms ease-out forwards;
}

@keyframes skeletonFadeIn {
  to { opacity: 1; }
}

.cardSlotAura::before {
  content: '';
  position: absolute;
  inset: -28px;
  border-radius: 20px;
  z-index: -1;
  background: radial-gradient(
    circle,
    color-mix(in oklch, var(--card-type-color, oklch(0.5 0.1 250)) 45%, transparent) 0%,
    transparent 70%
  );
  animation: auraPulse 2.4s ease-in-out infinite;
}

@keyframes auraPulse {
  0%, 100% { opacity: 0.35; transform: scale(0.94); }
  50%      { opacity: 0.85; transform: scale(1.05); }
}

/* ── Rarity banner ────────────────────────────────────────────────────────── */

.rarityBanner {
  font-size: 1.6rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  text-align: center;
  animation: bannerPop 400ms cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes bannerPop {
  0%   { transform: scale(0.6); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}

/* ── Flip reveal ──────────────────────────────────────────────────────────── */

.flip {
  animation: flipIn 900ms cubic-bezier(0.4, 0, 0.2, 1);
}

.flipHalo {
  animation:
    flipIn 900ms cubic-bezier(0.4, 0, 0.2, 1),
    suspenseShake 900ms ease-in-out;
  box-shadow: 0 0 var(--halo-blur, 40px) var(--halo-spread, 8px) var(--halo-color, transparent);
}

@keyframes flipIn {
  0%   { transform: rotateY(180deg); opacity: 0; }
  60%  { opacity: 1; }
  100% { transform: rotateY(0deg); opacity: 1; }
}

@keyframes suspenseShake {
  0%, 100% { transform: translate(0, 0); }
  25%      { transform: translate(calc(var(--shake-amplitude, 0px) * -1), 0); }
  75%      { transform: translate(var(--shake-amplitude, 0px), 0); }
}

@media (prefers-reduced-motion: reduce) {
  .cardSlot { animation: none; opacity: 1; }
  .cardSlotAura::before { animation: none; opacity: 0.6; }
  .rarityBanner { animation: none; }
  .flip, .flipHalo { animation: none; }
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npm run test:run -- RevealOverlay`
Expected: PASS (all tests in the 3 new `describe` blocks)

- [ ] **Step 6: Commit**

```bash
git add components/atelier/RevealOverlay.tsx components/atelier/RevealOverlay.module.css components/atelier/RevealOverlay.test.tsx
git commit -m "feat: timeline enrichie du reveal (skeleton/aura/bandeau rareté/flip) + skip immédiat"
```

---

### Task 4: `AtelierForm` wires the new `onSkip`

**Files:**
- Modify: `components/atelier/AtelierForm.tsx`
- Modify: `components/atelier/AtelierForm.test.tsx`

**Interfaces:**
- Consumes: `RevealOverlayProps.onSkip` (Task 3).
- Produces: no new exports — `AtelierForm` now passes `onSkip` to `RevealOverlay`, reusing the exact same destination logic as `onComplete`.

- [ ] **Step 1: Write the failing test**

Add to `components/atelier/AtelierForm.test.tsx`, inside the existing `describe('AtelierForm — délégation à RevealOverlay (issue #110)', ...)` block (after the `onComplete(DECK)` test):

```tsx
  it('onSkip(HAND) redirige immédiatement vers /exposition (itération 2, issue #125)', async () => {
    mockFetchOk('HAND');
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    act(() => lastOverlayProps!.onSkip('HAND'));

    expect(push).toHaveBeenCalledWith('/exposition');
  });

  it('onSkip(DECK) redirige immédiatement vers /reserve', async () => {
    mockFetchOk('DECK');
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    act(() => lastOverlayProps!.onSkip('DECK'));

    expect(push).toHaveBeenCalledWith('/reserve');
  });
```

Also update the `lastOverlayProps`/mock typings at the top of the file to include `onSkip`:

```tsx
let lastOverlayProps: {
  request: Promise<GenerateResponse>;
  onComplete: (status: 'HAND' | 'DECK') => void;
  onError: (message: string) => void;
  onSkip: (status: 'HAND' | 'DECK') => void;
} | null = null;

vi.mock('./RevealOverlay', () => ({
  RevealOverlay: (props: {
    request: Promise<GenerateResponse>;
    onComplete: (status: 'HAND' | 'DECK') => void;
    onError: (message: string) => void;
    onSkip: (status: 'HAND' | 'DECK') => void;
  }) => {
    lastOverlayProps = props;
    return <div data-testid="reveal-overlay" />;
  },
}));
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm run test:run -- AtelierForm`
Expected: FAIL — `AtelierForm` doesn't render an `onSkip` prop on `RevealOverlay` yet (TypeScript error / `lastOverlayProps!.onSkip` is `undefined`).

- [ ] **Step 3: Wire `onSkip` in `AtelierForm.tsx`**

In `components/atelier/AtelierForm.tsx`, right after `handleOverlayComplete`:

```tsx
  function handleOverlayComplete(status: 'HAND' | 'DECK') {
    router.push(status === 'HAND' ? '/exposition' : '/reserve');
  }

  function handleOverlaySkip(status: 'HAND' | 'DECK') {
    router.push(status === 'HAND' ? '/exposition' : '/reserve');
  }
```

And update the render call:

```tsx
  if (request) {
    return (
      <RevealOverlay
        request={request}
        onComplete={handleOverlayComplete}
        onError={handleOverlayError}
        onSkip={handleOverlaySkip}
      />
    );
  }
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test:run -- AtelierForm`
Expected: PASS (all tests, including the 2 new ones)

- [ ] **Step 5: Commit**

```bash
git add components/atelier/AtelierForm.tsx components/atelier/AtelierForm.test.tsx
git commit -m "feat: AtelierForm redirige immédiatement sur onSkip du reveal"
```

---

### Task 5: `PendingCardArt` — skeleton vivant en grille

**Files:**
- Create: `components/card/PendingCardArt.tsx`
- Create: `components/card/PendingCardArt.test.tsx`

**Interfaces:**
- Consumes: `CardBase`, `CardBaseSkeleton`, `CardBaseProps` from `./CardBase` (already exported); `useCardImagePoll` from `./useCardImagePoll` (Task 2).
- Produces: `PendingCardArt(props: CardBaseProps): JSX.Element` — drop-in replacement for `<CardBase>` in grid contexts, used by Task 6.

- [ ] **Step 1: Write the failing tests**

Create `components/card/PendingCardArt.test.tsx`:

```tsx
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { Card } from '@/types';

const pollState: { ready: boolean; card: Card | null; skip: ReturnType<typeof vi.fn> } = {
  ready: false,
  card: null,
  skip: vi.fn(),
};

vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ...pollState }),
}));

import { PendingCardArt } from './PendingCardArt';

function makeCard(overrides: Partial<Card> = {}): Card {
  return {
    id: 'c1',
    status: 'HAND',
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    image_prompt_base: 'a monster',
    name_base: 'Alpha',
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    ...overrides,
  };
}

afterEach(() => cleanup());

describe('PendingCardArt', () => {
  it('image déjà présente → rend CardBase directement (pas de skeleton)', () => {
    const { container } = render(
      <PendingCardArt
        card={makeCard({ image_url_base: 'https://cdn.test/base.png' })}
        questsCompleted={0}
        questsTotal={3}
        stage="base"
      />
    );
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/base.png');
    expect(screen.queryByLabelText('Chargement de la carte…')).not.toBeInTheDocument();
  });

  it('pas d’image et poll pas prêt → skeleton', () => {
    pollState.ready = false;
    pollState.card = null;
    render(<PendingCardArt card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(screen.getByLabelText('Chargement de la carte…')).toBeInTheDocument();
  });

  it('poll résout avec image → bascule sur CardBase avec les données fraîches du poll', () => {
    pollState.ready = true;
    pollState.card = makeCard({ image_url_base: 'https://cdn.test/fresh.png' });
    const { container } = render(
      <PendingCardArt card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" />
    );
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/fresh.png');
  });

  it('poll ready au timeout sans image → retombe sur CardBase sans image (pas de skeleton bloqué)', () => {
    pollState.ready = true;
    pollState.card = makeCard(); // toujours sans image_url_base
    const { container } = render(
      <PendingCardArt card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" />
    );
    expect(screen.queryByLabelText('Chargement de la carte…')).not.toBeInTheDocument();
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- PendingCardArt`
Expected: FAIL — `components/card/PendingCardArt.tsx` doesn't exist yet.

- [ ] **Step 3: Create `components/card/PendingCardArt.tsx`**

```tsx
'use client';

import { CardBase, CardBaseSkeleton, type CardBaseProps } from '@/components/card/CardBase';
import { useCardImagePoll } from '@/components/card/useCardImagePoll';

/**
 * Drop-in pour <CardBase> dans une grille (Exposition/Réserve) : tant qu'une
 * carte n'a pas encore d'illustration (best-effort en arrière-plan, issue #94,
 * ou skip du reveal, issue #125), affiche un skeleton et poll jusqu'à ce
 * qu'elle arrive. Ne bloque jamais indéfiniment : au timeout du poll, retombe
 * sur CardBase sans image (comportement déjà existant, inchangé).
 */
export function PendingCardArt(props: CardBaseProps) {
  const needsPoll = !props.card.image_url_base;
  const poll = useCardImagePoll(needsPoll ? props.card.id : null);

  if (!needsPoll) {
    return <CardBase {...props} />;
  }

  if (!poll.ready) {
    return <CardBaseSkeleton className={props.className} />;
  }

  return <CardBase {...props} card={poll.card ?? props.card} />;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test:run -- PendingCardArt`
Expected: PASS (all 4 tests)

- [ ] **Step 5: Commit**

```bash
git add components/card/PendingCardArt.tsx components/card/PendingCardArt.test.tsx
git commit -m "feat: PendingCardArt — skeleton vivant en grille pour les cartes sans illustration"
```

---

### Task 6: Wire `PendingCardArt` into Exposition/Réserve

**Files:**
- Modify: `components/card/ExpositionClient.tsx`
- Modify: `components/card/ExpositionClient.test.tsx`
- Modify: `components/card/ReserveClient.tsx`
- Modify: `components/card/ReserveClient.test.tsx`

**Interfaces:**
- Consumes: `PendingCardArt` (Task 5).

- [ ] **Step 1: Update the tests to mock the poll hook (default: already resolved, no image)**

In `components/card/ExpositionClient.test.tsx`, add near the top (after the existing `vi.mock` calls, before the `import { ExpositionClient } ...` line):

```tsx
vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ready: true, card: null, skip: vi.fn() }),
}));
```

Do the same in `components/card/ReserveClient.test.tsx` (same snippet, placed before `import { ReserveClient } from './ReserveClient';`).

This keeps every existing assertion in both files unchanged: `makeCard` fixtures have no `image_url_base`, so `PendingCardArt` will call the (mocked) hook, get `ready: true, card: null` back, and fall through to rendering `<CardBase>` with the original fixture — byte-for-byte the same output as today's direct `<CardBase>` usage.

- [ ] **Step 2: Run the existing test suites to verify they still pass with the mock in place, before touching the components**

Run: `npm run test:run -- ExpositionClient ReserveClient`
Expected: PASS (unchanged — this step only proves the mock is inert; the component swap happens next)

- [ ] **Step 3: Swap `CardBase` for `PendingCardArt` in `ExpositionClient.tsx`**

In `components/card/ExpositionClient.tsx`, change the import:

```tsx
import { CardBase } from '@/components/card/CardBase';
```
to:
```tsx
import { PendingCardArt } from '@/components/card/PendingCardArt';
```

And in the list rendering:

```tsx
                  <CardBase
                    card={card}
                    questsCompleted={questsCompleted}
                    questsTotal={questsTotal}
                    stage={getStage(questsCompleted, questsTotal)}
                    onClick={() => setSelectedId(card.id)}
                  />
```
becomes:
```tsx
                  <PendingCardArt
                    card={card}
                    questsCompleted={questsCompleted}
                    questsTotal={questsTotal}
                    stage={getStage(questsCompleted, questsTotal)}
                    onClick={() => setSelectedId(card.id)}
                  />
```

- [ ] **Step 4: Swap `CardBase` for `PendingCardArt` in `ReserveClient.tsx`**

In `components/card/ReserveClient.tsx`, change the import:

```tsx
import { CardBase } from '@/components/card/CardBase';
```
to:
```tsx
import { PendingCardArt } from '@/components/card/PendingCardArt';
```

And in `renderCard`:

```tsx
        <CardBase
          card={card}
          questsCompleted={card.questsCompleted}
          questsTotal={card.questsTotal}
          stage={getStage(card.questsCompleted, card.questsTotal)}
        />
```
becomes:
```tsx
        <PendingCardArt
          card={card}
          questsCompleted={card.questsCompleted}
          questsTotal={card.questsTotal}
          stage={getStage(card.questsCompleted, card.questsTotal)}
        />
```

- [ ] **Step 5: Run the full test suites to verify everything still passes**

Run: `npm run test:run -- ExpositionClient ReserveClient`
Expected: PASS (identical to Step 2 — the swap is behavior-neutral given the mock)

- [ ] **Step 6: Commit**

```bash
git add components/card/ExpositionClient.tsx components/card/ExpositionClient.test.tsx components/card/ReserveClient.tsx components/card/ReserveClient.test.tsx
git commit -m "feat: Exposition/Réserve affichent un skeleton vivant pour les cartes sans illustration"
```

---

### Task 7: Balayage holo étendu à toute la carte, teinté par tier

**Files:**
- Modify: `components/card/CardBase.tsx`
- Modify: `components/card/CardBase.module.css`
- Modify: `components/card/CardBase.test.tsx`

**Interfaces:**
- No prop/type changes — purely a class-application + CSS retint change.

- [ ] **Step 1: Write the failing tests**

Add to `components/card/CardBase.test.tsx`, inside the existing `describe('CardBase — habillage holo/holo-suprême par rareté (indépendant du stade)', ...)` block:

```tsx
  it("le balayage (holoShimmer) est sur la carte entière, pas sur l'artZone seule (itération 2, issue #125)", () => {
    const { container } = render(
      <CardBase card={makeCard({ rarity: 'UR' })} questsCompleted={0} questsTotal={5} stage="base" />
    );
    const article = screen.getByRole('article', { hidden: true });
    expect(article.className).toMatch(/holoShimmer/);

    const artZone = container.querySelector('article > div');
    expect(artZone?.className).not.toMatch(/holoShimmer/);
  });

  it('SR/SSR ne portent jamais le balayage holoShimmer', () => {
    render(<CardBase card={makeCard({ rarity: 'SR' })} questsCompleted={0} questsTotal={5} stage="base" />);
    const article = screen.getByRole('article', { hidden: true });
    expect(article.className).not.toMatch(/holoShimmer/);
  });
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- CardBase`
Expected: FAIL — `holoShimmer` is currently on the `artZone` div, not the article.

- [ ] **Step 3: Move the `holoShimmer` class in `CardBase.tsx`**

In `components/card/CardBase.tsx`, update the `classNames` array (article-level):

```tsx
  const classNames = [
    styles.card,
    isHand         && styles.cardHand,
    isDeck         && styles.cardDeck,
    isArchived     && styles.cardArchived,
    isHolo         && styles.cardHolo,
    isHoloSupreme  && styles.cardHoloSupreme,
    richEffects && isHolo        && styles.richHolo,
    richEffects && isHoloSupreme && styles.richHoloSupreme,
    className,
  ].filter(Boolean).join(' ');
```
becomes:
```tsx
  const classNames = [
    styles.card,
    isHand         && styles.cardHand,
    isDeck         && styles.cardDeck,
    isArchived     && styles.cardArchived,
    isHolo         && styles.cardHolo,
    isHoloSupreme  && styles.cardHoloSupreme,
    (isHolo || isHoloSupreme) && styles.holoShimmer,
    richEffects && isHolo        && styles.richHolo,
    richEffects && isHoloSupreme && styles.richHoloSupreme,
    className,
  ].filter(Boolean).join(' ');
```

And the `artZone` div className (remove `holoShimmer` from there):

```tsx
      <div
        className={[
          styles.artZone,
          (isHolo || isHoloSupreme) ? styles.holoShimmer : '',
          flashing ? styles.evolutionFlash : '',
        ].filter(Boolean).join(' ')}
      >
```
becomes:
```tsx
      <div
        className={[
          styles.artZone,
          flashing ? styles.evolutionFlash : '',
        ].filter(Boolean).join(' ')}
      >
```

- [ ] **Step 4: Retint `.holoShimmer` by tier in `CardBase.module.css`**

Replace the existing `/* ── Holo shimmer overlay ... ── */` block:

```css
.holoShimmer::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    125deg,
    transparent 30%,
    color-mix(in oklch, oklch(0.55 0.180 55) 22%, transparent) 50%,
    transparent 70%
  );
  background-size: 300% 300%;
  animation: holoMove 4s ease-in-out infinite;
}

@keyframes holoMove {
  0%   { background-position: 150% 150%; }
  50%  { background-position: -50% -50%; }
  100% { background-position: 150% 150%; }
}

@media (prefers-reduced-motion: reduce) {
  .holoShimmer::after {
    animation: none;
    background: color-mix(in oklch, oklch(0.55 0.180 55) 10%, transparent);
    background-size: auto;
  }
}
```
with:
```css
.holoShimmer::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-size: 300% 300%;
  animation: holoMove 4s ease-in-out infinite;
}

/* UR : reflet métallisé teinté par l'élément de la carte. */
.cardHolo.holoShimmer::after {
  background: linear-gradient(
    125deg,
    transparent 30%,
    color-mix(in oklch, var(--card-type-color) 35%, oklch(0.92 0.01 278)) 50%,
    transparent 70%
  );
}

/* LR : balayage prismatique dédié (or → violet), distinct du métal UR. */
.cardHoloSupreme.holoShimmer::after {
  background: linear-gradient(
    125deg,
    transparent 25%,
    color-mix(in oklch, oklch(0.55 0.180 55) 30%, transparent) 42%,
    color-mix(in oklch, oklch(0.45 0.210 278) 55%, transparent) 58%,
    transparent 75%
  );
}

@keyframes holoMove {
  0%   { background-position: 150% 150%; }
  50%  { background-position: -50% -50%; }
  100% { background-position: 150% 150%; }
}

@media (prefers-reduced-motion: reduce) {
  .holoShimmer::after {
    animation: none;
    background-size: auto;
  }
  .cardHolo.holoShimmer::after {
    background: color-mix(in oklch, var(--card-type-color) 12%, transparent);
  }
  .cardHoloSupreme.holoShimmer::after {
    background: color-mix(in oklch, oklch(0.45 0.210 278) 12%, transparent);
  }
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npm run test:run -- CardBase`
Expected: PASS (all tests, including the 2 new ones)

- [ ] **Step 6: Commit**

```bash
git add components/card/CardBase.tsx components/card/CardBase.module.css components/card/CardBase.test.tsx
git commit -m "feat: balayage holo étendu à toute la carte, teinté par tier (métal UR / prismatique LR)"
```

---

### Task 8: Rendu enrichi Inspector — métal UR, palette LR, foil suivant le tilt, pulse au clic

**Files:**
- Modify: `components/card/CardBase.tsx`
- Modify: `components/card/CardBase.module.css`
- Modify: `components/card/CardBase.test.tsx`

**Interfaces:**
- No prop changes — internal pointer/click handlers only.

- [ ] **Step 1: Write the failing tests**

Add to `components/card/CardBase.test.tsx`, inside the existing enriched-render `describe` block:

```tsx
  it('pointermove en contexte richEffects LR pose --foil-x/--foil-y en plus de --tilt-x/--tilt-y', () => {
    render(
      <CardBase card={makeCard({ rarity: 'LR' })} questsCompleted={0} questsTotal={5} stage="base" richEffects />
    );
    const article = screen.getByRole('article', { hidden: true });
    fireEventPointerMove(article, 60, 40, 200, 100);
    expect(article.style.getPropertyValue('--foil-x')).not.toBe('');
    expect(article.style.getPropertyValue('--foil-y')).not.toBe('');
  });

  it('clic sur une carte UR/LR en richEffects déclenche un pulse (classe temporaire)', () => {
    vi.useFakeTimers();
    render(
      <CardBase card={makeCard({ rarity: 'UR' })} questsCompleted={0} questsTotal={5} stage="base" richEffects />
    );
    const article = screen.getByRole('article', { hidden: true });
    fireEvent.click(article);
    expect(article.className).toMatch(/pulse/);
    act(() => { vi.advanceTimersByTime(500); });
    expect(article.className).not.toMatch(/pulse/);
    vi.useRealTimers();
  });

  it('clic sur une carte SR (pas de shine) ne déclenche jamais de pulse', () => {
    render(<CardBase card={makeCard({ rarity: 'SR' })} questsCompleted={0} questsTotal={5} stage="base" richEffects />);
    const article = screen.getByRole('article', { hidden: true });
    fireEvent.click(article);
    expect(article.className).not.toMatch(/pulse/);
  });
```

Add the needed imports/helper at the top of `components/card/CardBase.test.tsx` (extend the existing `import { ..., fireEvent, ... } from '@testing-library/react'` and add a small local helper right after the imports):

```tsx
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
```

```tsx
function fireEventPointerMove(el: Element, clientX: number, clientY: number, width: number, height: number) {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
    left: 0, top: 0, width, height, right: width, bottom: height, x: 0, y: 0, toJSON() {},
  } as DOMRect);
  fireEvent.pointerMove(el, { clientX, clientY });
}
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- CardBase`
Expected: FAIL — no `--foil-x`/`--foil-y` set yet, no `pulse` class/state yet.

- [ ] **Step 3: Add foil-tracking + click-pulse to `CardBase.tsx`**

Add a `pulsing` state and its handler, right before `handleKeyDown`:

```tsx
  const [pulsing, setPulsing] = useState(false);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleClickPulse() {
    if (!richEffects || shineTier === 'none') return;
    setPulsing(true);
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = setTimeout(() => setPulsing(false), 500);
  }

  function handleArticleClick() {
    handleClickPulse();
    if (isClickable) onClick?.();
  }
```

Update `handlePointerMove` to also set the foil-position variables (LR only, same guard as the existing tilt):

```tsx
  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    if (!isHoloSupreme || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    e.currentTarget.style.setProperty('--tilt-x', `${((0.5 - py) * 14).toFixed(2)}deg`);
    e.currentTarget.style.setProperty('--tilt-y', `${((px - 0.5) * 14).toFixed(2)}deg`);
    e.currentTarget.style.setProperty('--foil-x', `${(px * 100).toFixed(1)}%`);
    e.currentTarget.style.setProperty('--foil-y', `${(py * 100).toFixed(1)}%`);
  }

  function handlePointerLeave(e: React.PointerEvent<HTMLElement>) {
    if (!isHoloSupreme) return;
    e.currentTarget.style.setProperty('--tilt-x', '0deg');
    e.currentTarget.style.setProperty('--tilt-y', '0deg');
    e.currentTarget.style.setProperty('--foil-x', '50%');
    e.currentTarget.style.setProperty('--foil-y', '50%');
  }
```

Add `pulsing && styles.pulse` to the `classNames` array (from Task 7):

```tsx
    (isHolo || isHoloSupreme) && styles.holoShimmer,
    richEffects && isHolo        && styles.richHolo,
    richEffects && isHoloSupreme && styles.richHoloSupreme,
    pulsing && styles.pulse,
    className,
```

Finally, wire `handleArticleClick` on the article's `onClick` (replacing the current `isClickable ? onClick : undefined`):

```tsx
      onClick={handleArticleClick}
```

- [ ] **Step 4: Enrich `richHolo`/`richHoloSupreme` in `CardBase.module.css`**

Replace the `.richHolo::before` background (metal-brushed, tinted by type instead of plain gold):

```css
.richHolo::before {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: inherit;
  padding: 2px;
  background: conic-gradient(
    from var(--rich-angle, 0deg),
    color-mix(in oklch, var(--card-type-color) 20%, oklch(0.95 0.01 278)),
    oklch(0.98 0.01 278),
    color-mix(in oklch, var(--card-type-color) 55%, oklch(0.55 0.02 278)),
    oklch(0.98 0.01 278),
    color-mix(in oklch, var(--card-type-color) 20%, oklch(0.95 0.01 278))
  );
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  animation: richRotate 6s linear infinite;
  pointer-events: none;
}
```

Replace the `.richHoloSupreme::after` background (dedicated LR palette + a pointer-tracked foil highlight layered on top of the existing particles):

```css
.richHoloSupreme::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    radial-gradient(circle at var(--foil-x, 50%) var(--foil-y, 50%), oklch(0.95 0.05 300 / 0.55) 0%, transparent 35%),
    radial-gradient(circle, oklch(0.98 0.02 90) 1.5px, transparent 2px),
    radial-gradient(circle, oklch(0.90 0.05 280) 2px, transparent 2.5px),
    radial-gradient(circle, oklch(0.85 0.09 320) 1px, transparent 1.5px),
    radial-gradient(circle, oklch(0.90 0.05 280) 1px, transparent 1.5px),
    radial-gradient(circle, oklch(0.85 0.12 200) 1px, transparent 1.5px);
  background-size: 140% 140%, 30% 30%, 8% 8%, 25% 25%, 50% 50%, 35% 35%;
  background-position: 0 0, 10% 15%, 75% 25%, 45% 55%, 20% 80%, 85% 70%;
  background-repeat: no-repeat;
  animation: richSparkle 1.6s ease-in-out infinite;
}
```

Add the click-pulse class + keyframe, and extend the `prefers-reduced-motion` block:

```css
.pulse {
  animation: clickFlash 500ms ease-out;
}

@keyframes clickFlash {
  0%   { filter: brightness(1.35) saturate(1.3); }
  100% { filter: brightness(1) saturate(1); }
}
```

```css
@media (prefers-reduced-motion: reduce) {
  .richHolo::before,
  .richHoloSupreme::before {
    animation: none;
  }
  .richHolo::after,
  .richHoloSupreme::after {
    animation: none;
    opacity: 0.6;
  }
  .pulse {
    animation: none;
    filter: brightness(1.15);
  }
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npm run test:run -- CardBase`
Expected: PASS (all tests, including the 3 new ones)

- [ ] **Step 6: Run the full unit/integration suite once, since Tasks 7-8 touch a widely-reused component**

Run: `npm run test:run`
Expected: PASS (no regressions in `CardInspector.test.tsx`, `ExpositionClient.test.tsx`, `ReserveClient.test.tsx`, `PantheonClient.test.tsx`, etc.)

- [ ] **Step 7: Commit**

```bash
git add components/card/CardBase.tsx components/card/CardBase.module.css components/card/CardBase.test.tsx
git commit -m "feat: rendu Inspector enrichi — métal UR teinté par type, palette LR + foil au tilt, pulse au clic"
```

---

### Task 9: `e2e/smoke.spec.ts` — "Passer" redirige désormais immédiatement

**Files:**
- Modify: `e2e/smoke.spec.ts`

**Interfaces:**
- Consumes: the new immediate-redirect behavior of "Passer" from Task 3/4 (no more "Continuer" step needed after clicking it).

- [ ] **Step 1: Update the first smoke test**

In `e2e/smoke.spec.ts`, replace:

```ts
  // 3. Reveal gacha (issue #110) : vérifie que la séquence d'étapes cosmétiques
  // est bien affichée (pas juste un clic à l'aveugle sur Passer/Continuer plus bas).
  await expect(page.getByRole('status')).toBeVisible({ timeout: 10_000 });

  // "Passer" n'apparaît que si l'image met du temps à arriver — sinon le poll a
  // déjà résolu et on passe direct à "Continuer".
  await page.getByRole('button', { name: 'Passer' }).click({ timeout: 15_000 }).catch(() => {});
  await page.getByRole('button', { name: 'Continuer' }).click({ timeout: 90_000 });
```
with:
```ts
  // 3. Reveal gacha v2 (issue #125) : vérifie que la séquence d'étapes cosmétiques
  // est bien affichée, puis utilise "Passer" — visible dès que /api/generate a
  // résolu et toujours actif jusqu'au bout — pour sortir immédiatement sans
  // attendre les paliers timeline (skeleton/aura/bandeau) ni l'image.
  await expect(page.getByRole('status')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Passer' }).click({ timeout: 90_000 });
```

- [ ] **Step 2: Update the second smoke test the same way**

Replace:

```ts
  // 3. Reveal gacha (issue #110) : "Passer" si l'image met du temps, sinon direct "Continuer".
  await page.getByRole('button', { name: 'Passer' }).click({ timeout: 15_000 }).catch(() => {});
  await page.getByRole('button', { name: 'Continuer' }).click({ timeout: 90_000 });
```
with:
```ts
  // 3. Reveal gacha v2 (issue #125) : "Passer" redirige immédiatement.
  await page.getByRole('button', { name: 'Passer' }).click({ timeout: 90_000 });
```

- [ ] **Step 3: Verify locally against the running dev server (best-effort, no live Gemini key required for a dry read)**

Run: `npm run lint && npm run build`
Expected: both green — this task only edits a Playwright spec, no application code; the real signal comes from the next scheduled `@smoke` run in CI (`smoke.yml`), which cannot be triggered synchronously here.

- [ ] **Step 4: Commit**

```bash
git add e2e/smoke.spec.ts
git commit -m "test: smoke prod suit le nouveau skip immédiat du reveal (issue #125)"
```

---

### Task 10: e2e — skeleton vivant en grille (déterministe, sans Gemini/image-gen)

**Why not e2e the reveal overlay itself:** `RevealOverlay`'s own timeline (messages/skeleton/aura/banner/flip/skip) is fully covered by Task 3's unit tests, and `e2e/smoke.spec.ts` (Task 9, real Gemini, runs on `smoke.yml` not on every PR) already exercises the full real flow end-to-end. This codebase's convention (see `e2e/core-loop.spec.ts`) is to **seed data directly** rather than drive `/atelier` in the per-PR `e2e` CI job, specifically to avoid consuming LLM quota / flakiness on every push. `PendingCardArt`'s poll-driven skeleton, on the other hand, is pure DB-state + Supabase realtime-poll — testable in a real browser with zero external API cost by seeding a card with no image and then writing the image URL directly via the service-role admin client.

**Files:**
- Modify: `e2e/helpers/admin.ts`
- Create: `e2e/pending-card-art.spec.ts`

**Interfaces:**
- Consumes: `seedCard`, `cleanupUserCards`, `getUserIdByEmail` (existing, `e2e/helpers/admin.ts`).
- Produces: `setCardImageUrl(cardId: string, imageUrl: string): Promise<void>` (new export, `e2e/helpers/admin.ts`).

- [ ] **Step 1: Add the `setCardImageUrl` helper**

In `e2e/helpers/admin.ts`, add after `seedCard`:

```ts
export async function setCardImageUrl(cardId: string, imageUrl: string): Promise<void> {
  const { error } = await admin().from('cards').update({ image_url_base: imageUrl }).eq('id', cardId);
  if (error) throw new Error(error.message);
}
```

- [ ] **Step 2: Write the e2e spec**

Create `e2e/pending-card-art.spec.ts`:

```ts
// e2e/pending-card-art.spec.ts
import { test, expect } from '@playwright/test';
import { seedCard, setCardImageUrl, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('carte sans illustration → skeleton en grille, puis bascule sur la vraie image dès qu\'elle arrive (issue #125)', async ({ page }) => {
  // insertCard() ne renseigne jamais image_url_base : une carte fraîchement
  // seedée est déjà dans l'état "en attente" ciblé par PendingCardArt.
  const cardId = await seedCard(userId, { name_base: 'Carte en attente', status: 'HAND' });

  await page.goto('/exposition');
  await expect(page.getByRole('status', { name: 'Chargement de la carte…' })).toBeVisible();
  await expect(page.getByText('Carte en attente')).toHaveCount(0);

  await setCardImageUrl(cardId, 'https://picsum.photos/seed/e2e125/400/560');

  await expect(page.getByRole('status', { name: 'Chargement de la carte…' })).toHaveCount(0, { timeout: 5_000 });
  await expect(page.getByText('Carte en attente')).toBeVisible();
});
```

- [ ] **Step 3: Run the new spec locally against a running dev server**

Run: `npx playwright test e2e/pending-card-art.spec.ts`
Expected: PASS — requires `npm run dev` running locally with `E2E_USER_EMAIL`/`E2E_BASE_URL` configured per `.env.example`; in CI this runs as part of the existing `e2e` job in `ci.yml` (no new workflow needed, it's picked up automatically as a `*.spec.ts` file).

- [ ] **Step 4: Commit**

```bash
git add e2e/helpers/admin.ts e2e/pending-card-art.spec.ts
git commit -m "test: e2e du skeleton vivant en grille (issue #125), sans dépendance Gemini/image-gen"
```

---

## Post-plan checklist

- [ ] `npm run test:run` — full suite green
- [ ] `npm run lint` — green
- [ ] `npm run build` — green
- [ ] Manual check in the browser (`npm run dev`): submit a card at `/atelier`, watch the message loop (dev-humor lines included), the 3s/8s/13s milestones, the rarity banner text, the flip, then try "Passer" and confirm the grid shows a skeleton that resolves into the real card.
- [ ] Manual check in `CardInspector`: open a UR and an LR card, confirm the whole-card metallic/prismatic sweep, the enriched border + particles, the foil highlight following the pointer on LR, and the click pulse — with and without `prefers-reduced-motion: reduce` (browser dev tools → Rendering → emulate CSS media feature).
- [ ] `npx playwright test e2e/pending-card-art.spec.ts` — green locally (requires `npm run dev` + e2e env vars)
- [ ] Full e2e suite (`npm run test:e2e` or the project's e2e script) — green, including the updated `smoke.spec.ts` semantics (not run automatically here — validated by CI's `e2e` job on the PR)
