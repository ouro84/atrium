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
import type { CardStats } from '@/lib/stats';
import type { Card, Quest, Material } from '@/types';

function renderWithToast(ui: React.ReactElement) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

const EMPTY_STATS: CardStats = {
  totalCreated: 0,
  totalArchived: 0,
  byRarity: { SR: 0, SSR: 0, UR: 0, LR: 0 },
  byCategory: [],
  totalHours: 0,
};

type CardFull = Card & { quests: Quest[]; materials: Material[] };

function makeCard(id: string, name: string, overrides: Partial<CardFull> = {}): CardFull {
  const questsTotal = overrides.quests?.length ?? 2;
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
    ...overrides,
  };
}

afterEach(() => cleanup());

describe('PantheonClient', () => {
  it('compteur de cartes terminées (pluriel)', () => {
    renderWithToast(<PantheonClient initialCards={[makeCard('c1', 'Alpha'), makeCard('c2', 'Beta')]} stats={EMPTY_STATS} />);
    expect(screen.getByText('2 cartes terminées')).toBeInTheDocument();
  });

  it('clic sur une carte ouvre l’inspecteur, fermeture le retire', async () => {
    renderWithToast(<PantheonClient initialCards={[makeCard('c1', 'Alpha')]} stats={EMPTY_STATS} />);

    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    expect(screen.getByRole('complementary')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: "Fermer l'inspecteur" }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('issue #106 : trie par rareté (SR < SSR < UR < LR)', async () => {
    renderWithToast(
      <PantheonClient
        initialCards={[
          makeCard('c1', 'Alpha', { rarity: 'LR' }),
          makeCard('c2', 'Beta', { rarity: 'SR' }),
          makeCard('c3', 'Gamma', { rarity: 'UR' }),
        ]}
        stats={EMPTY_STATS}
      />
    );

    await userEvent.selectOptions(screen.getByLabelText('Trier par'), 'rarity');

    const names = screen.getAllByRole('listitem').map(li => li.getAttribute('aria-label'));
    expect(names).toEqual(['Beta', 'Gamma', 'Alpha']);
  });

  it('issue #106 : filtre par catégorie + option "Sans catégorie"', async () => {
    renderWithToast(
      <PantheonClient
        initialCards={[
          makeCard('c1', 'Alpha', { category: 'Bricolage' }),
          makeCard('c2', 'Beta', { category: 'Jardinage' }),
          makeCard('c3', 'Gamma', { category: null }),
        ]}
        stats={EMPTY_STATS}
      />
    );

    await userEvent.selectOptions(screen.getByLabelText('Filtrer'), 'Bricolage');
    expect(screen.getByRole('listitem', { name: 'Alpha' })).toBeInTheDocument();
    expect(screen.queryByRole('listitem', { name: 'Beta' })).not.toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Filtrer'), '__none__');
    expect(screen.getByRole('listitem', { name: 'Gamma' })).toBeInTheDocument();
  });

  it('issue #106 : trie par date d\'archivage, repli sur created_at si archived_at absent', async () => {
    renderWithToast(
      <PantheonClient
        initialCards={[
          makeCard('c1', 'Alpha', { archived_at: '2026-01-01T00:00:00Z' }),
          makeCard('c2', 'Beta', { archived_at: null, created_at: '2026-06-01T00:00:00Z' }),
        ]}
        stats={EMPTY_STATS}
      />
    );

    await userEvent.selectOptions(screen.getByLabelText('Trier par'), 'archived_desc');

    const names = screen.getAllByRole('listitem').map(li => li.getAttribute('aria-label'));
    expect(names).toEqual(['Beta', 'Alpha']);
  });
});

describe('PantheonClient — bandeau stats (issue #112)', () => {
  it('affiche le total de cartes et la répartition par rareté', () => {
    const stats: CardStats = {
      totalCreated: 5,
      totalArchived: 5,
      byRarity: { SR: 3, SSR: 1, UR: 1, LR: 0 },
      byCategory: [],
      totalHours: 12,
    };
    renderWithToast(<PantheonClient initialCards={[]} stats={stats} />);
    expect(screen.getByText('SR')).toBeInTheDocument();
    expect(screen.getByText('LR')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });
});
