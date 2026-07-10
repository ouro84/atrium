# Atelier — reveal gacha/pioche TCG (issue #110) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer le spinner de création de carte à l'Atelier par un overlay plein écran type "ouverture de pack" : étapes textuelles théâtrales, poll de l'illustration en arrière-plan, suspense proportionnel à la rareté, reveal final.

**Architecture:** Un hook `useCardImagePoll` isolé gère le polling Supabase de l'image (testable sans UI). Un composant `RevealOverlay` orchestre la state machine de phases (`steps → polling → suspense → reveal`) à partir d'une promesse de génération passée par `AtelierForm`, qui ne fait plus que déclencher le fetch et déléguer l'affichage.

**Tech Stack:** Next.js App Router (Client Components), TypeScript strict, Vitest + Testing Library, CSS Modules (pas de lib d'animation — cohérent avec le reste du projet), client Supabase browser (`@/lib/supabase/client`).

## Global Constraints

- Aucune nouvelle dépendance npm (pas de framer-motion/gsap) — CSS pur + `setTimeout`/`setInterval`, comme le reste du projet.
- `prefers-reduced-motion: reduce` doit neutraliser tout mouvement (shake, halo animé) en gardant l'information statique — pattern déjà établi dans `CardBase.module.css`.
- Le contrat de `/api/generate` (`{ cardId, status }` en succès, `{ error }` en échec) ne change pas.
- Tests avec `vi.useFakeTimers()` + `vi.advanceTimersByTime` pour tout timing — jamais de vrais `setTimeout` qui font attendre la suite de tests.
- Toujours répondre en français à l'utilisateur — UI copy en français, code/commentaires en anglais convention du projet (voir CLAUDE.md).

---

### Task 1: Pool de messages cosmétiques + tirage aléatoire

**Files:**
- Create: `components/atelier/reveal-messages.ts`
- Test: `components/atelier/reveal-messages.test.ts`

**Interfaces:**
- Produces: `REVEAL_MESSAGES: readonly string[]` (pool de 15 messages), `pickRevealSteps(stepCount: number, random?: () => number): string[]`

- [ ] **Step 1: Write the failing test**

```typescript
// components/atelier/reveal-messages.test.ts
import { describe, it, expect } from 'vitest';
import { REVEAL_MESSAGES, pickRevealSteps } from './reveal-messages';

describe('REVEAL_MESSAGES', () => {
  it('contient au moins 15 messages uniques', () => {
    expect(REVEAL_MESSAGES.length).toBeGreaterThanOrEqual(15);
    expect(new Set(REVEAL_MESSAGES).size).toBe(REVEAL_MESSAGES.length);
  });
});

describe('pickRevealSteps', () => {
  it('retourne le nombre de messages demandé', () => {
    expect(pickRevealSteps(5).length).toBe(5);
    expect(pickRevealSteps(4).length).toBe(4);
  });

  it('ne retourne jamais deux fois le même message', () => {
    const picked = pickRevealSteps(5);
    expect(new Set(picked).size).toBe(picked.length);
  });

  it('est déterministe avec un random injecté (idx=0 à chaque tirage)', () => {
    const picked = pickRevealSteps(3, () => 0);
    expect(picked).toEqual(REVEAL_MESSAGES.slice(0, 3));
  });

  it('ne dépasse jamais la taille du pool', () => {
    expect(pickRevealSteps(999).length).toBe(REVEAL_MESSAGES.length);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/atelier/reveal-messages.test.ts`
Expected: FAIL — `Cannot find module './reveal-messages'`

- [ ] **Step 3: Write minimal implementation**

```typescript
// components/atelier/reveal-messages.ts
export const REVEAL_MESSAGES = [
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
] as const;

export function pickRevealSteps(stepCount: number, random: () => number = Math.random): string[] {
  const pool = [...REVEAL_MESSAGES];
  const picked: string[] = [];
  const count = Math.min(stepCount, pool.length);
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/atelier/reveal-messages.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add components/atelier/reveal-messages.ts components/atelier/reveal-messages.test.ts
git commit -m "feat: pool de messages cosmétiques pour le reveal gacha (issue #110)"
```

---

### Task 2: Hook `useCardImagePoll`

**Files:**
- Create: `components/atelier/useCardImagePoll.ts`
- Test: `components/atelier/useCardImagePoll.test.ts`

**Interfaces:**
- Consumes: `createClient` from `@/lib/supabase/client` (mocké en test), `Card` type from `@/types`
- Produces: `useCardImagePoll(cardId: string | null): { card: Card | null; ready: boolean; skip: () => void }`, constants `IMAGE_POLL_INTERVAL_MS`, `IMAGE_POLL_TIMEOUT_MS`

- [ ] **Step 1: Write the failing test**

```typescript
// components/atelier/useCardImagePoll.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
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

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.card?.image_url_base).toBe('https://img/base.png');
  });

  it("continue de poller tant que l'image est absente, jusqu'au timeout", async () => {
    mockSingle.mockResolvedValue({ data: makeCard() });
    const { result } = renderHook(() => useCardImagePoll('card-1'));

    await waitFor(() => expect(mockSingle).toHaveBeenCalledTimes(1));
    expect(result.current.ready).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(IMAGE_POLL_TIMEOUT_MS + IMAGE_POLL_INTERVAL_MS);
    });

    expect(result.current.ready).toBe(true);
  });

  it('skip() force ready=true immédiatement', async () => {
    mockSingle.mockResolvedValueOnce({ data: makeCard() });
    const { result } = renderHook(() => useCardImagePoll('card-1'));
    await waitFor(() => expect(mockSingle).toHaveBeenCalledTimes(1));

    act(() => result.current.skip());

    expect(result.current.ready).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/atelier/useCardImagePoll.test.ts`
Expected: FAIL — `Cannot find module './useCardImagePoll'`

- [ ] **Step 3: Write minimal implementation**

```typescript
// components/atelier/useCardImagePoll.ts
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
  const skippedRef = useRef(false);

  useEffect(() => {
    setCard(null);
    setReady(false);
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

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/atelier/useCardImagePoll.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add components/atelier/useCardImagePoll.ts components/atelier/useCardImagePoll.test.ts
git commit -m "feat: hook de polling image_url_base pour le reveal gacha (issue #110)"
```

---

### Task 3: `RevealOverlay` — séquence d'étapes + gestion erreur

**Files:**
- Create: `components/atelier/RevealOverlay.tsx`
- Create: `components/atelier/RevealOverlay.module.css`
- Test: `components/atelier/RevealOverlay.test.tsx`

**Interfaces:**
- Consumes: `pickRevealSteps` (Task 1), `useCardImagePoll` (Task 2), `CardBase` from `@/components/card/CardBase`, `getStage` from `@/lib/card-evolution`
- Produces: `export type GenerateResponse = { cardId: string; status: 'HAND' | 'DECK' } | { error: string }`, `RevealOverlay({ request, onComplete, onError }: { request: Promise<GenerateResponse>; onComplete: (status: 'HAND' | 'DECK') => void; onError: (message: string) => void })`

This task covers phase `'steps'` only (mocking `useCardImagePoll` to control later phases in later tests). Full phase wiring (`polling → suspense → reveal`) is Task 4.

- [ ] **Step 1: Write the failing test**

```typescript
// components/atelier/RevealOverlay.test.tsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { RevealOverlay, STEP_MS } from './RevealOverlay';

vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ card: null, ready: false, skip: vi.fn() }),
}));

function pending<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('RevealOverlay — phase steps', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('affiche une première étape au montage', () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent(/\.\.\.$/);
  });

  it("avance d'étape toutes les STEP_MS", () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} />);
    const first = screen.getByRole('status').textContent;

    act(() => vi.advanceTimersByTime(STEP_MS));

    expect(screen.getByRole('status').textContent).not.toBe(first);
  });

  it("termine l'étape en cours puis remonte l'erreur (ne coupe pas en plein milieu)", async () => {
    const { promise, resolve } = pending<{ error: string }>();
    const onError = vi.fn();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={onError} />);

    act(() => vi.advanceTimersByTime(500)); // en plein milieu de la 1ère étape
    await act(async () => {
      resolve({ error: 'Quota dépassé' });
      await Promise.resolve();
    });

    expect(onError).not.toHaveBeenCalled(); // pas encore, l'étape n'est pas finie

    await act(async () => {
      await vi.advanceTimersByTimeAsync(STEP_MS);
    });

    expect(onError).toHaveBeenCalledWith('Quota dépassé');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/atelier/RevealOverlay.test.tsx`
Expected: FAIL — `Cannot find module './RevealOverlay'`

- [ ] **Step 3: Write minimal implementation**

```css
/* components/atelier/RevealOverlay.module.css */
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
  font-family: var(--font-display, inherit);
  font-size: 0.95rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  opacity: 0.9;
}

.skipButton {
  position: absolute;
  bottom: 2rem;
  right: 2rem;
  border: 1px solid oklch(0.98 0.004 278 / 0.35);
  border-radius: 0.375rem;
  padding: 0.5rem 1rem;
  font-size: 0.8rem;
  color: inherit;
  background: transparent;
}

.suspense {
  animation: suspenseShake var(--shake-duration, 260ms) ease-in-out infinite;
}

.suspenseHalo {
  box-shadow: 0 0 var(--halo-blur, 40px) var(--halo-spread, 8px) var(--halo-color, transparent);
}

@keyframes suspenseShake {
  0%, 100% { transform: translate(0, 0); }
  25%      { transform: translate(calc(var(--shake-amplitude, 0px) * -1), 0); }
  75%      { transform: translate(var(--shake-amplitude, 0px), 0); }
}

@media (prefers-reduced-motion: reduce) {
  .suspense {
    animation: none;
  }
}
```

```typescript
// components/atelier/RevealOverlay.tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import { CardBase } from '@/components/card/CardBase';
import { getStage } from '@/lib/card-evolution';
import { pickRevealSteps } from './reveal-messages';
import { useCardImagePoll } from './useCardImagePoll';
import type { CardRarity } from '@/types';
import styles from './RevealOverlay.module.css';

export const STEP_MS = 2200;
export const SUSPENSE_MS = 900;
const STEP_COUNT_MIN = 4;
const STEP_COUNT_MAX = 5;

export type GenerateResponse =
  | { cardId: string; status: 'HAND' | 'DECK' }
  | { error: string };

type Phase = 'steps' | 'polling' | 'suspense' | 'reveal';

const SHAKE_AMPLITUDE_PX: Record<CardRarity, number> = { SR: 0, SSR: 1, UR: 3, LR: 6 };
const HALO_COLOR: Record<CardRarity, string> = {
  SR: 'transparent',
  SSR: 'transparent',
  UR: 'color-mix(in oklch, oklch(0.55 0.180 55) 45%, transparent)',
  LR: 'color-mix(in oklch, oklch(0.45 0.210 278) 45%, transparent)',
};

export interface RevealOverlayProps {
  request: Promise<GenerateResponse>;
  onComplete: (status: 'HAND' | 'DECK') => void;
  onError: (message: string) => void;
}

export function RevealOverlay({ request, onComplete, onError }: RevealOverlayProps) {
  const [phase, setPhase] = useState<Phase>('steps');
  const [stepIndex, setStepIndex] = useState(0);
  const [steps] = useState(() =>
    pickRevealSteps(STEP_COUNT_MIN + Math.floor(Math.random() * (STEP_COUNT_MAX - STEP_COUNT_MIN + 1)))
  );
  const [generateResult, setGenerateResult] = useState<{ cardId: string; status: 'HAND' | 'DECK' } | null>(null);

  const poll = useCardImagePoll(phase === 'polling' ? generateResult?.cardId ?? null : null);

  useEffect(() => {
    let cancelled = false;
    let stepTimer: ReturnType<typeof setTimeout>;
    let currentStepEndsAt = Date.now() + STEP_MS;
    const sequenceStartedAt = Date.now();
    const sequenceDurationMs = steps.length * STEP_MS;

    function scheduleNextStep(index: number) {
      if (index >= steps.length - 1) return;
      stepTimer = setTimeout(() => {
        if (cancelled) return;
        setStepIndex(index + 1);
        currentStepEndsAt = Date.now() + STEP_MS;
        scheduleNextStep(index + 1);
      }, STEP_MS);
    }
    scheduleNextStep(0);

    request.then(result => {
      if (cancelled) return;

      if ('error' in result) {
        const remaining = Math.max(0, currentStepEndsAt - Date.now());
        setTimeout(() => {
          if (!cancelled) onError(result.error);
        }, remaining);
        return;
      }

      const remaining = Math.max(0, sequenceDurationMs - (Date.now() - sequenceStartedAt));
      setTimeout(() => {
        if (!cancelled) {
          setGenerateResult(result);
          setPhase('polling');
        }
      }, remaining);
    });

    return () => {
      cancelled = true;
      clearTimeout(stepTimer);
    };
  }, [request, steps, onError]);

  useEffect(() => {
    if (phase !== 'polling' || !poll.ready) return;
    const t = setTimeout(() => setPhase('reveal'), SUSPENSE_MS);
    setPhase('suspense');
    return () => clearTimeout(t);
  }, [phase, poll.ready]);

  if (phase === 'steps' || phase === 'polling') {
    return (
      <div className={styles.overlay}>
        <p role="status" aria-live="polite" className={styles.stepText}>
          {phase === 'polling' ? "Révélation de l'illustration..." : steps[stepIndex]}
        </p>
        {phase === 'polling' && (
          <button type="button" className={styles.skipButton} onClick={poll.skip}>
            Passer
          </button>
        )}
      </div>
    );
  }

  if (!generateResult) return null; // ne devrait pas arriver (poll actif ⇒ generateResult défini)

  const rarity = poll.card?.rarity ?? 'SR';
  const shakeStyle = {
    '--shake-amplitude': `${SHAKE_AMPLITUDE_PX[rarity]}px`,
    '--halo-color': HALO_COLOR[rarity],
  } as React.CSSProperties;

  return (
    <div className={styles.overlay}>
      <div
        className={phase === 'suspense' ? `${styles.suspense} ${styles.suspenseHalo}` : undefined}
        style={shakeStyle}
      >
        {poll.card && (
          <CardBase
            card={poll.card}
            questsCompleted={0}
            questsTotal={0}
            stage={getStage(0, 0)}
          />
        )}
      </div>
      {phase === 'reveal' && (
        <button
          type="button"
          className={styles.skipButton}
          onClick={() => onComplete(generateResult.status)}
        >
          Continuer
        </button>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/atelier/RevealOverlay.test.tsx`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add components/atelier/RevealOverlay.tsx components/atelier/RevealOverlay.module.css components/atelier/RevealOverlay.test.tsx
git commit -m "feat: overlay reveal gacha, phase étapes + gestion erreur (issue #110)"
```

---

### Task 4: `RevealOverlay` — poll, suspense rareté et reveal final

**Files:**
- Modify: `components/atelier/RevealOverlay.test.tsx`

**Interfaces:**
- Consumes: `useCardImagePoll` (réel cette fois, mocké différemment pour piloter `ready`/`card`)

- [ ] **Step 1: Write the failing test**

Ajouter au fichier existant (remplacer le mock global `useCardImagePoll` par un mock contrôlable par test) :

```typescript
// components/atelier/RevealOverlay.test.tsx (ajouts)
const pollState: { ready: boolean; card: unknown; skip: ReturnType<typeof vi.fn> } = {
  ready: false,
  card: null,
  skip: vi.fn(),
};

vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => pollState,
}));

function makeCard(rarity: 'SR' | 'UR' | 'LR') {
  return {
    id: 'card-1', status: 'HAND', type: 'FIRE', rarity, hp: 40,
    image_prompt_base: 'x', name_base: 'Test', lore_base: 'Lore',
    attack_1_name: 'Coup', attack_1_dmg: 10,
  };
}

describe('RevealOverlay — polling, suspense, reveal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pollState.ready = false;
    pollState.card = null;
  });
  afterEach(() => vi.useRealTimers());

  it('passe en polling puis suspense puis reveal une fois poll.ready', async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} />);

    await act(async () => {
      resolve({ cardId: 'card-1', status: 'HAND' });
      await vi.advanceTimersByTimeAsync(STEP_MS * 5);
    });
    expect(screen.getByRole('status')).toHaveTextContent("Révélation de l'illustration...");

    pollState.ready = true;
    pollState.card = makeCard('LR');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SUSPENSE_MS);
    });

    expect(screen.getByRole('button', { name: 'Continuer' })).toBeInTheDocument();
  });

  it('le clic sur Continuer appelle onComplete avec le bon status', async () => {
    const onComplete = vi.fn();
    const { promise, resolve } = pending<{ cardId: string; status: 'DECK' }>();
    render(<RevealOverlay request={promise} onComplete={onComplete} onError={vi.fn()} />);

    pollState.ready = true;
    pollState.card = makeCard('SR');
    await act(async () => {
      resolve({ cardId: 'card-1', status: 'DECK' });
      await vi.advanceTimersByTimeAsync(STEP_MS * 5 + SUSPENSE_MS);
    });

    screen.getByRole('button', { name: 'Continuer' }).click();
    expect(onComplete).toHaveBeenCalledWith('DECK');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/atelier/RevealOverlay.test.tsx`
Expected: FAIL — le mock global précédent (`ready: false` figé) empêche d'atteindre la phase reveal, ou le bouton "Continuer" n'apparaît pas.

- [ ] **Step 3: Fix implementation if needed**

Le composant `RevealOverlay` de la Task 3 gère déjà `poll.ready`/`poll.card` dynamiquement — aucune modification de `RevealOverlay.tsx` n'est nécessaire si son effet `useEffect(() => { if (phase !== 'polling' || !poll.ready) return; ... }, [phase, poll.ready])` réagit bien au changement de `pollState.ready` entre deux rendus. Si le test échoue parce que le mock ne déclenche pas de re-render (objet muté sans nouveau rendu), ajuster le mock pour retourner un nouvel objet à chaque appel :

```typescript
vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ...pollState }),
}));
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/atelier/RevealOverlay.test.tsx`
Expected: PASS (5 tests au total)

- [ ] **Step 5: Commit**

```bash
git add components/atelier/RevealOverlay.test.tsx
git commit -m "test: reveal gacha — poll, suspense rareté, reveal final (issue #110)"
```

---

### Task 5: Intégration dans `AtelierForm`

**Files:**
- Modify: `components/atelier/AtelierForm.tsx`
- Test: `components/atelier/AtelierForm.test.tsx` (créer si absent, sinon étendre)

**Interfaces:**
- Consumes: `RevealOverlay`, `GenerateResponse` (Task 3)
- Produces: `AtelierForm` monte `RevealOverlay` au submit au lieu du spinner bouton seul.

- [ ] **Step 1: Write the failing test**

```typescript
// components/atelier/AtelierForm.test.tsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AtelierForm } from './AtelierForm';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

vi.mock('./RevealOverlay', () => ({
  RevealOverlay: ({ onComplete }: { onComplete: (s: 'HAND' | 'DECK') => void }) => (
    <div>
      <p>Overlay actif</p>
      <button onClick={() => onComplete('HAND')}>Simuler fin</button>
    </div>
  ),
}));

describe('AtelierForm — intégration RevealOverlay', () => {
  beforeEach(() => {
    push.mockReset();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ cardId: 'card-1', status: 'HAND' }),
    }) as unknown as typeof fetch;
  });

  it('monte RevealOverlay au submit au lieu du spinner bouton', () => {
    render(<AtelierForm categories={[]} />);
    fireEvent.change(screen.getByLabelText('Titre du projet'), { target: { value: 'Test' } });
    fireEvent.submit(screen.getByRole('button', { name: /Invoquer/ }).closest('form')!);

    expect(screen.getByText('Overlay actif')).toBeInTheDocument();
  });

  it("onComplete redirige selon le status renvoyé par l'overlay", () => {
    render(<AtelierForm categories={[]} />);
    fireEvent.change(screen.getByLabelText('Titre du projet'), { target: { value: 'Test' } });
    fireEvent.submit(screen.getByRole('button', { name: /Invoquer/ }).closest('form')!);

    fireEvent.click(screen.getByText('Simuler fin'));

    expect(push).toHaveBeenCalledWith('/exposition');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/atelier/AtelierForm.test.tsx`
Expected: FAIL — `AtelierForm` ne monte jamais `RevealOverlay` aujourd'hui (state `loading` binaire).

- [ ] **Step 3: Write minimal implementation**

```typescript
// components/atelier/AtelierForm.tsx
'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { Category } from '@/types';
import { RevealOverlay, type GenerateResponse } from './RevealOverlay';

const RARITIES = [
  { value: 'SR', label: 'SR — Facile' },
  { value: 'SSR', label: 'SSR — Technique' },
  { value: 'UR', label: 'UR — Expert' },
  { value: 'LR', label: 'LR — Maîtrise rare' },
] as const;

const COMMENT_MAX = 500;

export function AtelierForm({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [request, setRequest] = useState<Promise<GenerateResponse> | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const form = e.currentTarget;
    const title = (form.elements.namedItem('title') as HTMLInputElement).value.trim();
    const category = (form.elements.namedItem('category') as HTMLSelectElement).value;
    const rarity = (form.elements.namedItem('rarity') as HTMLSelectElement).value;
    const durationRaw = (form.elements.namedItem('durationHours') as HTMLInputElement).value.trim();
    const comment = (form.elements.namedItem('comment') as HTMLTextAreaElement).value.trim();

    const payload: {
      title: string;
      category: string;
      rarity?: string;
      durationHours?: number;
      comment?: string;
    } = { title, category };
    if (rarity) payload.rarity = rarity;
    if (durationRaw) payload.durationHours = Number(durationRaw);
    if (comment) payload.comment = comment;

    const req = fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(async res => {
        const data = (await res.json()) as { cardId?: string; status?: 'HAND' | 'DECK'; error?: string };
        if (!res.ok) return { error: data.error ?? 'Erreur inconnue' };
        return { cardId: data.cardId!, status: data.status! };
      })
      .catch(() => ({ error: 'Impossible de contacter le serveur. Vérifie ta connexion.' }));

    setRequest(req);
  }

  function handleOverlayComplete(status: 'HAND' | 'DECK') {
    router.push(status === 'HAND' ? '/exposition' : '/reserve');
  }

  function handleOverlayError(message: string) {
    setError(message);
    setRequest(null);
  }

  if (request) {
    return <RevealOverlay request={request} onComplete={handleOverlayComplete} onError={handleOverlayError} />;
  }

  return (
    <div className="mx-auto max-w-lg px-6 py-12">
      <h1 className="font-display mb-2 text-2xl font-semibold tracking-tight text-ink">
        Invocation
      </h1>
      <p className="mb-8 text-sm text-muted">
        Décris ton projet. Un monstre en naîtra.
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="title" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
            Titre du projet
          </label>
          <input
            id="title"
            name="title"
            type="text"
            required
            placeholder="ex: Monter une cuisine IKEA"
            className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="category" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
            Catégorie
          </label>
          <select
            id="category"
            name="category"
            required
            className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
          >
            <option value="">Sélectionner…</option>
            {categories.map(cat => (
              <option key={cat.id} value={cat.name}>{cat.name}</option>
            ))}
          </select>
        </div>

        <details className="rounded-md border border-surface-raised bg-surface">
          <summary className="cursor-pointer select-none px-3 py-2 font-display text-xs font-medium uppercase tracking-widest text-muted">
            Options avancées
          </summary>
          <div className="flex flex-col gap-5 border-t border-surface-raised px-3 py-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="rarity" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
                Rareté (forcée)
              </label>
              <select
                id="rarity"
                name="rarity"
                defaultValue=""
                className="rounded-md border border-surface-raised bg-surface-raised px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
              >
                <option value="">Laisser le LLM décider</option>
                {RARITIES.map(r => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="durationHours" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
                Durée estimée (heures)
              </label>
              <input
                id="durationHours"
                name="durationHours"
                type="number"
                min="0"
                step="0.5"
                inputMode="decimal"
                placeholder="Laisser vide = LLM décide (10 HP = 1h)"
                className="rounded-md border border-surface-raised bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="comment" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
                Commentaire (contexte)
              </label>
              <textarea
                id="comment"
                name="comment"
                rows={3}
                maxLength={COMMENT_MAX}
                placeholder="ex: J'ai déjà les outils, cuisine de 12m²…"
                className="resize-y rounded-md border border-surface-raised bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        </details>

        {error && (
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
        >
          Invoquer la carte
        </button>
      </form>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/atelier/AtelierForm.test.tsx`
Expected: PASS (2 tests)

- [ ] **Step 5: Run full unit suite (non-régression)**

Run: `npm run test:run`
Expected: PASS — vérifier notamment qu'aucun test e2e/lint cassé par le retrait des `disabled={loading}` (ces attributs disparaissent puisque le formulaire est démonté pendant l'overlay, plus besoin de les désactiver).

- [ ] **Step 6: Commit**

```bash
git add components/atelier/AtelierForm.tsx components/atelier/AtelierForm.test.tsx
git commit -m "feat: intègre le reveal gacha dans AtelierForm (issue #110)"
```

---

### Task 6: Ajustement e2e + vérification manuelle

**Files:**
- Modify: `e2e/core-loop.spec.ts` (si le parcours de création y est testé)

**Interfaces:**
- Aucune nouvelle interface — ajustement de sélecteurs e2e existants.

- [ ] **Step 1: Repérer les assertions e2e actuelles sur la création de carte**

Run: `grep -rn "Invoquer\|api/generate\|Invocation en cours" e2e/*.spec.ts`

- [ ] **Step 2: Adapter les assertions**

Remplacer toute assertion sur le texte bouton "Invocation en cours…" (disparu) par une attente sur l'apparition du bouton "Continuer" (fin de l'overlay) ou "Passer" (fallback rapide en CI avec `IMAGE_GEN_DISABLE=true`), puis la navigation vers `/exposition` ou `/reserve`. Exemple de pattern à utiliser dans le spec concerné :

```typescript
await page.getByRole('button', { name: 'Invoquer la carte' }).click();
await page.getByRole('button', { name: 'Passer' }).click({ trial: false }).catch(() => {});
await expect(page).toHaveURL(/\/(exposition|reserve)/, { timeout: 30000 });
```

(Le `.catch` couvre le cas où l'image arrive avant que "Passer" ne soit cliqué — le poll bascule alors directement en "Continuer".)

- [ ] **Step 3: Lancer le test e2e concerné en local**

Run: `npx playwright test e2e/core-loop.spec.ts`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add e2e/core-loop.spec.ts
git commit -m "test: adapte le parcours e2e création au reveal gacha (issue #110)"
```

---

### Task 7: Vérification finale et Pull Request

- [ ] **Step 1: Lancer la suite complète**

Run: `npm run test:run && npm run lint && npm run build`
Expected: tout PASS.

- [ ] **Step 2: Vérifier manuellement dans le navigateur**

`npm run dev` → `/atelier` → créer une carte → observer la séquence d'étapes, le poll, le suspense (forcer une rareté UR/LR via "Options avancées" → Rareté forcée), le reveal, la redirection. Vérifier aussi le chemin d'erreur (couper la clé Gemini temporairement ou observer un `429`) et le clic "Passer".

- [ ] **Step 3: Push et ouverture de la PR**

```bash
git push -u origin feat/110-reveal-gacha-atelier
gh pr create --title "feat: reveal gacha/pioche TCG à l'Atelier (#110)" --body "$(cat <<'EOF'
## Summary
- Overlay plein écran remplaçant le spinner de création : séquence d'étapes cosmétiques théâtrales, poll de l'illustration en arrière-plan, suspense proportionnel à la rareté, reveal final.
- Nouveau hook `useCardImagePoll` (polling `image_url_base` via le client Supabase browser, RLS déjà scopée).
- `AtelierForm` ne gère plus qu'un state `request`/`error`, délègue l'affichage à `RevealOverlay`.

Closes #110

## Test plan
- [ ] `npm run test:run` vert
- [ ] `npm run lint` vert
- [ ] Parcours manuel /atelier : création SR (pas de suspense marqué) et LR (shake/halo visibles)
- [ ] Clic "Passer" pendant le poll → reveal sans image, redirection correcte
- [ ] Erreur LLM (429/retry épuisé) pendant la séquence → étape en cours se termine puis erreur affichée
EOF
)"
```

- [ ] **Step 4: Ne pas merger avant CI verte** (règle projet, voir CLAUDE.md) — attendre le retour CI/review avant tout merge.

---

## Branche

Créer la branche avant de commencer (Task 1) :

```bash
git checkout main
git pull
git checkout -b feat/110-reveal-gacha-atelier
```
