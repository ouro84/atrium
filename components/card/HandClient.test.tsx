// @vitest-environment jsdom
// components/card/HandClient.test.tsx
// Grille Main : état empty, compteur N/5, ouverture/fermeture de l'inspecteur,
// bouton pause présent par carte.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/hand-actions', () => ({ pauseCardAction: vi.fn() }));
vi.mock('@/lib/actions', () => ({ toggleQuest: vi.fn() }));

import { HandClient } from './HandClient';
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

describe('HandClient', () => {
  it('C-30 : état empty → message + lien vers /deck', () => {
    render(<HandClient initialCards={[]} />);
    expect(screen.getByText(/Ta main est vide/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Pioche une carte/ })).toHaveAttribute('href', '/deck');
  });

  it('C-31 : compteur N/5 cartes actives', () => {
    render(<HandClient initialCards={[makeCard('c1', 'Alpha'), makeCard('c2', 'Beta')]} />);
    expect(screen.getByText('2/5 cartes actives')).toBeInTheDocument();
  });

  it('C-33 : un bouton pause par carte', () => {
    render(<HandClient initialCards={[makeCard('c1', 'Alpha')]} />);
    expect(screen.getByRole('button', { name: 'Mettre Alpha en pause' })).toBeInTheDocument();
  });

  it('C-32 : sélection ouvre l’inspecteur, fermeture le retire', async () => {
    render(<HandClient initialCards={[makeCard('c1', 'Alpha')]} />);

    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();

    // La carte (role=button via onClick, aria-label « Alpha — Feu… ») ouvre l'inspecteur
    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    expect(screen.getByRole('complementary')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: "Fermer l'inspecteur" }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });
});
