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
