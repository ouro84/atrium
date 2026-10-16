// @vitest-environment jsdom
// components/card/ReserveClient.test.tsx
// Grille Réserve : état empty, bouton Exposer (désactivé si pleine) + toast,
// bouton Supprimer présent par carte (issue #102).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/actions', () => ({ pickCard: vi.fn(), deleteCard: vi.fn() }));
vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ready: true, card: null, skip: vi.fn() }),
}));

import { ReserveClient } from './ReserveClient';
import { pickCard, deleteCard } from '@/lib/actions';
import { ToastProvider } from '@/components/ui/ToastProvider';
import type { Card } from '@/types';

type CardWithProgress = Card & { questsTotal: number; questsCompleted: number };

function makeCard(id: string, name: string, overrides: Partial<CardWithProgress> = {}): CardWithProgress {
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
    ...overrides,
  };
}

function renderWithToast(ui: React.ReactElement) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('ReserveClient', () => {
  it('US-03 : Exposition pleine → message et lien vers /exposition', () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={true} />);
    expect(screen.getByText(/Exposition pleine — libère une place/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir l’Exposition' })).toHaveAttribute('href', '/exposition');
  });

  it('état empty → message + lien vers /atelier', () => {
    renderWithToast(<ReserveClient initialCards={[]} expositionFull={false} />);
    expect(screen.getByText(/Ta réserve est vide/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Invoque une carte/ })).toHaveAttribute('href', '/atelier');
  });

  it('#186 : la frise annonce le nombre de cartes (pluriel)', () => {
    renderWithToast(
      <ReserveClient
        initialCards={[makeCard('c1', 'Alpha'), makeCard('c2', 'Beta'), makeCard('c3', 'Gamma')]}
        expositionFull={false}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Réserve' })).toBeInTheDocument();
    expect(screen.getByText('3 cartes')).toBeInTheDocument();
  });

  it('#186 : la frise annonce « 1 carte » au singulier', () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);
    expect(screen.getByText('1 carte')).toBeInTheDocument();
  });

  it('un bouton Exposer et un bouton Supprimer par carte', () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);
    expect(screen.getByRole('button', { name: 'Exposer Alpha' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Supprimer Alpha' })).toBeInTheDocument();
  });

  it('Exposition pleine → bouton Exposer désactivé, message affiché', () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={true} />);
    expect(screen.getByRole('button', { name: "Exposition pleine — impossible d'exposer" })).toBeDisabled();
    expect(screen.getByText(/Exposition pleine — libère une place/)).toBeInTheDocument();
  });

  it('issue #102 : cliquer Exposer appelle pickCard et affiche un toast', async () => {
    (pickCard as ReturnType<typeof vi.fn>).mockResolvedValue({});
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);

    await userEvent.click(screen.getByRole('button', { name: 'Exposer Alpha' }));

    expect(pickCard).toHaveBeenCalledWith('c1');
    expect(await screen.findByRole('status')).toHaveTextContent('Carte exposée en Exposition');
  });

  it('D2 (#156) : Exposer en échec → toast d’erreur, jamais le toast de succès', async () => {
    (pickCard as ReturnType<typeof vi.fn>).mockResolvedValue({
      error: "Exposition pleine — libère un emplacement avant d'exposer.",
    });
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);

    await userEvent.click(screen.getByRole('button', { name: 'Exposer Alpha' }));

    const toast = await screen.findByRole('status');
    expect(toast).toHaveTextContent("Exposition pleine — libère un emplacement avant d'exposer.");
    expect(toast).not.toHaveTextContent('Carte exposée en Exposition');
  });

  it('issue #105 : trie par rareté (SR < SSR < UR < LR)', async () => {
    renderWithToast(
      <ReserveClient
        initialCards={[
          makeCard('c1', 'Alpha', { rarity: 'LR' }),
          makeCard('c2', 'Beta', { rarity: 'SR' }),
          makeCard('c3', 'Gamma', { rarity: 'UR' }),
        ]}
        expositionFull={false}
      />
    );

    await userEvent.selectOptions(screen.getByLabelText('Trier par'), 'rarity');

    const names = screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent);
    expect(names).toEqual(['Beta', 'Gamma', 'Alpha']);
  });

  it('issue #105 : filtre par catégorie + option "Sans catégorie"', async () => {
    renderWithToast(
      <ReserveClient
        initialCards={[
          makeCard('c1', 'Alpha', { category: 'Bricolage' }),
          makeCard('c2', 'Beta', { category: 'Jardinage' }),
          makeCard('c3', 'Gamma', { category: null }),
        ]}
        expositionFull={false}
      />
    );

    await userEvent.selectOptions(screen.getByLabelText('Filtrer'), 'Bricolage');
    expect(screen.getByRole('heading', { name: 'Alpha' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Beta' })).not.toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Filtrer'), '__none__');
    expect(screen.getByRole('heading', { name: 'Gamma' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Alpha' })).not.toBeInTheDocument();
  });

  it('issue #105 : grouper par catégorie affiche un header par groupe', async () => {
    renderWithToast(
      <ReserveClient
        initialCards={[
          makeCard('c1', 'Alpha', { category: 'Bricolage' }),
          makeCard('c2', 'Beta', { category: 'Jardinage' }),
        ]}
        expositionFull={false}
      />
    );

    await userEvent.click(screen.getByLabelText('Grouper par catégorie'));

    expect(screen.getByRole('heading', { name: 'Bricolage' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Jardinage' })).toBeInTheDocument();
  });

  it('RG-23 : la confirmation de suppression annonce les photos du journal', () => {
    renderWithToast(
      <ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} photoCountById={{ c1: 3 }} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer Alpha' }));

    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'La carte et sa progression seront perdues, ainsi que ses 3 photos du journal.'
    );
  });

  it('RG-23 : carte sans photo → texte d’origine', () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer Alpha' }));

    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'Cette action est définitive. La carte et sa progression seront perdues.'
    );
  });

  it('clic sur Supprimer ouvre une confirmation, n\'appelle pas deleteCard avant confirmation', async () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Alpha' }));

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(deleteCard).not.toHaveBeenCalled();
  });

  it('confirmer la suppression appelle deleteCard', async () => {
    (deleteCard as ReturnType<typeof vi.fn>).mockResolvedValue({});
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Alpha' }));
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));

    expect(deleteCard).toHaveBeenCalledWith('c1');
  });

  it('annuler la confirmation ne supprime rien', async () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Alpha' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(deleteCard).not.toHaveBeenCalled();
  });

  it('échec de suppression → toast d\'erreur affiché', async () => {
    (deleteCard as ReturnType<typeof vi.fn>).mockResolvedValue({ error: 'Erreur base de données' });
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Alpha' }));
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Erreur base de données');
  });
});
