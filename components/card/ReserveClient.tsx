// components/card/ReserveClient.tsx
'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { CardBase } from '@/components/card/CardBase';
import { getStage } from '@/lib/card-evolution';
import { exposeCardAction, deleteCardAction } from '@/lib/reserve-actions';
import { useToast } from '@/components/ui/ToastProvider';
import type { Card } from '@/types';

type CardWithProgress = Card & { questsTotal: number; questsCompleted: number };

export function ReserveClient({
  initialCards,
  expositionFull,
}: {
  initialCards: CardWithProgress[];
  expositionFull: boolean;
}) {
  const [, startTransition] = useTransition();
  const { showToast } = useToast();

  function handleExpose(cardId: string) {
    startTransition(async () => {
      await exposeCardAction(cardId);
      showToast('Carte exposée en Exposition');
    });
  }

  function handleDelete(cardId: string) {
    startTransition(async () => {
      await deleteCardAction(cardId);
    });
  }

  if (initialCards.length === 0) {
    return (
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Réserve</h1>
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted">Ta réserve est vide.</p>
          <Link
            href="/atelier"
            className="flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            Invoque une carte
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div className="mb-8 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <h1 className="font-display text-xl font-semibold text-ink">Réserve</h1>
        {expositionFull && (
          <p role="status" className="rounded-md bg-surface px-3 py-1.5 text-xs text-muted">
            Exposition pleine (5/5) — libère un emplacement pour exposer
          </p>
        )}
      </div>

      <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" role="list">
        {initialCards.map(card => (
          <li key={card.id} className="flex flex-col gap-3">
            <CardBase
              card={card}
              questsCompleted={card.questsCompleted}
              questsTotal={card.questsTotal}
              stage={getStage(card.questsCompleted, card.questsTotal)}
            />
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleExpose(card.id)}
                disabled={expositionFull}
                aria-label={expositionFull ? "Exposition pleine — impossible d'exposer" : `Exposer ${card.name_base}`}
                className={
                  expositionFull
                    ? 'flex min-h-11 w-full cursor-not-allowed items-center justify-center rounded-md border border-surface-raised bg-surface-raised px-3 text-xs font-semibold text-muted'
                    : 'flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90'
                }
              >
                {expositionFull ? 'Exposition pleine' : 'Exposer'}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(card.id)}
                aria-label={`Supprimer ${card.name_base}`}
                className="flex min-h-11 w-full items-center justify-center rounded-md border border-surface-raised px-3 text-xs text-muted transition-colors hover:border-danger-dim hover:text-danger"
              >
                Supprimer
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
