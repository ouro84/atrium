// components/card/CardInspector.tsx
'use client';

import { useTransition } from 'react';
import { CardBase } from '@/components/card/CardBase';
import { getStage, getProgressPercent } from '@/lib/card-evolution';
import { toggleQuest } from '@/lib/actions';
import type { Card, Quest, Material } from '@/types';

interface CardInspectorProps {
  card: Card;
  quests: Quest[];
  materials: Material[];
  onClose: () => void;
}

export function CardInspector({ card, quests, materials, onClose }: CardInspectorProps) {
  const [isPending, startTransition] = useTransition();
  const questsCompleted = quests.filter(q => q.is_completed).length;
  const questsTotal = quests.length;
  const stage = getStage(questsCompleted, questsTotal);
  const progress = getProgressPercent(questsCompleted, questsTotal);

  function handleToggleQuest(questId: string, currentState: boolean) {
    startTransition(async () => {
      await toggleQuest(questId, card.id, !currentState);
    });
  }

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
          {/* Card preview */}
          <div className="mx-auto w-[200px]">
            <CardBase
              card={card}
              questsCompleted={questsCompleted}
              questsTotal={questsTotal}
              stage={stage}
            />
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
                .map(quest => (
                  <li key={quest.id}>
                    <label className="flex cursor-pointer items-start gap-3 rounded-md p-2 transition-colors hover:bg-surface">
                      <input
                        type="checkbox"
                        checked={quest.is_completed}
                        onChange={() => handleToggleQuest(quest.id, quest.is_completed)}
                        disabled={isPending}
                        className="mt-0.5 h-4 w-4 flex-shrink-0 rounded border-surface-raised accent-primary"
                        aria-label={quest.title}
                      />
                      <div className="min-w-0">
                        <p className={['text-sm leading-snug', quest.is_completed ? 'text-muted line-through' : 'text-ink'].join(' ')}>
                          {quest.title}
                        </p>
                        {!quest.is_completed && (
                          <p className="mt-0.5 text-xs text-muted">{quest.instruction_details}</p>
                        )}
                      </div>
                    </label>
                  </li>
                ))}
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
