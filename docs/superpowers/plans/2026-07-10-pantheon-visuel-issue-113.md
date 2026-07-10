# Mise en valeur visuelle globale du Panthéon (issue #113) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Header hero (titre + bandeau stats + thème visuel temple/musée) et sections groupées par rareté (quand le tri "Rareté" est sélectionné) sur l'écran Panthéon.

**Architecture:** `PantheonClient.tsx` reçoit déjà `stats: CardStats` (issue #112) — ce plan enrichit son rendu : le header devient une section "hero" stylée (nouveau CSS module), et le tri `rarity` bascule le rendu de la grille plate vers des sections empilées par rareté (LR → UR → SSR → SR), masquant les raretés sans carte.

**Tech Stack:** TypeScript strict, Tailwind v4 + CSS Modules, Vitest + Testing Library.

## Global Constraints

- **Dépend de l'issue #112** : `PantheonClient` doit déjà accepter la prop `stats: CardStats` (bandeau rareté) avant de démarrer ce plan. Si #112 n'est pas encore mergée, rebaser cette branche dessus en premier.
- Pas de 4e stade ni de forçage de stade — le sectionnement se fait strictement par `rarity`, jamais par `stage`/`getStage()`.
- Le filtre catégorie existant continue de s'appliquer **avant** tout sectionnement.
- Sections vides (rareté sans carte) : masquées entièrement, pas d'état vide affiché.
- Ordre des sections : LR → UR → SSR → SR (prestige décroissant).
- Aucune nouvelle dépendance.

---

### Task 1: Extraction du rendu de carte + regroupement par rareté (logique pure)

**Files:**
- Modify: `components/card/PantheonClient.tsx`
- Modify: `components/card/PantheonClient.test.tsx`

**Interfaces:**
- Produces: `RARITY_SECTION_ORDER: CardRarity[]` (`['LR', 'UR', 'SSR', 'SR']`), `RARITY_SECTION_LABELS: Record<CardRarity, string>`, `groupByRarity(cards: CardFull[]): { rarity: CardRarity; cards: CardFull[] }[]` (fonction pure, exportée pour test direct, filtre déjà les groupes vides).

- [ ] **Step 1: Write the failing test**

```typescript
// components/card/PantheonClient.test.tsx (ajout)
import { groupByRarity, RARITY_SECTION_ORDER } from './PantheonClient';

function makeCard(overrides: Partial<{ id: string; rarity: 'SR' | 'SSR' | 'UR' | 'LR' }> = {}) {
  return { id: 'c1', rarity: 'SR', category: null, quests: [], materials: [], ...overrides } as CardFull;
}

describe('groupByRarity', () => {
  it('regroupe les cartes par rareté dans l\'ordre LR → UR → SSR → SR', () => {
    const cards = [
      makeCard({ id: '1', rarity: 'SR' }),
      makeCard({ id: '2', rarity: 'LR' }),
      makeCard({ id: '3', rarity: 'UR' }),
    ];
    const groups = groupByRarity(cards);
    expect(groups.map(g => g.rarity)).toEqual(['LR', 'UR', 'SR']);
  });

  it('masque les raretés sans aucune carte', () => {
    const cards = [makeCard({ id: '1', rarity: 'SR' })];
    const groups = groupByRarity(cards);
    expect(groups).toEqual([{ rarity: 'SR', cards: [cards[0]] }]);
  });

  it('retourne un tableau vide sur une collection vide', () => {
    expect(groupByRarity([])).toEqual([]);
  });

  it('RARITY_SECTION_ORDER est bien LR, UR, SSR, SR', () => {
    expect(RARITY_SECTION_ORDER).toEqual(['LR', 'UR', 'SSR', 'SR']);
  });
});
```

Adapter le helper `makeCard`/le type `CardFull` importé au pattern déjà en place dans le reste de `PantheonClient.test.tsx` (issue #112 y a déjà introduit un helper de fabrication de carte pour les tests de bandeau — réutiliser le même plutôt que d'en dupliquer un).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/card/PantheonClient.test.tsx`
Expected: FAIL — `groupByRarity`/`RARITY_SECTION_ORDER` pas exportés.

- [ ] **Step 3: Write minimal implementation**

Dans `components/card/PantheonClient.tsx`, ajouter (après les constantes `ALL_CATEGORIES`/`UNCATEGORIZED` existantes) :

```typescript
export const RARITY_SECTION_ORDER: CardRarity[] = ['LR', 'UR', 'SSR', 'SR'];

export const RARITY_SECTION_LABELS: Record<CardRarity, string> = {
  LR: 'Légendaires (LR)',
  UR: 'Ultra Rares (UR)',
  SSR: 'Super Rares Spéciales (SSR)',
  SR: 'Super Rares (SR)',
};

export function groupByRarity(cards: CardFull[]): { rarity: CardRarity; cards: CardFull[] }[] {
  return RARITY_SECTION_ORDER
    .map(rarity => ({ rarity, cards: cards.filter(c => c.rarity === rarity) }))
    .filter(group => group.cards.length > 0);
}
```

Ajouter l'import de `CardRarity` en tête de fichier :

```typescript
import type { Card, CardRarity, Quest, Material } from '@/types';
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/card/PantheonClient.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add components/card/PantheonClient.tsx components/card/PantheonClient.test.tsx
git commit -m "feat: regroupement par rareté (logique pure) pour le Panthéon (issue #113)"
```

---

### Task 2: Rendu conditionnel — sections par rareté vs grille plate

**Files:**
- Modify: `components/card/PantheonClient.tsx`
- Modify: `components/card/PantheonClient.test.tsx`

**Interfaces:**
- Consumes: `groupByRarity`, `RARITY_SECTION_LABELS` (Task 1)
- Produces: rendu de `PantheonClient` bascule entre sections (`sortKey === 'rarity'`) et grille plate (tout autre tri), filtre catégorie appliqué dans les deux cas.

- [ ] **Step 1: Write the failing test**

```typescript
// components/card/PantheonClient.test.tsx (ajout)
describe('PantheonClient — sections par rareté', () => {
  const CARDS = [
    makeFullCard({ id: '1', rarity: 'SR', category: 'Jardinage', name_base: 'Carte SR' }),
    makeFullCard({ id: '2', rarity: 'LR', category: 'Tech', name_base: 'Carte LR' }),
  ]; // réutiliser le helper de fabrication de carte complète (avec quests/materials) déjà présent dans ce fichier

  it('grille plate par défaut (tri archived_desc), pas d\'en-tête de section', () => {
    render(<PantheonClient initialCards={CARDS} stats={EMPTY_STATS} />);
    expect(screen.queryByText('Légendaires (LR)')).not.toBeInTheDocument();
  });

  it('tri "Rareté" affiche des sections avec en-têtes, dans l\'ordre LR puis SR', () => {
    render(<PantheonClient initialCards={CARDS} stats={EMPTY_STATS} />);
    fireEvent.change(screen.getByLabelText('Trier par'), { target: { value: 'rarity' } });

    const headers = screen.getAllByRole('heading', { level: 2 });
    expect(headers.map(h => h.textContent)).toEqual(['Légendaires (LR)', 'Super Rares (SR)']);
  });

  it('une rareté absente de la collection filtrée n\'affiche pas sa section', () => {
    render(<PantheonClient initialCards={CARDS} stats={EMPTY_STATS} />);
    fireEvent.change(screen.getByLabelText('Trier par'), { target: { value: 'rarity' } });

    expect(screen.queryByText('Ultra Rares (UR)')).not.toBeInTheDocument();
  });

  it('le filtre catégorie s\'applique avant le sectionnement', () => {
    render(<PantheonClient initialCards={CARDS} stats={EMPTY_STATS} />);
    fireEvent.change(screen.getByLabelText('Trier par'), { target: { value: 'rarity' } });
    fireEvent.change(screen.getByLabelText('Filtrer'), { target: { value: 'Tech' } });

    expect(screen.queryByText('Super Rares (SR)')).not.toBeInTheDocument(); // Carte SR est catégorie Jardinage, filtrée
    expect(screen.getByText('Légendaires (LR)')).toBeInTheDocument();
  });
});
```

(`EMPTY_STATS` : objet `CardStats` neutre, ex. `{ totalCreated: 0, totalArchived: 0, byRarity: { SR: 0, SSR: 0, UR: 0, LR: 0 }, byCategory: [], totalHours: 0 }` — à définir en tête du fichier de test si absent.)

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/card/PantheonClient.test.tsx`
Expected: FAIL — aucune section/en-tête `<h2>` n'existe encore, la grille reste toujours plate.

- [ ] **Step 3: Write minimal implementation**

Remplacer le corps de `PantheonClient.tsx` (état + rendu) — fichier complet attendu après modification :

```typescript
// components/card/PantheonClient.tsx
'use client';

import { useMemo, useState } from 'react';
import { CardBase } from '@/components/card/CardBase';
import { CardInspector } from '@/components/card/CardInspector';
import { getStage } from '@/lib/card-evolution';
import { VALID_RARITIES } from '@/lib/gemini';
import type { CardStats } from '@/lib/stats';
import type { Card, CardRarity, Quest, Material } from '@/types';
import styles from './PantheonClient.module.css';

type CardFull = Card & { quests: Quest[]; materials: Material[] };
type SortKey = 'archived_desc' | 'archived_asc' | 'rarity' | 'category';

const ALL_CATEGORIES = '__all__';
const UNCATEGORIZED = '__none__';

export const RARITY_SECTION_ORDER: CardRarity[] = ['LR', 'UR', 'SSR', 'SR'];

export const RARITY_SECTION_LABELS: Record<CardRarity, string> = {
  LR: 'Légendaires (LR)',
  UR: 'Ultra Rares (UR)',
  SSR: 'Super Rares Spéciales (SSR)',
  SR: 'Super Rares (SR)',
};

export function groupByRarity(cards: CardFull[]): { rarity: CardRarity; cards: CardFull[] }[] {
  return RARITY_SECTION_ORDER
    .map(rarity => ({ rarity, cards: cards.filter(c => c.rarity === rarity) }))
    .filter(group => group.cards.length > 0);
}

function archivedKey(card: Card): string {
  return card.archived_at ?? card.created_at ?? '';
}

function sortCards(cards: CardFull[], sortKey: SortKey): CardFull[] {
  const sorted = [...cards];
  sorted.sort((a, b) => {
    switch (sortKey) {
      case 'archived_asc':
        return archivedKey(a).localeCompare(archivedKey(b));
      case 'archived_desc':
        return archivedKey(b).localeCompare(archivedKey(a));
      case 'rarity':
        return VALID_RARITIES.indexOf(a.rarity) - VALID_RARITIES.indexOf(b.rarity);
      case 'category':
        return (a.category ?? '').localeCompare(b.category ?? '');
    }
  });
  return sorted;
}

const RARITY_BADGE_ORDER = ['SR', 'SSR', 'UR', 'LR'] as const;

export function PantheonClient({ initialCards, stats }: { initialCards: CardFull[]; stats: CardStats }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('archived_desc');
  const [filterCategory, setFilterCategory] = useState(ALL_CATEGORIES);
  const selected = initialCards.find(c => c.id === selectedId) ?? null;

  const categories = useMemo(
    () =>
      Array.from(new Set(initialCards.map(c => c.category).filter((c): c is string => !!c))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [initialCards]
  );

  const filteredCards = useMemo(
    () =>
      initialCards.filter(c => {
        if (filterCategory === ALL_CATEGORIES) return true;
        if (filterCategory === UNCATEGORIZED) return !c.category;
        return c.category === filterCategory;
      }),
    [initialCards, filterCategory]
  );

  const displayCards = useMemo(() => sortCards(filteredCards, sortKey), [filteredCards, sortKey]);
  const raritySections = useMemo(
    () => (sortKey === 'rarity' ? groupByRarity(filteredCards) : []),
    [filteredCards, sortKey]
  );

  function renderCard(card: CardFull) {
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
  }

  return (
    <>
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <div className={styles.hero}>
          <div className="flex items-center justify-between">
            <h1 className={`font-display text-xl font-semibold text-ink ${styles.heroTitle}`}>Panthéon</h1>
            <span className="font-mono text-xs text-muted">
              {initialCards.length} carte{initialCards.length > 1 ? 's' : ''} terminée{initialCards.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            {RARITY_BADGE_ORDER.map(r => (
              <span key={r} className="rounded-md border border-surface-raised bg-surface px-2.5 py-1 text-xs text-muted">
                <span className="font-mono font-semibold text-ink">{stats.byRarity[r]}</span> {r}
              </span>
            ))}
          </div>
        </div>

        <div className="mb-8 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-muted">
            Trier par
            <select
              value={sortKey}
              onChange={e => setSortKey(e.target.value as SortKey)}
              className="rounded-md border border-surface-raised bg-surface px-2 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
            >
              <option value="archived_desc">Date d&apos;archivage (récent d&apos;abord)</option>
              <option value="archived_asc">Date d&apos;archivage (ancien d&apos;abord)</option>
              <option value="rarity">Rareté</option>
              <option value="category">Catégorie</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs text-muted">
            Filtrer
            <select
              value={filterCategory}
              onChange={e => setFilterCategory(e.target.value)}
              className="rounded-md border border-surface-raised bg-surface px-2 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
            >
              <option value={ALL_CATEGORIES}>Toutes les catégories</option>
              {categories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
              <option value={UNCATEGORIZED}>Sans catégorie</option>
            </select>
          </label>
        </div>

        {sortKey === 'rarity' ? (
          raritySections.map(section => (
            <section key={section.rarity} className={styles.raritySection}>
              <h2 className={styles.raritySectionHeader}>{RARITY_SECTION_LABELS[section.rarity]}</h2>
              <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" role="list">
                {section.cards.map(renderCard)}
              </ul>
            </section>
          ))
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" role="list">
            {displayCards.map(renderCard)}
          </ul>
        )}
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

Créer le CSS module :

```css
/* components/card/PantheonClient.module.css */
.hero {
  position: relative;
  overflow: hidden;
  border-radius: 0.75rem;
  padding: 1.5rem;
  margin-bottom: 2rem;
  background:
    radial-gradient(ellipse at 20% -10%, color-mix(in oklch, oklch(0.45 0.210 278) 18%, transparent) 0%, transparent 60%),
    radial-gradient(ellipse at 90% 110%, color-mix(in oklch, oklch(0.55 0.180 55) 12%, transparent) 0%, transparent 55%),
    color-mix(in oklch, oklch(0.15 0.012 278) 4%, transparent);
  border: 1px solid var(--color-surface-raised, transparent);
}

.heroTitle {
  letter-spacing: -0.01em;
}

.raritySection + .raritySection {
  margin-top: 2.5rem;
}

.raritySectionHeader {
  font-size: 0.8rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  margin-bottom: 1rem;
  color: var(--color-muted, inherit);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/card/PantheonClient.test.tsx`
Expected: PASS (tous les tests, y compris les tests de bandeau de l'issue #112 et les tests de tri/filtre existants — non-régression)

- [ ] **Step 5: Commit**

```bash
git add components/card/PantheonClient.tsx components/card/PantheonClient.module.css components/card/PantheonClient.test.tsx
git commit -m "feat: header hero + sections par rareté sur le Panthéon (issue #113)"
```

---

### Task 3: Vérification finale et Pull Request

- [ ] **Step 1: Lancer la suite complète**

Run: `npm run test:run && npm run lint && npm run build`
Expected: tout PASS.

- [ ] **Step 2: Vérifier manuellement dans le navigateur**

`npm run dev` → `/pantheon` (avec plusieurs cartes de raretés variées, quitte à en forcer via l'Atelier → Options avancées → Rareté) :
- Header hero visible (thème subtil, bandeau rareté).
- Tri par défaut → grille plate inchangée.
- Sélectionner tri "Rareté" → sections empilées LR → UR → SSR → SR, sections vides absentes.
- Filtrer par catégorie avec tri "Rareté" actif → sections cohérentes avec le filtre.

- [ ] **Step 3: Push et ouverture de la PR**

```bash
git push -u origin feat/113-pantheon-visuel
gh pr create --title "feat: mise en valeur visuelle globale du Panthéon (#113)" --body "$(cat <<'EOF'
## Summary
- Header hero (titre + bandeau stats issue #112 + thème visuel subtil temple/musée) sur `/pantheon`.
- Tri "Rareté" bascule la grille plate vers des sections empilées LR → UR → SSR → SR, sections sans carte masquées.
- Aucun changement à `getStage`/`getShineTier` — sectionnement strictement par rareté, pas de 4e stade.

Dépend de #112 (prop `stats` sur `PantheonClient`).

Closes #113

## Test plan
- [ ] `npm run test:run` vert
- [ ] `npm run lint` vert
- [ ] Vérif manuelle : grille plate par défaut, sections par rareté au tri "Rareté", filtre catégorie cohérent avec les sections
EOF
)"
```

- [ ] **Step 4: Ne pas merger avant CI verte** (règle projet, CLAUDE.md).

---

## Branche

```bash
git checkout main
git pull
# Rebaser sur feat/112-stats-globales une fois mergée (dépendance directe),
# ou partir de main si #112 n'est pas encore prête et adapter la Task 2
# (RARITY_BADGE_ORDER/stats) une fois disponible.
git checkout -b feat/113-pantheon-visuel
```
