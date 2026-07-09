# Panthéon — visualiser les stades d'évolution antérieurs (issue #84) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dans le Panthéon, permettre d'ouvrir une carte archivée dans l'inspecteur et d'y naviguer entre ses stades d'évolution débloqués (Base/Nv.1/Nv.2) — art, nom, lore — au lieu d'être figé sur le seul stade final atteint.

**Architecture:** `CardInspector` gagne un état local `viewStage` (découplé du vrai stade de progression) piloté par une barre de tabs conditionnelle, et un mode lecture seule quand la carte est `ARCHIVED`. Le Panthéon devient interactif via un nouveau `PantheonClient` (Client Component, sur le modèle d'`ExpositionClient`), alimenté par `app/pantheon/page.tsx` qui fetch désormais quêtes complètes + matériaux (comme `app/exposition/page.tsx`) au lieu des seuls comptes.

**Tech Stack:** Next.js App Router (Server/Client Components), TypeScript strict, Tailwind v4 (classes inline, pas de nouveau module CSS), Supabase (`@supabase/ssr`), Vitest + Testing Library (unit), Playwright (e2e).

## Global Constraints

- Toujours répondre à l'utilisateur en français ; code/identifiants/commits en anglais.
- TypeScript strict partout — pas de `any`.
- Pas de 4e stade et pas de forçage de stade dans le Panthéon (RG-04, issue #53) — `getStage`/`getShineTier` restent la seule source de vérité, inchangés par ce plan.
- Une quête ne repasse jamais de complétée à non-complétée pour une carte `ARCHIVED` (aucune logique de dé-archivage n'existe).
- Génération d'illustration best-effort (issue #25) reste indépendante et non bloquante — ne pas y toucher.
- Mobile-first : classes Tailwind de base = mobile, `md:` = desktop.
- Jamais de `try/catch` vide ; toute erreur capturée est loggée ou affichée.
- Commits format `type: description courte` (`feat:`, `fix:`, `test:`, `refactor:`, `docs:`, `chore:`).

---

### Task 1: `CardInspector` — état `viewStage` + barre de tabs de stade

**Files:**
- Modify: `components/card/CardInspector.tsx`
- Test: `components/card/CardInspector.test.tsx`

**Interfaces:**
- Consumes : `isStageUnlocked(stage: CardStage, questsCompleted: number): boolean` et `STAGE_LABELS: Record<CardStage, string>` (déjà importés dans ce fichier), `CardStage` (type déjà importé).
- Produces : aucun nouvel export. `viewStage` (état interne) pilote uniquement le `stage` passé à la `CardBase` de la face recto ; `readOnly` (const interne, `card.status === 'ARCHIVED'`) sera réutilisé par la Task 2 dans le même fichier.

- [ ] **Step 1: Écrire les tests qui échouent**

Ajouter en fin de `components/card/CardInspector.test.tsx` (avant la dernière accolade fermante du fichier, comme nouveau `describe` séparé, après celui sur le retry d'illustration) :

```tsx
describe('CardInspector — stage switcher (issue #84)', () => {
  it('carte ARCHIVED avec 5 quêtes complétées → tabs Base/Nv.1 visibles, Nv.2 absent, Nv.1 sélectionné', () => {
    const quests = Array.from({ length: 5 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: true })
    );
    render(
      <CardInspector
        card={{ ...CARD, status: 'ARCHIVED' }}
        quests={quests}
        materials={[]}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByRole('tab', { name: 'Base' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Nv. 1' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('tab', { name: 'Nv. 2' })).not.toBeInTheDocument();
  });

  it('clic sur le tab Base affiche le nom du stade Base sans changer la progression affichée', async () => {
    const quests = Array.from({ length: 5 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: true })
    );
    render(
      <CardInspector
        card={{ ...CARD, status: 'ARCHIVED', name_nv1: 'Forme Nv1', lore_nv1: 'Lore Nv1' }}
        quests={quests}
        materials={[]}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { name: 'Forme Nv1' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Base' }));

    expect(screen.getByRole('heading', { name: 'Base' })).toBeInTheDocument();
    expect(screen.getByText('5/5 quêtes · 100%')).toBeInTheDocument();
  });

  it('carte avec 2 quêtes (jamais sortie de Base) → aucune barre de tabs', () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false }),
      quest({ id: 'q2', sequence_order: 2, title: 'Q2', is_completed: false }),
    ];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  });

  it('carte HAND avec 1/5 quêtes → tab Nv. 1 visible mais désactivé (verrouillé)', () => {
    const quests = Array.from({ length: 5 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: i === 0 })
    );
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.getByRole('tab', { name: 'Nv. 1' })).toBeDisabled();
  });
});
```

- [ ] **Step 2: Lancer les tests, vérifier qu'ils échouent**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: FAIL — les 4 nouveaux tests échouent (`getByRole('tab', ...)` ne trouve rien, `getByRole('tablist')` absent au lieu de présent car le test attend son absence donc celui-là passe déjà — les 3 autres échouent).

- [ ] **Step 3: Implémenter — état `viewStage`/`readOnly`/`visibleStages`**

Dans `components/card/CardInspector.tsx`, entre la ligne `const progress = getProgressPercent(questsCompleted, questsTotal);` et `const prevStageRef = useRef(stage);` (juste après le calcul de `progress`), insérer :

```tsx
  const [viewStage, setViewStage] = useState<CardStage>(stage);
  useEffect(() => { setViewStage(stage); }, [stage]);

  const readOnly = card.status === 'ARCHIVED';
  const visibleStages: CardStage[] = (['base', 'nv1', 'nv2'] as const)
    .filter(s => isStageUnlocked(s, questsCompleted) || !readOnly);
```

- [ ] **Step 4: Implémenter — la face recto affiche `viewStage`, pas `stage`**

Dans le même fichier, dans le bloc de la face recto de la carte (à l'intérieur de `<div className={styles.face}>`), remplacer :

```tsx
                <div className={styles.face}>
                  <CardBase
                    card={card}
                    questsCompleted={questsCompleted}
                    questsTotal={questsTotal}
                    stage={stage}
                  />
                </div>
```

par :

```tsx
                <div className={styles.face}>
                  <CardBase
                    card={card}
                    questsCompleted={questsCompleted}
                    questsTotal={questsTotal}
                    stage={viewStage}
                  />
                </div>
```

- [ ] **Step 5: Implémenter — la barre de tabs**

Toujours dans `components/card/CardInspector.tsx`, entre la fermeture du bloc preview (`</div>` qui clôt `<div className="mx-auto flex w-[200px] flex-col items-center gap-2">`) et le commentaire `{/* Progress */}`, insérer :

```tsx
          {visibleStages.length > 1 && (
            <div role="tablist" aria-label="Stade affiché" className="flex justify-center gap-1.5">
              {visibleStages.map(s => {
                const unlocked = isStageUnlocked(s, questsCompleted);
                return (
                  <button
                    key={s}
                    type="button"
                    role="tab"
                    aria-selected={viewStage === s}
                    disabled={!unlocked}
                    onClick={() => setViewStage(s)}
                    className={[
                      'flex min-h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors',
                      viewStage === s
                        ? 'border-primary bg-primary text-white'
                        : 'border-surface-raised text-muted hover:text-ink',
                      !unlocked ? 'cursor-not-allowed opacity-50' : '',
                    ].filter(Boolean).join(' ')}
                  >
                    {!unlocked && (
                      <svg width="9" height="9" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="2.4" />
                        <path d="M8 11V7a4 4 0 0 1 8 0v4" stroke="currentColor" strokeWidth="2.4" />
                      </svg>
                    )}
                    {STAGE_LABELS[s]}
                  </button>
                );
              })}
            </div>
          )}

```

- [ ] **Step 6: Lancer les tests, vérifier qu'ils passent**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: PASS — tous les tests du fichier (anciens + nouveaux) passent.

- [ ] **Step 7: Commit**

```bash
git add components/card/CardInspector.tsx components/card/CardInspector.test.tsx
git commit -m "feat: switcher de stade d'évolution dans l'inspecteur (issue #84)"
```

---

### Task 2: `CardInspector` — lecture seule pour une carte archivée

**Files:**
- Modify: `components/card/CardInspector.tsx`
- Test: `components/card/CardInspector.test.tsx`

**Interfaces:**
- Consumes : `readOnly` (const introduite Task 1, `card.status === 'ARCHIVED'`).
- Produces : aucun nouvel export.

- [ ] **Step 1: Écrire les tests qui échouent**

Ajouter en fin de `components/card/CardInspector.test.tsx` un nouveau `describe` :

```tsx
describe('CardInspector — lecture seule pour une carte archivée (issue #84)', () => {
  it('carte ARCHIVED → checkbox de quête désactivée même sans sous-étapes', () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: true })];
    render(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.getByRole('checkbox', { name: 'Q1' })).toBeDisabled();
  });

  it('carte ARCHIVED avec sous-étapes → checkbox de sous-étape désactivée', () => {
    const quests = [
      quest({
        id: 'q1',
        sequence_order: 1,
        title: 'Composée',
        is_completed: true,
        steps: [step({ id: 's1', sequence_order: 1, label: 'Sous 1', is_completed: true })],
      }),
    ];
    render(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.getByRole('checkbox', { name: 'Sous 1' })).toBeDisabled();
  });

  it('carte HAND → checkbox de quête reste active (non régression)', () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false }),
      quest({ id: 'q2', sequence_order: 2, title: 'Q2', is_completed: false }),
    ];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.getByRole('checkbox', { name: 'Q1' })).not.toBeDisabled();
  });
});
```

- [ ] **Step 2: Lancer les tests, vérifier qu'ils échouent**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: FAIL — les 2 premiers tests échouent (checkboxes pas encore désactivées pour `ARCHIVED`), le 3e passe déjà (non-régression).

- [ ] **Step 3: Implémenter**

Dans `components/card/CardInspector.tsx`, sur la checkbox de quête parente, remplacer :

```tsx
                          disabled={hasSteps || isPending || celebration === 'complete'}
```

par :

```tsx
                          disabled={hasSteps || isPending || celebration === 'complete' || readOnly}
```

Sur la checkbox de sous-étape, remplacer :

```tsx
                                    disabled={isPending || celebration === 'complete'}
```

par :

```tsx
                                    disabled={isPending || celebration === 'complete' || readOnly}
```

- [ ] **Step 4: Lancer les tests, vérifier qu'ils passent**

Run: `npx vitest run components/card/CardInspector.test.tsx`
Expected: PASS — tous les tests du fichier passent.

- [ ] **Step 5: Commit**

```bash
git add components/card/CardInspector.tsx components/card/CardInspector.test.tsx
git commit -m "feat: désactive les checkboxes de quête pour une carte archivée (issue #84)"
```

---

### Task 3: `PantheonClient` — grille interactive + inspecteur

**Files:**
- Create: `components/card/PantheonClient.tsx`
- Create: `components/card/PantheonClient.test.tsx`

**Interfaces:**
- Consumes : `CardBase` (`components/card/CardBase.tsx`, props `card`/`questsCompleted`/`questsTotal`/`stage`/`onClick`), `CardInspector` (`components/card/CardInspector.tsx`, props `card`/`quests`/`materials`/`onClose`), `getStage` (`lib/card-evolution.ts`), types `Card`/`Quest`/`Material` (`@/types`).
- Produces : `PantheonClient({ initialCards }: { initialCards: (Card & { quests: Quest[]; materials: Material[] })[] })` — export nommé, consommé par la Task 4.

- [ ] **Step 1: Écrire le test qui échoue**

Créer `components/card/PantheonClient.test.tsx` :

```tsx
// @vitest-environment jsdom
// components/card/PantheonClient.test.tsx
// Grille Panthéon : compteur de cartes, ouverture/fermeture de l'inspecteur (issue #84).

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/actions', () => ({
  toggleQuest: vi.fn(),
  toggleQuestStep: vi.fn(),
  regenerateCardImage: vi.fn(),
}));

import { PantheonClient } from './PantheonClient';
import type { Card, Quest, Material } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

function makeCard(id: string, name: string, questsTotal = 2): CardFull {
  return {
    id,
    status: 'ARCHIVED',
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    image_prompt_base: 'a monster',
    name_base: name,
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    quests: Array.from({ length: questsTotal }, (_, i) => ({
      id: `${id}-q${i + 1}`,
      card_id: id,
      title: `Q${i + 1}`,
      instruction_details: 'D',
      sequence_order: i + 1,
      is_completed: true,
    })),
    materials: [],
  };
}

afterEach(() => cleanup());

describe('PantheonClient', () => {
  it('compteur de cartes terminées (pluriel)', () => {
    render(<PantheonClient initialCards={[makeCard('c1', 'Alpha'), makeCard('c2', 'Beta')]} />);
    expect(screen.getByText('2 cartes terminées')).toBeInTheDocument();
  });

  it('clic sur une carte ouvre l’inspecteur, fermeture le retire', async () => {
    render(<PantheonClient initialCards={[makeCard('c1', 'Alpha')]} />);

    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    expect(screen.getByRole('complementary')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: "Fermer l'inspecteur" }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Lancer le test, vérifier qu'il échoue**

Run: `npx vitest run components/card/PantheonClient.test.tsx`
Expected: FAIL avec `Cannot find module './PantheonClient'`.

- [ ] **Step 3: Implémenter**

Créer `components/card/PantheonClient.tsx` :

```tsx
// components/card/PantheonClient.tsx
'use client';

import { useState } from 'react';
import { CardBase } from '@/components/card/CardBase';
import { CardInspector } from '@/components/card/CardInspector';
import { getStage } from '@/lib/card-evolution';
import type { Card, Quest, Material } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

export function PantheonClient({ initialCards }: { initialCards: CardFull[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = initialCards.find(c => c.id === selectedId) ?? null;

  return (
    <>
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <div className="mb-8 flex items-center justify-between">
          <h1 className="font-display text-xl font-semibold text-ink">Panthéon</h1>
          <span className="font-mono text-xs text-muted">
            {initialCards.length} carte{initialCards.length > 1 ? 's' : ''} terminée{initialCards.length > 1 ? 's' : ''}
          </span>
        </div>

        <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" role="list">
          {initialCards.map(card => {
            const questsCompleted = card.quests.filter(q => q.is_completed).length;
            const questsTotal = card.quests.length;
            return (
              <li key={card.id} aria-label={card.name_base}>
                <CardBase
                  card={card}
                  questsCompleted={questsCompleted}
                  questsTotal={questsTotal}
                  stage={getStage(questsCompleted, questsTotal)}
                  onClick={() => setSelectedId(card.id)}
                />
              </li>
            );
          })}
        </ul>
      </div>

      {selected && (
        <CardInspector
          card={selected}
          quests={selected.quests}
          materials={selected.materials}
          onClose={() => setSelectedId(null)}
        />
      )}
    </>
  );
}
```

- [ ] **Step 4: Lancer le test, vérifier qu'il passe**

Run: `npx vitest run components/card/PantheonClient.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/card/PantheonClient.tsx components/card/PantheonClient.test.tsx
git commit -m "feat: PantheonClient — grille interactive avec inspecteur (issue #84)"
```

---

### Task 4: `app/pantheon/page.tsx` — fetch complet + délégation à `PantheonClient`

**Files:**
- Modify: `app/pantheon/page.tsx`

**Interfaces:**
- Consumes : `PantheonClient` (Task 3, prop `initialCards: (Card & { quests: Quest[]; materials: Material[] })[]`).
- Produces : rien de nouveau consommé ailleurs — page Next.js terminale.

Pas de fichier de test dédié : ni `app/exposition/page.tsx` ni `app/reserve/page.tsx` n'ont de test unitaire dans ce repo (convention existante — ces Server Components de fetch sont couverts par les specs e2e, cf. Task 6).

- [ ] **Step 1: Remplacer le contenu du fichier**

Remplacer l'intégralité de `app/pantheon/page.tsx` par :

```tsx
// app/pantheon/page.tsx
import { createClient } from '@/lib/supabase/server';
import { PantheonClient } from '@/components/card/PantheonClient';
import type { Card, Quest, QuestStep, Material } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

async function getPantheonData(): Promise<{ cards: CardFull[]; error: boolean }> {
  const supabase = await createClient();

  const { data: cards, error: cardsError } = await supabase
    .from('cards')
    .select('*')
    .eq('status', 'ARCHIVED')
    .order('created_at', { ascending: false });

  if (cardsError) return { cards: [], error: true };
  if (!cards?.length) return { cards: [], error: false };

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
  if (questsError || materialsError) return { cards: [], error: true };

  const questsWithSteps = (quests ?? []).map(q => {
    const { quest_steps, ...rest } = q as Quest & { quest_steps?: QuestStep[] };
    return { ...(rest as Quest), steps: quest_steps ?? [] };
  });

  return {
    error: false,
    cards: cards.map(c => ({
      ...(c as Card),
      quests: questsWithSteps.filter(q => q.card_id === c.id),
      materials: (materials ?? []).filter(m => m.card_id === c.id) as Material[],
    })),
  };
}

export default async function PantheonPage() {
  const { cards, error } = await getPantheonData();

  if (error) {
    return (
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Panthéon</h1>
        <p role="alert" className="text-sm text-danger">Erreur de chargement. Réessaie.</p>
      </div>
    );
  }

  if (!cards?.length) {
    return (
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Panthéon</h1>
        <div className="flex flex-col items-start gap-1">
          <p className="text-sm text-muted">Aucune carte terminée pour l&apos;instant.</p>
          <p className="text-sm text-muted">Complète toutes les quêtes d&apos;une carte pour la voir ici.</p>
        </div>
      </div>
    );
  }

  return <PantheonClient initialCards={cards} />;
}
```

- [ ] **Step 2: Vérifier la compilation TypeScript**

Run: `npx tsc --noEmit`
Expected: aucune erreur.

- [ ] **Step 3: Vérifier que la suite complète passe toujours**

Run: `npm run test:run`
Expected: PASS (toutes les suites, y compris celles des Tasks 1-3).

- [ ] **Step 4: Commit**

```bash
git add app/pantheon/page.tsx
git commit -m "feat: le Panthéon fetch quêtes/matériaux complets et devient interactif (issue #84)"
```

---

### Task 5: Helper e2e `seedArchivedCard`

**Files:**
- Modify: `e2e/helpers/admin.ts`

**Interfaces:**
- Consumes : `insertCard` (fonction privée déjà définie dans ce fichier), `admin()` (déjà défini).
- Produces : `seedArchivedCard(userId: string, opts: { name: string; questsTotal: number; questsCompleted: number }): Promise<string>` — consommé par la Task 6.

- [ ] **Step 1: Ajouter le helper**

Dans `e2e/helpers/admin.ts`, après la fonction `seedCardWithSteps` (avant `cleanupUserCards`), ajouter :

```ts
export async function seedArchivedCard(
  userId: string,
  opts: { name: string; questsTotal: number; questsCompleted: number }
): Promise<string> {
  const cardId = await insertCard(userId, { name_base: opts.name, status: 'ARCHIVED' });
  const rows = Array.from({ length: opts.questsTotal }, (_, i) => ({
    card_id: cardId,
    title: `Étape ${i + 1}`,
    instruction_details: 'Détail',
    sequence_order: i + 1,
    is_completed: i < opts.questsCompleted,
  }));
  const { error } = await admin().from('quests').insert(rows);
  if (error) throw new Error(error.message);
  return cardId;
}
```

- [ ] **Step 2: Vérifier la compilation TypeScript**

Run: `npx tsc --noEmit`
Expected: aucune erreur.

- [ ] **Step 3: Commit**

```bash
git add e2e/helpers/admin.ts
git commit -m "test: helper e2e seedArchivedCard pour seeder une carte archivée à un stade choisi"
```

---

### Task 6: e2e — switcher de stade dans le Panthéon

**Files:**
- Create: `e2e/pantheon-stages.spec.ts`

**Interfaces:**
- Consumes : `seedArchivedCard`, `cleanupUserCards`, `getUserIdByEmail` (`e2e/helpers/admin.ts`, Task 5).

- [ ] **Step 1: Créer le spec**

Créer `e2e/pantheon-stages.spec.ts` :

```ts
// e2e/pantheon-stages.spec.ts
import { test, expect } from '@playwright/test';
import { seedArchivedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('Panthéon : switcher entre les stades Base et Nv.1 dans l’inspecteur (issue #84)', async ({ page }) => {
  await seedArchivedCard(userId, { name: 'Carte évoluée', questsTotal: 5, questsCompleted: 5 });

  await page.goto('/pantheon');
  await page.getByText('Carte évoluée').click();

  const inspector = page.getByRole('complementary');
  await expect(inspector.getByRole('tab', { name: 'Nv. 1' })).toHaveAttribute('aria-selected', 'true');
  await expect(inspector.getByRole('tab', { name: 'Nv. 2' })).toHaveCount(0);

  await inspector.getByRole('tab', { name: 'Base' }).click();
  await expect(inspector.getByRole('tab', { name: 'Base' })).toHaveAttribute('aria-selected', 'true');
  await expect(inspector.getByRole('tab', { name: 'Nv. 1' })).toHaveAttribute('aria-selected', 'false');
});
```

- [ ] **Step 2: Lancer le spec (nécessite `E2E_USER_EMAIL`/`E2E_USER_PASSWORD`/stack Supabase locale ou de dev — cf. `e2e/auth.setup.ts`)**

Run: `npx playwright test e2e/pantheon-stages.spec.ts`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add e2e/pantheon-stages.spec.ts
git commit -m "test: e2e switcher de stade dans le Panthéon (issue #84)"
```

---

## Self-Review (fait par l'auteur du plan)

- **Couverture spec** : comportement cible §1-3 → Task 1 ; §4-5 (tabs verrouillées/masquées) → Task 1 ; §6 (barre masquée si 1 seul stade) → Task 1 ; §7 (resynchronisation `viewStage`) → Task 1 (`useEffect`) ; garde lecture seule → Task 2 ; data layer Panthéon → Task 3+4 ; tests → Tasks 1,2,3 (unit) + 5,6 (e2e). Hors périmètre (pas de 4e stade, pas de dé-archivage) : aucune task n'y touche, conforme.
- **Placeholders** : aucun — chaque step contient le code exact à écrire/exécuter.
- **Cohérence des types** : `CardFull = Card & { quests: Quest[]; materials: Material[] }` identique dans `PantheonClient.tsx` (Task 3) et `app/pantheon/page.tsx` (Task 4) ; `viewStage`/`readOnly`/`visibleStages` introduits Task 1 et réutilisés tels quels Task 2 ; signature `seedArchivedCard` (Task 5) correspond exactement à son usage (Task 6).
