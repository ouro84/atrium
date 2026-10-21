// @vitest-environment jsdom
// components/card/ExpositionClient.completed.test.tsx
// Archivage (RG-06, issue #158) : le reflet local de la carte archivée utilise
// les quêtes finales fournies par l'inspecteur, pas le snapshot (qui peut dater
// d'avant une suppression de quête ayant déclenché l'archivage).
// Inspecteur mocké : on pilote `onCompleted` à la main avec une liste de quêtes
// différente du snapshot, ce que l'inspecteur réel ne peut pas produire seul.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/actions', () => ({ pauseCard: vi.fn(), pickCard: vi.fn() }));
vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ready: true, card: null, skip: vi.fn() }),
}));
vi.mock('./CardInspector', () => ({
  CardInspector: ({
    card,
    quests,
    onCompleted,
  }: {
    card: Card;
    quests: Quest[];
    onCompleted?: (finalQuests: Quest[]) => void;
  }) => (
    <aside role="complementary" aria-label={`Inspecteur : ${card.name_base}`}>
      <p>{card.status}</p>
      <ul>
        {quests.map(q => (
          <li key={q.id}>
            <input type="checkbox" aria-label={q.title} checked={q.is_completed} readOnly />
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => onCompleted?.([{ ...quests[0], is_completed: false }])}
      >
        Terminer
      </button>
    </aside>
  ),
}));

import { ExpositionClient } from './ExpositionClient';
import { ToastProvider } from '@/components/ui/ToastProvider';
import type { Card, Quest, Material } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

function makeCard(): CardFull {
  return {
    id: 'c1',
    status: 'HAND',
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    image_prompt_base: 'a monster',
    name_base: 'Alpha',
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    quests: [
      { id: 'q1', card_id: 'c1', title: 'Quête finale', instruction_details: 'D', sequence_order: 1, is_completed: false },
      { id: 'q2', card_id: 'c1', title: 'Quête supprimée', instruction_details: 'D', sequence_order: 2, is_completed: false },
    ],
    materials: [],
  };
}

beforeEach(() => {
  window.localStorage.clear();
});
afterEach(() => cleanup());

describe('ExpositionClient — quêtes finales à l’archivage (#158)', () => {
  it('l’inspecteur affiche uniquement les quêtes passées à onCompleted, toutes cochées, une fois la carte retirée de la liste', async () => {
    const { rerender } = render(
      <ToastProvider>
        <ExpositionClient initialCards={[makeCard()]} />
      </ToastProvider>
    );

    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    const inspector = screen.getByRole('complementary');
    expect(within(inspector).getAllByRole('checkbox')).toHaveLength(2);

    // Le snapshot a 2 quêtes ; l'inspecteur n'en rapporte qu'une (l'autre a
    // été supprimée, ce qui a archivé la carte).
    await userEvent.click(within(inspector).getByRole('button', { name: 'Terminer' }));
    await act(async () => {
      rerender(
        <ToastProvider>
          <ExpositionClient initialCards={[]} />
        </ToastProvider>
      );
    });

    const after = screen.getByRole('complementary');
    expect(within(after).getByText('ARCHIVED')).toBeInTheDocument();
    const boxes = within(after).getAllByRole('checkbox');
    expect(boxes).toHaveLength(1);
    expect(boxes[0]).toBeChecked();
    expect(within(after).getByRole('checkbox', { name: 'Quête finale' })).toBeChecked();
    expect(within(after).queryByRole('checkbox', { name: 'Quête supprimée' })).not.toBeInTheDocument();
  });
});
