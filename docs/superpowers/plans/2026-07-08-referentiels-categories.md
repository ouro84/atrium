# Gestion des référentiels (catégories + mapping élément) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the hardcoded, unvalidated category list and the LLM-decided card element with a managed `categories` referential (name + fixed element + active flag), editable from a new `/admin/referentiels` screen, and make element assignment fully deterministic at generation time.

**Architecture:** A new global `public.categories` table (no per-user RLS, one shared list) is the single source of truth for both the Atelier's category `<select>` and the category→element mapping. `lib/gemini.ts` stops asking the LLM for `type` entirely; `app/api/generate/route.ts` resolves `type` from the referential right after auth, before calling `generateCard`, and injects it into the row before insert. A new admin screen (`/admin/referentiels`) provides CRUD (create, toggle active, delete) using the same "Server Component fetches, Client Component interacts via direct Server Action calls in `useTransition`" pattern already used by `CardInspector.tsx`.

**Tech Stack:** Next.js App Router (Server Components + Server Actions), Supabase (Postgres + RLS), TypeScript strict, Vitest + Testing Library.

## PR Breakdown

This plan ships as **3 sequential PRs**, each independently mergeable with green CI, branched off `main` only after the previous one is merged (each depends on the previous — categories table, then actions built on it, then UI wiring). Each PR ends with its own documentation task, per CLAUDE.md's own rule that docs update in the same PR as the convention they document — do not defer all docs to the last PR.

| PR | Branch | Tasks | What it ships |
|---|---|---|---|
| PR1 | `feat/referentiels-db-pipeline` | 1-4 | `categories` table + RLS, `Category` type, LLM no longer decides `type`, `/api/generate` resolves it deterministically. Atelier still uses the old hardcoded list at this point — fully functional on its own. |
| PR2 | `feat/referentiels-admin-ui` | 5-8 | CRUD Server Actions + `/admin/referentiels` screen + nav link. Referential is manageable, not yet wired to the Atelier. |
| PR3 | `feat/referentiels-atelier-docs` | 9-10 | Atelier fetches categories from the referential (drops the hardcoded list for good) + final docs. |

At the end of Task 4, Task 8, and Task 10, stop and open/merge the PR before branching for the next one — do not accumulate tasks from different PRs on one branch.

## Global Constraints

- TypeScript strict everywhere — no `any`.
- Never commit to `main` directly; never merge before green CI. See PR Breakdown above for branch names.
- `'use server'` directive must live in its own file, never co-located with `'use client'` (see CLAUDE.md piège).
- Server Actions called directly from a Client Component (not via `<form action>`) do NOT need a void wrapper — only `<form action={fn}>` requires `Promise<void>` (see `CardInspector.tsx`'s `toggleQuest`/`toggleQuestStep` usage via `startTransition`, vs. `exposition-actions.ts`'s void wrappers for actual `<form action>` bindings). Use the direct-call + `useTransition` pattern for this admin screen, matching `CardInspector.tsx`.
- Supabase `.delete()` must use `{ count: 'exact' }` and check `count > 0` (silent no-op otherwise — CLAUDE.md piège).
- RLS policies follow the existing style in `supabase/migrations/20260702120000_auth_rls.sql` / `20260703000000_quest_steps.sql`: `public.` schema prefix, `auth.uid()` in `using`/`with check`.
- Server Component pages in this repo (`app/reserve/page.tsx`, `app/pantheon/page.tsx`, `app/exposition/page.tsx`) have no colocated unit test — data-fetching is exercised by e2e / manual verification, not Vitest. Follow this for the two new/rewritten Server Component pages.
- Fold trivial setup (a one-line export change) into the task whose deliverable actually needs it — don't create a standalone task/commit for it.

---

## PR1 — `feat/referentiels-db-pipeline` (Tasks 1-4)

### Task 1: `categories` table — migration, RLS, seed

**Files:**
- Create: `supabase/migrations/20260708000000_categories.sql`
- Modify: `lib/__tests__/rls.integration.test.ts` (append a new `describe` block)

**Interfaces:**
- Produces: table `public.categories(id uuid, name text unique, element text, is_active boolean, created_at timestamptz)`, RLS policy `categories_authenticated_all` (any authenticated user: full access; anonymous: blocked).

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/20260708000000_categories.sql
-- Référentiel des catégories de projet + mapping figé vers un élément
-- (issue #35, P4). Global, pas de scope par utilisateur : voir spec
-- docs/superpowers/specs/2026-07-08-referentiels-categories-design.md.

create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  element    text not null check (element in ('METAL', 'EARTH', 'PLANT', 'FIRE', 'WATER', 'LIGHTNING')),
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.categories enable row level security;

create policy "categories_authenticated_all" on public.categories
  for all
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

insert into public.categories (name, element) values
  ('Bricolage',    'EARTH'),
  ('Tech',         'LIGHTNING'),
  ('Jardinage',    'PLANT'),
  ('Cuisine',      'FIRE'),
  ('Électronique', 'LIGHTNING'),
  ('Menuiserie',   'EARTH'),
  ('Peinture',     'WATER'),
  ('Plomberie',    'WATER'),
  ('Électricité',  'LIGHTNING'),
  ('Autre',        'METAL');
```

- [ ] **Step 2: Apply locally if the Supabase CLI stack is available**

Run: `supabase db reset`
Expected: migration applies with no error, seed rows visible via `supabase db execute "select name, element from categories order by name;"` (10 rows). **If the Supabase CLI/Docker isn't available in this environment**, skip this step — CI's `rls-db` job (`.github/workflows/rls.yml`) will apply and validate it on the PR.

- [ ] **Step 3: Add RLS coverage to the integration test**

Append to `lib/__tests__/rls.integration.test.ts` (after the existing `describe.skipIf(!RUN)('RLS isolation', ...)` block, same file, same imports already present):

```ts
describe.skipIf(!RUN)('RLS categories (global, authenticated-only)', () => {
  let user: { id: string; client: SupabaseClient };
  let categoryId: string;

  beforeAll(async () => {
    user = await makeUser(`cat-${Date.now()}@test.local`);
    const { data, error } = await user.client
      .from('categories')
      .insert({ name: `Test-${Date.now()}`, element: 'METAL' })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message ?? 'insert failed');
    categoryId = data.id;
  });

  afterAll(async () => {
    const a = admin();
    await a.from('categories').delete().eq('id', categoryId);
    await a.auth.admin.deleteUser(user.id);
  });

  it('un utilisateur authentifié peut lire les catégories', async () => {
    const { data } = await user.client.from('categories').select('*').eq('id', categoryId);
    expect(data?.length).toBe(1);
  });

  it('un client anonyme (non authentifié) ne peut pas lire les catégories', async () => {
    const anonClient = createClient(URL, ANON);
    const { data } = await anonClient.from('categories').select('*').eq('id', categoryId);
    expect(data).toEqual([]);
  });
});
```

- [ ] **Step 4: Run it (auto-skips without a local stack)**

Run: `npx vitest run lib/__tests__/rls.integration.test.ts`
Expected: `2 skipped` if no `SUPABASE_LOCAL_URL`/`SUPABASE_LOCAL_ANON_KEY`/`SUPABASE_LOCAL_SERVICE_KEY` env vars are set locally (normal — CI's `rls-db` job sets them and actually runs these). If you do have `supabase start` running locally with the env vars exported (`supabase status -o env`), expect `PASS` on both new tests plus the pre-existing 4.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260708000000_categories.sql lib/__tests__/rls.integration.test.ts
git commit -m "feat: table categories (référentiel global, RLS authenticated-only)"
```

---

### Task 2: `Category` type + retirer `type` du pipeline Gemini

**Files:**
- Modify: `types/index.ts`
- Modify: `lib/gemini.ts`
- Modify: `lib/gemini.test.ts`

**Interfaces:**
- Consumes: nothing new from other tasks.
- Produces: `Category` type (`{ id: string; name: string; element: CardType; is_active: boolean }`) — consumed by Tasks 6 and 9 (`CardType` itself already existed before this feature; Tasks 3 and 5 only need that pre-existing type, not the new `Category` interface). `GeneratedCard.card` no longer has a `type` field — consumed by Task 3.

- [ ] **Step 1: Add the `Category` type**

In `types/index.ts`, after the `Material` interface (end of file):

```ts
export interface Category {
  id: string;
  name: string;
  element: CardType;
  is_active: boolean;
}
```

- [ ] **Step 2: Write the failing tests (remove obsolete `type` assertions first)**

In `lib/gemini.test.ts`:
1. Remove `type: 'FIRE',` from the `VALID.card` fixture (line 10).
2. Delete the whole `it('rejects invalid type', ...)` test block (lines 42-44).

Run: `npx vitest run lib/gemini.test.ts`
Expected: FAIL — `validateGeneratedCard(VALID)` still checks `card.type` against `VALID_TYPES`, and `VALID.card` no longer has a `type` field, so `validateGeneratedCard` returns `false` where the "returns true for valid card" test expects `true`.

- [ ] **Step 3: Implement — remove `type` from the Gemini pipeline**

In `lib/gemini.ts`:

1. Update `GeneratedCard`:

```ts
export type GeneratedCard = {
  card: Omit<Card, 'id' | 'user_id' | 'status' | 'type'>;
  quests: Array<
    Pick<Quest, 'sequence_order' | 'title' | 'instruction_details'> & {
      steps?: Array<Pick<QuestStep, 'sequence_order' | 'label'>>;
    }
  >;
  materials: Array<Pick<Material, 'name' | 'quantity'>>;
};
```

2. Delete the `VALID_TYPES` constant entirely (line `const VALID_TYPES = [...]`) — it becomes dead code.

3. In `validateGeneratedCard`, remove the line:

```ts
  if (!(VALID_TYPES as readonly unknown[]).includes(card.type)) return false;
```

4. In `RESPONSE_SCHEMA.properties.card.properties`, remove the `type` field entirely:

```ts
        rarity:       { type: 'string', enum: ['SR', 'SSR', 'UR', 'LR'] },
        hp:           { type: 'integer' },
```
(delete the `type: { type: 'string', enum: [...] },` line that currently precedes `rarity`)

5. In `RESPONSE_SCHEMA.properties.card.required`, remove `'type'`:

```ts
      required: ['rarity', 'hp', 'name_base', 'lore_base', 'attack_1_name', 'attack_1_dmg'],
```

6. In `buildPrompt`, remove the line `- type parmi METAL, EARTH, PLANT, FIRE, WATER, LIGHTNING (selon la catégorie)` from the generated-fiche bullet list.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/gemini.test.ts`
Expected: PASS — all tests green, including `validateGeneratedCard(VALID)` now that neither the fixture nor the validator reference `type`.

- [ ] **Step 5: Commit**

```bash
git add types/index.ts lib/gemini.ts lib/gemini.test.ts
git commit -m "refactor: retire type du schema/validation Gemini (résolu par le référentiel, RG-04c)"
```

---

### Task 3: Résolution catégorie → élément dans `/api/generate`

**Files:**
- Modify: `app/api/generate/route.ts`
- Modify: `app/api/generate/route.test.ts`

**Interfaces:**
- Consumes: `Category` type (Task 2, only for typing the lookup result), `public.categories` table (Task 1).
- Produces: the inserted card row always has `type` set from the referential — no other task depends on new exports from this one.

- [ ] **Step 1: Write the failing tests**

In `app/api/generate/route.test.ts`:

1. Remove `type: 'FIRE',` from the `GENERATED.card` fixture (line 25) — it no longer exists on `GeneratedCard.card`.

2. Every test that reaches past the auth check now needs one extra leading response in its `responses` array, for the new `categories` lookup query (the shared mock builder consumes responses in call order regardless of table name). Update these tests:

```ts
  it('I-42 : generateCard échoue → 503', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: { element: 'FIRE' }, error: null }] }));
    (generateCard as unknown as Mock).mockRejectedValue(new Error('LLM down'));

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(503);
  });

  it('I-43 : insert carte échoue → 500 (carte)', async () => {
    useSupabase(
      makeSupabase({
        user: USER,
        responses: [
          { data: { element: 'FIRE' }, error: null }, // category lookup
          { data: null, error: { message: 'x' } }, // insert card
        ],
      })
    );

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('carte');
  });

  it('I-44 : insert quêtes échoue → carte supprimée + 500 (quêtes)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { data: { id: 'card-1' }, error: null }, // insert card .select().single()
        { error: { message: 'quests fail' } }, // insert quests .select()
        { error: null }, // delete card (compensation)
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('quêtes');
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('I-45 : insert matériaux échoue → carte supprimée + 500 (matériaux)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { data: { id: 'card-1' }, error: null }, // insert card
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null }, // insert quests .select()
        { error: { message: 'mat fail' } }, // insert materials
        { error: null }, // delete card
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('matériaux');
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('I-47 : succès → 201 { cardId }, statut DECK + user_id + type (référentiel) attachés', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ cardId: 'card-1' });
    expect(client._builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'DECK', user_id: 'user-1', type: 'FIRE' })
    );
    expect(generateCard).toHaveBeenCalledWith('Etagère', 'Bricolage', {});
  });

  it('I-51 : carte avec sous-étapes → insert quest_steps mappé par sequence_order', async () => {
    (generateCard as unknown as Mock).mockResolvedValue({
      ...GENERATED,
      quests: [
        {
          sequence_order: 1,
          title: 'Q',
          instruction_details: 'D',
          steps: [
            { sequence_order: 1, label: 'Sous-étape 1' },
            { sequence_order: 2, label: 'Sous-étape 2' },
          ],
        },
      ],
    });
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { data: { id: 'card-1' }, error: null }, // insert card
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null }, // insert quests .select()
        { error: null }, // insert quest_steps
        { error: null }, // insert materials
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(201);
    expect(client._builder.insert).toHaveBeenCalledWith([
      { sequence_order: 1, label: 'Sous-étape 1', quest_id: 'quest-1' },
      { sequence_order: 2, label: 'Sous-étape 2', quest_id: 'quest-1' },
    ]);
  });

  it('I-52 : insert quest_steps échoue → carte supprimée + 500 (sous-étapes)', async () => {
    (generateCard as unknown as Mock).mockResolvedValue({
      ...GENERATED,
      quests: [
        {
          sequence_order: 1,
          title: 'Q',
          instruction_details: 'D',
          steps: [{ sequence_order: 1, label: 'Sous-étape 1' }],
        },
      ],
    });
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: { message: 'steps fail' } }, // insert quest_steps
        { error: null }, // delete card (compensation)
      ],
    });
    useSupabase(client);

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('sous-étapes');
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('I-49 : champs avancés valides → transmis à generateCard en opts', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });
    useSupabase(client);

    const res = await POST(
      req({ title: 'Etagère', category: 'Bricolage', rarity: 'UR', durationHours: 5, comment: '  contexte  ' })
    );

    expect(res.status).toBe(201);
    expect(generateCard).toHaveBeenCalledWith('Etagère', 'Bricolage', {
      rarity: 'UR',
      durationHours: 5,
      comment: 'contexte',
    });
  });

  it('I-50 : durée en string numérique ("5") → coercée en number', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { data: { element: 'FIRE' }, error: null }, // category lookup
        { data: { id: 'card-1' }, error: null },
        { data: [{ id: 'quest-1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });
    useSupabase(client);

    await POST(req({ title: 'Etagère', category: 'Bricolage', durationHours: '5' }));

    expect(generateCard).toHaveBeenCalledWith('Etagère', 'Bricolage', { durationHours: 5 });
  });
```

3. Add three new tests, right after `I-45` and before `I-47` (category resolution edge cases — insert as their own `describe` block at the end of the file, before the closing `});` of `describe('POST /api/generate', ...)`):

```ts
  // --- Résolution catégorie → élément (issue #35, RG-04c) ---

  it('I-58 : catégorie inconnue → 400, generateCard pas appelé', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: null }] }));

    const res = await POST(req({ title: 'Etagère', category: 'Astrologie' }));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Catégorie invalide');
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-59 : catégorie désactivée (filtrée par is_active=true côté requête) → 400', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: null }] }));

    const res = await POST(req({ title: 'Etagère', category: 'Menuiserie' }));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Catégorie invalide');
    expect(generateCard).not.toHaveBeenCalled();
  });

  it('I-60 : erreur DB lors du lookup catégorie → 500, generateCard pas appelé', async () => {
    useSupabase(makeSupabase({ user: USER, responses: [{ data: null, error: { message: 'db down' } }] }));

    const res = await POST(req({ title: 'Etagère', category: 'Bricolage' }));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('catégorie');
    expect(generateCard).not.toHaveBeenCalled();
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run app/api/generate/route.test.ts`
Expected: FAIL — the route doesn't query `categories` yet, so the mock queue is misaligned (existing tests consume the wrong response for the wrong query) and the new I-58/I-59/I-60 tests get a 201/503 instead of 400/500 since there's no category-lookup/400 branch at all.

- [ ] **Step 3: Implement**

In `app/api/generate/route.ts`, add the import and insert the resolution step between the auth check and the `generateCard` call:

```ts
import { NextRequest, NextResponse } from 'next/server';
import {
  generateCard,
  isValidRarity,
  isValidDurationHours,
  COMMENT_MAX_LENGTH,
  type GenerateOptions,
} from '@/lib/gemini';
import { createClient } from '@/lib/supabase/server';
import { requireUserId } from '@/lib/scope';
import type { CardType } from '@/types';
```

Replace the block from `// NOW generate the card (after auth check passes)` through the `generated = await generateCard(...)` call with:

```ts
  // Résout catégorie → élément AVANT tout appel LLM (RG-04c, issue #35) :
  // le type n'est plus une décision LLM, il est figé par le référentiel.
  const { data: categoryRow, error: categoryError } = await supabase
    .from('categories')
    .select('element')
    .eq('name', category.trim())
    .eq('is_active', true)
    .maybeSingle();

  if (categoryError) {
    console.error('[generate] category lookup error:', categoryError);
    return NextResponse.json({ error: 'Erreur base de données (catégorie)' }, { status: 500 });
  }
  if (!categoryRow) {
    return NextResponse.json({ error: 'Catégorie invalide' }, { status: 400 });
  }
  const element = (categoryRow as { element: CardType }).element;

  // NOW generate the card (after auth + category checks pass)
  let generated;
  try {
    generated = await generateCard(title.trim(), category.trim(), opts);
  } catch (err) {
    console.error('[generate] LLM error:', err);
    return NextResponse.json(
      { error: 'Génération échouée après 2 tentatives. Réessaie dans quelques secondes.' },
      { status: 503 }
    );
  }
```

Then update the card insert call to inject `type`:

```ts
  const { data: card, error: cardError } = await supabase
    .from('cards')
    .insert({ ...generated.card, type: element, status: 'DECK', user_id: userId })
    .select()
    .single();
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run app/api/generate/route.test.ts`
Expected: PASS — all tests including I-58/I-59/I-60.

- [ ] **Step 5: Commit**

```bash
git add app/api/generate/route.ts app/api/generate/route.test.ts
git commit -m "feat: résoudre type depuis le référentiel categories avant génération (RG-04c)"
```

---

### Task 4: Documentation PR1 (RG-04c, RG-09) + vérification

**Files:**
- Modify: `CLAUDE.md`
- Modify: `SPECS_FONCTIONNELLES.md`
- Modify: `RELEASE_NOTES.md`

**Interfaces:**
- Consumes: nothing (docs only).
- Produces: nothing.

- [ ] **Step 1: Update `CLAUDE.md`**

In the "Pièges et décisions non-évidentes" section, add:

```markdown
**Type de carte = résolu depuis `categories`, plus décidé par le LLM (issue #35, RG-04c)** — `public.categories` (globale, RLS `auth.uid() is not null`, pas de scope par utilisateur) associe chaque catégorie à un `element` (`CardType`) figé — seedé par la migration pour l'instant (pas encore d'écran de gestion, à venir). `lib/gemini.ts` ne demande plus `type` au LLM (`RESPONSE_SCHEMA`/`buildPrompt` ne le mentionnent plus). `app/api/generate/route.ts` résout `category → element` juste après la garde d'auth, avant tout appel LLM (catégorie inconnue/désactivée → 400 `Catégorie invalide`), et injecte `type` sur la carte juste avant l'insert. Ne jamais réintroduire `type` dans le schema Gemini ou dans `buildPrompt`.
```

In the "Règles métier critiques (résumé)" section, add after RG-08:

```markdown
- **RG-04c** : Type (élément) déterminé par la catégorie via le référentiel `categories`, jamais par le LLM.
- **RG-09** : Référentiel des catégories global (`public.categories`), pas de scope par utilisateur, géré via `/admin/referentiels`.
```

- [ ] **Step 2: Update `SPECS_FONCTIONNELLES.md`**

In RG-04a, append after the existing paragraph:

```markdown
  > **RG-04c (issue #35)** : Le `type` (élément) n'est plus décidé par le LLM. Il est résolu depuis le référentiel `categories` (nom → élément figé), géré via `/admin/referentiels`. Une catégorie inconnue ou désactivée bloque la génération (400), avant tout appel LLM.
```

Add a new RG after RG-08 (isolation multi-utilisateur section):

```markdown
### Référentiel des catégories
* **RG-09 — Référentiel des catégories :** Les catégories de projet sont gérées dans une table `categories`, globale (pas de scope par utilisateur, contrairement à `cards`/`quests`/`materials`). Chaque catégorie a un nom unique, un élément associé (fixe) et un statut actif/inactif. Seules les catégories actives apparaissent dans le select de l'Atelier. Aucune FK depuis `cards` — la catégorie n'est jamais persistée sur une carte, seul l'élément résultant l'est.
```

- [ ] **Step 3: Update `RELEASE_NOTES.md`**

Add to the `## [Unreleased]` section (top entry):

```markdown
### Type de carte déterministe — référentiel categories (issue #35, 1/3)

- Nouvelle table `public.categories` (globale, RLS `auth.uid() is not null`) — seedée avec les 10 catégories existantes, chacune mappée à un élément fixe.
- Le `type` (élément) d'une carte n'est plus décidé par le LLM : `lib/gemini.ts` ne le demande plus, `app/api/generate/route.ts` le résout depuis le référentiel avant génération et l'injecte avant l'insert (RG-04c). Catégorie inconnue/désactivée → 400, aucun appel LLM.
- L'Atelier utilise encore sa liste de catégories hardcodée à ce stade — le référentiel n'a pas encore d'écran de gestion (à venir).
```

- [ ] **Step 4: Verification**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx vitest run`
Expected: all tests pass, RLS integration tests skipped (no local Supabase stack), no other suite broken.

- [ ] **Step 5: Commit**

```bash
git add CLAUDE.md SPECS_FONCTIONNELLES.md RELEASE_NOTES.md
git commit -m "docs: référentiel categories — RG-04c/RG-09 (PR1)"
```

---

**End of PR1.** Open a PR from `feat/referentiels-db-pipeline` into `main`, wait for green CI, merge. Only then branch `feat/referentiels-admin-ui` off the updated `main` for Task 5.

## PR2 — `feat/referentiels-admin-ui` (Tasks 5-8)

### Task 5: `lib/referentiels-actions.ts` — Server Actions CRUD

**Files:**
- Modify: `lib/actions.ts` (export the existing `getUserOrError` helper — one-line visibility change, folded in here since this is its only consumer)
- Create: `lib/referentiels-actions.ts`
- Create: `lib/referentiels-actions.test.ts`

**Interfaces:**
- Consumes: `Category`/`CardType` types (Task 2), shared Supabase mock `makeSupabase` (`lib/__tests__/supabase-mock.ts`).
- Produces: `createCategory(name: string, element: CardType): Promise<{ error?: string }>`, `updateCategory(id: string, name: string, element: CardType): Promise<{ error?: string }>`, `toggleCategoryActive(id: string, isActive: boolean): Promise<{ error?: string }>`, `deleteCategory(id: string): Promise<{ error?: string }>` — all consumed directly (not via `<form action>`) by Task 6's `ReferentielsClient.tsx`.

- [ ] **Step 1: Export `getUserOrError`**

In `lib/actions.ts`, change:

```ts
async function getUserOrError(
```
to:
```ts
export async function getUserOrError(
```

No test changes needed for this alone — pure visibility change, `lib/actions.test.ts` is unaffected.

- [ ] **Step 2: Write the failing tests**

```ts
// lib/referentiels-actions.test.ts
// Server Actions CRUD du référentiel categories (issue #35). Mock Supabase partagé,
// même pattern que lib/actions.test.ts.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase } from './__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import { createCategory, updateCategory, toggleCategoryActive, deleteCategory } from '@/lib/referentiels-actions';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

const USER = { id: 'user-1' };

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('createCategory', () => {
  it('R-01 : sans session → erreur, pas d’insert', async () => {
    useSupabase(makeSupabase({ user: null }));
    const res = await createCategory('Couture', 'PLANT');
    expect(res.error).toBe('Non authentifié');
  });

  it('R-02 : nom vide/espaces → erreur, pas d’insert', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);
    const res = await createCategory('   ', 'PLANT');
    expect(res.error).toBe('Nom requis');
    expect(client._builder.insert).not.toHaveBeenCalled();
  });

  it('R-03 : nom + élément valides → insert, revalidation, succès', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null }] });
    useSupabase(client);
    const res = await createCategory('Couture', 'PLANT');
    expect(res).toEqual({});
    expect(client._builder.insert).toHaveBeenCalledWith({ name: 'Couture', element: 'PLANT' });
    expect(revalidatePath).toHaveBeenCalledWith('/admin/referentiels');
    expect(revalidatePath).toHaveBeenCalledWith('/atelier');
  });

  it('R-04 : nom dupliqué (contrainte unique, code 23505) → message dédié', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: { code: '23505' } }] });
    useSupabase(client);
    const res = await createCategory('Tech', 'METAL');
    expect(res.error).toBe('Ce nom existe déjà');
  });

  it('R-05 : autre erreur DB → message générique', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: { code: '500', message: 'boom' } }] });
    useSupabase(client);
    const res = await createCategory('Couture', 'PLANT');
    expect(res.error).toBe('Erreur base de données');
  });
});

describe('updateCategory', () => {
  it('R-06 : id + nom + élément → update par id, revalidation', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null }] });
    useSupabase(client);
    const res = await updateCategory('cat-1', 'Couture', 'PLANT');
    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ name: 'Couture', element: 'PLANT' });
    expect(client._builder.eq).toHaveBeenCalledWith('id', 'cat-1');
    expect(revalidatePath).toHaveBeenCalledWith('/admin/referentiels');
  });

  it('R-07 : nom vide → erreur, pas d’update', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);
    const res = await updateCategory('cat-1', '  ', 'PLANT');
    expect(res.error).toBe('Nom requis');
    expect(client._builder.update).not.toHaveBeenCalled();
  });
});

describe('toggleCategoryActive', () => {
  it('R-08 : bascule is_active par id, revalidation', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null }] });
    useSupabase(client);
    const res = await toggleCategoryActive('cat-1', false);
    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ is_active: false });
    expect(client._builder.eq).toHaveBeenCalledWith('id', 'cat-1');
    expect(revalidatePath).toHaveBeenCalledWith('/admin/referentiels');
    expect(revalidatePath).toHaveBeenCalledWith('/atelier');
  });
});

describe('deleteCategory', () => {
  it('R-09 : suppression réussie (count > 0) → succès', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null, count: 1 }] });
    useSupabase(client);
    const res = await deleteCategory('cat-1');
    expect(res).toEqual({});
    expect(revalidatePath).toHaveBeenCalledWith('/admin/referentiels');
    expect(revalidatePath).toHaveBeenCalledWith('/atelier');
  });

  it('R-10 : count 0 → « introuvable », pas de revalidation', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null, count: 0 }] });
    useSupabase(client);
    const res = await deleteCategory('cat-1');
    expect(res.error).toBe('Catégorie introuvable');
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run lib/referentiels-actions.test.ts`
Expected: FAIL with `Cannot find module '@/lib/referentiels-actions'`.

- [ ] **Step 4: Implement**

```ts
// lib/referentiels-actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { getUserOrError } from '@/lib/actions';
import type { CardType } from '@/types';

export async function createCategory(name: string, element: CardType): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const trimmed = name.trim();
  if (!trimmed) return { error: 'Nom requis' };

  const { error } = await supabase.from('categories').insert({ name: trimmed, element });

  if (error) {
    console.error('[createCategory]', error);
    return { error: (error as { code?: string }).code === '23505' ? 'Ce nom existe déjà' : 'Erreur base de données' };
  }

  revalidatePath('/admin/referentiels');
  revalidatePath('/atelier');
  return {};
}

export async function updateCategory(
  id: string,
  name: string,
  element: CardType
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const trimmed = name.trim();
  if (!trimmed) return { error: 'Nom requis' };

  const { error } = await supabase.from('categories').update({ name: trimmed, element }).eq('id', id);

  if (error) {
    console.error('[updateCategory]', error);
    return { error: (error as { code?: string }).code === '23505' ? 'Ce nom existe déjà' : 'Erreur base de données' };
  }

  revalidatePath('/admin/referentiels');
  revalidatePath('/atelier');
  return {};
}

export async function toggleCategoryActive(id: string, isActive: boolean): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error } = await supabase.from('categories').update({ is_active: isActive }).eq('id', id);

  if (error) {
    console.error('[toggleCategoryActive]', error);
    return { error: 'Erreur base de données' };
  }

  revalidatePath('/admin/referentiels');
  revalidatePath('/atelier');
  return {};
}

export async function deleteCategory(id: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error, count } = await supabase
    .from('categories')
    .delete({ count: 'exact' })
    .eq('id', id);

  if (error) {
    console.error('[deleteCategory]', error);
    return { error: 'Erreur base de données' };
  }
  if (count === null || count === 0) {
    return { error: 'Catégorie introuvable' };
  }

  revalidatePath('/admin/referentiels');
  revalidatePath('/atelier');
  return {};
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run lib/referentiels-actions.test.ts lib/actions.test.ts`
Expected: PASS — all 10 new tests green, `lib/actions.test.ts` unaffected by the `getUserOrError` export.

- [ ] **Step 6: Commit**

```bash
git add lib/actions.ts lib/referentiels-actions.ts lib/referentiels-actions.test.ts
git commit -m "feat: Server Actions CRUD du référentiel categories"
```

---

### Task 6: Écran admin `/admin/referentiels`

**Files:**
- Modify: `components/card/CardBase.tsx` (export the existing `TYPE_LABELS` map — one-line visibility change, folded in here since this is its only consumer)
- Create: `components/admin/ReferentielsClient.tsx`
- Create: `components/admin/ReferentielsClient.test.tsx`
- Create: `app/admin/referentiels/page.tsx`

**Interfaces:**
- Consumes: `Category` type (Task 2), `createCategory`/`updateCategory`/`toggleCategoryActive`/`deleteCategory` (Task 5).
- Produces: `ReferentielsClient({ initialCategories: Category[] })` — no other task consumes this directly (leaf UI), but Task 7 links to `/admin/referentiels` in the nav.

- [ ] **Step 1: Export `TYPE_LABELS`**

In `components/card/CardBase.tsx`, change:

```ts
const TYPE_LABELS: Record<CardType, string> = {
```
to:
```ts
export const TYPE_LABELS: Record<CardType, string> = {
```

Run: `npx vitest run components/card/CardBase.test.tsx`
Expected: PASS — pure visibility change, no behavior touched.

- [ ] **Step 2: Write the failing component tests**

```tsx
// components/admin/ReferentielsClient.test.tsx
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach, type Mock } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/referentiels-actions', () => ({
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  toggleCategoryActive: vi.fn(),
  deleteCategory: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { ReferentielsClient } from './ReferentielsClient';
import { createCategory, toggleCategoryActive, deleteCategory } from '@/lib/referentiels-actions';
import type { Category } from '@/types';

const CATEGORIES: Category[] = [
  { id: 'cat-1', name: 'Bricolage', element: 'EARTH', is_active: true },
  { id: 'cat-2', name: 'Menuiserie', element: 'EARTH', is_active: false },
];

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => cleanup());

describe('ReferentielsClient — liste', () => {
  it('affiche chaque catégorie avec son élément et son statut', () => {
    render(<ReferentielsClient initialCategories={CATEGORIES} />);
    expect(screen.getByText('Bricolage')).toBeInTheDocument();
    expect(screen.getByText('Menuiserie')).toBeInTheDocument();
    expect(screen.getAllByText('Terre').length).toBe(2); // TYPE_LABELS.EARTH
  });
});

describe('ReferentielsClient — ajout', () => {
  it('soumet createCategory avec le nom et l’élément saisis', async () => {
    (createCategory as unknown as Mock).mockResolvedValue({});
    render(<ReferentielsClient initialCategories={[]} />);

    await userEvent.type(screen.getByLabelText('Nom'), 'Couture');
    await userEvent.selectOptions(screen.getByLabelText('Élément'), 'PLANT');
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }));

    expect(createCategory).toHaveBeenCalledWith('Couture', 'PLANT');
  });

  it('affiche l’erreur retournée par createCategory', async () => {
    (createCategory as unknown as Mock).mockResolvedValue({ error: 'Ce nom existe déjà' });
    render(<ReferentielsClient initialCategories={[]} />);

    await userEvent.type(screen.getByLabelText('Nom'), 'Tech');
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ce nom existe déjà');
  });
});

describe('ReferentielsClient — actions par ligne', () => {
  it('active/désactive via toggleCategoryActive', async () => {
    (toggleCategoryActive as unknown as Mock).mockResolvedValue({});
    render(<ReferentielsClient initialCategories={CATEGORIES} />);

    await userEvent.click(screen.getByRole('button', { name: 'Désactiver Bricolage' }));

    expect(toggleCategoryActive).toHaveBeenCalledWith('cat-1', false);
  });

  it('supprime via deleteCategory', async () => {
    (deleteCategory as unknown as Mock).mockResolvedValue({});
    render(<ReferentielsClient initialCategories={CATEGORIES} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Bricolage' }));

    expect(deleteCategory).toHaveBeenCalledWith('cat-1');
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run components/admin/ReferentielsClient.test.tsx`
Expected: FAIL with `Cannot find module './ReferentielsClient'`.

- [ ] **Step 4: Implement**

Note: no local `categories` array state — the list renders directly from the `initialCategories` prop, and every mutation calls `router.refresh()` on success to re-fetch the Server Component and get fresh props. This avoids fabricating a client-side id for a newly-created row (which would break a follow-up toggle/delete on that row, since the DB wouldn't recognize a made-up id). `updateCategory` is not used here — this first cut has no inline-rename control (create/toggle/delete only, matching the tests above).

```tsx
// components/admin/ReferentielsClient.tsx
'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createCategory, toggleCategoryActive, deleteCategory } from '@/lib/referentiels-actions';
import { TYPE_LABELS } from '@/components/card/CardBase';
import type { Category, CardType } from '@/types';

const ELEMENTS = Object.keys(TYPE_LABELS) as CardType[];

export function ReferentielsClient({ initialCategories }: { initialCategories: Category[] }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [element, setElement] = useState<CardType>('METAL');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleAdd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createCategory(name, element);
      if (result.error) {
        setError(result.error);
        return;
      }
      setName('');
      router.refresh();
    });
  }

  function handleToggle(cat: Category) {
    setError(null);
    startTransition(async () => {
      const result = await toggleCategoryActive(cat.id, !cat.is_active);
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  function handleDelete(cat: Category) {
    setError(null);
    startTransition(async () => {
      const result = await deleteCategory(cat.id);
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cat-name" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
            Nom
          </label>
          <input
            id="cat-name"
            value={name}
            onChange={e => setName(e.target.value)}
            disabled={isPending}
            className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cat-element" className="font-display text-xs font-medium uppercase tracking-widest text-muted">
            Élément
          </label>
          <select
            id="cat-element"
            value={element}
            onChange={e => setElement(e.target.value as CardType)}
            disabled={isPending}
            className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
          >
            {ELEMENTS.map(el => (
              <option key={el} value={el}>{TYPE_LABELS[el]}</option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Ajouter
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}

      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-widest text-muted">
            <th className="pb-2">Nom</th>
            <th className="pb-2">Élément</th>
            <th className="pb-2">Statut</th>
            <th className="pb-2">Actions</th>
          </tr>
        </thead>
        <tbody>
          {initialCategories.map(cat => (
            <tr key={cat.id} className="border-t border-surface-raised">
              <td className="py-2 text-ink">{cat.name}</td>
              <td className="py-2 text-muted">{TYPE_LABELS[cat.element]}</td>
              <td className="py-2 text-muted">{cat.is_active ? 'Active' : 'Inactive'}</td>
              <td className="py-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggle(cat)}
                    disabled={isPending}
                    aria-label={`${cat.is_active ? 'Désactiver' : 'Activer'} ${cat.name}`}
                    className="rounded-md border border-surface-raised px-2 py-1 text-xs text-muted transition-colors hover:text-ink disabled:opacity-50"
                  >
                    {cat.is_active ? 'Désactiver' : 'Activer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(cat)}
                    disabled={isPending}
                    aria-label={`Supprimer ${cat.name}`}
                    className="rounded-md border border-surface-raised px-2 py-1 text-xs text-muted transition-colors hover:border-red-300 hover:text-red-600 disabled:opacity-50"
                  >
                    Supprimer
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run components/admin/ReferentielsClient.test.tsx`
Expected: PASS — all 5 tests green.

- [ ] **Step 6: Create the Server Component page**

```tsx
// app/admin/referentiels/page.tsx
import { createClient } from '@/lib/supabase/server';
import { ReferentielsClient } from '@/components/admin/ReferentielsClient';
import type { Category } from '@/types';

export default async function ReferentielsPage() {
  const supabase = await createClient();

  const { data: categories, error } = await supabase
    .from('categories')
    .select('*')
    .order('name');

  if (error) {
    return (
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Référentiels</h1>
        <p role="alert" className="text-sm text-red-600">Erreur de chargement. Réessaie.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <h1 className="font-display mb-8 text-xl font-semibold text-ink">Référentiels</h1>
      <ReferentielsClient initialCategories={(categories ?? []) as Category[]} />
    </div>
  );
}
```

No colocated test for this file (Server Component data-fetching page — see Global Constraints).

- [ ] **Step 7: Commit**

```bash
git add components/card/CardBase.tsx components/admin/ReferentielsClient.tsx components/admin/ReferentielsClient.test.tsx app/admin/referentiels/page.tsx
git commit -m "feat: écran admin /admin/referentiels (CRUD categories)"
```

---

### Task 7: Lien nav « Référentiels »

**Files:**
- Modify: `components/ui/AppNav.tsx`
- Modify: `components/ui/AppNav.test.tsx`

**Interfaces:**
- Consumes: route `/admin/referentiels` (Task 6).
- Produces: nothing consumed by later tasks.

- [ ] **Step 1: Write the failing test**

Add to `components/ui/AppNav.test.tsx`, inside the existing `describe('AppNav — responsive', ...)` block:

```ts
  it('le lien Référentiels est présent (desktop + drawer)', () => {
    render(<AppNav />);
    expect(screen.getAllByRole('link', { name: 'Référentiels' }).length).toBeGreaterThan(0);
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/ui/AppNav.test.tsx`
Expected: FAIL — no element with accessible name "Référentiels" exists yet.

- [ ] **Step 3: Implement**

In `components/ui/AppNav.tsx`, add the entry to the single shared `NAV_ITEMS` array (both desktop `ul` and mobile drawer render from it, so one change covers both):

```ts
const NAV_ITEMS = [
  { href: '/exposition',           label: 'Exposition' },
  { href: '/reserve',              label: 'Réserve' },
  { href: '/pantheon',             label: 'Panthéon' },
  { href: '/admin/referentiels',   label: 'Référentiels' },
] as const;
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run components/ui/AppNav.test.tsx`
Expected: PASS — all tests green, including the new one.

- [ ] **Step 5: Commit**

```bash
git add components/ui/AppNav.tsx components/ui/AppNav.test.tsx
git commit -m "feat: lien nav Référentiels vers /admin/referentiels"
```

---

### Task 8: Documentation PR2 (écran admin) + vérification

**Files:**
- Modify: `CLAUDE.md`
- Modify: `RELEASE_NOTES.md`

**Interfaces:**
- Consumes: nothing (docs only).
- Produces: nothing.

- [ ] **Step 1: Extend the CLAUDE.md piège paragraph**

Replace the paragraph added in Task 4 (`**Type de carte = résolu depuis...`) with:

```markdown
**Type de carte = résolu depuis `categories`, plus décidé par le LLM (issue #35, RG-04c)** — `public.categories` (globale, RLS `auth.uid() is not null`, pas de scope par utilisateur) associe chaque catégorie à un `element` (`CardType`) figé, géré via l'écran `/admin/referentiels` (`lib/referentiels-actions.ts` : `createCategory`/`updateCategory`/`toggleCategoryActive`/`deleteCategory`, appelées directement depuis le Client Component en `useTransition`, pas de wrapper void car pas de `<form action>`). `lib/gemini.ts` ne demande plus `type` au LLM (`RESPONSE_SCHEMA`/`buildPrompt` ne le mentionnent plus). `app/api/generate/route.ts` résout `category → element` juste après la garde d'auth, avant tout appel LLM (catégorie inconnue/désactivée → 400 `Catégorie invalide`), et injecte `type` sur la carte juste avant l'insert. Ne jamais réintroduire `type` dans le schema Gemini ou dans `buildPrompt`. (L'Atelier utilise encore la liste hardcodée à ce stade — branchement dynamique dans une PR suivante.)
```

- [ ] **Step 2: Update `RELEASE_NOTES.md`**

Add to the `## [Unreleased]` section (top entry, above the PR1 entry from Task 4):

```markdown
### Écran admin du référentiel des catégories (issue #35, 2/3)

- Nouvel écran `/admin/referentiels` (lien nav "Référentiels") : CRUD (ajout, activation/désactivation, suppression) sur le référentiel `categories`, via Server Actions (`lib/referentiels-actions.ts`).
```

- [ ] **Step 3: Verification**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx vitest run`
Expected: all tests pass, RLS integration tests skipped (no local Supabase stack), no other suite broken.

- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md RELEASE_NOTES.md
git commit -m "docs: écran admin référentiel categories (PR2)"
```

---

**End of PR2.** Open a PR from `feat/referentiels-admin-ui` into `main`, wait for green CI, merge. Only then branch `feat/referentiels-atelier-docs` off the updated `main` for Task 9.

## PR3 — `feat/referentiels-atelier-docs` (Tasks 9-10)

### Task 9: Atelier — catégories dynamiques depuis le référentiel

**Files:**
- Create: `components/atelier/AtelierForm.tsx`
- Create: `components/atelier/AtelierForm.test.tsx`
- Modify: `app/atelier/page.tsx`
- Delete: `app/atelier/atelier.test.tsx` (superseded by `AtelierForm.test.tsx`)

**Interfaces:**
- Consumes: `Category` type (Task 2).
- Produces: nothing consumed by later tasks (leaf UI).

- [ ] **Step 1: Write the failing tests for the extracted component**

```tsx
// components/atelier/AtelierForm.test.tsx
// @vitest-environment jsdom
// Formulaire avancé (issue #20) + catégories dynamiques (issue #35) : section
// repliée par défaut, champs facultatifs, payload envoyé à /api/generate,
// select catégorie alimenté par les props (plus de CATEGORIES hardcodé).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { AtelierForm } from './AtelierForm';
import type { Category } from '@/types';

const CATEGORIES: Category[] = [
  { id: 'cat-1', name: 'Bricolage', element: 'EARTH', is_active: true },
  { id: 'cat-2', name: 'Tech', element: 'LIGHTNING', is_active: true },
];

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

function mockFetchOk() {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ cardId: 'card-1' }),
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function bodyOf(fetchMock: ReturnType<typeof vi.fn>) {
  return JSON.parse(fetchMock.mock.calls[0][1].body as string);
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('AtelierForm — catégories dynamiques (issue #35)', () => {
  it('le select catégorie n’affiche que les catégories reçues en props', () => {
    render(<AtelierForm categories={CATEGORIES} />);
    const select = screen.getByLabelText('Catégorie') as HTMLSelectElement;
    const options = Array.from(select.options).map(o => o.value).filter(Boolean);
    expect(options).toEqual(['Bricolage', 'Tech']);
  });
});

describe('AtelierForm — formulaire avancé', () => {
  it('la section « Options avancées » est repliée par défaut', () => {
    const { container } = render(<AtelierForm categories={CATEGORIES} />);
    const details = container.querySelector('details');
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute('open');
  });

  it('parcours nominal : titre + catégorie seuls (aucun champ avancé)', async () => {
    const fetchMock = mockFetchOk();
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(bodyOf(fetchMock)).toEqual({ title: 'Etagère', category: 'Bricolage' });
    expect(push).toHaveBeenCalledWith('/reserve');
  });

  it('champs avancés renseignés → envoyés dans le payload', async () => {
    const fetchMock = mockFetchOk();
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Cuisine IKEA');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.selectOptions(screen.getByLabelText('Rareté (forcée)'), 'UR');
    await userEvent.type(screen.getByLabelText('Durée estimée (heures)'), '5');
    await userEvent.type(screen.getByLabelText('Commentaire (contexte)'), 'cuisine 12m²');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    expect(bodyOf(fetchMock)).toEqual({
      title: 'Cuisine IKEA',
      category: 'Bricolage',
      rarity: 'UR',
      durationHours: 5,
      comment: 'cuisine 12m²',
    });
  });

  it('affiche l’erreur retournée par l’API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'Rareté invalide' }),
    }));
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'X');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Tech');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Rareté invalide');
    expect(push).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run components/atelier/AtelierForm.test.tsx`
Expected: FAIL with `Cannot find module './AtelierForm'`.

- [ ] **Step 3: Implement — extract `AtelierForm.tsx`**

```tsx
// components/atelier/AtelierForm.tsx
'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { Category } from '@/types';

const RARITIES = [
  { value: 'SR', label: 'SR — Facile' },
  { value: 'SSR', label: 'SSR — Technique' },
  { value: 'UR', label: 'UR — Expert' },
  { value: 'LR', label: 'LR — Maîtrise rare' },
] as const;

const COMMENT_MAX = 500;

export function AtelierForm({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const form = e.currentTarget;
    const title = (form.elements.namedItem('title') as HTMLInputElement).value.trim();
    const category = (form.elements.namedItem('category') as HTMLSelectElement).value;
    const rarity = (form.elements.namedItem('rarity') as HTMLSelectElement).value;
    const durationRaw = (form.elements.namedItem('durationHours') as HTMLInputElement).value.trim();
    const comment = (form.elements.namedItem('comment') as HTMLTextAreaElement).value.trim();

    // On n'envoie que les champs avancés réellement renseignés : le back
    // retombe sur la décision LLM (RG-04a / RG-05) pour tout champ absent.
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

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json() as { cardId?: string; error?: string };

      if (!res.ok) {
        setError(data.error ?? 'Erreur inconnue');
        return;
      }

      router.push('/reserve');
    } catch {
      setError('Impossible de contacter le serveur. Vérifie ta connexion.');
    } finally {
      setLoading(false);
    }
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
            disabled={loading}
            className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none disabled:opacity-50"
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
            disabled={loading}
            className="rounded-md border border-surface-raised bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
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
                disabled={loading}
                defaultValue=""
                className="rounded-md border border-surface-raised bg-surface-raised px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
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
                disabled={loading}
                className="rounded-md border border-surface-raised bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none disabled:opacity-50"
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
                disabled={loading}
                className="resize-y rounded-md border border-surface-raised bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none disabled:opacity-50"
              />
            </div>
          </div>
        </details>

        {error && (
          <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? 'Invocation en cours…' : 'Invoquer la carte'}
        </button>
      </form>
    </div>
  );
}
```

- [ ] **Step 4: Rewrite `app/atelier/page.tsx` as a thin Server Component**

```tsx
// app/atelier/page.tsx
import { createClient } from '@/lib/supabase/server';
import { AtelierForm } from '@/components/atelier/AtelierForm';
import type { Category } from '@/types';

export default async function AtelierPage() {
  const supabase = await createClient();

  const { data: categories } = await supabase
    .from('categories')
    .select('*')
    .eq('is_active', true)
    .order('name');

  return <AtelierForm categories={(categories ?? []) as Category[]} />;
}
```

- [ ] **Step 5: Delete the superseded test file**

```bash
git rm app/atelier/atelier.test.tsx
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx vitest run components/atelier/AtelierForm.test.tsx`
Expected: PASS — all 6 tests green.

Run: `npx vitest run` (full suite)
Expected: no leftover reference to the deleted `app/atelier/atelier.test.tsx`, no other suite broken.

- [ ] **Step 7: Commit**

```bash
git add components/atelier/AtelierForm.tsx components/atelier/AtelierForm.test.tsx app/atelier/page.tsx
git commit -m "refactor: Atelier — catégories dynamiques depuis le référentiel (extraction AtelierForm)"
```

---

### Task 10: Documentation PR3 (Atelier) + vérification finale

**Files:**
- Modify: `CLAUDE.md`
- Modify: `RELEASE_NOTES.md`

**Interfaces:**
- Consumes: nothing (docs only).
- Produces: nothing (terminal task).

- [ ] **Step 1: Finalize the CLAUDE.md piège paragraph**

Replace the paragraph extended in Task 8 with its final form:

```markdown
**Type de carte = résolu depuis `categories`, plus décidé par le LLM (issue #35, RG-04c)** — `public.categories` (globale, RLS `auth.uid() is not null`, pas de scope par utilisateur) associe chaque catégorie à un `element` (`CardType`) figé, géré via l'écran `/admin/referentiels` (`lib/referentiels-actions.ts`). `app/atelier/page.tsx` (Server Component) fetch les catégories actives et les passe en props à `AtelierForm.tsx` (Client Component) — plus de `const CATEGORIES` hardcodé. `lib/gemini.ts` ne demande plus `type` au LLM (`RESPONSE_SCHEMA`/`buildPrompt` ne le mentionnent plus). `app/api/generate/route.ts` résout `category → element` juste après la garde d'auth, avant tout appel LLM (catégorie inconnue/désactivée → 400 `Catégorie invalide`), et injecte `type` sur la carte juste avant l'insert. Ne jamais réintroduire `type` dans le schema Gemini ou dans `buildPrompt`.
```

- [ ] **Step 2: Update `RELEASE_NOTES.md`**

Add to the `## [Unreleased]` section (top entry, above the PR2 entry from Task 8):

```markdown
### Atelier — catégories dynamiques depuis le référentiel (issue #35, 3/3)

- `app/atelier/page.tsx` devient un Server Component qui fetch les catégories actives depuis `categories` et les passe à `AtelierForm.tsx` (Client Component extrait) — retire le `const CATEGORIES` hardcodé pour de bon.
```

- [ ] **Step 3: Full verification**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx eslint .`
Expected: no errors (warnings on files already ignored by config, e.g. `.css`, are fine — same baseline as before this change).

Run: `npx vitest run`
Expected: all tests pass, none skipped except the RLS integration tests (skip without a local Supabase stack, as before).

- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md RELEASE_NOTES.md
git commit -m "docs: Atelier — référentiel categories (PR3, finalise issue #35)"
```
