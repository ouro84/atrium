'use client';

// components/dev/CardLabClient.tsx
// Grille statique (aucun Supabase, aucun LLM) : 6 cartes fixtures Lorem ipsum,
// une par type, les 4 raretés (SR/SSR/UR/LR) représentées, stades variés —
// pour itérer sur la palette type / l'habillage rareté sans dépendre de
// données réelles. Pas de CardInspector ici : les cartes ont des id fictifs,
// une Server Action (toggleQuest, regenerateCardImage…) échouerait dessus.
import { useState } from 'react';
import { CardBase } from '@/components/card/CardBase';
import { getStage } from '@/lib/card-evolution';
import type { Card, CardStatus } from '@/types';

type Fixture = { card: Card; questsCompleted: number; questsTotal: number };

const LORE_A =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore.';
const LORE_B =
  'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo.';
const LORE_C =
  'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.';

function makeCard(overrides: Partial<Card> & Pick<Card, 'id' | 'type' | 'rarity'>): Card {
  return {
    status: 'HAND',
    hp: 40,
    image_prompt_base: 'lorem ipsum creature',
    name_base: 'Lorem Ipsum',
    lore_base: LORE_A,
    attack_1_name: 'Ictus Loremus',
    attack_1_dmg: 20,
    attack_2_name: null,
    attack_2_dmg: null,
    ...overrides,
  };
}

const FIXTURES: Fixture[] = [
  {
    card: makeCard({
      id: 'lab-metal',
      type: 'METAL',
      rarity: 'SR',
      name_base: 'Metallum Lorem',
      origin_title: 'Réviser la vidange de la voiture',
    }),
    questsCompleted: 2,
    questsTotal: 6,
  },
  {
    card: makeCard({
      id: 'lab-earth',
      type: 'EARTH',
      rarity: 'SSR',
      name_base: 'Terra Ipsum',
      name_nv1: 'Terra Ipsum Nv1',
      lore_nv1: LORE_B,
      origin_title: 'Monter une bibliothèque IKEA Billy dans le salon',
    }),
    questsCompleted: 5,
    questsTotal: 9,
  },
  {
    card: makeCard({
      id: 'lab-plant',
      type: 'PLANT',
      rarity: 'UR',
      name_base: 'Herba Lorem',
      name_nv1: 'Herba Lorem Nv1',
      lore_nv1: LORE_B,
      // Pas de origin_title : simule une carte créée avant la migration.
    }),
    questsCompleted: 6,
    questsTotal: 10,
  },
  {
    card: makeCard({
      id: 'lab-fire',
      type: 'FIRE',
      rarity: 'LR',
      name_base: 'Ignis Dolor',
      name_nv1: 'Ignis Dolor Nv1',
      lore_nv1: LORE_B,
      name_nv2: 'Ignis Dolor Nv2',
      lore_nv2: LORE_C,
      origin_title: 'Refaire le potager du fond de jardin',
    }),
    questsCompleted: 10,
    questsTotal: 12,
  },
  {
    card: makeCard({
      id: 'lab-water',
      type: 'WATER',
      rarity: 'SR',
      name_base: 'Aqua Sit',
      name_nv1: 'Aqua Sit Nv1',
      lore_nv1: LORE_B,
      origin_title: 'Nettoyer le filtre de la piscine',
    }),
    questsCompleted: 4,
    questsTotal: 8,
  },
  {
    card: makeCard({
      id: 'lab-lightning',
      type: 'LIGHTNING',
      rarity: 'SSR',
      name_base: 'Fulgur Amet',
      name_nv1: 'Fulgur Amet Nv1',
      lore_nv1: LORE_B,
      name_nv2: 'Fulgur Amet Nv2',
      lore_nv2: LORE_C,
      origin_title: 'Refaire toute l\'installation électrique du garage',
    }),
    questsCompleted: 12,
    questsTotal: 12,
  },
];

const STATUS_OPTIONS: { value: CardStatus; label: string }[] = [
  { value: 'HAND', label: 'Exposition (HAND)' },
  { value: 'DECK', label: 'Réserve (DECK)' },
  { value: 'ARCHIVED', label: 'Panthéon (ARCHIVED)' },
];

export function CardLabClient() {
  const [status, setStatus] = useState<CardStatus>('HAND');
  const [richEffects, setRichEffects] = useState(false);

  return (
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-semibold text-ink">Card Lab</h1>
          <p className="mt-1 text-sm text-muted">
            6 cartes fixtures (Lorem ipsum) — un type chacune, les 4 raretés représentées. Page de dev, absente en prod.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-muted">
            Statut
            <select
              value={status}
              onChange={e => setStatus(e.target.value as CardStatus)}
              className="rounded-md border border-surface-raised bg-surface px-2 py-1.5 text-sm text-ink"
            >
              {STATUS_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-muted">
            <input
              type="checkbox"
              checked={richEffects}
              onChange={e => setRichEffects(e.target.checked)}
              className="h-4 w-4 rounded border-surface-raised accent-primary"
            />
            Rendu enrichi (CardInspector)
          </label>
        </div>
      </div>

      <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" role="list">
        {FIXTURES.map(({ card, questsCompleted, questsTotal }) => (
          <li key={card.id} className="flex flex-col gap-1.5 rounded-lg bg-surface p-2">
            <CardBase
              card={{ ...card, status }}
              questsCompleted={questsCompleted}
              questsTotal={questsTotal}
              stage={getStage(questsCompleted, questsTotal)}
              richEffects={richEffects}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
