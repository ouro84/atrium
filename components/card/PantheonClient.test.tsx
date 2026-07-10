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
  regenerateCard: vi.fn(),
}));

import { PantheonClient } from './PantheonClient';
import { ToastProvider } from '@/components/ui/ToastProvider';
import type { Card, Quest, Material } from '@/types';

function renderWithToast(ui: React.ReactElement) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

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
    renderWithToast(<PantheonClient initialCards={[makeCard('c1', 'Alpha'), makeCard('c2', 'Beta')]} />);
    expect(screen.getByText('2 cartes terminées')).toBeInTheDocument();
  });

  it('clic sur une carte ouvre l’inspecteur, fermeture le retire', async () => {
    renderWithToast(<PantheonClient initialCards={[makeCard('c1', 'Alpha')]} />);

    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    expect(screen.getByRole('complementary')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: "Fermer l'inspecteur" }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });
});
