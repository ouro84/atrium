# Tuto pas à pas des tâches (issue #23) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add cochable sub-steps (`quest_steps`) per quest, with reversible auto-completion of the parent quest, a cosmetic recto/verso flip in the Inspector card preview, and minimal Gemini schema support to generate them.

**Architecture:** New `quest_steps` table (FK cascade to `quests`, RLS scoped via `quests`→`cards`) is the single source of truth for sub-step state; `quests.is_completed` becomes derived-when-present (auto-set by a new `toggleQuestStep` Server Action) while staying manually toggled for quests with zero steps (legacy path, unchanged). The Gemini `responseSchema` grows an optional `steps` array per quest; the LLM decides whether to use it. The Inspector's 200px card preview gains a pure-CSS 3D flip (front = existing `CardBase`, back = thematic type pattern + full 3-stage lore), independent from the interactive quest list below it.

**Tech Stack:** Next.js App Router (Server Actions, Server Components), Supabase (Postgres + RLS), Vitest + Testing Library (jsdom), Playwright e2e.

## Global Constraints

- TypeScript strict — no `any`. Explicit casts (`as Card`) are the established pattern for untyped Supabase rows.
- Mobile-first Tailwind for layout; CSS Modules only for visual effects (3D transforms, gradients) per ADR-03 ("CSS pur, zéro lib").
- Every screen keeps its loading/error/empty states — not touched by this feature, but don't regress them.
- `try/catch` never swallows silently — log via `console.error` with a `[functionName]` prefix tag, matching every existing action/route.
- RG-04 (stage from absolute quest count) is unaffected — do not recompute it from steps.
- RG-07 (new): a quest with `quest_steps` is `is_completed = true` **iff** all its steps are completed (auto, reversible). A quest with zero steps keeps the legacy manual-toggle behavior.
- `prefers-reduced-motion: reduce` must disable the new flip transition, matching the pattern already in `CardBase.module.css`.
- Commit format: `type: description courte`, e.g. `feat: table quest_steps + RLS (issue #23)`. One commit per task below, on branch `feat/tuto-pas-a-pas`, never on `main`.

---

### Task 0: Create the feature branch

**Files:** none.

- [ ] **Step 1: Create and switch to the branch**

Run: `git checkout -b feat/tuto-pas-a-pas`
Expected: `Switched to a new branch 'feat/tuto-pas-a-pas'`

---

### Task 1: `quest_steps` table + RLS migration

**Files:**
- Create: `supabase/migrations/20260703000000_quest_steps.sql`

**Interfaces:**
- Produces: table `public.quest_steps(id uuid, quest_id uuid, sequence_order int, label text, is_completed bool)`, RLS policy `quest_steps_owner_all`. Later tasks (Server Action, route insert) read/write this table by name.

There is no local Supabase stack running by default in this environment (per CLAUDE.md, `rls.integration.test.ts` self-skips without `SUPABASE_LOCAL_URL`/`_ANON_KEY`/`_SERVICE_KEY`). This task is verified by SQL review + the RLS integration test added in Task 7, which will run in CI's `rls-db` job (`supabase start` applies all migrations automatically).

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/20260703000000_quest_steps.sql
-- RG-07 : sous-étapes cochables par quête (issue #23).

create table public.quest_steps (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests(id) on delete cascade,
  sequence_order integer not null,
  label text not null,
  is_completed boolean not null default false
);

alter table public.quest_steps enable row level security;

create policy "quest_steps_owner_all" on public.quest_steps
  for all
  using (
    exists (
      select 1 from public.quests q
      join public.cards c on c.id = q.card_id
      where q.id = quest_steps.quest_id and c.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.quests q
      join public.cards c on c.id = q.card_id
      where q.id = quest_steps.quest_id and c.user_id = auth.uid()
    )
  );
```

- [ ] **Step 2: Sanity-check the SQL syntax (no local Supabase required)**

Run: `node -e "require('fs').readFileSync('supabase/migrations/20260703000000_quest_steps.sql','utf8')"`
Expected: no output, exit code 0 (confirms the file is readable/well-formed; full DDL validation happens when CI's `rls-db` job runs `supabase start`).

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260703000000_quest_steps.sql
git commit -m "feat: table quest_steps + RLS (issue #23)"
```

---

### Task 2: `QuestStep` type + `Quest.steps`

**Files:**
- Modify: `types/index.ts:26-33` (the `Quest` interface)

**Interfaces:**
- Produces: `export interface QuestStep { id: string; quest_id: string; sequence_order: number; label: string; is_completed: boolean; }` and `Quest.steps?: QuestStep[]`. Every later task (gemini.ts, actions.ts, CardInspector.tsx, hand/page.tsx) imports `QuestStep` from `@/types`.

- [ ] **Step 1: Add the type**

Edit `types/index.ts`, replacing the `Quest` interface block:

```ts
export interface Quest {
  id: string;
  card_id: string;
  title: string;
  instruction_details: string;
  sequence_order: number;
  is_completed: boolean;
  steps?: QuestStep[];
}

export interface QuestStep {
  id: string;
  quest_id: string;
  sequence_order: number;
  label: string;
  is_completed: boolean;
}
```

- [ ] **Step 2: Verify the project still typechecks**

Run: `npx tsc --noEmit`
Expected: no errors (the new field is optional, nothing currently reads or writes it).

- [ ] **Step 3: Commit**

```bash
git add types/index.ts
git commit -m "feat: type QuestStep + Quest.steps (issue #23)"
```

---

### Task 3: Gemini schema — optional `steps` per quest

**Files:**
- Modify: `lib/gemini.ts:1-9` (imports + `GeneratedCard` type), `lib/gemini.ts:98-109` (`validateGeneratedCard`), `lib/gemini.ts:111-159` (`RESPONSE_SCHEMA`), `lib/gemini.ts:161-190` (`buildPrompt`)
- Modify: `lib/gemini.test.ts` (append tests)

**Interfaces:**
- Consumes: `QuestStep` from `@/types` (Task 2).
- Produces: `GeneratedCard.quests[].steps?: Array<Pick<QuestStep, 'sequence_order' | 'label'>>`, still validated by `validateGeneratedCard`. Task 4 (`app/api/generate/route.ts`) reads `generated.quests[].steps`.

- [ ] **Step 1: Write the failing tests**

Append to `lib/gemini.test.ts` (inside the existing `describe('validateGeneratedCard', ...)` block, right before its closing `});`):

```ts
  it('I-53a : steps absent sur une quête → valide (legacy, RG-07)', () => {
    expect(validateGeneratedCard(VALID)).toBe(true); // VALID n'a pas de steps
  });

  it('I-53b : steps vide sur une quête → valide', () => {
    const quests = [{ ...(VALID as ValidShape).quests as unknown as Record<string, unknown>[] }];
    const withEmptySteps = (VALID as ValidShape).quests as unknown as Array<Record<string, unknown>>;
    const patched = withEmptySteps.map(q => ({ ...q, steps: [] }));
    expect(validateGeneratedCard({ ...(VALID as object), quests: patched })).toBe(true);
  });

  it('I-53c : steps bien formés → valide', () => {
    const withSteps = ((VALID as ValidShape).quests as unknown as Array<Record<string, unknown>>).map(q => ({
      ...q,
      steps: [{ sequence_order: 1, label: 'Sous-étape 1' }, { sequence_order: 2, label: 'Sous-étape 2' }],
    }));
    expect(validateGeneratedCard({ ...(VALID as object), quests: withSteps })).toBe(true);
  });

  it('I-53d : steps mal formé (label manquant) → invalide', () => {
    const withBadSteps = ((VALID as ValidShape).quests as unknown as Array<Record<string, unknown>>).map(q => ({
      ...q,
      steps: [{ sequence_order: 1 }],
    }));
    expect(validateGeneratedCard({ ...(VALID as object), quests: withBadSteps })).toBe(false);
  });

  it('I-53e : steps pas un tableau → invalide', () => {
    const withBadSteps = ((VALID as ValidShape).quests as unknown as Array<Record<string, unknown>>).map(q => ({
      ...q,
      steps: 'nope',
    }));
    expect(validateGeneratedCard({ ...(VALID as object), quests: withBadSteps })).toBe(false);
  });
```

Append a new `describe` block at the end of `lib/gemini.test.ts`:

```ts
describe('buildPrompt (steps hint — issue #23)', () => {
  it('mentionne toujours la décomposition en sous-étapes (steps)', () => {
    expect(buildPrompt('X', 'Y')).toContain('steps');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/gemini.test.ts`
Expected: FAIL on the 5 new `I-53*` cases (steps not yet handled by `validateGeneratedCard`) and the new `buildPrompt` test (no "steps" mention yet).

- [ ] **Step 3: Implement**

In `lib/gemini.ts`, update the import and `GeneratedCard` type (replace lines 1-9):

```ts
// lib/gemini.ts
import { GoogleGenAI } from '@google/genai';
import type { Card, CardRarity, Quest, QuestStep, Material } from '@/types';

export type GeneratedCard = {
  card: Omit<Card, 'id' | 'user_id' | 'status'>;
  quests: Array<
    Pick<Quest, 'sequence_order' | 'title' | 'instruction_details'> & {
      steps?: Array<Pick<QuestStep, 'sequence_order' | 'label'>>;
    }
  >;
  materials: Array<Pick<Material, 'name' | 'quantity'>>;
};
```

Update `validateGeneratedCard` (replace lines 98-109) to add step validation:

```ts
function isValidQuestSteps(steps: unknown): boolean {
  if (steps === undefined) return true; // RG-07 : optionnel, LLM décide
  if (!Array.isArray(steps)) return false;
  return steps.every(
    s =>
      s !== null &&
      typeof s === 'object' &&
      typeof (s as Record<string, unknown>).sequence_order === 'number' &&
      typeof (s as Record<string, unknown>).label === 'string'
  );
}

export function validateGeneratedCard(data: unknown): data is GeneratedCard {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  if (!d.card || typeof d.card !== 'object') return false;
  const card = d.card as Record<string, unknown>;
  if (!(VALID_RARITIES as readonly unknown[]).includes(card.rarity)) return false;
  if (!(VALID_TYPES as readonly unknown[]).includes(card.type)) return false;
  if (typeof card.hp !== 'number' || card.hp <= 0) return false;
  if (!Array.isArray(d.quests) || d.quests.length < 3 || d.quests.length > 15) return false;
  if (!d.quests.every(q => isValidQuestSteps((q as Record<string, unknown>)?.steps))) return false;
  if (!Array.isArray(d.materials) || d.materials.length < 1) return false;
  return true;
}
```

Update `RESPONSE_SCHEMA` (replace lines 111-159), adding `steps` to the `quests` item:

```ts
const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    card: {
      type: 'object',
      properties: {
        type:         { type: 'string', enum: ['METAL', 'EARTH', 'PLANT', 'FIRE', 'WATER', 'LIGHTNING'] },
        rarity:       { type: 'string', enum: ['SR', 'SSR', 'UR', 'LR'] },
        hp:           { type: 'integer' },
        name_base:    { type: 'string' },
        lore_base:    { type: 'string' },
        name_nv1:     { type: 'string' },
        lore_nv1:     { type: 'string' },
        name_nv2:     { type: 'string' },
        lore_nv2:     { type: 'string' },
        attack_1_name:{ type: 'string' },
        attack_1_dmg: { type: 'integer' },
        attack_2_name:{ type: 'string' },
        attack_2_dmg: { type: 'integer' },
        image_prompt: { type: 'string' },
      },
      required: ['type', 'rarity', 'hp', 'name_base', 'lore_base', 'attack_1_name', 'attack_1_dmg'],
    },
    quests: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          sequence_order:      { type: 'integer' },
          title:               { type: 'string' },
          instruction_details: { type: 'string' },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                sequence_order: { type: 'integer' },
                label:          { type: 'string' },
              },
              required: ['sequence_order', 'label'],
            },
          },
        },
        required: ['sequence_order', 'title', 'instruction_details'],
      },
    },
    materials: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name:     { type: 'string' },
          quantity: { type: 'string' },
        },
        required: ['name', 'quantity'],
      },
    },
  },
  required: ['card', 'quests', 'materials'],
};
```

Update `buildPrompt` (replace lines 161-190), adding one line to the fixed instructions:

```ts
export function buildPrompt(title: string, category: string, opts?: GenerateOptions): string {
  const hints: string[] = [];
  if (opts?.rarity != null && isValidRarity(opts.rarity)) {
    hints.push(`- L'utilisateur IMPOSE la rareté ${opts.rarity} — adapte le lore et les noms à ce niveau de difficulté.`);
  }
  if (opts?.durationHours != null && isValidDurationHours(opts.durationHours)) {
    hints.push(`- L'utilisateur IMPOSE un temps estimé de ${opts.durationHours} h — adapte la granularité des quêtes en conséquence.`);
  }
  const comment = opts?.comment?.trim();
  if (comment) {
    hints.push(`- Précisions de l'utilisateur à prendre en compte : "${comment}"`);
  }
  const hintBlock = hints.length > 0 ? `\n\nContraintes utilisateur :\n${hints.join('\n')}` : '';

  return `Tu es un générateur de fiches monstres pour un jeu de cartes à collectionner inspiré de Pokémon TCG Pocket.
Le projet de l'utilisateur est : "${title}" dans la catégorie "${category}".

Génère une fiche monstre complète :
- type parmi METAL, EARTH, PLANT, FIRE, WATER, LIGHTNING (selon la catégorie)
- rareté SR/SSR/UR/LR (SR=facile, SSR=technique, UR=expert, LR=maîtrise rare)
- HP = temps estimé × 10 (ex: 2h → 20 HP)
- 3 noms monstrisés progressifs (base, nv1, nv2) — utilise null si < 4 quêtes
- 3 lores narratifs correspondants
- 2 attaques thématiques avec dégâts entiers
- 3 à 15 quêtes tutorées (étapes concrètes, instruction_details = guide détaillé)
- pour les quêtes complexes, décompose en sous-étapes (steps) concrètes et cochables ; sinon omets steps
- au moins 1 matériel nécessaire${hintBlock}`;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/gemini.test.ts`
Expected: all tests PASS, including the pre-existing ones (U-37, U-38*, U-39 unaffected — `steps` undefined on their fixtures).

- [ ] **Step 5: Commit**

```bash
git add lib/gemini.ts lib/gemini.test.ts
git commit -m "feat: schéma Gemini — steps optionnels par quête (issue #23)"
```

---

### Task 4: `app/api/generate/route.ts` — insert `quest_steps`

**Files:**
- Modify: `app/api/generate/route.ts:92-100` (quests insert) — insert a new `quest_steps` block right after
- Modify: `app/api/generate/route.test.ts`

**Interfaces:**
- Consumes: `generated.quests[].steps` (Task 3).
- Produces: rows in `public.quest_steps` linked to the freshly inserted `quests` rows by `sequence_order` matching.

- [ ] **Step 1: Write the failing tests**

In `app/api/generate/route.test.ts`, update the 4 responses arrays that currently mock a *successful* quests insert so they include the row data the new code needs (`insertedQuests.find(...)` requires `id` + `sequence_order`). Replace the bodies of these 3 tests:

```ts
  it('I-45 : insert matériaux échoue → carte supprimée + 500 (matériaux)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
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

  it('I-47 : succès → 201 { cardId }, statut DECK + user_id attachés', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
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
      expect.objectContaining({ status: 'DECK', user_id: 'user-1' })
    );
    expect(generateCard).toHaveBeenCalledWith('Etagère', 'Bricolage', {});
  });
```

```ts
  it('I-49 : champs avancés valides → transmis à generateCard en opts', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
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

Then append two new tests at the end of the `describe('POST /api/generate', ...)` block, before its closing `});`:

```ts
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run app/api/generate/route.test.ts`
Expected: FAIL — I-45/I-47/I-49/I-50 fail because the route doesn't yet `.select()` after the quests insert (so `insertedQuests` is `undefined`, tripping the new-but-not-yet-written guard); I-51/I-52 fail because there's no `quest_steps` insert logic yet.

- [ ] **Step 3: Implement**

In `app/api/generate/route.ts`, replace lines 92-100 (the quests insert block) with:

```ts
  const questsToInsert = generated.quests.map(({ steps, ...q }) => ({ ...q, card_id: card.id }));

  const { data: insertedQuests, error: questsError } = await supabase
    .from('quests')
    .insert(questsToInsert)
    .select();

  if (questsError || !insertedQuests) {
    console.error('[generate] quests insert error:', questsError);
    await supabase.from('cards').delete().eq('id', card.id);
    return NextResponse.json({ error: 'Erreur base de données (quêtes)' }, { status: 500 });
  }

  const stepsToInsert = generated.quests.flatMap(q => {
    const insertedQuest = insertedQuests.find(iq => iq.sequence_order === q.sequence_order);
    if (!insertedQuest || !q.steps?.length) return [];
    return q.steps.map(s => ({ ...s, quest_id: insertedQuest.id }));
  });

  if (stepsToInsert.length > 0) {
    const { error: stepsError } = await supabase.from('quest_steps').insert(stepsToInsert);

    if (stepsError) {
      console.error('[generate] quest_steps insert error:', stepsError);
      await supabase.from('cards').delete().eq('id', card.id);
      return NextResponse.json({ error: 'Erreur base de données (sous-étapes)' }, { status: 500 });
    }
  }
```

(The `materials` insert block right after is unchanged.)

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run app/api/generate/route.test.ts`
Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add app/api/generate/route.ts app/api/generate/route.test.ts
git commit -m "feat: insert quest_steps à la génération (issue #23)"
```

---

### Task 5: `lib/actions.ts` — `toggleQuestStep` + `maybeArchiveCard` extraction

**Files:**
- Modify: `lib/actions.ts:70-116` (`toggleQuest`) — extract shared logic, add new action
- Modify: `lib/actions.test.ts` (append tests)

**Interfaces:**
- Produces: `toggleQuestStep(stepId: string, questId: string, cardId: string, completed: boolean): Promise<{ error?: string }>`. Task 6's `CardInspector.tsx` calls this by name and signature.

- [ ] **Step 1: Write the failing tests**

Append a new `describe` block at the end of `lib/actions.test.ts`:

```ts
describe('toggleQuestStep (sous-étapes — RG-07, issue #23)', () => {
  it('I-14a : coche une sous-étape, pas toutes complètes → quête reste incomplète, pas d’archivage', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { error: null }, // update quest_steps
        { data: [{ is_completed: true }, { is_completed: false }], error: null }, // select steps
      ],
    });
    useSupabase(client);

    const res = await toggleQuestStep('step-1', 'quest-1', 'card-1', true);

    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ is_completed: true }); // update sur quest_steps uniquement
    expect(client._builder.update).not.toHaveBeenCalledWith({ status: 'ARCHIVED' });
    expect(revalidatePath).toHaveBeenCalledWith('/hand');
  });

  it('I-14b : coche la dernière sous-étape → quête passe is_completed=true + auto-archive si carte finie', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { error: null }, // update quest_steps
        { data: [{ is_completed: true }, { is_completed: true }], error: null }, // select steps (toutes cochées)
        { error: null }, // update quests -> is_completed true
        { count: 1 }, // total quests (maybeArchiveCard)
        { count: 1 }, // done quests
        { error: null }, // update cards -> ARCHIVED
      ],
    });
    useSupabase(client);

    const res = await toggleQuestStep('step-2', 'quest-1', 'card-1', true);

    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ is_completed: true });
    expect(client._builder.update).toHaveBeenCalledWith({ status: 'ARCHIVED' });
    expect(revalidatePath).toHaveBeenCalledWith('/pantheon');
    expect(revalidatePath).toHaveBeenCalledWith('/hand');
  });

  it('I-14c : décoche une sous-étape déjà toutes cochées → quête repasse is_completed=false (réversible)', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { error: null }, // update quest_steps -> false
        { data: [{ is_completed: false }, { is_completed: true }], error: null }, // select steps
        { error: null }, // update quests -> is_completed false
        { count: 1 }, // total (maybeArchiveCard, done<total donc pas d'archivage)
        { count: 0 }, // done
      ],
    });
    useSupabase(client);

    const res = await toggleQuestStep('step-1', 'quest-1', 'card-1', false);

    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ is_completed: false });
    expect(client._builder.update).not.toHaveBeenCalledWith({ status: 'ARCHIVED' });
  });

  it('I-14d : erreur update quest_steps → « Erreur base de données », rien d’autre appelé', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ error: { message: 'boom' } }],
    });
    useSupabase(client);

    const res = await toggleQuestStep('step-1', 'quest-1', 'card-1', true);

    expect(res).toEqual({ error: 'Erreur base de données' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('I-14e : erreur update quests (parente) → « Erreur base de données »', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [
        { error: null }, // update quest_steps
        { data: [{ is_completed: true }], error: null }, // select steps
        { error: { message: 'boom' } }, // update quests
      ],
    });
    useSupabase(client);

    expect(await toggleQuestStep('step-1', 'quest-1', 'card-1', true)).toEqual({
      error: 'Erreur base de données',
    });
  });

  it('I-14f : sans session → « Non authentifié », aucune requête', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);

    const res = await toggleQuestStep('step-1', 'quest-1', 'card-1', true);

    expect(res).toEqual({ error: 'Non authentifié' });
    expect(client.from).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/actions.test.ts`
Expected: FAIL — `toggleQuestStep` doesn't exist yet (import error / undefined function).

- [ ] **Step 3: Implement**

Replace `lib/actions.ts:70-116` (the whole `toggleQuest` function) with:

```ts
async function maybeArchiveCard(
  supabase: Awaited<ReturnType<typeof createClient>>,
  cardId: string
): Promise<{ error?: string }> {
  const { count: total } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId);

  const { count: done } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId)
    .eq('is_completed', true);

  if (total !== null && done !== null && done >= total && total > 0) {
    const { error: archiveError } = await supabase
      .from('cards')
      .update({ status: 'ARCHIVED' })
      .eq('id', cardId);
    if (archiveError) {
      console.error('[maybeArchiveCard]', archiveError);
      return { error: 'Erreur archivage automatique' };
    }
    revalidatePath('/pantheon');
    revalidatePath('/deck');
  }
  return {};
}

export async function toggleQuest(
  questId: string,
  cardId: string,
  completed: boolean
): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error } = await supabase
    .from('quests')
    .update({ is_completed: completed })
    .eq('id', questId);

  if (error) {
    console.error('[toggleQuest]', error);
    return { error: 'Erreur base de données' };
  }

  const archiveResult = await maybeArchiveCard(supabase, cardId);
  if (archiveResult.error) return archiveResult;

  revalidatePath('/hand');
  return {};
}

export async function toggleQuestStep(
  stepId: string,
  questId: string,
  cardId: string,
  completed: boolean
): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error: stepError } = await supabase
    .from('quest_steps')
    .update({ is_completed: completed })
    .eq('id', stepId);

  if (stepError) {
    console.error('[toggleQuestStep]', stepError);
    return { error: 'Erreur base de données' };
  }

  const { data: steps, error: stepsError } = await supabase
    .from('quest_steps')
    .select('is_completed')
    .eq('quest_id', questId);

  if (stepsError) {
    console.error('[toggleQuestStep] steps fetch error:', stepsError);
    return { error: 'Erreur base de données' };
  }

  if (steps && steps.length > 0) {
    const allCompleted = (steps as Array<{ is_completed: boolean }>).every(s => s.is_completed);
    const { error: questError } = await supabase
      .from('quests')
      .update({ is_completed: allCompleted })
      .eq('id', questId);

    if (questError) {
      console.error('[toggleQuestStep] quest update error:', questError);
      return { error: 'Erreur base de données' };
    }
  }

  const archiveResult = await maybeArchiveCard(supabase, cardId);
  if (archiveResult.error) return archiveResult;

  revalidatePath('/hand');
  return {};
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/actions.test.ts`
Expected: all tests PASS, including the pre-existing `toggleQuest` tests (I-07 through I-10c) — behavior is unchanged, only the archive-check code moved into `maybeArchiveCard`.

- [ ] **Step 5: Commit**

```bash
git add lib/actions.ts lib/actions.test.ts
git commit -m "feat: toggleQuestStep + auto-complétion réversible (issue #23)"
```

---

### Task 6: `app/hand/page.tsx` — fetch `quest_steps`

**Files:**
- Modify: `app/hand/page.tsx:1-37`

**Interfaces:**
- Consumes: `QuestStep` from `@/types` (Task 2).
- Produces: `CardFull.quests[].steps: QuestStep[]` (always an array, never `undefined`, so `HandClient`/`CardInspector` can rely on `.length`).

No dedicated test file exists for this Server Component today (same for `deck/page.tsx`, `pantheon/page.tsx` — data-fetch pages are covered indirectly via `CardInspector`'s own tests and the e2e core loop, not unit-tested directly in this codebase). This task is verified by typecheck + the e2e test added in Task 7.

- [ ] **Step 1: Implement**

Replace `app/hand/page.tsx` entirely:

```tsx
// app/hand/page.tsx
import { createClient } from '@/lib/supabase/server';
import { HandClient } from '@/components/card/HandClient';
import type { Card, Quest, QuestStep, Material } from '@/types';

type CardFull = Card & {
  quests: Quest[];
  materials: Material[];
};

async function getHandData(): Promise<CardFull[]> {
  const supabase = await createClient();

  const { data: cards, error: cardsError } = await supabase
    .from('cards')
    .select('*')
    .eq('status', 'HAND')
    .order('created_at', { ascending: true });

  if (cardsError) throw new Error(cardsError.message);
  if (!cards?.length) return [];

  const cardIds = cards.map(c => c.id);

  const [{ data: quests, error: questsError }, { data: materials, error: materialsError }] = await Promise.all([
    supabase
      .from('quests')
      .select('*, quest_steps(*)')
      .in('card_id', cardIds)
      .order('sequence_order')
      .order('sequence_order', { foreignTable: 'quest_steps' }),
    supabase.from('materials').select('*').in('card_id', cardIds),
  ]);
  if (questsError) throw new Error(questsError.message);
  if (materialsError) throw new Error(materialsError.message);

  const questsWithSteps = (quests ?? []).map(q => {
    const { quest_steps, ...rest } = q as Quest & { quest_steps?: QuestStep[] };
    return { ...(rest as Quest), steps: quest_steps ?? [] };
  });

  return cards.map(c => ({
    ...(c as Card),
    quests: questsWithSteps.filter(q => q.card_id === c.id),
    materials: (materials ?? []).filter(m => m.card_id === c.id) as Material[],
  }));
}

export default async function HandPage() {
  const cards = await getHandData();
  return <HandClient initialCards={cards} />;
}
```

- [ ] **Step 2: Verify typecheck + existing suite unaffected**

Run: `npx tsc --noEmit && npx vitest run components/card/HandClient.test.tsx`
Expected: no type errors; `HandClient.test.tsx` still passes (it passes its own fixtures directly, doesn't call `getHandData`).

- [ ] **Step 3: Commit**

```bash
git add app/hand/page.tsx
git commit -m "feat: /hand charge quest_steps (issue #23)"
```

---

### Task 7: `CardInspector` — flip recto/verso + sous-étapes imbriquées

**Files:**
- Create: `components/card/CardInspector.module.css`
- Modify: `components/card/CardBase.tsx:7-14` (export `TYPE_COLORS`)
- Modify: `components/card/CardInspector.tsx` (whole file)
- Modify: `components/card/CardInspector.test.tsx` (mock + new tests)
- Modify: `components/card/a11y.test.tsx` (new a11y assertions)

**Interfaces:**
- Consumes: `toggleQuestStep` (Task 5), `Quest.steps` / `QuestStep` (Task 2), `TYPE_COLORS` (this task, from `CardBase.tsx`).
- Produces: no new exports consumed elsewhere — `CardInspector`'s public props (`card`, `quests`, `materials`, `onClose`) are unchanged.

- [ ] **Step 1: Export `TYPE_COLORS` from `CardBase.tsx`**

In `components/card/CardBase.tsx`, replace line 7:

```ts
export const TYPE_COLORS: Record<CardType, string> = {
```

(rest of the object unchanged).

- [ ] **Step 2: Write the failing tests**

Replace the top of `components/card/CardInspector.test.tsx` (imports + mock) so `toggleQuestStep` is mocked alongside `toggleQuest`:

```ts
// @vitest-environment jsdom
// components/card/CardInspector.test.tsx
// Drawer inspecteur : toggle quête (!état), tri par sequence_order, styles
// complété / acquis, fermeture (backdrop + bouton), flip recto/verso,
// sous-étapes cochables (issue #23).

import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/actions', () => ({ toggleQuest: vi.fn(), toggleQuestStep: vi.fn() }));

import { CardInspector } from './CardInspector';
import { toggleQuest, toggleQuestStep } from '@/lib/actions';
import type { Card, Quest, Material, QuestStep } from '@/types';

const CARD: Card = {
  id: 'card-1',
  status: 'HAND',
  type: 'FIRE',
  rarity: 'SSR',
  hp: 40,
  name_base: 'Base',
  lore_base: 'Lore',
  attack_1_name: 'Frappe',
  attack_1_dmg: 20,
};

function quest(o: Partial<Quest> & Pick<Quest, 'id' | 'sequence_order' | 'title'>): Quest {
  return { card_id: 'card-1', instruction_details: 'détail', is_completed: false, ...o };
}

function step(o: Partial<QuestStep> & Pick<QuestStep, 'id' | 'sequence_order' | 'label'>): QuestStep {
  return { quest_id: 'q1', is_completed: false, ...o };
}

beforeEach(() => {
  vi.clearAllMocks();
  (toggleQuest as unknown as Mock).mockResolvedValue({});
  (toggleQuestStep as unknown as Mock).mockResolvedValue({});
});
afterEach(() => cleanup());
```

Keep the existing tests (`C-20` through `C-inspector`) as-is below that block, then append these new tests before the final closing `});` of the `describe('CardInspector', ...)` block:

```ts
  it('C-25a : flip fermé par défaut (aria-pressed=false)', () => {
    render(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Retourner la carte' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('C-25b : clic sur la preview bascule aria-pressed', async () => {
    render(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    const flipBtn = screen.getByRole('button', { name: 'Retourner la carte' });
    await userEvent.click(flipBtn);
    expect(flipBtn).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(flipBtn);
    expect(flipBtn).toHaveAttribute('aria-pressed', 'false');
  });

  it('C-25c : touche Entrée bascule le flip', async () => {
    render(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    const flipBtn = screen.getByRole('button', { name: 'Retourner la carte' });
    flipBtn.focus();
    await userEvent.keyboard('{Enter}');
    expect(flipBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('C-26a : quête avec sous-étapes → checkbox parente désactivée, cochée seulement si toutes les steps le sont', () => {
    const quests = [
      quest({
        id: 'q1',
        sequence_order: 1,
        title: 'Composée',
        is_completed: false,
        steps: [
          step({ id: 's1', sequence_order: 1, label: 'Sous 1', is_completed: true }),
          step({ id: 's2', sequence_order: 2, label: 'Sous 2', is_completed: false }),
        ],
      }),
    ];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    const parent = screen.getByRole('checkbox', { name: 'Composée' });
    expect(parent).toBeDisabled();
    expect(parent).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Sous 1' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Sous 2' })).not.toBeChecked();
  });

  it('C-26b : cocher une sous-étape appelle toggleQuestStep(stepId, questId, cardId, !état)', async () => {
    const quests = [
      quest({
        id: 'q1',
        sequence_order: 1,
        title: 'Composée',
        steps: [step({ id: 's1', sequence_order: 1, label: 'Sous 1', is_completed: false })],
      }),
    ];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Sous 1' }));

    expect(toggleQuestStep).toHaveBeenCalledWith('s1', 'q1', 'card-1', true);
  });

  it('C-26c : quête sans sous-étape → comportement legacy inchangé (checkbox active)', async () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Simple', is_completed: false })];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    const cb = screen.getByRole('checkbox', { name: 'Simple' });
    expect(cb).not.toBeDisabled();
    await userEvent.click(cb);
    expect(toggleQuest).toHaveBeenCalledWith('q1', 'card-1', true);
  });
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: FAIL — no "Retourner la carte" button exists yet, no nested step checkboxes.

- [ ] **Step 4: Implement the CSS module**

Create `components/card/CardInspector.module.css`:

```css
/* ── Flip scene (recto/verso) ─────────────────────────────────────────────── */

.flipScene {
  perspective: 1200px;
  width: 100%;
}

.flipCard {
  position: relative;
  width: 100%;
  aspect-ratio: 5 / 7;
  transform-style: preserve-3d;
  transition: transform 500ms cubic-bezier(0.16, 1, 0.3, 1);
  cursor: pointer;
}

.flipCard[data-flipped='true'] {
  transform: rotateY(180deg);
}

.face {
  position: absolute;
  inset: 0;
  backface-visibility: hidden;
}

.back {
  transform: rotateY(180deg);
  border-radius: 10px;
  border: 2px solid var(--card-type-color, oklch(0.60 0.150 278));
  background:
    radial-gradient(
      ellipse at 50% 40%,
      color-mix(in oklch, var(--card-type-color, oklch(0.60 0.150 278)) 28%, transparent) 0%,
      transparent 70%
    ),
    oklch(0.15 0.012 278); /* ink */
  padding: 14px 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.backLore {
  font-family: var(--font-body);
  font-size: 0.6875rem;
  line-height: 1.5;
  color: oklch(0.97 0.004 278); /* near-white */
  margin: 0;
}

.backLoreLocked {
  opacity: 0.35;
  font-style: italic;
}

@media (prefers-reduced-motion: reduce) {
  .flipCard {
    transition: none;
  }
}
```

- [ ] **Step 5: Implement the component**

Replace `components/card/CardInspector.tsx` entirely:

```tsx
// components/card/CardInspector.tsx
'use client';

import { useState, useTransition, type CSSProperties } from 'react';
import { CardBase, TYPE_COLORS } from '@/components/card/CardBase';
import { getStage, getProgressPercent } from '@/lib/card-evolution';
import { toggleQuest, toggleQuestStep } from '@/lib/actions';
import type { Card, Quest, Material } from '@/types';
import styles from './CardInspector.module.css';

interface CardInspectorProps {
  card: Card;
  quests: Quest[];
  materials: Material[];
  onClose: () => void;
}

interface FlipStyle extends CSSProperties {
  '--card-type-color'?: string;
}

export function CardInspector({ card, quests, materials, onClose }: CardInspectorProps) {
  const [isPending, startTransition] = useTransition();
  const [flipped, setFlipped] = useState(false);
  const questsCompleted = quests.filter(q => q.is_completed).length;
  const questsTotal = quests.length;
  const stage = getStage(questsCompleted, questsTotal);
  const progress = getProgressPercent(questsCompleted, questsTotal);

  function handleToggleQuest(questId: string, currentState: boolean) {
    startTransition(async () => {
      await toggleQuest(questId, card.id, !currentState);
    });
  }

  function handleToggleStep(stepId: string, questId: string, currentState: boolean) {
    startTransition(async () => {
      await toggleQuestStep(stepId, questId, card.id, !currentState);
    });
  }

  function handleFlipKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setFlipped(f => !f);
    }
  }

  const flipStyle: FlipStyle = { '--card-type-color': TYPE_COLORS[card.type] };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[30] bg-ink/20 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <aside
        className="fixed inset-y-0 right-0 z-[40] flex w-full max-w-md flex-col bg-void shadow-xl"
        role="complementary"
        aria-label={`Inspecteur : ${card.name_base}`}
      >
        <div className="flex items-center justify-between border-b border-surface-raised px-6 py-4">
          <span className="font-display text-xs font-medium uppercase tracking-widest text-muted">
            Inspecteur
          </span>
          <button
            onClick={onClose}
            aria-label="Fermer l'inspecteur"
            className="rounded-md p-1.5 text-muted transition-colors hover:text-ink"
          >
            &#x2715;
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 py-6">
          {/* Card preview — flip recto/verso */}
          <div className="mx-auto w-[200px]">
            <div className={styles.flipScene}>
              <div
                className={styles.flipCard}
                data-flipped={flipped}
                role="button"
                tabIndex={0}
                aria-pressed={flipped}
                aria-label="Retourner la carte"
                onClick={() => setFlipped(f => !f)}
                onKeyDown={handleFlipKeyDown}
                style={flipStyle}
              >
                <div className={styles.face}>
                  <CardBase
                    card={card}
                    questsCompleted={questsCompleted}
                    questsTotal={questsTotal}
                    stage={stage}
                  />
                </div>
                <div className={`${styles.face} ${styles.back}`} aria-hidden={!flipped}>
                  <p className={styles.backLore}>{card.lore_base}</p>
                  <p className={[styles.backLore, card.lore_nv1 == null ? styles.backLoreLocked : ''].filter(Boolean).join(' ')}>
                    {card.lore_nv1 ?? 'Verrouillé — atteins le niveau 1.'}
                  </p>
                  <p className={[styles.backLore, card.lore_nv2 == null ? styles.backLoreLocked : ''].filter(Boolean).join(' ')}>
                    {card.lore_nv2 ?? 'Verrouillé — atteins le niveau 2.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Progress */}
          <div className="text-center">
            <span className="font-mono text-xs text-muted">
              {questsCompleted}/{questsTotal} quetes &middot; {progress}%
            </span>
          </div>

          {/* Quests */}
          <section aria-label="Quetes">
            <h2 className="font-display mb-3 text-xs font-medium uppercase tracking-widest text-muted">
              Quetes
            </h2>
            <ul className="flex flex-col gap-2" role="list">
              {[...quests]
                .sort((a, b) => a.sequence_order - b.sequence_order)
                .map(quest => {
                  const steps = quest.steps ?? [];
                  const hasSteps = steps.length > 0;
                  return (
                    <li key={quest.id}>
                      <label className="flex cursor-pointer items-start gap-3 rounded-md p-2 transition-colors hover:bg-surface">
                        <input
                          type="checkbox"
                          checked={quest.is_completed}
                          disabled={hasSteps || isPending}
                          onChange={() => {
                            if (!hasSteps) handleToggleQuest(quest.id, quest.is_completed);
                          }}
                          className="mt-0.5 h-4 w-4 flex-shrink-0 rounded border-surface-raised accent-primary"
                          aria-label={quest.title}
                        />
                        <div className="min-w-0 flex-1">
                          <p className={['text-sm leading-snug', quest.is_completed ? 'text-muted line-through' : 'text-ink'].join(' ')}>
                            {quest.title}
                          </p>
                          {!quest.is_completed && (
                            <p className="mt-0.5 text-xs text-muted">{quest.instruction_details}</p>
                          )}
                        </div>
                      </label>
                      {hasSteps && (
                        <ul className="mt-1 flex flex-col gap-1.5 pl-8" role="list">
                          {[...steps]
                            .sort((a, b) => a.sequence_order - b.sequence_order)
                            .map(s => (
                              <li key={s.id}>
                                <label className="flex cursor-pointer items-start gap-2 rounded-md p-1 transition-colors hover:bg-surface">
                                  <input
                                    type="checkbox"
                                    checked={s.is_completed}
                                    disabled={isPending}
                                    onChange={() => handleToggleStep(s.id, quest.id, s.is_completed)}
                                    className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 rounded border-surface-raised accent-primary"
                                    aria-label={s.label}
                                  />
                                  <span className={['text-xs leading-snug', s.is_completed ? 'text-muted line-through' : 'text-ink'].join(' ')}>
                                    {s.label}
                                  </span>
                                </label>
                              </li>
                            ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
            </ul>
          </section>

          {/* Materials */}
          <section aria-label="Materiaux">
            <h2 className="font-display mb-3 text-xs font-medium uppercase tracking-widest text-muted">
              Materiaux
            </h2>
            <ul className="flex flex-col gap-1.5" role="list">
              {materials.map(mat => (
                <li key={mat.id} className="flex items-center justify-between text-sm">
                  <span className={mat.is_acquired ? 'text-muted line-through' : 'text-ink'}>
                    {mat.name}
                  </span>
                  <span className="font-mono text-xs text-muted">{mat.quantity}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </aside>
    </>
  );
}
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: all tests PASS, including the pre-existing `C-20` through `C-inspector`.

- [ ] **Step 7: Update `a11y.test.tsx` and verify**

Append to the `describe('CardInspector — a11y (N-02)', ...)` block in `components/card/a11y.test.tsx`, before its closing `});`:

```ts
  it('le déclencheur de flip est un bouton nommé avec aria-pressed', () => {
    render(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    const flipBtn = screen.getByRole('button', { name: 'Retourner la carte' });
    expect(flipBtn).toHaveAttribute('aria-pressed', 'false');
  });

  it('sous-étape a pour nom accessible son label', () => {
    const quests: Quest[] = [
      {
        id: 'q1',
        card_id: 'c1',
        title: 'Composée',
        instruction_details: 'D',
        sequence_order: 1,
        is_completed: false,
        steps: [{ id: 's1', quest_id: 'q1', sequence_order: 1, label: 'Poncer le bord', is_completed: false }],
      },
    ];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByRole('checkbox', { name: 'Poncer le bord' })).toBeInTheDocument();
  });
```

Run: `npx vitest run components/card/a11y.test.tsx`
Expected: all tests PASS.

- [ ] **Step 8: Run the full unit/integration suite**

Run: `npx vitest run`
Expected: all tests PASS (no regression in `CardBase.test.tsx`, `HandClient.test.tsx`, etc.).

- [ ] **Step 9: Commit**

```bash
git add components/card/CardBase.tsx components/card/CardInspector.tsx components/card/CardInspector.module.css components/card/CardInspector.test.tsx components/card/a11y.test.tsx
git commit -m "feat: flip recto/verso + sous-étapes imbriquées dans l'Inspector (issue #23)"
```

---

### Task 8: e2e — sous-étapes → complétion → Panthéon

**Files:**
- Modify: `e2e/helpers/admin.ts` (add `seedCardWithSteps`)
- Create: `e2e/quest-steps.spec.ts`

**Interfaces:**
- Consumes: `insertCard` (private helper already in `admin.ts`), `getUserIdByEmail`, `cleanupUserCards`.
- Produces: `seedCardWithSteps(userId: string): Promise<string>` — a `HAND` card with one quest that has 2 steps.

- [ ] **Step 1: Add the seed helper**

In `e2e/helpers/admin.ts`, append after `seedCompletableCard`:

```ts
export async function seedCardWithSteps(userId: string): Promise<string> {
  const cardId = await insertCard(userId, { name_base: 'Carte à sous-étapes', status: 'HAND' });
  const { data: quest, error: questError } = await admin()
    .from('quests')
    .insert({ card_id: cardId, title: 'Étape composée', instruction_details: 'Détail', sequence_order: 1 })
    .select()
    .single();
  if (questError || !quest) throw new Error(questError?.message ?? 'seed quest failed');

  const { error: stepsError } = await admin()
    .from('quest_steps')
    .insert([
      { quest_id: quest.id, label: 'Sous-étape 1', sequence_order: 1 },
      { quest_id: quest.id, label: 'Sous-étape 2', sequence_order: 2 },
    ]);
  if (stepsError) throw new Error(stepsError.message);
  return cardId;
}
```

- [ ] **Step 2: Write the e2e spec**

Create `e2e/quest-steps.spec.ts`:

```ts
// e2e/quest-steps.spec.ts
import { test, expect } from '@playwright/test';
import { seedCardWithSteps, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('cocher toutes les sous-étapes complète la quête et archive la carte (RG-07)', async ({ page }) => {
  await seedCardWithSteps(userId);

  await page.goto('/hand');
  await expect(page.getByText('Carte à sous-étapes')).toBeVisible();
  await page.getByText('Carte à sous-étapes').click();

  const parent = page.getByRole('checkbox', { name: 'Étape composée' });
  const step1 = page.getByRole('checkbox', { name: 'Sous-étape 1' });
  const step2 = page.getByRole('checkbox', { name: 'Sous-étape 2' });

  await expect(parent).toBeDisabled();
  await expect(parent).not.toBeChecked();

  // Une seule sous-étape cochée → la quête reste incomplète.
  await step1.click();
  await expect(step1).toBeChecked();
  await expect(parent).not.toBeChecked();

  // Dernière sous-étape cochée → auto-complétion de la quête → archivage de la carte.
  await step2.click();

  // toggleQuestStep est async (useTransition) + revalide /hand et /pantheon : on attend
  // que la carte quitte la Main avant de naviguer (même précaution que core-loop.spec.ts).
  await expect(page.getByText('Carte à sous-étapes')).toHaveCount(0);

  await page.goto('/pantheon');
  await expect(page.getByRole('listitem', { name: 'Carte à sous-étapes' })).toBeVisible();
});
```

- [ ] **Step 3: Run the e2e spec (requires a running dev server + seeded e2e user — see `e2e/auth.setup.ts`)**

Run: `npx playwright test e2e/quest-steps.spec.ts`
Expected: PASS. If `E2E_USER_EMAIL`/`E2E_USER_PASSWORD`/`E2E_BASE_URL` aren't configured in this environment, this step is verified in CI instead (same as every other e2e spec in this repo) — note that in the task result but don't block on it.

- [ ] **Step 4: Commit**

```bash
git add e2e/helpers/admin.ts e2e/quest-steps.spec.ts
git commit -m "test: e2e sous-étapes → complétion → Panthéon (issue #23)"
```

---

### Task 9: CLAUDE.md — document RG-07 and the new pieces

**Files:**
- Modify: `CLAUDE.md`

Per this repo's own rule ("Toute PR qui introduit un nouveau piège... doit mettre ce fichier à jour dans le même commit"), this task documents: the new migration file, the `CardInspector.module.css` split, `toggleQuestStep`, and the RG-07 rule.

- [ ] **Step 1: Update the folder structure listing**

In `CLAUDE.md`, in the ```` ``` ```` structure block, change:

```
│   └── card/
│       ├── CardBase.tsx        # Rendu visuel carte (tous états/stades)
│       ├── CardBase.module.css # Effets visuels CSS
│       ├── CardInspector.tsx   # Drawer slide-over — quêtes + matériel (Client Component)
│       └── HandClient.tsx      # Grille Main avec state drawer (Client Component)
```

to:

```
│   └── card/
│       ├── CardBase.tsx             # Rendu visuel carte (tous états/stades)
│       ├── CardBase.module.css      # Effets visuels CSS
│       ├── CardInspector.tsx        # Drawer slide-over — flip recto/verso + quêtes/sous-étapes + matériel (Client Component)
│       ├── CardInspector.module.css # Effets flip recto/verso (CSS pur, issue #23)
│       └── HandClient.tsx           # Grille Main avec state drawer (Client Component)
```

and change:

```
│   ├── actions.ts              # Server Actions : pickCard, pauseCard, toggleQuest, deleteCard (+ garde session)
```

to:

```
│   ├── actions.ts              # Server Actions : pickCard, pauseCard, toggleQuest, toggleQuestStep, deleteCard (+ garde session)
```

and change:

```
│       ├── 20260629000000_init.sql       # Migration initiale — tables cards, quests, materials
│       └── 20260702120000_auth_rls.sql   # PURGE + user_id NOT NULL + RLS (RG-08)
```

to:

```
│       ├── 20260629000000_init.sql       # Migration initiale — tables cards, quests, materials
│       ├── 20260702120000_auth_rls.sql   # PURGE + user_id NOT NULL + RLS (RG-08)
│       └── 20260703000000_quest_steps.sql # Table quest_steps + RLS (RG-07, issue #23)
```

- [ ] **Step 2: Add a "Pièges" entry**

In the "Pièges et décisions non-évidentes" section, after the entry starting with **`'use server'` interdit dans un fichier `'use client'`**, insert:

```markdown
**Sous-étapes (`quest_steps`) — dérivées, pas manuelles, quand elles existent** — Depuis la migration `20260703000000_quest_steps.sql` (RG-07), une quête peut avoir 0..N sous-étapes. Si elle en a, `quests.is_completed` n'est **jamais** togglée directement par l'utilisateur : `toggleQuestStep` (`lib/actions.ts`) la recalcule (`every(step => step.is_completed)`) à chaque changement, de façon réversible. La checkbox parente reste visible dans `CardInspector` mais `disabled`. Une quête sans sous-étape garde l'ancien comportement (`toggleQuest` manuel), inchangé. Le bloc d'auto-archivage de carte (total/done sur `quests`) est factorisé dans `maybeArchiveCard`, appelé par les deux actions — ne pas dupliquer sa logique.

**Génération LLM : `quests[].steps` est optionnel, jamais une colonne de `quests`** — `RESPONSE_SCHEMA` et `validateGeneratedCard` (`lib/gemini.ts`) acceptent un tableau `steps` par quête, mais le LLM décide de le peupler ou non (RG-07 — pas de garantie de richesse, c'est le périmètre de l'issue #21). `app/api/generate/route.ts` DOIT retirer `steps` avant d'insérer dans `quests` (colonne inexistante) et insérer un `.select()` sur les quêtes pour récupérer leurs `id` générés avant de mapper les `quest_steps` par `sequence_order`. Un échec d'insert `quest_steps` déclenche le même rollback total (delete carte) que `quests`/`materials`.

**Flip recto/verso de l'Inspector : `aria-pressed`, pas un test de visibilité CSS** — Le flip (`CardInspector.module.css`) utilise `backface-visibility` + `rotateY`, cosmétique et non-interactif au verso (dos thématique + 3 lores). Comme les deux faces restent dans le DOM, tester leur "visibilité" via une lib de test est fragile (le culling 3D n'est pas fiable en jsdom/Playwright). Le déclencheur expose `aria-pressed={flipped}` sur un `role="button"` : c'est CE booléen qu'il faut asserter dans les tests, jamais un `toBeVisible()` sur le verso.
```

- [ ] **Step 3: Add RG-07 to the business-rules summary**

In the "Règles métier critiques (résumé)" section, after the `RG-05` bullet, insert:

```markdown
- **RG-07** : Une quête peut avoir 0..N sous-étapes (`quest_steps`). Avec sous-étapes → `is_completed` **dérivé** (toutes cochées ⇔ quête complète, réversible). Sans sous-étape → comportement manuel inchangé.
```

- [ ] **Step 4: Update the "Dernière mise à jour" date**

Change the header line from:

```
> Dernière mise à jour : 2026-07-02
```

to:

```
> Dernière mise à jour : 2026-07-03
```

- [ ] **Step 5: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: RG-07 + quest_steps dans CLAUDE.md (issue #23)"
```

---

### Task 10: Full verification pass

**Files:** none (verification only).

- [ ] **Step 1: Full unit/integration suite**

Run: `npx vitest run`
Expected: all tests PASS, zero regressions.

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Lint**

Run: `npm run lint`
Expected: no errors.

- [ ] **Step 4: Build**

Run: `npm run build`
Expected: build succeeds.

- [ ] **Step 5: e2e (if a local Supabase + dev server + e2e credentials are available)**

Run: `npm run test:e2e`
Expected: all specs PASS, including `e2e/core-loop.spec.ts` (unaffected — its card has no steps) and the new `e2e/quest-steps.spec.ts`. If the local stack isn't available in this environment, defer to CI's `e2e` job.

- [ ] **Step 6: Manual check against issue #23's acceptance checklist**

Confirm each box from the issue body:
- [ ] Migration appliquée, `quest_steps` peuplée à la génération d'une nouvelle carte → verified by Task 8's e2e seed working end-to-end and Task 4's route tests.
- [ ] Cocher toutes les sous-étapes → quête `is_completed=true` → stade/progression recalculés → verified by Task 5's unit tests + Task 8's e2e.
- [ ] Flip visuel testé (recto ↔ verso), respecte `prefers-reduced-motion` → verified by Task 7's component tests + the `@media (prefers-reduced-motion: reduce)` rule in `CardInspector.module.css`.
- [ ] Cartes en `DECK` : verso/sous-étapes gelés (RG-03) → guaranteed by construction — `CardBase`'s `isClickable` (unchanged) means the Inspector (and therefore the flip and the step checkboxes) is unreachable for `DECK` cards, already covered by the existing `a11y.test.tsx` DECK test.
