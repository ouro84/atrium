# Vocabulaire Atrium (Exposition / Réserve / Atelier) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Renommer le vocabulaire produit (issue #34) — `Main` → `Exposition`, `Deck` → `Réserve`, `Laboratoire` → `Atelier`, action "Piocher" → "Exposer", action "Mettre en pause" → "Remiser" — dans les routes, les composants, les libellés UI, les messages d'erreur et les tests, sans toucher aux statuts DB ni aux noms des Server Actions historiques.

**Architecture:** Renommages de dossiers/fichiers via `git mv` (préserve l'historique), édition des libellés/aria-label/messages dans les fichiers déplacés, mise à jour en cascade des imports, redirections codées en dur, tests unitaires (Vitest) et specs e2e (Playwright), puis CLAUDE.md.

**Tech Stack:** Next.js App Router, TypeScript strict, Vitest + Testing Library, Playwright.

## Global Constraints

- Statuts DB (`cards.status` = `'HAND'` / `'DECK'` / `'ARCHIVED'`) : jamais renommés, aucune migration SQL.
- Noms des Server Actions dans `lib/actions.ts` (`pickCard`, `pauseCard`, `toggleQuest`, `toggleQuestStep`, `deleteCard`) : inchangés (traçabilité RG-01/02/03/06/07 dans CLAUDE.md/SPECS).
- Clés du `RESPONSE_SCHEMA` Gemini (`quests`, `materials`, `name_base`, etc.) : inchangées — contrat API, pas du vocabulaire produit.
- Termes explicitement conservés (demande utilisateur) : "Supprimer", "Matériel", "Quêtes", "Base", "Niveau 1", "Niveau 2", "Shiny", rareté (SR/SSR/UR/LR), types (METAL/EARTH/PLANT...).
- Table de correspondance validée :
  | Concept | Ancien | Nouveau |
  |---|---|---|
  | Écran actif (max 5, `HAND`) | Main | Exposition |
  | Écran en attente (`DECK`) | Deck | Réserve |
  | Écran création (LLM) | Laboratoire | Atelier |
  | Action `DECK → HAND` | Piocher | Exposer |
  | Action `HAND → DECK` | Mettre en pause | Remiser |
- Tout renommage de fichier utilise `git mv` — jamais copier-coller + suppression (préserve l'historique).
- Après chaque tâche : lancer les tests Vitest ciblés indiqués, puis `npm run lint`, avant de committer.
- Commits `refactor:` pour les renommages de code, `docs:` pour la tâche CLAUDE.md seule.

---

### Task 1: Renommer l'écran Deck → Réserve

**Files:**
- Rename (git mv): `app/deck/page.tsx` → `app/reserve/page.tsx`
- Modify: `app/reserve/page.tsx` (contenu intégral ci-dessous)
- Modify: `lib/actions.ts:195` (message d'erreur RG-06)
- Modify: `lib/actions.test.ts:352,360` (assertions du message ci-dessus)

**Interfaces:**
- Produces: route `/reserve`, composant par défaut `ReservePage` (inchangé pour les autres tâches — aucune autre tâche n'importe ce composant).

- [ ] **Step 1: Déplacer le dossier de route avec git mv**

```bash
git mv app/deck app/reserve
```

- [ ] **Step 2: Réécrire `app/reserve/page.tsx`**

Remplacer tout le contenu du fichier par :

```tsx
// app/reserve/page.tsx
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { pickCard, deleteCard } from '@/lib/actions';
import { CardBase } from '@/components/card/CardBase';
import { getStage } from '@/lib/card-evolution';
import type { Card } from '@/types';

type CardWithProgress = Card & { questsTotal: number; questsCompleted: number };

async function getReserveData(): Promise<{ cards: CardWithProgress[]; expositionCount: number }> {
  const supabase = await createClient();

  const [{ data: reserveCards }, { count: expositionCount }] = await Promise.all([
    supabase.from('cards').select('*').eq('status', 'DECK').order('created_at', { ascending: false }),
    supabase.from('cards').select('*', { count: 'exact', head: true }).eq('status', 'HAND'),
  ]);

  if (!reserveCards) return { cards: [], expositionCount: 0 };

  const cardIds = reserveCards.map(c => c.id);
  const { data: quests } = await supabase
    .from('quests')
    .select('card_id, is_completed')
    .in('card_id', cardIds);

  const questMap = new Map<string, { total: number; completed: number }>();
  for (const q of quests ?? []) {
    const entry = questMap.get(q.card_id) ?? { total: 0, completed: 0 };
    entry.total++;
    if (q.is_completed) entry.completed++;
    questMap.set(q.card_id, entry);
  }

  const cards: CardWithProgress[] = reserveCards.map(c => ({
    ...(c as Card),
    questsTotal: questMap.get(c.id)?.total ?? 0,
    questsCompleted: questMap.get(c.id)?.completed ?? 0,
  }));

  return { cards, expositionCount: expositionCount ?? 0 };
}

// Server Action wrappers: form `action` must return void, not { error? }
async function exposeCardAction(cardId: string): Promise<void> {
  'use server';
  const result = await pickCard(cardId);
  if (result.error) console.error('[exposeCardAction]', result.error);
}

async function deleteCardAction(cardId: string): Promise<void> {
  'use server';
  const result = await deleteCard(cardId);
  if (result.error) console.error('[deleteCardAction]', result.error);
}

export default async function ReservePage() {
  const { cards, expositionCount } = await getReserveData();
  const expositionFull = expositionCount >= 5;

  if (cards.length === 0) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-12">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Réserve</h1>
        <p className="text-sm text-muted">
          Ta réserve est vide.{' '}
          <Link href="/atelier" className="text-primary underline">Invoque une carte</Link>.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-12">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-ink">Réserve</h1>
        {expositionFull && (
          <p role="status" className="rounded-md bg-surface px-3 py-1.5 text-xs text-muted">
            Exposition pleine (5/5) — libère un emplacement pour exposer
          </p>
        )}
      </div>

      <ul className="grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-4" role="list">
        {cards.map(card => (
          <li key={card.id} className="flex flex-col gap-3">
            <CardBase
              card={card}
              questsCompleted={card.questsCompleted}
              questsTotal={card.questsTotal}
              stage={getStage(card.questsCompleted, card.questsTotal)}
            />
            <div className="flex flex-col gap-2">
              <form action={exposeCardAction.bind(null, card.id)}>
                <button
                  type="submit"
                  disabled={expositionFull}
                  aria-label={expositionFull ? "Exposition pleine — impossible d'exposer" : `Exposer ${card.name_base}`}
                  className="w-full rounded-md bg-primary px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {expositionFull ? 'Exposition pleine' : 'Exposer'}
                </button>
              </form>
              <form action={deleteCardAction.bind(null, card.id)}>
                <button
                  type="submit"
                  aria-label={`Supprimer ${card.name_base}`}
                  className="w-full rounded-md border border-surface-raised px-3 py-1.5 text-xs text-muted transition-colors hover:border-red-300 hover:text-red-600"
                >
                  Supprimer
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

- [ ] **Step 3: Mettre à jour le message d'erreur RG-06 dans `lib/actions.ts`**

Chercher (ligne 195) :
```ts
    return { error: 'Carte introuvable ou non supprimable depuis le Deck.' };
```
Remplacer par :
```ts
    return { error: 'Carte introuvable ou non supprimable depuis la Réserve.' };
```

- [ ] **Step 4: Mettre à jour les assertions correspondantes dans `lib/actions.test.ts`**

Ligne 352 :
```ts
    expect(res.error).toBe('Carte introuvable ou non supprimable depuis le Deck.');
```
→
```ts
    expect(res.error).toBe('Carte introuvable ou non supprimable depuis la Réserve.');
```

Ligne 360 :
```ts
      'Carte introuvable ou non supprimable depuis le Deck.'
```
→
```ts
      'Carte introuvable ou non supprimable depuis la Réserve.'
```

- [ ] **Step 5: Lancer les tests ciblés**

Run: `npx vitest run lib/actions.test.ts`
Expected: PASS (toutes les suites, y compris RG-06)

- [ ] **Step 6: Commit**

```bash
git add app/reserve app/deck lib/actions.ts lib/actions.test.ts
git commit -m "refactor: renomme l'écran Deck en Réserve (issue #34)"
```

Note : `app/deck` n'existe plus après le `git mv` — `git add` sur le chemin absent est un no-op sûr, il documente juste l'intention pour le lecteur du diff.

---

### Task 2: Renommer l'écran Main → Exposition et l'action Piocher → Exposer

**Files:**
- Rename (git mv): `app/hand/page.tsx` → `app/exposition/page.tsx`
- Rename (git mv): `components/card/HandClient.tsx` → `components/card/ExpositionClient.tsx`
- Rename (git mv): `components/card/HandClient.test.tsx` → `components/card/ExpositionClient.test.tsx`
- Rename (git mv): `lib/hand-actions.ts` → `lib/exposition-actions.ts`
- Rename (git mv): `lib/hand-actions.test.ts` → `lib/exposition-actions.test.ts`
- Modify: `lib/actions.ts:29` (message d'erreur RG-01)
- Modify: `lib/actions.test.ts:3,44,50` (comment + assertions du message ci-dessus)

**Interfaces:**
- Produces: route `/exposition`, composant `ExpositionClient({ initialCards })`, wrapper exporté `remiserCardAction(cardId: string): Promise<void>` depuis `lib/exposition-actions.ts`.
- Consumes: `pickCard`, `pauseCard`, `deleteCard` depuis `lib/actions.ts` (noms inchangés) ; `getStage` depuis `lib/card-evolution.ts` ; `CardBase`, `CardInspector` depuis `components/card/`.

- [ ] **Step 1: Déplacer les fichiers avec git mv**

```bash
git mv app/hand app/exposition
git mv components/card/HandClient.tsx components/card/ExpositionClient.tsx
git mv components/card/HandClient.test.tsx components/card/ExpositionClient.test.tsx
git mv lib/hand-actions.ts lib/exposition-actions.ts
git mv lib/hand-actions.test.ts lib/exposition-actions.test.ts
```

- [ ] **Step 2: Réécrire `lib/exposition-actions.ts`**

```ts
// lib/exposition-actions.ts
'use server';

import { pauseCard } from '@/lib/actions';

export async function remiserCardAction(cardId: string): Promise<void> {
  const result = await pauseCard(cardId);
  if (result.error) console.error('[remiserCardAction]', result.error);
}
```

- [ ] **Step 3: Réécrire `lib/exposition-actions.test.ts`**

```ts
// lib/exposition-actions.test.ts
// Wrapper void pour <form action> : délègue à pauseCard, log l'erreur, ne throw pas.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';

vi.mock('@/lib/actions', () => ({ pauseCard: vi.fn() }));

import { remiserCardAction } from '@/lib/exposition-actions';
import { pauseCard } from '@/lib/actions';

beforeEach(() => vi.clearAllMocks());

describe('remiserCardAction', () => {
  it('I-30a : succès → appelle pauseCard, aucun log', async () => {
    (pauseCard as unknown as Mock).mockResolvedValue({});
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(remiserCardAction('card-1')).resolves.toBeUndefined();

    expect(pauseCard).toHaveBeenCalledWith('card-1');
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('I-30b : erreur pauseCard → loggée, pas de throw', async () => {
    (pauseCard as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(remiserCardAction('card-1')).resolves.toBeUndefined();

    expect(spy).toHaveBeenCalledWith('[remiserCardAction]', 'Erreur base de données');
    spy.mockRestore();
  });
});
```

- [ ] **Step 4: Réécrire `components/card/ExpositionClient.tsx`**

```tsx
// components/card/ExpositionClient.tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CardBase } from '@/components/card/CardBase';
import { CardInspector } from '@/components/card/CardInspector';
import { getStage } from '@/lib/card-evolution';
import { remiserCardAction } from '@/lib/exposition-actions';
import type { Card, Quest, Material } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

export function ExpositionClient({ initialCards }: { initialCards: CardFull[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = initialCards.find(c => c.id === selectedId) ?? null;

  if (initialCards.length === 0) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-12">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Exposition</h1>
        <p className="text-sm text-muted">
          Ton exposition est vide.{' '}
          <Link href="/reserve" className="text-primary underline">Expose une carte depuis ta Réserve</Link>.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="mx-auto max-w-6xl px-6 py-12">
        <div className="mb-8 flex items-center justify-between">
          <h1 className="font-display text-xl font-semibold text-ink">Exposition</h1>
          <span className="font-mono text-xs text-muted">{initialCards.length}/5 cartes actives</span>
        </div>

        <ul className="grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-5" role="list">
          {initialCards.map(card => {
            const questsCompleted = card.quests.filter(q => q.is_completed).length;
            const questsTotal = card.quests.length;
            return (
              <li key={card.id} className="flex flex-col gap-3">
                <CardBase
                  card={card}
                  questsCompleted={questsCompleted}
                  questsTotal={questsTotal}
                  stage={getStage(questsCompleted, questsTotal)}
                  onClick={() => setSelectedId(card.id)}
                />
                <form action={remiserCardAction.bind(null, card.id)}>
                  <button
                    type="submit"
                    aria-label={`Remiser ${card.name_base}`}
                    className="w-full rounded-md border border-surface-raised px-3 py-1.5 text-xs text-muted transition-colors hover:text-ink"
                  >
                    Remiser
                  </button>
                </form>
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

- [ ] **Step 5: Réécrire `components/card/ExpositionClient.test.tsx`**

```tsx
// @vitest-environment jsdom
// components/card/ExpositionClient.test.tsx
// Grille Exposition : état empty, compteur N/5, ouverture/fermeture de l'inspecteur,
// bouton remiser présent par carte.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/exposition-actions', () => ({ remiserCardAction: vi.fn() }));
vi.mock('@/lib/actions', () => ({ toggleQuest: vi.fn() }));

import { ExpositionClient } from './ExpositionClient';
import type { Card, Quest, Material } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

function makeCard(id: string, name: string): CardFull {
  return {
    id,
    status: 'HAND',
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    name_base: name,
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    quests: [{ id: `${id}-q1`, card_id: id, title: 'Q', instruction_details: 'D', sequence_order: 1, is_completed: false }],
    materials: [],
  };
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('ExpositionClient', () => {
  it('C-30 : état empty → message + lien vers /reserve', () => {
    render(<ExpositionClient initialCards={[]} />);
    expect(screen.getByText(/Ton exposition est vide/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Expose une carte/ })).toHaveAttribute('href', '/reserve');
  });

  it('C-31 : compteur N/5 cartes actives', () => {
    render(<ExpositionClient initialCards={[makeCard('c1', 'Alpha'), makeCard('c2', 'Beta')]} />);
    expect(screen.getByText('2/5 cartes actives')).toBeInTheDocument();
  });

  it('C-33 : un bouton remiser par carte', () => {
    render(<ExpositionClient initialCards={[makeCard('c1', 'Alpha')]} />);
    expect(screen.getByRole('button', { name: 'Remiser Alpha' })).toBeInTheDocument();
  });

  it('C-32 : sélection ouvre l’inspecteur, fermeture le retire', async () => {
    render(<ExpositionClient initialCards={[makeCard('c1', 'Alpha')]} />);

    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();

    // La carte (role=button via onClick, aria-label « Alpha — Feu… ») ouvre l'inspecteur
    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    expect(screen.getByRole('complementary')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: "Fermer l'inspecteur" }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 6: Réécrire `app/exposition/page.tsx`**

Remplacer seulement l'import et le nom du composant (le reste — requête Supabase, types — est inchangé) :

```tsx
// app/exposition/page.tsx
import { createClient } from '@/lib/supabase/server';
import { ExpositionClient } from '@/components/card/ExpositionClient';
import type { Card, Quest, QuestStep, Material } from '@/types';

type CardFull = Card & {
  quests: Quest[];
  materials: Material[];
};

async function getExpositionData(): Promise<CardFull[]> {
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

export default async function ExpositionPage() {
  const cards = await getExpositionData();
  return <ExpositionClient initialCards={cards} />;
}
```

- [ ] **Step 7: Mettre à jour le message d'erreur RG-01 dans `lib/actions.ts`**

Chercher (ligne 29) :
```ts
    return { error: 'Main pleine — libère un emplacement avant de piocher.' };
```
Remplacer par :
```ts
    return { error: "Exposition pleine — libère un emplacement avant d'exposer." };
```

- [ ] **Step 8: Mettre à jour `lib/actions.test.ts`**

Ligne 3 (commentaire) :
```ts
// Couvre RG-01 (Main pleine), RG-06 (suppression DECK only), auto-archive,
```
→
```ts
// Couvre RG-01 (Exposition pleine), RG-06 (suppression DECK only), auto-archive,
```

Ligne 44 :
```ts
  it('I-02 : Main = 5 (borne exacte) → refus « Main pleine », aucun update', async () => {
```
→
```ts
  it('I-02 : Exposition = 5 (borne exacte) → refus « Exposition pleine », aucun update', async () => {
```

Ligne 50 :
```ts
    expect(res.error).toBe('Main pleine — libère un emplacement avant de piocher.');
```
→
```ts
    expect(res.error).toBe("Exposition pleine — libère un emplacement avant d'exposer.");
```

- [ ] **Step 9: Lancer les tests ciblés**

Run: `npx vitest run components/card/ExpositionClient.test.tsx lib/exposition-actions.test.ts lib/actions.test.ts`
Expected: PASS (toutes les suites)

- [ ] **Step 10: Commit**

```bash
git add app/exposition app/hand components/card/ExpositionClient.tsx components/card/ExpositionClient.test.tsx components/card/HandClient.tsx components/card/HandClient.test.tsx lib/exposition-actions.ts lib/exposition-actions.test.ts lib/hand-actions.ts lib/hand-actions.test.ts lib/actions.ts lib/actions.test.ts
git commit -m "refactor: renomme l'écran Main en Exposition, Piocher en Exposer (issue #34)"
```

---

### Task 3: Renommer l'écran Laboratoire → Atelier

**Files:**
- Rename (git mv): `app/lab/page.tsx` → `app/atelier/page.tsx`
- Rename (git mv): `app/lab/lab.test.tsx` → `app/atelier/atelier.test.tsx`

**Interfaces:**
- Produces: route `/atelier`, composant par défaut `AtelierPage`.
- Consumes: rien de nouveau — `fetch('/api/generate')` inchangé, redirige désormais vers `/reserve` (créée en Task 1).

- [ ] **Step 1: Déplacer les fichiers avec git mv**

```bash
git mv app/lab app/atelier
```

- [ ] **Step 2: Réécrire `app/atelier/page.tsx`**

Contenu intégral (identique à l'original sauf nom du composant et redirection finale) :

```tsx
'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';

const CATEGORIES = [
  'Bricolage', 'Tech', 'Jardinage', 'Cuisine', 'Électronique',
  'Menuiserie', 'Peinture', 'Plomberie', 'Électricité', 'Autre',
] as const;

const RARITIES = [
  { value: 'SR', label: 'SR — Facile' },
  { value: 'SSR', label: 'SSR — Technique' },
  { value: 'UR', label: 'UR — Expert' },
  { value: 'LR', label: 'LR — Maîtrise rare' },
] as const;

const COMMENT_MAX = 500;

export default function AtelierPage() {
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
            {CATEGORIES.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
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

- [ ] **Step 3: Réécrire `app/atelier/atelier.test.tsx`**

Contenu intégral (identique sauf import + libellé `describe` + assertion de redirection) :

```tsx
// @vitest-environment jsdom
// Formulaire avancé (issue #20) : section repliée par défaut, champs facultatifs,
// et payload envoyé à /api/generate selon ce qui est renseigné.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import AtelierPage from './page';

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

describe('AtelierPage — formulaire avancé', () => {
  it('la section « Options avancées » est repliée par défaut', () => {
    const { container } = render(<AtelierPage />);
    const details = container.querySelector('details');
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute('open');
  });

  it('parcours nominal : titre + catégorie seuls (aucun champ avancé)', async () => {
    const fetchMock = mockFetchOk();
    render(<AtelierPage />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(bodyOf(fetchMock)).toEqual({ title: 'Etagère', category: 'Bricolage' });
    expect(push).toHaveBeenCalledWith('/reserve');
  });

  it('champs avancés renseignés → envoyés dans le payload', async () => {
    const fetchMock = mockFetchOk();
    render(<AtelierPage />);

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
    render(<AtelierPage />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'X');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Tech');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Rareté invalide');
    expect(push).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 4: Lancer les tests ciblés**

Run: `npx vitest run app/atelier/atelier.test.tsx`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add app/atelier app/lab
git commit -m "refactor: renomme l'écran Laboratoire en Atelier (issue #34)"
```

---

### Task 4: Mettre à jour la navigation et les redirections transverses

**Files:**
- Modify: `components/ui/AppNav.tsx:7-11,49-54`
- Modify: `app/page.tsx`
- Modify: `app/login/page.tsx:30`
- Modify: `app/auth/confirm/route.ts:9,13`
- Modify: `app/auth/confirm/route.test.ts:39-43,66-74,76-86`
- Modify: `lib/auth-guard.test.ts:11-13,21-22,31-34`
- Modify: `CLAUDE.md:218` (piège open-redirect mentionne `/hand`)

**Interfaces:**
- Consumes: routes `/exposition`, `/reserve`, `/atelier` créées dans les tâches 1-3.

- [ ] **Step 1: Mettre à jour `components/ui/AppNav.tsx`**

Chercher :
```tsx
const NAV_ITEMS = [
  { href: '/hand',     label: 'Main' },
  { href: '/deck',     label: 'Deck' },
  { href: '/pantheon', label: 'Panthéon' },
] as const;
```
Remplacer par :
```tsx
const NAV_ITEMS = [
  { href: '/exposition', label: 'Exposition' },
  { href: '/reserve',    label: 'Réserve' },
  { href: '/pantheon',   label: 'Panthéon' },
] as const;
```

Chercher :
```tsx
          <Link
            href="/lab"
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            + Créer
          </Link>
```
Remplacer par :
```tsx
          <Link
            href="/atelier"
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            + Créer
          </Link>
```

- [ ] **Step 2: Mettre à jour la redirection racine `app/page.tsx`**

Remplacer tout le contenu par :
```tsx
import { redirect } from "next/navigation";

export default function Home() {
  redirect("/exposition");
}
```

- [ ] **Step 3: Mettre à jour la redirection post-login dans `app/login/page.tsx`**

Chercher (ligne 30) :
```ts
    router.push('/hand');
```
Remplacer par :
```ts
    router.push('/exposition');
```

- [ ] **Step 4: Mettre à jour le fallback anti-open-redirect dans `app/auth/confirm/route.ts`**

Chercher :
```ts
  const nextParam = searchParams.get('next') ?? '/hand';
  // Anti open-redirect : n'accepter qu'un chemin relatif même origine.
  // Rejette les URLs absolues et le préfixe `//` (protocol-relative).
  const next =
    nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/hand';
```
Remplacer par :
```ts
  const nextParam = searchParams.get('next') ?? '/exposition';
  // Anti open-redirect : n'accepter qu'un chemin relatif même origine.
  // Rejette les URLs absolues et le préfixe `//` (protocol-relative).
  const next =
    nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/exposition';
```

- [ ] **Step 5: Mettre à jour `app/auth/confirm/route.test.ts`**

Ligne 39-43 :
```ts
  it('I-50b : next absent → défaut /hand', async () => {
    useSupabase(makeSupabase({ verifyOtpError: null }));
    const res = await GET(new NextRequest(`${BASE}?token_hash=abc&type=recovery`));
    expect(location(res)).toBe('/hand');
  });
```
→
```ts
  it('I-50b : next absent → défaut /exposition', async () => {
    useSupabase(makeSupabase({ verifyOtpError: null }));
    const res = await GET(new NextRequest(`${BASE}?token_hash=abc&type=recovery`));
    expect(location(res)).toBe('/exposition');
  });
```

Ligne 66-74 :
```ts
  it('N-40a : next protocol-relative `//evil.com` → ignoré, fallback /hand', async () => {
    useSupabase(makeSupabase({ verifyOtpError: null }));
    const res = await GET(
      new NextRequest(`${BASE}?token_hash=abc&type=recovery&next=${encodeURIComponent('//evil.com')}`)
    );
    const loc = new URL(res.headers.get('location') ?? '');
    expect(loc.host).toBe('localhost:3000');
    expect(loc.pathname).toBe('/hand');
  });
```
→
```ts
  it('N-40a : next protocol-relative `//evil.com` → ignoré, fallback /exposition', async () => {
    useSupabase(makeSupabase({ verifyOtpError: null }));
    const res = await GET(
      new NextRequest(`${BASE}?token_hash=abc&type=recovery&next=${encodeURIComponent('//evil.com')}`)
    );
    const loc = new URL(res.headers.get('location') ?? '');
    expect(loc.host).toBe('localhost:3000');
    expect(loc.pathname).toBe('/exposition');
  });
```

Ligne 76-86 :
```ts
  it('N-40b : next URL absolue → ignoré, fallback /hand', async () => {
    useSupabase(makeSupabase({ verifyOtpError: null }));
    const res = await GET(
      new NextRequest(
        `${BASE}?token_hash=abc&type=recovery&next=${encodeURIComponent('http://evil.com/x')}`
      )
    );
    const loc = new URL(res.headers.get('location') ?? '');
    expect(loc.host).toBe('localhost:3000');
    expect(loc.pathname).toBe('/hand');
  });
```
→
```ts
  it('N-40b : next URL absolue → ignoré, fallback /exposition', async () => {
    useSupabase(makeSupabase({ verifyOtpError: null }));
    const res = await GET(
      new NextRequest(
        `${BASE}?token_hash=abc&type=recovery&next=${encodeURIComponent('http://evil.com/x')}`
      )
    );
    const loc = new URL(res.headers.get('location') ?? '');
    expect(loc.host).toBe('localhost:3000');
    expect(loc.pathname).toBe('/exposition');
  });
```

- [ ] **Step 6: Mettre à jour `lib/auth-guard.test.ts`**

Ligne 10-13 :
```ts
  it('les routes protégées ne sont pas publiques', () => {
    expect(isPublicPath('/hand')).toBe(false);
    expect(isPublicPath('/deck')).toBe(false);
  });
```
→
```ts
  it('les routes protégées ne sont pas publiques', () => {
    expect(isPublicPath('/exposition')).toBe(false);
    expect(isPublicPath('/reserve')).toBe(false);
  });
```

Ligne 20-22 :
```ts
  it('utilisateur connecté → toujours allow', () => {
    expect(guardDecision('/hand', true)).toBe('allow');
    expect(guardDecision('/api/generate', true)).toBe('allow');
  });
```
→
```ts
  it('utilisateur connecté → toujours allow', () => {
    expect(guardDecision('/exposition', true)).toBe('allow');
    expect(guardDecision('/api/generate', true)).toBe('allow');
  });
```

Ligne 30-35 :
```ts
  it('non connecté sur route protégée → redirect-login', () => {
    expect(guardDecision('/hand', false)).toBe('redirect-login');
    expect(guardDecision('/deck', false)).toBe('redirect-login');
    expect(guardDecision('/pantheon', false)).toBe('redirect-login');
    expect(guardDecision('/lab', false)).toBe('redirect-login');
  });
```
→
```ts
  it('non connecté sur route protégée → redirect-login', () => {
    expect(guardDecision('/exposition', false)).toBe('redirect-login');
    expect(guardDecision('/reserve', false)).toBe('redirect-login');
    expect(guardDecision('/pantheon', false)).toBe('redirect-login');
    expect(guardDecision('/atelier', false)).toBe('redirect-login');
  });
```

- [ ] **Step 7: Mettre à jour le piège CLAUDE.md sur l'anti open-redirect**

Chercher (ligne 218) :
```
**`next` dans `/auth/confirm` = chemin relatif même-origine uniquement** — Le paramètre `next` est passé à `new URL(next, request.url)` puis à `NextResponse.redirect`. Sans garde, `next=//evil.com` ou une URL absolue permettrait un open-redirect. `app/auth/confirm/route.ts` n'accepte que les valeurs commençant par `/` **et** pas par `//` ; sinon fallback `/hand`. Ne pas retirer cette garde. Test : `app/auth/confirm/route.test.ts` (N-40).
```
Remplacer par :
```
**`next` dans `/auth/confirm` = chemin relatif même-origine uniquement** — Le paramètre `next` est passé à `new URL(next, request.url)` puis à `NextResponse.redirect`. Sans garde, `next=//evil.com` ou une URL absolue permettrait un open-redirect. `app/auth/confirm/route.ts` n'accepte que les valeurs commençant par `/` **et** pas par `//` ; sinon fallback `/exposition`. Ne pas retirer cette garde. Test : `app/auth/confirm/route.test.ts` (N-40).
```

- [ ] **Step 8: Lancer les tests ciblés**

Run: `npx vitest run app/auth/confirm/route.test.ts lib/auth-guard.test.ts`
Expected: PASS (toutes les suites)

- [ ] **Step 9: Commit**

```bash
git add components/ui/AppNav.tsx app/page.tsx app/login/page.tsx app/auth/confirm/route.ts app/auth/confirm/route.test.ts lib/auth-guard.test.ts CLAUDE.md
git commit -m "refactor: propage le nouveau vocabulaire à la nav et aux redirections (issue #34)"
```

---

### Task 5: Mettre à jour les specs e2e Playwright

**Files:**
- Modify: `e2e/auth.setup.ts:16-17`
- Modify: `e2e/auth.spec.ts:21,39`
- Modify: `e2e/isolation.spec.ts:20-24`
- Modify: `e2e/core-loop.spec.ts` (intégral ci-dessous)
- Modify: `e2e/card-lifecycle.spec.ts` (intégral ci-dessous)
- Modify: `e2e/quest-steps.spec.ts:19,38-39`
- Modify: `e2e/smoke.spec.ts` (intégral ci-dessous)

**Interfaces:**
- Consumes: routes `/exposition`, `/reserve`, `/atelier` (créées Task 1-3), libellés "Exposition"/"Réserve"/"Exposer"/"Remiser" (Task 1-2).

- [ ] **Step 1: Mettre à jour `e2e/auth.setup.ts`**

Chercher :
```ts
  await page.waitForURL("**/hand");
  await expect(page.getByRole("heading", { name: "Main" })).toBeVisible();
```
Remplacer par :
```ts
  await page.waitForURL("**/exposition");
  await expect(page.getByRole("heading", { name: "Exposition" })).toBeVisible();
```

- [ ] **Step 2: Mettre à jour `e2e/auth.spec.ts`**

Ligne 21 :
```ts
  await page.goto('/hand');
```
→
```ts
  await page.goto('/exposition');
```

Ligne 39 :
```ts
  await page.waitForURL('**/hand');
```
→
```ts
  await page.waitForURL('**/exposition');
```

- [ ] **Step 3: Mettre à jour `e2e/isolation.spec.ts`**

Chercher :
```ts
  await page.goto('/deck');
  await expect(page.getByRole('heading', { name: 'Deck' })).toBeVisible();
  await expect(page.getByText(B_CARD)).toHaveCount(0);
  await page.goto('/hand');
  await expect(page.getByRole('heading', { name: 'Main' })).toBeVisible();
  await expect(page.getByText(B_CARD)).toHaveCount(0);
```
Remplacer par :
```ts
  await page.goto('/reserve');
  await expect(page.getByRole('heading', { name: 'Réserve' })).toBeVisible();
  await expect(page.getByText(B_CARD)).toHaveCount(0);
  await page.goto('/exposition');
  await expect(page.getByRole('heading', { name: 'Exposition' })).toBeVisible();
  await expect(page.getByText(B_CARD)).toHaveCount(0);
```

- [ ] **Step 4: Réécrire `e2e/core-loop.spec.ts`**

```ts
// e2e/core-loop.spec.ts
import { test, expect } from '@playwright/test';
import { seedCompletableCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId); // état de départ propre
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('expose une carte, coche la quête, la carte rejoint le Panthéon', async ({ page }) => {
  await seedCompletableCard(userId);

  // 1. Réserve → exposition
  await page.goto('/reserve');
  await expect(page.getByText('Carte à finir')).toBeVisible();
  await page.getByRole('button', { name: 'Exposer Carte à finir' }).click();

  // La Server Action pickCard est asynchrone (DB write + revalidate). On attend que
  // la carte quitte la Réserve avant de naviguer, pour éviter que le goto() n'interrompe
  // la requête en vol (même classe de course que l'étape quête→Panthéon plus bas).
  await expect(page.getByText('Carte à finir')).toHaveCount(0);

  // 2. Exposition → ouvrir l'inspecteur
  await page.goto('/exposition');
  await expect(page.getByText('Carte à finir')).toBeVisible();
  await page.getByText('Carte à finir').click();

  // 3. Cocher l'unique quête → archivage automatique (toggleQuest, useTransition côté client)
  // `.click()` et non `.check()` : la checkbox est *contrôlée* (`checked={is_completed}`)
  // et pilotée par une Server Action async — le clic déclenche onChange (toggleQuest) mais
  // l'état `checked` ne bascule qu'après revalidation. `.check()` échouerait
  // ("clicking did not change its state") ; on s'appuie sur le départ de la carte (l.41).
  const questCheckbox = page.getByRole('checkbox', { name: 'Unique étape' });
  await questCheckbox.click();

  // La Server Action toggleQuest est asynchrone (useTransition) et revalide /exposition + /pantheon.
  // On attend que la carte quitte l'Exposition (revalidatePath('/exposition')) avant de naviguer,
  // pour éviter une course où /pantheon serait consulté avant la fin de l'archivage.
  await expect(page.getByText('Carte à finir')).toHaveCount(0);

  // 4. La carte apparaît au Panthéon
  // Assertion discriminante : le texte "Aucune carte terminée..." de l'état vide
  // matche aussi /carte.*terminée/i, donc on vérifie la carte précise + le compteur singulier.
  await page.goto('/pantheon');
  await expect(page.getByRole('listitem', { name: 'Carte à finir' })).toBeVisible();
  await expect(page.getByText('1 carte terminée')).toBeVisible();
});
```

- [ ] **Step 5: Réécrire `e2e/card-lifecycle.spec.ts`**

```ts
// e2e/card-lifecycle.spec.ts
// Parcours de cycle de vie non couverts par core-loop :
// RG-01 Exposition pleine (E-06), RG-03 gel de la Réserve (E-08), RG-06 suppression (E-09),
// remisage/reprise HAND↔DECK (E-07). Session = compte A (storageState).
import { test, expect } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
});

test.beforeEach(async () => {
  await cleanupUserCards(userId); // isolation entre tests
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('E-06 — Exposition pleine (RG-01) : exposer bloqué à 5 cartes', async ({ page }) => {
  // 5 cartes en Exposition + 1 en Réserve
  for (let i = 1; i <= 5; i++) {
    await seedCard(userId, { name_base: `Active ${i}`, status: 'HAND' });
  }
  await seedCard(userId, { name_base: 'En attente', status: 'DECK' });

  await page.goto('/reserve');
  await expect(page.getByText('En attente')).toBeVisible();

  // Bandeau d'avertissement + bouton Exposer désactivé
  await expect(
    page.getByText('Exposition pleine (5/5) — libère un emplacement pour exposer')
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: "Exposition pleine — impossible d'exposer" })
  ).toBeDisabled();
});

test('E-08 — Gel de la Réserve (RG-03) : carte DECK non interactive', async ({ page }) => {
  await seedCard(userId, { name_base: 'Gelée', status: 'DECK' });

  await page.goto('/reserve');
  await expect(page.getByText('Gelée')).toBeVisible();

  // La carte n'est pas cliquable (pas de role=button sur l'article) et aucune quête exposée.
  await expect(page.getByRole('button', { name: /^Gelée — / })).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
});

test('E-09a — Suppression (RG-06) : possible depuis la Réserve', async ({ page }) => {
  await seedCard(userId, { name_base: 'À supprimer', status: 'DECK' });

  await page.goto('/reserve');
  await expect(page.getByText('À supprimer')).toBeVisible();

  await page.getByRole('button', { name: 'Supprimer À supprimer' }).click();

  // Server Action deleteCard async + revalidate : la carte quitte la Réserve.
  await expect(page.getByText('À supprimer')).toHaveCount(0);
});

test('E-09b — Suppression (RG-06) : aucun contrôle de suppression en Exposition', async ({ page }) => {
  await seedCard(userId, { name_base: 'Protégée', status: 'HAND' });

  await page.goto('/exposition');
  await expect(page.getByText('Protégée')).toBeVisible();

  // Une carte HAND ne peut pas être supprimée : pas de bouton Supprimer.
  await expect(page.getByRole('button', { name: /^Supprimer / })).toHaveCount(0);
});

test('E-07 — Remisage/reprise : HAND → DECK puis ré-exposition', async ({ page }) => {
  await seedCard(userId, { name_base: 'Bascule', status: 'HAND' });

  // Remisage depuis l'Exposition
  await page.goto('/exposition');
  await expect(page.getByText('Bascule')).toBeVisible();
  await page.getByRole('button', { name: 'Remiser Bascule' }).click();
  await expect(page.getByText('Bascule')).toHaveCount(0); // quitte l'Exposition

  // Réapparaît dans la Réserve, exposable
  await page.goto('/reserve');
  await expect(page.getByText('Bascule')).toBeVisible();
  await page.getByRole('button', { name: 'Exposer Bascule' }).click();
  await expect(page.getByText('Bascule')).toHaveCount(0); // quitte la Réserve

  // De retour en Exposition
  await page.goto('/exposition');
  await expect(page.getByText('Bascule')).toBeVisible();
});
```

- [ ] **Step 6: Mettre à jour `e2e/quest-steps.spec.ts`**

Ligne 19 :
```ts
  await page.goto('/hand');
```
→
```ts
  await page.goto('/exposition');
```

Ligne 38-39 :
```ts
  // toggleQuestStep est async (useTransition) + revalide /hand et /pantheon : on attend
  // que la carte quitte la Main avant de naviguer (même précaution que core-loop.spec.ts).
```
→
```ts
  // toggleQuestStep est async (useTransition) + revalide /exposition et /pantheon : on attend
  // que la carte quitte l'Exposition avant de naviguer (même précaution que core-loop.spec.ts).
```

- [ ] **Step 7: Réécrire `e2e/smoke.spec.ts`**

```ts
import { test, expect } from '@playwright/test';
import { cleanupUserCards, getUserIdByEmail } from './helpers/admin';

// Contexte vierge : le smoke se connecte lui-même (pas de storageState réutilisé).
test.use({ storageState: { cookies: [], origins: [] } });

let userId: string;

test.afterAll(async () => {
  if (userId) await cleanupUserCards(userId);
});

test('@smoke prod : login → création réelle → visible à la Réserve → cleanup', async ({ page }) => {
  test.setTimeout(120_000);
  const email = process.env.E2E_USER_EMAIL!;
  const password = process.env.E2E_USER_PASSWORD!;
  userId = await getUserIdByEmail(email);
  await cleanupUserCards(userId);

  // 1. Login
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL('**/exposition');

  // 2. Création réelle via l'Atelier (appel Gemini réel)
  await page.goto('/atelier');
  await page.getByLabel('Titre du projet').fill('Test smoke prod');
  await page.getByLabel('Catégorie').selectOption('Tech');
  await page.getByRole('button', { name: 'Invoquer la carte' }).click();

  // 3. Redirection Réserve + carte visible (timeout large : génération LLM + retry éventuel)
  await page.waitForURL('**/reserve', { timeout: 60_000 });
  await expect(page.locator('[role="list"] li').first()).toBeVisible({ timeout: 60_000 });
});

test('@smoke prod : formulaire avancé → rareté + HP forcés (issue #20)', async ({ page }) => {
  test.setTimeout(120_000);
  const email = process.env.E2E_USER_EMAIL!;
  const password = process.env.E2E_USER_PASSWORD!;
  userId = await getUserIdByEmail(email);
  await cleanupUserCards(userId);

  // 1. Login
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL('**/exposition');

  // 2. Création réelle avec forçage rareté=UR + durée=5h
  await page.goto('/atelier');
  await page.getByLabel('Titre du projet').fill('Test smoke avancé');
  await page.getByLabel('Catégorie').selectOption('Tech');
  await page.getByText('Options avancées').click();
  await page.getByLabel('Rareté (forcée)').selectOption('UR');
  await page.getByLabel('Durée estimée (heures)').fill('5');
  await page.getByRole('button', { name: 'Invoquer la carte' }).click();

  // 3. Réserve : la carte porte rarity=UR et 50 HP quelle que soit la sortie LLM
  await page.waitForURL('**/reserve', { timeout: 60_000 });
  const card = page.locator('[role="list"] li [data-rarity="ur"]').first();
  await expect(card).toBeVisible({ timeout: 60_000 });
  await expect(card).toContainText('50 HP');
});
```

- [ ] **Step 8: Lancer la suite e2e complète (hors smoke prod)**

Run: `npm run test:e2e`
Expected: PASS (nécessite les variables d'environnement `E2E_USER_*` / `E2E_USER_B_*` configurées en local ; sinon vérifier au minimum que `npx tsc --noEmit` ne remonte aucune erreur sur `e2e/**`)

- [ ] **Step 9: Commit**

```bash
git add e2e/
git commit -m "refactor: propage le nouveau vocabulaire aux specs e2e (issue #34)"
```

---

### Task 6: Mettre à jour CLAUDE.md

**Files:**
- Modify: `CLAUDE.md:64-68,83,93,231`

**Interfaces:**
- Aucune — documentation seule.

- [ ] **Step 1: Mettre à jour la structure de dossiers**

Chercher :
```
│   ├── page.tsx                # Redirect vers /hand
│   ├── hand/page.tsx           # Écran Main (5 cartes actives) — Server Component
│   ├── deck/page.tsx           # Écran Deck (idées en attente) — Server Component
│   ├── pantheon/page.tsx       # Écran Panthéon (cartes Shiny) — Server Component
│   ├── lab/page.tsx            # Écran Laboratoire (création) — Client Component
```
Remplacer par :
```
│   ├── page.tsx                # Redirect vers /exposition
│   ├── exposition/page.tsx     # Écran Exposition (5 cartes actives) — Server Component
│   ├── reserve/page.tsx        # Écran Réserve (idées en attente) — Server Component
│   ├── pantheon/page.tsx       # Écran Panthéon (cartes Shiny) — Server Component
│   ├── atelier/page.tsx        # Écran Atelier (création) — Client Component
```

- [ ] **Step 2: Mettre à jour le nom du composant client dans la structure**

Chercher (ligne 83) :
```
│       └── HandClient.tsx           # Grille Main avec state drawer (Client Component)
```
Remplacer par :
```
│       └── ExpositionClient.tsx     # Grille Exposition avec state drawer (Client Component)
```

- [ ] **Step 3: Mettre à jour le nom du fichier d'actions dans la structure**

Chercher (ligne 93) :
```
│   ├── hand-actions.ts         # Wrapper void Server Actions pour HandClient (voir piège ci-dessous)
```
Remplacer par :
```
│   ├── exposition-actions.ts   # Wrapper void Server Actions pour ExpositionClient (voir piège ci-dessous)
```

- [ ] **Step 4: Mettre à jour l'exemple du piège `'use server'` interdit dans `'use client'`**

Chercher :
```
**`'use server'` interdit dans un fichier `'use client'`** — Next.js rejette les fonctions avec directive `'use server'` définies à l'intérieur d'un fichier marqué `'use client'`. Solution : créer un fichier séparé avec `'use server'` au niveau du module (ex: `lib/hand-actions.ts`), exporter la fonction wrapper depuis là, puis l'importer dans le Client Component. Ne jamais tenter de co-localiser les deux directives dans un même fichier.
```
Remplacer par :
```
**`'use server'` interdit dans un fichier `'use client'`** — Next.js rejette les fonctions avec directive `'use server'` définies à l'intérieur d'un fichier marqué `'use client'`. Solution : créer un fichier séparé avec `'use server'` au niveau du module (ex: `lib/exposition-actions.ts`), exporter la fonction wrapper depuis là, puis l'importer dans le Client Component. Ne jamais tenter de co-localiser les deux directives dans un même fichier.
```

- [ ] **Step 5: Mettre à jour le résumé RG-01/02 en bas de fichier**

Chercher (ligne 231) :
```
- **RG-02** : Main pleine → obligation d'archiver, mettre en pause ou défausser avant d'en activer une nouvelle.
```
Remplacer par :
```
- **RG-02** : Exposition pleine → obligation d'archiver, remiser ou défausser avant d'en activer une nouvelle.
```

- [ ] **Step 6: Ajouter une entrée "piège" documentant le renommage**

Ajouter, juste après l'entrée sur le flip recto/verso (après la ligne commençant par `**Flip recto/verso de l'Inspector`), une nouvelle entrée :

```
**Vocabulaire produit (issue #34)** — Le vocabulaire "jeu de cartes" (Main/Deck/Laboratoire/Piocher/Mettre en pause) a été remplacé par un vocabulaire temple romain/musée : `Main` → **Exposition** (`/exposition`, `ExpositionClient.tsx`, `lib/exposition-actions.ts`), `Deck` → **Réserve** (`/reserve`), `Laboratoire` → **Atelier** (`/atelier`), "Piocher" → **"Exposer"**, "Mettre en pause" → **"Remiser"**. Restent inchangés : les statuts DB (`HAND`/`DECK`/`ARCHIVED`), les noms des Server Actions dans `lib/actions.ts` (`pickCard`/`pauseCard`/`deleteCard`), les clés du `RESPONSE_SCHEMA` Gemini, et les termes "Supprimer"/"Matériel"/"Quêtes"/"Base"/"Niveau 1"/"Niveau 2"/"Shiny". Ne jamais renommer `pickCard`/`pauseCard`/`deleteCard` pour suivre ce vocabulaire — ils sont documentés 1:1 avec RG-01/02/03/06/07.
```

- [ ] **Step 7: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: met à jour CLAUDE.md avec le vocabulaire Exposition/Réserve/Atelier (issue #34)"
```

---

### Task 7: Vérification finale

**Files:** aucun — audit et validation uniquement.

**Interfaces:** aucune.

- [ ] **Step 1: Grep d'audit — aucune référence orpheline aux anciennes routes**

Run: `grep -rnE "'/hand'|\"/hand\"|/hand[^-]|'/deck'|\"/deck\"|'/lab'|\"/lab\"" app components lib e2e --include="*.ts" --include="*.tsx"`
Expected: aucune sortie (ou uniquement des occurrences légitimes du statut DB `'HAND'`/`'DECK'` — vérifier manuellement chaque résultat s'il y en a).

- [ ] **Step 2: Grep d'audit — aucun "Main"/"Deck"/"Laboratoire"/"Piocher" résiduel dans l'UI**

Run: `grep -rn "Main\|Piocher\|Laboratoire" app components --include="*.tsx"`
Expected: aucune sortie pertinente (si des occurrences apparaissent dans des commentaires de code non liés au vocabulaire produit, les laisser).

- [ ] **Step 3: Suite Vitest complète**

Run: `npm run test:run`
Expected: PASS, toutes suites vertes.

- [ ] **Step 4: Lint**

Run: `npm run lint`
Expected: aucune erreur.

- [ ] **Step 5: Build**

Run: `npm run build`
Expected: build réussi, aucune route orpheline (`/hand`, `/deck`, `/lab` doivent avoir disparu de la sortie du build ; `/exposition`, `/reserve`, `/atelier` doivent apparaître).

- [ ] **Step 6: Commit final si des ajustements ont été nécessaires**

```bash
git add -A
git commit -m "fix: ajustements de vérification finale vocabulaire (issue #34)"
```

(Ne créer ce commit que si l'audit a révélé des oublis à corriger — sinon cette tâche ne produit aucun commit.)
