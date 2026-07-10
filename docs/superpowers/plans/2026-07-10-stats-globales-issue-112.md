# Stats globales — Panthéon + Profil (issue #112) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter un récapitulatif chiffré de l'activité (cartes créées/archivées, répartition rareté/catégorie, temps investi) — bandeau compact sur Panthéon, vue détaillée à onglets sur Profil.

**Architecture:** Une fonction pure `computeCardStats` (`lib/stats.ts`) calcule tout à partir d'un tableau de cartes déjà fetché côté Server Component — aucune requête d'agrégation SQL dédiée, aucune migration. `StatsClient` (Profil) affiche deux onglets ("Chiffres"/"Graphique"), `PantheonClient` affiche un bandeau compact réutilisant la même fonction.

**Tech Stack:** TypeScript strict, Vitest + Testing Library, SVG fait main (pas de lib de charting).

## Global Constraints

- Aucune migration DB — uniquement des `SELECT` sur les colonnes déjà existantes (`status`, `rarity`, `hp`, `category`).
- Toutes les répartitions (rareté, catégorie) et le temps investi sont calculés **uniquement sur les cartes `status = 'ARCHIVED'`** — seul "total créées" porte sur toutes les cartes.
- Streak explicitement hors périmètre (voir spec) — ne pas l'implémenter.
- Pas de lib de charting externe (Recharts, Chart.js…) — SVG fait main uniquement.
- Requêtes toujours scopées `user_id = auth.uid()` via RLS existante — pas de nouvelle policy.

---

### Task 1: `lib/stats.ts` — calcul pur des statistiques

**Files:**
- Create: `lib/stats.ts`
- Test: `lib/stats.test.ts`

**Interfaces:**
- Produces: `type StatCardInput = { status: 'HAND' | 'DECK' | 'ARCHIVED'; rarity: CardRarity; hp: number; category?: string | null }`, `interface CategoryStat { category: string; count: number }`, `interface CardStats { totalCreated: number; totalArchived: number; byRarity: Record<CardRarity, number>; byCategory: CategoryStat[]; totalHours: number }`, `computeCardStats(cards: StatCardInput[]): CardStats`

- [ ] **Step 1: Write the failing test**

```typescript
// lib/stats.test.ts
import { describe, it, expect } from 'vitest';
import { computeCardStats } from './stats';

function card(overrides: Partial<{ status: 'HAND' | 'DECK' | 'ARCHIVED'; rarity: 'SR' | 'SSR' | 'UR' | 'LR'; hp: number; category: string | null }> = {}) {
  return { status: 'ARCHIVED' as const, rarity: 'SR' as const, hp: 40, category: 'Bricolage', ...overrides };
}

describe('computeCardStats', () => {
  it('compte le total de toutes les cartes, quel que soit le statut', () => {
    const stats = computeCardStats([card({ status: 'HAND' }), card({ status: 'DECK' }), card({ status: 'ARCHIVED' })]);
    expect(stats.totalCreated).toBe(3);
  });

  it('compte le total archivé séparément', () => {
    const stats = computeCardStats([card({ status: 'HAND' }), card({ status: 'ARCHIVED' }), card({ status: 'ARCHIVED' })]);
    expect(stats.totalArchived).toBe(2);
  });

  it('répartit par rareté, uniquement sur les cartes archivées', () => {
    const stats = computeCardStats([
      card({ status: 'ARCHIVED', rarity: 'UR' }),
      card({ status: 'ARCHIVED', rarity: 'UR' }),
      card({ status: 'HAND', rarity: 'LR' }), // non archivée, exclue
    ]);
    expect(stats.byRarity).toEqual({ SR: 0, SSR: 0, UR: 2, LR: 0 });
  });

  it('répartit par catégorie, avec bucket "Sans catégorie" pour category=null, trié par count décroissant', () => {
    const stats = computeCardStats([
      card({ category: 'Jardinage' }),
      card({ category: 'Jardinage' }),
      card({ category: null }),
      card({ category: 'Tech' }),
    ]);
    expect(stats.byCategory).toEqual([
      { category: 'Jardinage', count: 2 },
      { category: 'Sans catégorie', count: 1 },
      { category: 'Tech', count: 1 },
    ]);
  });

  it('calcule le temps total investi (somme HP archivées / 10), arrondi à 1 décimale', () => {
    const stats = computeCardStats([
      card({ status: 'ARCHIVED', hp: 45 }),
      card({ status: 'ARCHIVED', hp: 30 }),
      card({ status: 'HAND', hp: 100 }), // exclue
    ]);
    expect(stats.totalHours).toBe(7.5);
  });

  it('retourne des stats à zéro sur une collection vide', () => {
    const stats = computeCardStats([]);
    expect(stats).toEqual({
      totalCreated: 0,
      totalArchived: 0,
      byRarity: { SR: 0, SSR: 0, UR: 0, LR: 0 },
      byCategory: [],
      totalHours: 0,
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/stats.test.ts`
Expected: FAIL — `Cannot find module './stats'`

- [ ] **Step 3: Write minimal implementation**

```typescript
// lib/stats.ts
import type { CardRarity } from '@/types';

export type StatCardInput = {
  status: 'HAND' | 'DECK' | 'ARCHIVED';
  rarity: CardRarity;
  hp: number;
  category?: string | null;
};

export interface CategoryStat {
  category: string;
  count: number;
}

export interface CardStats {
  totalCreated: number;
  totalArchived: number;
  byRarity: Record<CardRarity, number>;
  byCategory: CategoryStat[];
  totalHours: number;
}

const UNCATEGORIZED_LABEL = 'Sans catégorie';

export function computeCardStats(cards: StatCardInput[]): CardStats {
  const archived = cards.filter(c => c.status === 'ARCHIVED');

  const byRarity: Record<CardRarity, number> = { SR: 0, SSR: 0, UR: 0, LR: 0 };
  for (const c of archived) byRarity[c.rarity]++;

  const byCategoryMap = new Map<string, number>();
  for (const c of archived) {
    const key = c.category ?? UNCATEGORIZED_LABEL;
    byCategoryMap.set(key, (byCategoryMap.get(key) ?? 0) + 1);
  }
  const byCategory = Array.from(byCategoryMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const totalHours = Math.round((archived.reduce((sum, c) => sum + c.hp, 0) / 10) * 10) / 10;

  return {
    totalCreated: cards.length,
    totalArchived: archived.length,
    byRarity,
    byCategory,
    totalHours,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/stats.test.ts`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/stats.ts lib/stats.test.ts
git commit -m "feat: calcul pur des stats globales (issue #112)"
```

---

### Task 2: `StatsClient` — onglet "Chiffres" sur Profil

**Files:**
- Create: `components/profil/StatsClient.tsx`
- Test: `components/profil/StatsClient.test.tsx`
- Modify: `app/profil/page.tsx`

**Interfaces:**
- Consumes: `CardStats` (Task 1)
- Produces: `StatsClient({ stats: CardStats })`

- [ ] **Step 1: Write the failing test**

```typescript
// components/profil/StatsClient.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StatsClient } from './StatsClient';
import type { CardStats } from '@/lib/stats';

const STATS: CardStats = {
  totalCreated: 12,
  totalArchived: 8,
  byRarity: { SR: 4, SSR: 2, UR: 1, LR: 1 },
  byCategory: [{ category: 'Bricolage', count: 5 }, { category: 'Sans catégorie', count: 3 }],
  totalHours: 42.5,
};

describe('StatsClient', () => {
  it("affiche l'onglet Chiffres par défaut avec les totaux", () => {
    render(<StatsClient stats={STATS} />);
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(screen.getByText('42.5')).toBeInTheDocument();
  });

  it('affiche la répartition par rareté et par catégorie', () => {
    render(<StatsClient stats={STATS} />);
    expect(screen.getByText('Bricolage')).toBeInTheDocument();
    expect(screen.getByText('Sans catégorie')).toBeInTheDocument();
  });

  it('bascule vers l\'onglet Graphique au clic, un seul onglet visible à la fois', () => {
    render(<StatsClient stats={STATS} />);
    expect(screen.queryByRole('img', { name: /répartition/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Graphique' }));

    expect(screen.getByRole('img', { name: /répartition/i })).toBeInTheDocument();
    expect(screen.queryByText('Bricolage')).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/profil/StatsClient.test.tsx`
Expected: FAIL — `Cannot find module './StatsClient'`

- [ ] **Step 3: Write minimal implementation**

```typescript
// components/profil/StatsClient.tsx
'use client';

import { useState } from 'react';
import type { CardStats } from '@/lib/stats';
import { StatsChart } from './StatsChart';

const RARITY_ORDER = ['SR', 'SSR', 'UR', 'LR'] as const;
type Tab = 'chiffres' | 'graphique';

export function StatsClient({ stats }: { stats: CardStats }) {
  const [tab, setTab] = useState<Tab>('chiffres');

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" className="flex gap-2 border-b border-surface-raised">
        <button
          role="tab"
          type="button"
          aria-selected={tab === 'chiffres'}
          onClick={() => setTab('chiffres')}
          className="px-3 py-2 text-xs font-medium uppercase tracking-widest text-muted aria-selected:text-ink aria-selected:border-b-2 aria-selected:border-primary"
        >
          Chiffres
        </button>
        <button
          role="tab"
          type="button"
          aria-selected={tab === 'graphique'}
          onClick={() => setTab('graphique')}
          className="px-3 py-2 text-xs font-medium uppercase tracking-widest text-muted aria-selected:text-ink aria-selected:border-b-2 aria-selected:border-primary"
        >
          Graphique
        </button>
      </div>

      {tab === 'chiffres' && (
        <div className="flex flex-col gap-4 text-sm">
          <div className="flex flex-wrap gap-6">
            <p className="text-muted">
              <span className="font-display font-semibold text-ink">{stats.totalCreated}</span> cartes créées
            </p>
            <p className="text-muted">
              <span className="font-display font-semibold text-ink">{stats.totalArchived}</span> cartes archivées
            </p>
            <p className="text-muted">
              <span className="font-display font-semibold text-ink">{stats.totalHours}</span> h investies
            </p>
          </div>

          <ul className="flex flex-col gap-1">
            {RARITY_ORDER.map(r => (
              <li key={r} className="flex justify-between text-muted">
                <span>{r}</span>
                <span className="font-mono">{stats.byRarity[r]}</span>
              </li>
            ))}
          </ul>

          <ul className="flex flex-col gap-1">
            {stats.byCategory.map(c => (
              <li key={c.category} className="flex justify-between text-muted">
                <span>{c.category}</span>
                <span className="font-mono">{c.count}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === 'graphique' && <StatsChart stats={stats} />}
    </div>
  );
}
```

Créer un stub temporaire `StatsChart.tsx` minimal (le rendu complet arrive Task 3) :

```typescript
// components/profil/StatsChart.tsx
import type { CardStats } from '@/lib/stats';

export function StatsChart({ stats }: { stats: CardStats }) {
  return <svg role="img" aria-label="Répartition des cartes archivées par rareté" width={1} height={1} />;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/profil/StatsClient.test.tsx`
Expected: PASS (3 tests)

- [ ] **Step 5: Brancher dans `app/profil/page.tsx`**

Modifier `app/profil/page.tsx` :

```typescript
import { createClient } from '@/lib/supabase/server';
import { IdentiteClient } from '@/components/profil/IdentiteClient';
import { ReferentielsClient } from '@/components/profil/ReferentielsClient';
import { StatsClient } from '@/components/profil/StatsClient';
import { computeCardStats } from '@/lib/stats';
import type { Category } from '@/types';

export default async function ProfilPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('Non authentifié');
  }

  const [{ data: categories, error: categoriesError }, archivedResult, activeResult, statsCardsResult] = await Promise.all([
    supabase.from('categories').select('*').order('name'),
    supabase.from('cards').select('*', { count: 'exact', head: true }).eq('status', 'ARCHIVED'),
    supabase.from('categories').select('*', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('cards').select('status, rarity, hp, category'),
  ]);

  if (categoriesError) {
    throw new Error(categoriesError.message);
  }
  if (statsCardsResult.error) {
    throw new Error(statsCardsResult.error.message);
  }

  const metadata = (user.user_metadata ?? {}) as { first_name?: string; last_name?: string };
  const stats = computeCardStats(statsCardsResult.data ?? []);

  return (
    <div className="mx-auto flex max-w-page flex-col gap-12 px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div>
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Profil</h1>
        <IdentiteClient
          email={user.email ?? ''}
          createdAt={user.created_at}
          firstName={metadata.first_name ?? ''}
          lastName={metadata.last_name ?? ''}
          archivedCount={archivedResult.count ?? 0}
          activeCategoriesCount={activeResult.count ?? 0}
        />
      </div>

      <div>
        <h2 className="font-display mb-6 text-lg font-semibold text-ink">Statistiques</h2>
        <StatsClient stats={stats} />
      </div>

      <div>
        <h2 className="font-display mb-6 text-lg font-semibold text-ink">Catégories</h2>
        <ReferentielsClient initialCategories={(categories ?? []) as Category[]} />
      </div>
    </div>
  );
}
```

- [ ] **Step 6: Run non-régression**

Run: `npx vitest run components/profil/`
Expected: PASS — `IdentiteClient.test.tsx`/`ReferentielsClient.test.tsx` inchangés.

- [ ] **Step 7: Commit**

```bash
git add components/profil/StatsClient.tsx components/profil/StatsClient.test.tsx components/profil/StatsChart.tsx app/profil/page.tsx
git commit -m "feat: section stats (onglet Chiffres) sur Profil (issue #112)"
```

---

### Task 3: `StatsChart` — rendu SVG réel

**Files:**
- Modify: `components/profil/StatsChart.tsx`
- Test: `components/profil/StatsChart.test.tsx`

**Interfaces:**
- Produces: `StatsChart({ stats: CardStats })` rend un vrai graphique en barres (répartition rareté).

- [ ] **Step 1: Write the failing test**

```typescript
// components/profil/StatsChart.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatsChart } from './StatsChart';
import type { CardStats } from '@/lib/stats';

const STATS: CardStats = {
  totalCreated: 10,
  totalArchived: 6,
  byRarity: { SR: 3, SSR: 2, UR: 1, LR: 0 },
  byCategory: [],
  totalHours: 20,
};

describe('StatsChart', () => {
  it('rend une barre par rareté avec sa valeur', () => {
    render(<StatsChart stats={STATS} />);
    const svg = screen.getByRole('img', { name: /répartition/i });
    expect(svg.querySelectorAll('rect').length).toBe(4);
    expect(svg.textContent).toContain('SR');
    expect(svg.textContent).toContain('LR');
  });

  it('ne casse pas sur une répartition à zéro partout', () => {
    render(<StatsChart stats={{ ...STATS, byRarity: { SR: 0, SSR: 0, UR: 0, LR: 0 } }} />);
    expect(screen.getByRole('img', { name: /répartition/i })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/profil/StatsChart.test.tsx`
Expected: FAIL — le stub actuel ne rend aucun `<rect>`.

- [ ] **Step 3: Write minimal implementation**

```typescript
// components/profil/StatsChart.tsx
import type { CardStats } from '@/lib/stats';

const RARITY_ORDER = ['SR', 'SSR', 'UR', 'LR'] as const;
const BAR_HEIGHT = 22;
const GAP = 10;
const LABEL_WIDTH = 34;
const CHART_WIDTH = 240;

export function StatsChart({ stats }: { stats: CardStats }) {
  const max = Math.max(1, ...RARITY_ORDER.map(r => stats.byRarity[r]));
  const trackWidth = CHART_WIDTH - LABEL_WIDTH - 30;

  return (
    <svg
      role="img"
      aria-label="Répartition des cartes archivées par rareté"
      width={CHART_WIDTH}
      height={RARITY_ORDER.length * (BAR_HEIGHT + GAP)}
      className="text-primary"
    >
      {RARITY_ORDER.map((r, i) => {
        const value = stats.byRarity[r];
        const barWidth = Math.max(2, (value / max) * trackWidth);
        const y = i * (BAR_HEIGHT + GAP);
        return (
          <g key={r}>
            <text x={0} y={y + BAR_HEIGHT / 2} dy="0.35em" fontSize="11" fill="currentColor">{r}</text>
            <rect x={LABEL_WIDTH} y={y} width={barWidth} height={BAR_HEIGHT} rx={4} fill="currentColor" opacity={value === 0 ? 0.15 : 1} />
            <text x={LABEL_WIDTH + barWidth + 6} y={y + BAR_HEIGHT / 2} dy="0.35em" fontSize="11" fill="currentColor">{value}</text>
          </g>
        );
      })}
    </svg>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/profil/StatsChart.test.tsx components/profil/StatsClient.test.tsx`
Expected: PASS (tous les tests, y compris ceux de la Task 2 qui utilisent déjà le rôle `img`)

- [ ] **Step 5: Commit**

```bash
git add components/profil/StatsChart.tsx components/profil/StatsChart.test.tsx
git commit -m "feat: graphique SVG de répartition par rareté (issue #112)"
```

---

### Task 4: Bandeau compact sur Panthéon

**Files:**
- Modify: `app/pantheon/page.tsx`
- Modify: `components/card/PantheonClient.tsx`
- Modify: `components/card/PantheonClient.test.tsx` (créer si absent)

**Interfaces:**
- Consumes: `computeCardStats` (Task 1)
- Produces: `PantheonClient` accepte une nouvelle prop `stats: CardStats`.

- [ ] **Step 1: Write the failing test**

```typescript
// components/card/PantheonClient.test.tsx (ajout ou nouveau fichier si absent)
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PantheonClient } from './PantheonClient';
import type { CardStats } from '@/lib/stats';

const STATS: CardStats = {
  totalCreated: 5,
  totalArchived: 5,
  byRarity: { SR: 3, SSR: 1, UR: 1, LR: 0 },
  byCategory: [],
  totalHours: 12,
};

describe('PantheonClient — bandeau stats', () => {
  it('affiche le total de cartes et la répartition par rareté', () => {
    render(<PantheonClient initialCards={[]} stats={STATS} />);
    expect(screen.getByText(/3/)).toBeInTheDocument(); // SR
    expect(screen.getByText('SR')).toBeInTheDocument();
    expect(screen.getByText('LR')).toBeInTheDocument();
  });
});
```

Si un fichier `PantheonClient.test.tsx` existe déjà avec des tests couvrant tri/filtre, ajouter ce describe à la suite plutôt que de dupliquer le fichier — vérifier avec `git status`/lecture du fichier avant d'écrire.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/card/PantheonClient.test.tsx`
Expected: FAIL — `stats` n'est pas une prop acceptée, TypeScript error ou aucun badge de rareté affiché.

- [ ] **Step 3: Write minimal implementation**

Dans `components/card/PantheonClient.tsx`, ajouter la prop et le rendu du bandeau (juste au-dessus des `<select>` tri/filtre existants — la mise en page "hero" complète est traitée par l'issue #113, ici on ajoute seulement l'information) :

```typescript
import type { Card, Quest, Material } from '@/types';
import type { CardStats } from '@/lib/stats';

// ...

const RARITY_ORDER = ['SR', 'SSR', 'UR', 'LR'] as const;

export function PantheonClient({ initialCards, stats }: { initialCards: CardFull[]; stats: CardStats }) {
  // ... (state inchangé)

  return (
    <>
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="font-display text-xl font-semibold text-ink">Panthéon</h1>
          <span className="font-mono text-xs text-muted">
            {initialCards.length} carte{initialCards.length > 1 ? 's' : ''} terminée{initialCards.length > 1 ? 's' : ''}
          </span>
        </div>

        <div className="mb-6 flex flex-wrap gap-3">
          {RARITY_ORDER.map(r => (
            <span key={r} className="rounded-md border border-surface-raised bg-surface px-2.5 py-1 text-xs text-muted">
              <span className="font-mono font-semibold text-ink">{stats.byRarity[r]}</span> {r}
            </span>
          ))}
        </div>

        {/* ... reste inchangé (tri/filtre/grille) */}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/card/PantheonClient.test.tsx`
Expected: PASS

- [ ] **Step 5: Brancher dans `app/pantheon/page.tsx`**

```typescript
import { computeCardStats } from '@/lib/stats';

// ... dans PantheonPage, après avoir obtenu `cards` (déjà toutes ARCHIVED) :
const stats = computeCardStats(cards);

// ...
return <PantheonClient initialCards={cards} stats={stats} />;
```

- [ ] **Step 6: Run full unit suite (non-régression)**

Run: `npm run test:run`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add app/pantheon/page.tsx components/card/PantheonClient.tsx components/card/PantheonClient.test.tsx
git commit -m "feat: bandeau stats compact sur Panthéon (issue #112)"
```

---

### Task 5: Vérification finale et Pull Request

- [ ] **Step 1: Lancer la suite complète**

Run: `npm run test:run && npm run lint && npm run build`
Expected: tout PASS.

- [ ] **Step 2: Vérifier manuellement dans le navigateur**

`npm run dev` → `/profil` : onglets Chiffres/Graphique, valeurs cohérentes avec les cartes existantes → `/pantheon` : bandeau rareté cohérent avec les cartes affichées.

- [ ] **Step 3: Push et ouverture de la PR**

```bash
git push -u origin feat/112-stats-globales
gh pr create --title "feat: stats globales Panthéon + Profil (#112)" --body "$(cat <<'EOF'
## Summary
- `lib/stats.ts` : calcul pur des statistiques (total créées/archivées, répartition rareté/catégorie sur les cartes archivées, temps total investi).
- `/profil` : nouvelle section Statistiques avec onglets Chiffres/Graphique (SVG maison, pas de lib de charting).
- `/pantheon` : bandeau compact (total + répartition rareté) au-dessus de la grille.
- Streak explicitement hors périmètre (pas de timestamp d'activité quotidienne en base, voir spec).

Closes #112

## Test plan
- [ ] `npm run test:run` vert
- [ ] `npm run lint` vert
- [ ] Vérif manuelle /profil (bascule d'onglets) et /pantheon (bandeau cohérent)
EOF
)"
```

- [ ] **Step 4: Ne pas merger avant CI verte** (règle projet, CLAUDE.md).

---

## Branche

```bash
git checkout main
git pull
git checkout -b feat/112-stats-globales
```
