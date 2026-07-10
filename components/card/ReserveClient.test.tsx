// @vitest-environment jsdom
// components/card/ReserveClient.test.tsx
// Grille Réserve : état empty, bouton Exposer (désactivé si pleine) + toast,
// bouton Supprimer présent par carte (issue #102).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/reserve-actions', () => ({ exposeCardAction: vi.fn(), deleteCardAction: vi.fn() }));

import { ReserveClient } from './ReserveClient';
import { exposeCardAction } from '@/lib/reserve-actions';
import { ToastProvider } from '@/components/ui/ToastProvider';
import type { Card } from '@/types';

type CardWithProgress = Card & { questsTotal: number; questsCompleted: number };

function makeCard(id: string, name: string): CardWithProgress {
  return {
    id,
    status: 'DECK',
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    image_prompt_base: 'a monster',
    name_base: name,
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    questsTotal: 1,
    questsCompleted: 0,
  };
}

function renderWithToast(ui: React.ReactElement) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('ReserveClient', () => {
  it('état empty → message + lien vers /atelier', () => {
    renderWithToast(<ReserveClient initialCards={[]} expositionFull={false} />);
    expect(screen.getByText(/Ta réserve est vide/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Invoque une carte/ })).toHaveAttribute('href', '/atelier');
  });

  it('un bouton Exposer et un bouton Supprimer par carte', () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);
    expect(screen.getByRole('button', { name: 'Exposer Alpha' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Supprimer Alpha' })).toBeInTheDocument();
  });

  it('Exposition pleine → bouton Exposer désactivé, message affiché', () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={true} />);
    expect(screen.getByRole('button', { name: "Exposition pleine — impossible d'exposer" })).toBeDisabled();
    expect(screen.getByText(/Exposition pleine \(5\/5\)/)).toBeInTheDocument();
  });

  it('issue #102 : cliquer Exposer appelle exposeCardAction et affiche un toast', async () => {
    (exposeCardAction as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);

    await userEvent.click(screen.getByRole('button', { name: 'Exposer Alpha' }));

    expect(exposeCardAction).toHaveBeenCalledWith('c1');
    expect(await screen.findByRole('status')).toHaveTextContent('Carte exposée en Exposition');
  });
});
