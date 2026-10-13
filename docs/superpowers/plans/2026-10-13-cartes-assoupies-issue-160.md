# Cartes assoupies (RG-22, issue #160) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Signaler les cartes `HAND` sans activité depuis 14 jours (désaturation, badge « Assoupie · N j », « Remiser » mis en avant dans l'inspecteur) et brancher tous les déclencheurs d'activité restants, sans rien automatiser.

**Architecture:** Le calcul est une fonction pure (`lib/dormancy.ts`) appelée **côté serveur** par `app/exposition/page.tsx`, qui transmet à `ExpositionClient` une map `dormantDaysById` (`cardId → jours`). Calculer « maintenant » sur le serveur évite un décalage d'hydratation (`Date.now()` côté client) et laisse intacts les types de `useExpositionChecks`. Les Server Actions de coche, d'exposition et de régénération mettent à jour `cards.last_activity_at` ; la revalidation de `/exposition` qui suit chaque action réveille la carte à l'écran.

**Tech Stack:** Next.js 16 App Router (Server Components, Server Actions), React 19, TypeScript strict, Tailwind v4, Supabase, Vitest + Testing Library (jsdom), Playwright.

**Spec:** `docs/features/cartes-assoupies.md` (fait foi) · RG-22 et US-03 dans `SPECS_FONCTIONNELLES.md` · issue #160.

**Décisions prises avant le plan (session du 2026-10-13) :**
- **Déclencheurs hors liste de la spec** : `regenerateCard` réveille la carte (vrai travail sur le projet). `regenerateCardImage` et `generateMissingStage` ne la réveillent pas (cosmétique / automatique).
- **`pickCard` écrit `last_activity_at` dans le même `update` que `status: 'HAND'`** (atomique), pas via `touchCardActivity` best-effort : si l'écriture séparée échouait, une carte remisée depuis des mois réapparaîtrait assoupie au moment même où on l'expose. Conséquence : la migration `20261013120000_cards_last_activity_at.sql` devient **bloquante** en prod (sans elle, `pickCard` échoue). Task 0 la vérifie.
- **Coches** (`toggleQuest`, `toggleQuestStep`) : `touchCardActivity` en **fin** d'action, après `maybeArchiveCard`, comme les actions d'édition (#158). Placé en dernier, il consomme une réponse absente de la file du mock Supabase (`{}`), donc les tests existants ne bougent pas.
- **Carte sans `last_activity_at`** (champ optionnel côté type, fixtures de test) ou date illisible ou future → **jamais assoupie**. Seul un signal certain affiche le badge.
- **« Remiser » mis en avant** = encart dans l'inspecteur (texte + bouton plein `bg-primary` « Remiser la carte »), visible seulement pour une carte assoupie. L'inspecteur n'a aujourd'hui aucun bouton « Remiser » : il est ajouté pour ce cas uniquement. La grille garde son bouton actuel. Rendu final délégué à #152/#153.
- **Désaturation** : `saturate-50` (identique en Tailwind v3 et v4, `saturate(50%)`), transition `motion-safe:` uniquement (RG-22 : `prefers-reduced-motion`).

## Global Constraints

- Branche `feat/dormant-cards-160`, jamais de commit sur `main`, jamais de merge avant CI verte.
- Commits `type: description` (anglais), chaque message se termine par la ligne `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- TypeScript strict, aucun `any`. Jamais de `try/catch` vide.
- Seuil **fixe 14 jours**, carte `HAND` uniquement. Jours affichés = `floor((now - last_activity_at) / 1 j)`.
- Textes UI exacts : badge « Assoupie · N j » ; Réserve pleine « Exposition pleine — libère une place » + lien « Voir l'Exposition » vers `/exposition`.
- Aucune action automatique, aucune notification, aucun état « assoupie » stocké en base (RG-22).
- Ne jamais renommer `pickCard` / `pauseCard` / `toggleQuest` / `toggleQuestStep` / `regenerateCard`.
- Mobile-first Tailwind, cibles tactiles ≥ 44 px (`min-h-11`).
- Tests composants avec timers : `fireEvent`, jamais `userEvent`.
- Les e2e tournent contre la base Supabase **de prod** (partagée) : la migration doit y être appliquée avant la CI e2e de cette branche.

## Review Focus

1. **Borne exacte des 14 jours** : 13 j 23 h 59 → pas assoupie ; 14 j 0 h → « Assoupie · 14 j ». Tests Task 1.
2. **Carte exposée après un long séjour en Réserve** : elle ne doit pas apparaître assoupie juste après « Exposer ». Couvert par l'`update` atomique de `pickCard` (Task 2) et par l'e2e (Task 6).
3. **Réveil après une coche depuis le bandeau** : badge et désaturation disparaissent après la revalidation. e2e Task 6.
4. **Carte non `HAND`** (Réserve, Panthéon) avec une vieille date : jamais assoupie. Test Task 1 ; la page ne charge que des cartes `HAND` de toute façon.
5. **`last_activity_at` absente ou invalide** : pas de badge, pas d'erreur. Tests Task 1.

---

### Task 0: Prérequis — migration `last_activity_at` en prod

**Files:** aucun.

- [ ] **Step 1: Demander à l'utilisateur de vérifier la migration**

L'agent n'a pas l'autorisation de lire la base de prod. Demander à l'utilisateur de lancer :

```
! npx supabase migration list --linked
```

Expected : la ligne `20261013120000` a une valeur dans la colonne **Remote**.

- [ ] **Step 2: Si absente, la faire appliquer**

```
! npx supabase db push --linked
```

Ne pas démarrer la Task 2 tant que la migration n'est pas confirmée en prod.

---

### Task 1: Logique pure `lib/dormancy.ts`

**Files:**
- Create: `lib/dormancy.ts`
- Test: `lib/dormancy.test.ts`

**Interfaces:**
- Produces :
  - `export const DORMANT_AFTER_DAYS = 14;`
  - `export function dormantDays(card: Pick<Card, 'status' | 'last_activity_at'>, now: number): number | null` — jours d'inactivité si la carte est assoupie, sinon `null`.
  - `export function isDormant(card: Pick<Card, 'status' | 'last_activity_at'>, now: number): boolean`
  - `export function dormantDaysById(cards: Array<Pick<Card, 'id' | 'status' | 'last_activity_at'>>, now: number): Record<string, number>` — seulement les cartes assoupies.
  - `export function dormantLabel(days: number): string` — `« Assoupie · ${days} j »`.

- [ ] **Step 1: Write the failing test**

```ts
// lib/dormancy.test.ts
// RG-22 (issue #160) : carte HAND sans activité depuis 14 jours.
import { describe, it, expect } from 'vitest';
import { DORMANT_AFTER_DAYS, dormantDays, isDormant, dormantDaysById, dormantLabel } from './dormancy';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 9, 13, 12, 0, 0);
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe('dormantDays (RG-22)', () => {
  it('seuil fixe de 14 jours', () => {
    expect(DORMANT_AFTER_DAYS).toBe(14);
  });

  it('13 j 23 h 59 → pas assoupie', () => {
    expect(dormantDays({ status: 'HAND', last_activity_at: ago(14 * DAY - 60_000) }, NOW)).toBeNull();
  });

  it('14 j pile → assoupie depuis 14 j', () => {
    expect(dormantDays({ status: 'HAND', last_activity_at: ago(14 * DAY) }, NOW)).toBe(14);
  });

  it('jours arrondis à l’inférieur : 20 j 23 h → 20', () => {
    expect(dormantDays({ status: 'HAND', last_activity_at: ago(20 * DAY + 23 * 60 * 60 * 1000) }, NOW)).toBe(20);
  });

  it('carte hors HAND (DECK, ARCHIVED) → jamais assoupie', () => {
    expect(dormantDays({ status: 'DECK', last_activity_at: ago(90 * DAY) }, NOW)).toBeNull();
    expect(dormantDays({ status: 'ARCHIVED', last_activity_at: ago(90 * DAY) }, NOW)).toBeNull();
  });

  it('last_activity_at absente, illisible ou future → jamais assoupie', () => {
    expect(dormantDays({ status: 'HAND' }, NOW)).toBeNull();
    expect(dormantDays({ status: 'HAND', last_activity_at: 'pas une date' }, NOW)).toBeNull();
    expect(dormantDays({ status: 'HAND', last_activity_at: new Date(NOW + 30 * DAY).toISOString() }, NOW)).toBeNull();
  });

  it('isDormant suit dormantDays', () => {
    expect(isDormant({ status: 'HAND', last_activity_at: ago(15 * DAY) }, NOW)).toBe(true);
    expect(isDormant({ status: 'HAND', last_activity_at: ago(DAY) }, NOW)).toBe(false);
  });
});

describe('dormantDaysById', () => {
  it('ne garde que les cartes assoupies', () => {
    const cards = [
      { id: 'a', status: 'HAND' as const, last_activity_at: ago(30 * DAY) },
      { id: 'b', status: 'HAND' as const, last_activity_at: ago(2 * DAY) },
    ];
    expect(dormantDaysById(cards, NOW)).toEqual({ a: 30 });
  });
});

describe('dormantLabel', () => {
  it('libellé exact du badge', () => {
    expect(dormantLabel(14)).toBe('Assoupie · 14 j');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/dormancy.test.ts`
Expected: FAIL — `Failed to resolve import "./dormancy"`.

- [ ] **Step 3: Write minimal implementation**

```ts
// lib/dormancy.ts
// RG-22 (issue #160) : une carte HAND sans activité depuis 14 jours est
// « assoupie ». Dérivé à l'affichage, jamais stocké. Le serveur passe `now`
// (app/exposition/page.tsx) : pas de Date.now() au rendu client, donc pas de
// décalage d'hydratation.
import type { Card } from '@/types';

export const DORMANT_AFTER_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

type DormancyInput = Pick<Card, 'status' | 'last_activity_at'>;

// Date absente, illisible ou future : on n'affiche rien plutôt qu'un faux signal.
export function dormantDays(card: DormancyInput, now: number): number | null {
  if (card.status !== 'HAND' || !card.last_activity_at) return null;
  const last = Date.parse(card.last_activity_at);
  if (Number.isNaN(last)) return null;
  const days = Math.floor((now - last) / DAY_MS);
  return days >= DORMANT_AFTER_DAYS ? days : null;
}

export function isDormant(card: DormancyInput, now: number): boolean {
  return dormantDays(card, now) !== null;
}

export function dormantDaysById(
  cards: Array<Pick<Card, 'id'> & DormancyInput>,
  now: number
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const card of cards) {
    const days = dormantDays(card, now);
    if (days !== null) result[card.id] = days;
  }
  return result;
}

export function dormantLabel(days: number): string {
  return `Assoupie · ${days} j`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/dormancy.test.ts`
Expected: PASS (9 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/dormancy.ts lib/dormancy.test.ts
git commit -m "feat: dormancy logic for cards idle 14 days (RG-22)"
```

---

### Task 2: Déclencheurs d'activité dans les Server Actions

**Files:**
- Modify: `lib/actions.ts` (`pickCard` l. 34-37, `toggleQuest` l. 95-99, `toggleQuestStep` l. 131-135, `regenerateCard` l. 274-278, import l. 13)
- Test: `lib/actions.test.ts`

**Interfaces:**
- Consumes : `touchCardActivity(supabase, cardId): Promise<void>` (`lib/quest-guards.ts`, existant, best-effort).
- Produces : rien de nouveau ; comportement des 4 actions étendu.

- [ ] **Step 1: Write the failing tests**

Dans `lib/actions.test.ts`, **remplacer** dans le test `I-01` :

```ts
    expect(client._builder.update).toHaveBeenCalledWith({ status: 'HAND' }, { count: 'exact' });
```

par :

```ts
    // RG-22 : le passage DECK → HAND remet l'activité à maintenant, dans le même update.
    expect(client._builder.update).toHaveBeenCalledWith(
      { status: 'HAND', last_activity_at: expect.any(String) },
      { count: 'exact' }
    );
```

Puis ajouter à la fin du fichier :

```ts
describe('RG-22 — last_activity_at (issue #160)', () => {
  const touched = (client: MockSupabase) =>
    expect(client._builder.update).toHaveBeenCalledWith({ last_activity_at: expect.any(String) });

  it('toggleQuest : coche enregistrée → activité mise à jour', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { card_id: 'card-1', cards: { status: 'HAND' }, quest_steps: [] }, error: null }, // garde
        { error: null }, // update quest
        { count: 5 }, // total
        { count: 2 }, // done
        { error: null }, // touch
      ],
    });
    useSupabase(client);

    expect(await toggleQuest('quest-1', 'card-1', true)).toEqual({});
    touched(client);
  });

  it('toggleQuest : décoche aussi une activité', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { card_id: 'card-1', cards: { status: 'HAND' }, quest_steps: [] }, error: null },
        { error: null },
        { count: 5 },
        { count: 1 },
        { error: null },
      ],
    });
    useSupabase(client);

    expect(await toggleQuest('quest-1', 'card-1', false)).toEqual({});
    touched(client);
  });

  it('toggleQuest : échec de l’update → pas de touch', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { card_id: 'card-1', cards: { status: 'HAND' }, quest_steps: [] }, error: null },
        { error: { message: 'boom' } },
      ],
    });
    useSupabase(client);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect((await toggleQuest('quest-1', 'card-1', true)).error).toBe('Erreur base de données');
    expect(client._builder.update).not.toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
  });

  it('toggleQuestStep : coche enregistrée → activité mise à jour', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { quest_id: 'quest-1', quests: { card_id: 'card-1', cards: { status: 'HAND' } } }, error: null }, // garde
        { error: null }, // update step
        { data: [{ is_completed: true }, { is_completed: false }], error: null }, // steps
        { error: null }, // update quest (sync)
        { count: 3 }, // total
        { count: 1 }, // done
        { error: null }, // touch
      ],
    });
    useSupabase(client);

    expect(await toggleQuestStep('step-1', 'quest-1', 'card-1', true)).toEqual({});
    touched(client);
  });

  it('regenerateCard : régénération réussie → activité mise à jour', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { category: 'Bricolage', origin_title: 'Etagère', origin_rarity_override: null, origin_duration_hours: null, origin_comment: null }, error: null },
        { count: 0 },
        { data: { element: 'EARTH' }, error: null },
        { error: null }, // touch
      ],
    });
    useSupabase(client);
    replaceCardContent.mockResolvedValue({ cardId: 'card-1' });

    expect(await regenerateCard('card-1')).toEqual({});
    touched(client);
  });

  it('regenerateCard : échec → pas de touch', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { category: 'Bricolage', origin_title: 'Etagère', origin_rarity_override: null, origin_duration_hours: null, origin_comment: null }, error: null },
        { count: 0 },
        { data: { element: 'EARTH' }, error: null },
      ],
    });
    useSupabase(client);
    replaceCardContent.mockResolvedValue({ error: 'LLM indisponible', step: 'llm' });

    expect((await regenerateCard('card-1')).error).toBe('LLM indisponible');
    expect(client._builder.update).not.toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/actions.test.ts`
Expected: FAIL — `I-01` (update sans `last_activity_at`) et les 4 tests « activité mise à jour ». Les tests « pas de touch » passent déjà.

- [ ] **Step 3: Write minimal implementation**

`lib/actions.ts`, import l. 13 :

```ts
import { guardQuest, guardQuestStep, maybeArchiveCard, syncQuestCompletion, touchCardActivity } from '@/lib/quest-guards';
```

`pickCard`, remplacer l'update :

```ts
  // RG-22 : remise à maintenant dans le MÊME update que le statut. Une écriture
  // séparée best-effort pourrait échouer et afficher assoupie une carte qu'on
  // vient d'exposer après des mois en Réserve.
  const { error, count: updated } = await supabase
    .from('cards')
    .update({ status: 'HAND', last_activity_at: new Date().toISOString() }, { count: 'exact' })
    .eq('id', cardId)
    .eq('status', 'DECK');
```

`toggleQuest` et `toggleQuestStep`, juste avant `revalidatePath('/exposition');` :

```ts
  const archiveResult = await maybeArchiveCard(supabase, cardId);
  if (archiveResult.error) return archiveResult;

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return {};
```

`regenerateCard`, après la vérification du résultat :

```ts
  if ('error' in result) return { error: result.error };

  // Décision #160 : une régénération complète est une activité (RG-22) ;
  // regenerateCardImage et generateMissingStage n'en sont pas.
  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  revalidatePath('/reserve');
  return {};
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/actions.test.ts lib/quest-edit-actions.test.ts`
Expected: PASS, aucun test existant cassé.

- [ ] **Step 5: Commit**

```bash
git add lib/actions.ts lib/actions.test.ts
git commit -m "feat: checks, expose and regenerate update card activity (RG-22)"
```

---

### Task 3: Exposition — badge et désaturation (grille + Prochaines quêtes)

**Files:**
- Modify: `app/exposition/page.tsx`
- Modify: `components/card/ExpositionClient.tsx`
- Test: `components/card/ExpositionClient.dormant.test.tsx` (nouveau)

**Interfaces:**
- Consumes : `dormantDaysById`, `dormantLabel` (Task 1).
- Produces : prop `ExpositionClient({ initialCards, dormantDaysById = {} }: { initialCards: CardFull[]; dormantDaysById?: Record<string, number> })`. Task 4 y ajoute le passage à l'inspecteur.

- [ ] **Step 1: Write the failing test**

```tsx
// @vitest-environment jsdom
// components/card/ExpositionClient.dormant.test.tsx
// RG-22 (issue #160) : badge « Assoupie · N j » et désaturation sur la grille et
// dans Prochaines quêtes. Le calcul est fait côté serveur (dormantDaysById).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/actions', () => ({ toggleQuest: vi.fn(), toggleQuestStep: vi.fn(), pauseCard: vi.fn() }));
vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ready: true, card: null, skip: vi.fn() }),
}));

import { ExpositionClient } from './ExpositionClient';
import { ToastProvider } from '@/components/ui/ToastProvider';
import type { Card, Quest, Material } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

function makeCard(id: string, name: string): CardFull {
  return {
    id, status: 'HAND', type: 'FIRE', rarity: 'SSR', hp: 40,
    image_prompt_base: 'a monster', image_url_base: 'https://example.test/a.png',
    name_base: name, lore_base: 'Lore', attack_1_name: 'Frappe', attack_1_dmg: 20,
    origin_title: name,
    quests: [{ id: `${id}-q1`, card_id: id, title: 'Étape 1', instruction_details: 'D', sequence_order: 1, is_completed: false, steps: [] }],
    materials: [],
  };
}

function renderExpo(cards: CardFull[], dormantDaysById?: Record<string, number>) {
  return render(<ToastProvider><ExpositionClient initialCards={cards} dormantDaysById={dormantDaysById} /></ToastProvider>);
}

const gridItem = (name: string) =>
  screen.getAllByRole('listitem').find(li => within(li).queryByRole('button', { name: `Remiser ${name}` }))!;

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ExpositionClient — cartes assoupies (RG-22)', () => {
  it('badge et désaturation sur la carte assoupie seulement', () => {
    renderExpo([makeCard('a', 'Alpha'), makeCard('b', 'Beta')], { a: 21 });

    const alpha = gridItem('Alpha');
    expect(within(alpha).getByText('Assoupie · 21 j')).toBeInTheDocument();
    expect(alpha.querySelector('[data-dormant="true"]')).not.toBeNull();

    const beta = gridItem('Beta');
    expect(within(beta).queryByText(/Assoupie/)).not.toBeInTheDocument();
    expect(beta.querySelector('[data-dormant="true"]')).toBeNull();
  });

  it('badge « dormant » dans la ligne Prochaines quêtes', () => {
    renderExpo([makeCard('a', 'Alpha'), makeCard('b', 'Beta')], { a: 21 });
    const panel = screen.getByRole('region', { name: 'Prochaines quêtes' });
    expect(within(panel).getAllByText('Assoupie · 21 j')).toHaveLength(1);
  });

  it('sans map (défaut) → aucune carte assoupie', () => {
    renderExpo([makeCard('a', 'Alpha')]);
    expect(screen.queryByText(/Assoupie/)).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/card/ExpositionClient.dormant.test.tsx`
Expected: FAIL — pas de texte « Assoupie · 21 j ».

- [ ] **Step 3: Write minimal implementation**

`app/exposition/page.tsx` :

```tsx
import { dormantDaysById } from '@/lib/dormancy';
```

Changer le retour de `getExpositionData` en `Promise<{ cards: CardFull[]; dormantDaysById: Record<string, number> }>` :

```tsx
  if (cardsError) throw new Error(cardsError.message);
  if (!cards?.length) return { cards: [], dormantDaysById: {} };
```

et à la fin :

```tsx
  const full = cards.map(c => ({
    ...(c as Card),
    quests: questsWithSteps.filter(q => q.card_id === c.id),
    materials: (materials ?? []).filter(m => m.card_id === c.id) as Material[],
  }));
  // RG-22 : « maintenant » vient du serveur (pas de Date.now() au rendu client).
  return { cards: full, dormantDaysById: dormantDaysById(full, Date.now()) };
}

export default async function ExpositionPage() {
  const { cards, dormantDaysById } = await getExpositionData();
  return <ExpositionClient initialCards={cards} dormantDaysById={dormantDaysById} />;
}
```

`components/card/ExpositionClient.tsx` :

```tsx
import { dormantLabel } from '@/lib/dormancy';
```

Signature :

```tsx
export function ExpositionClient({
  initialCards,
  dormantDaysById = {},
}: {
  initialCards: CardFull[];
  /** RG-22 : jours d'inactivité des cartes assoupies, calculés côté serveur. */
  dormantDaysById?: Record<string, number>;
}) {
```

Lignes du bandeau (remplace le commentaire et le `flatMap`) :

```tsx
  // RG-21 : une ligne par carte HAND, dans l'ordre de la grille. Badge
  // « Assoupie » (RG-22) ; « Dans Dodojo » (#151) reste à brancher.
  const rows: NextQuestRow[] = checks.liveCards.flatMap(card => {
    const action = getNextAction(card.quests);
    if (!action) return [];
    const days = dormantDaysById[card.id];
    const badges: NextQuestRow['badges'] = days !== undefined ? [{ id: 'dormant', label: dormantLabel(days) }] : [];
    return [{ cardId: card.id, projectLabel: projectLabel(card), action, badges }];
  });
```

Dans la grille, au début du `map` :

```tsx
              const dormant = dormantDaysById[card.id];
```

Remplacer le `div` de célébration et ajouter le badge :

```tsx
                  <div
                    data-dormant={dormant !== undefined ? 'true' : undefined}
                    className={`${celebrationClass(checks.celebrations[card.id] ?? null)} motion-safe:transition-[filter] motion-safe:duration-500 ${dormant !== undefined ? 'saturate-50' : ''}`}
                    style={celebrationStyle}
                  >
                    <PendingCardArt
                      card={card}
                      questsCompleted={questsCompleted}
                      questsTotal={questsTotal}
                      stage={getStage(questsCompleted, questsTotal)}
                      onClick={retained ? undefined : () => setSelectedId(card.id)}
                    />
                  </div>
                  {dormant !== undefined && (
                    <span className="self-start rounded-full bg-surface-raised px-2 py-0.5 text-[0.6875rem] font-medium text-muted">
                      {dormantLabel(dormant)}
                    </span>
                  )}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run components/card/`
Expected: PASS, dont les suites `ExpositionClient*.test.tsx` existantes (la prop est optionnelle).

- [ ] **Step 5: Commit**

```bash
git add app/exposition/page.tsx components/card/ExpositionClient.tsx components/card/ExpositionClient.dormant.test.tsx
git commit -m "feat: dormant badge and desaturation on exposition (RG-22)"
```

---

### Task 4: Inspecteur — « Remiser » mis en avant pour une carte assoupie

**Files:**
- Modify: `components/card/CardInspector.tsx` (props l. 25-34, signature l. 69, encart près de `archivedNotice` l. 516)
- Modify: `components/card/ExpositionClient.tsx` (passage des props à `CardInspector`)
- Test: `components/card/CardInspector.test.tsx` (nouveau `describe`)

**Interfaces:**
- Consumes : `dormantDaysById` (Task 3), `pauseCard` via `handleRemiser` existant d'`ExpositionClient`.
- Produces : props `CardInspector` `dormantDays?: number` et `onRemiser?: () => void`. Bouton « Remiser la carte » (libellé distinct du « Remiser {nom} » de la grille, pour lever toute ambiguïté).

- [ ] **Step 1: Write the failing test**

Ajouter à la fin de `components/card/CardInspector.test.tsx` (réutilise `CARD`, `quest`, `renderWithToast` et `fireEvent`, déjà définis ou importés en tête de fichier) :

```tsx
describe('RG-22 — carte assoupie (issue #160)', () => {
  const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1' })];

  it('encart et bouton « Remiser » pour une carte assoupie', () => {
    const onRemiser = vi.fn();
    renderWithToast(
      <CardInspector card={CARD} quests={quests} materials={[]} onClose={() => {}} dormantDays={21} onRemiser={onRemiser} />
    );

    expect(screen.getByText('Aucune activité depuis 21 jours. La remiser libère une place dans l’Exposition.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remiser la carte' }));
    expect(onRemiser).toHaveBeenCalledTimes(1);
  });

  it('carte active (pas de dormantDays) → pas d’encart', () => {
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={() => {}} onRemiser={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Remiser la carte' })).not.toBeInTheDocument();
  });

  it('carte hors HAND → pas d’encart même avec dormantDays', () => {
    renderWithToast(
      <CardInspector card={{ ...CARD, status: 'DECK' }} quests={quests} materials={[]} onClose={() => {}} dormantDays={21} onRemiser={() => {}} />
    );
    expect(screen.queryByRole('button', { name: 'Remiser la carte' })).not.toBeInTheDocument();
  });
});
```


- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/card/CardInspector.test.tsx -t "RG-22"`
Expected: FAIL — texte de l'encart introuvable.

- [ ] **Step 3: Write minimal implementation**

`CardInspectorProps` :

```tsx
  /** RG-22 : jours d'inactivité si la carte est assoupie (calculés côté serveur). */
  dormantDays?: number;
  /** RG-22 : remise en Réserve depuis l'encart « carte assoupie ». */
  onRemiser?: () => void;
```

Signature :

```tsx
export function CardInspector({ card, quests, materials, onClose, onCompleted, archivedNotice, dormantDays, onRemiser }: CardInspectorProps) {
```

Encart, juste avant `{archivedNotice && (` :

```tsx
          {card.status === 'HAND' && dormantDays !== undefined && onRemiser && (
            <div className="flex flex-col gap-2 rounded-md bg-surface px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-ink">
                Aucune activité depuis {dormantDays} jours. La remiser libère une place dans l’Exposition.
              </p>
              <button
                type="button"
                onClick={onRemiser}
                className="flex min-h-11 flex-shrink-0 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90"
              >
                Remiser la carte
              </button>
            </div>
          )}
```

`components/card/ExpositionClient.tsx`, dans le rendu de `CardInspector` :

```tsx
        <CardInspector
          card={selectedCard}
          quests={selectedCard.quests}
          materials={selectedCard.materials}
          onClose={() => setSelectedId(null)}
          onCompleted={finalQuests => setCompleted({ id: selectedCard.id, quests: finalQuests })}
          archivedNotice={archivedSnapshot !== null}
          dormantDays={dormantDaysById[selectedCard.id]}
          onRemiser={() => {
            handleRemiser(selectedCard.id);
            setSelectedId(null);
          }}
        />
```

Ajouter dans `components/card/ExpositionClient.dormant.test.tsx` :

```tsx
import { fireEvent } from '@testing-library/react';
import { pauseCard } from '@/lib/actions';

  it('« Remiser » de l’inspecteur remise la carte et ferme l’inspecteur', async () => {
    (pauseCard as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({});
    renderExpo([makeCard('a', 'Alpha')], { a: 21 });

    fireEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remiser la carte' }));

    expect(pauseCard).toHaveBeenCalledWith('a');
    expect(screen.queryByRole('button', { name: "Fermer l'inspecteur" })).not.toBeInTheDocument();
  });
```

(placer ce `it` dans le `describe` existant et fusionner les imports en tête de fichier. Le nom accessible de la carte cliquable vient de `CardBase` : « {nom} — {type}, {rareté}, {hp} HP », comme dans `ExpositionClient.test.tsx`.)

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run components/card/`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/card/CardInspector.tsx components/card/CardInspector.test.tsx components/card/ExpositionClient.tsx components/card/ExpositionClient.dormant.test.tsx
git commit -m "feat: highlight Remiser in inspector for dormant cards (RG-22)"
```

---

### Task 5: Réserve — US-03 (message + lien vers l'Exposition)

**Files:**
- Modify: `components/card/ReserveClient.tsx` (l. 158-162)
- Modify: `e2e/card-lifecycle.spec.ts` (l. 34)
- Test: `components/card/ReserveClient.test.tsx`

**Interfaces:** aucune nouvelle.

- [ ] **Step 1: Write the failing test**

Ajouter dans `components/card/ReserveClient.test.tsx` (helpers `renderWithToast` et `makeCard` existants) :

```tsx
  it('US-03 : Exposition pleine → message et lien vers /exposition', () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={true} />);
    expect(screen.getByText(/Exposition pleine — libère une place/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir l’Exposition' })).toHaveAttribute('href', '/exposition');
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/card/ReserveClient.test.tsx`
Expected: FAIL — lien introuvable.

- [ ] **Step 3: Write minimal implementation**

Remplacer le bloc `expositionFull &&` du titre :

```tsx
        {expositionFull && (
          <p role="status" className="rounded-md bg-surface px-3 py-1.5 text-xs text-muted">
            Exposition pleine — libère une place.{' '}
            <Link href="/exposition" className="font-semibold text-primary underline-offset-2 hover:underline">
              Voir l’Exposition
            </Link>
          </p>
        )}
```

`e2e/card-lifecycle.spec.ts` l. 34, remplacer le texte attendu :

```ts
    page.getByText('Exposition pleine — libère une place.')
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run components/card/ReserveClient.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/card/ReserveClient.tsx components/card/ReserveClient.test.tsx e2e/card-lifecycle.spec.ts
git commit -m "feat: full exposition message links to exposition (US-03)"
```

---

### Task 6: Parcours e2e

**Files:**
- Modify: `e2e/helpers/admin.ts` (`SeedCard`, `insertCard`)
- Create: `e2e/dormant-cards.spec.ts`

**Interfaces:**
- Produces : `SeedCard.last_activity_at?: string` (ISO), passé à l'insert seulement s'il est défini.

- [ ] **Step 1: Étendre le seed**

`e2e/helpers/admin.ts`, dans `SeedCard` :

```ts
  // RG-22 : ISO. Absent → défaut base (now()).
  last_activity_at: string;
```

Dans `insertCard`, après `attack_1_dmg: 10,` :

```ts
      ...(overrides.last_activity_at ? { last_activity_at: overrides.last_activity_at } : {}),
```

- [ ] **Step 2: Write the e2e spec**

```ts
// e2e/dormant-cards.spec.ts
// RG-22 (issue #160) : carte assoupie signalée, réveillée par une coche ; une
// carte exposée depuis la Réserve n'est pas assoupie.
import { test, expect, type Page } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
});

test.afterEach(async () => {
  await cleanupUserCards(userId);
});

function serverAction(page: Page, path: string) {
  return page.waitForResponse(
    resp => resp.request().method() === 'POST' && resp.url().includes(path) && resp.status() === 200
  );
}

// Viewport mobile : bandeau « Prochaines quêtes » déplié par défaut (RG-21).
test.use({ viewport: { width: 390, height: 844 } });

test('carte assoupie : badge, puis réveil par une coche du bandeau', async ({ page }) => {
  await seedCard(userId, { status: 'HAND', name_base: 'Projet endormi', last_activity_at: daysAgo(20) });
  await page.goto('/exposition');

  const grid = page.locator('main [role="list"]');
  await expect(grid.getByText('Assoupie · 20 j')).toBeVisible();

  // Cliquable seulement après hydratation (cf. e2e/next-quests.spec.ts).
  await expect(page.getByRole('button', { name: 'Prochaines quêtes' })).toHaveAttribute('aria-expanded', 'true');
  const panel = page.getByRole('region', { name: 'Prochaines quêtes' });
  await expect(panel.getByText('Assoupie · 20 j')).toBeVisible();

  await Promise.all([
    serverAction(page, '/exposition'),
    panel.getByRole('button', { name: /^Cocher « Étape 1 »/ }).click(),
  ]);
  await expect(page.getByText(/Assoupie/)).toHaveCount(0);
});

test('carte exposée depuis la Réserve après 60 j : pas assoupie', async ({ page }) => {
  await seedCard(userId, { status: 'DECK', name_base: 'Projet ressorti', last_activity_at: daysAgo(60) });
  await page.goto('/reserve');
  await Promise.all([
    serverAction(page, '/reserve'),
    page.getByRole('button', { name: 'Exposer Projet ressorti' }).click(),
  ]);

  await page.goto('/exposition');
  await expect(page.getByRole('button', { name: 'Remiser Projet ressorti' })).toBeVisible();
  await expect(page.getByText(/Assoupie/)).toHaveCount(0);
});
```

- [ ] **Step 3: Run e2e locally**

Run: `npx playwright test e2e/dormant-cards.spec.ts e2e/card-lifecycle.spec.ts --project=chromium`
Expected: PASS. Prérequis : Task 0 faite (la colonne existe dans la base partagée), `.env.local` avec les variables e2e.

Les sélecteurs du bandeau suivent `e2e/next-quests.spec.ts` (bouton « Prochaines quêtes » + `aria-expanded`, coche `Cocher « {label} » — {projet}`).

- [ ] **Step 4: Commit**

```bash
git add e2e/helpers/admin.ts e2e/dormant-cards.spec.ts
git commit -m "test: e2e dormant cards and wake-up (RG-22)"
```

---

### Task 7: Documentation (critère de merge)

**Files:**
- Modify: `CLAUDE.md` (racine, résumé RG-22)
- Modify: `lib/CLAUDE.md` (entrée « Édition des quêtes (RG-19, issue #158) »)
- Modify: `components/card/CLAUDE.md`
- Modify: `SPECS_FONCTIONNELLES.md` (statut l. 3)
- Modify: `ADR.md` (prérequis de déploiement)
- Modify: `docs/features/cartes-assoupies.md` (cases à cocher)

- [ ] **Step 1: Mettre à jour les documents**

`CLAUDE.md` racine, remplacer la ligne RG-22 à RG-26 par :

```markdown
- **RG-22** : implémentée (#160) — cartes assoupies à 14 j ; voir `lib/CLAUDE.md` et `components/card/CLAUDE.md`. Prérequis de déploiement bloquant : migration `last_activity_at` (`ADR.md`).
- **RG-23 à RG-26** (spécifiées, pas encore implémentées — fiches `docs/features/`) : journal photo (RG-23), découpage IA (RG-24), envoi Dodojo (RG-25), synchro retour Dodojo (RG-26).
```

`lib/CLAUDE.md`, dans l'entrée « Édition des quêtes », remplacer la phrase « Les coches (`toggleQuest`/`toggleQuestStep`) et `DECK → HAND` ne touchent pas encore `last_activity_at` : à brancher par F (#160). » par :

```markdown
**Déclencheurs RG-22 (#160)** : édition (ci-dessus), coches `toggleQuest`/`toggleQuestStep` (`touchCardActivity` en fin d'action), `regenerateCard`, et `pickCard`, qui écrit `last_activity_at` **dans le même update** que `status: 'HAND'` (atomique : une écriture séparée qui échoue afficherait assoupie une carte qu'on vient d'exposer). `regenerateCardImage` et `generateMissingStage` ne réveillent pas la carte (décision #160). Toute future action qui est une activité (photo D #161, découpage IA E #162, synchro Dodojo #151) appelle `touchCardActivity`. Calcul dans `lib/dormancy.ts` (`dormantDays`, seuil `DORMANT_AFTER_DAYS = 14`, date absente/illisible/future → jamais assoupie), appelé côté serveur par `app/exposition/page.tsx` (`dormantDaysById`) : jamais de `Date.now()` au rendu client (décalage d'hydratation).
```

Et dans la phrase « Tant que la migration … n'est pas appliquée, elle logue … (non bloquant …) », ajouter à la suite : « **Depuis #160, la migration est bloquante** : `pickCard` écrit la colonne dans son update de statut et échoue sans elle. »

`components/card/CLAUDE.md`, ajouter :

```markdown
**Cartes assoupies (RG-22, issue #160)** — `ExpositionClient` reçoit `dormantDaysById` (calculé côté serveur, `lib/dormancy.ts`) : badge « Assoupie · N j » sous la carte de la grille et dans la ligne de Prochaines quêtes (`NextQuestRow.badges`, `id: 'dormant'`), désaturation `saturate-50` sur le wrapper `[data-dormant="true"]` avec transition `motion-safe:` uniquement. `CardInspector` affiche un encart avec un bouton « Remiser » plein si `dormantDays` et `onRemiser` sont fournis et la carte est `HAND` ; l'inspecteur n'a pas d'autre bouton « Remiser ». Rendu final délégué à #152/#153. Un test qui monte `ExpositionClient` sans `dormantDaysById` n'a aucune carte assoupie.
```

`SPECS_FONCTIONNELLES.md` l. 3 : « Les règles RG-19, RG-20 (#158), RG-21 (#159) et RG-22 ([#160](https://github.com/ouro84/atrium/issues/160)) sont **implémentées** ; RG-23 à RG-26 décrivent des features **spécifiées, pas encore implémentées** ».

`ADR.md`, dans « Prérequis de déploiement — issue #158 », ajouter : « **Depuis #160, bloquant** : `pickCard` écrit `last_activity_at` avec le statut ; sans la migration, « Exposer » échoue. Les e2e tournant contre la base partagée, la migration doit aussi être appliquée avant la CI e2e. »

`docs/features/cartes-assoupies.md` : cocher les 6 critères d'acceptation (`- [x]`).

- [ ] **Step 2: Vérification complète**

Run: `npx tsc --noEmit` puis `npx eslint .` puis `npx vitest run`
Expected : aucune nouvelle erreur tsc dans les fichiers touchés (3 erreurs préexistantes connues dans `UpdateToast.test.tsx` et `mock-generate.test.ts`, hors périmètre) ; eslint propre ; Vitest vert.

- [ ] **Step 3: Commit**

```bash
git add CLAUDE.md lib/CLAUDE.md components/card/CLAUDE.md SPECS_FONCTIONNELLES.md ADR.md docs/features/cartes-assoupies.md
git commit -m "docs: dormant cards (RG-22, #160)"
```
