// @vitest-environment jsdom
// components/card/ReserveClient.test.tsx
// Grille Réserve : état empty, frise, tri, filtre, groupement ; depuis #192 la
// grille n'a plus de boutons : « Consulter {nom} » ouvre la fiche en lecture
// seule (CardInspector), où vivent « Exposer » et « Supprimer… ».

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/journal-actions', () => ({
  listCardPhotos: vi.fn(async () => ({ photos: [] })),
  preparePhotoUpload: vi.fn(),
  addPhoto: vi.fn(),
  updatePhotoCaption: vi.fn(),
  deletePhoto: vi.fn(),
}));
vi.mock('@/lib/photo-compress', () => ({ compressPhoto: vi.fn() }));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/actions', () => ({
  toggleQuest: vi.fn(),
  toggleQuestStep: vi.fn(),
  regenerateCardImage: vi.fn(),
  regenerateCard: vi.fn(),
  deleteCard: vi.fn(),
  pickCard: vi.fn(),
}));
vi.mock('@/lib/dodojo-send-actions', () => ({ sendToDodojo: vi.fn() }));
vi.mock('@/lib/quest-edit-actions', () => ({
  addQuest: vi.fn(),
  updateQuest: vi.fn(),
  deleteQuest: vi.fn(),
  addQuestStep: vi.fn(),
  updateQuestStep: vi.fn(),
  deleteQuestStep: vi.fn(),
  generateMissingStage: vi.fn(),
  splitQuest: vi.fn(),
}));
vi.mock('@/lib/quest-split-client', () => ({ requestQuestSplit: vi.fn() }));
vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ready: true, card: null, skip: vi.fn() }),
}));

import { ReserveClient } from './ReserveClient';
import { ToastProvider } from '@/components/ui/ToastProvider';
import type { ReserveCard } from '@/types';

function makeCard(id: string, name: string, overrides: Partial<ReserveCard> = {}): ReserveCard {
  return {
    id,
    status: 'DECK',
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    image_prompt_base: 'a monster',
    image_url_base: 'https://example.test/art.png',
    name_base: name,
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    name_nv1: 'N1',
    name_nv2: 'N2',
    quests: [
      { id: `${id}-q1`, card_id: id, title: 'Quête unique', instruction_details: '', sequence_order: 1, is_completed: false },
    ],
    materials: [],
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

  it('#192 : aucun bouton Exposer ni Supprimer dans la grille', () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Gelée')]} expositionFull={false} />);
    expect(screen.queryByRole('button', { name: /^Exposer/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Supprimer/ })).not.toBeInTheDocument();
  });

  it('#192 : « Consulter Gelée » ouvre la fiche, la carte DECK n’est pas un bouton (E-08)', () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Gelée')]} expositionFull={false} />);
    expect(screen.getByRole('button', { name: 'Consulter Gelée' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Gelée — / })).not.toBeInTheDocument();
  });

  it('#192 : « Consulter » est un bouton superposé, frère de la carte (jamais un enveloppant)', () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Gelée')]} expositionFull={false} />);
    const open = screen.getByRole('button', { name: 'Consulter Gelée' });
    const card = screen.getByRole('article', { name: /^Gelée — / });
    expect(open).toBeEmptyDOMElement();
    expect(open.contains(card)).toBe(false);
    expect(open.parentElement).toBe(card.closest('li'));
    expect(open.parentElement).toHaveClass('relative');
    expect(open).toHaveClass('absolute', 'inset-0');
  });

  it('#192 : ouvrir puis fermer la fiche', async () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Gelée')]} expositionFull={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Consulter Gelée' }));
    expect(screen.getByRole('dialog', { name: 'Inspecteur : Gelée' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: "Fermer l'inspecteur" }));
    expect(screen.queryByRole('dialog', { name: 'Inspecteur : Gelée' })).not.toBeInTheDocument();
  });

  it('#192 : Exposition pleine + fiche ouverte → « Exposer Gelée · complet », un seul bandeau de grille', async () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Gelée')]} expositionFull={true} />);
    await userEvent.click(screen.getByRole('button', { name: 'Consulter Gelée' }));

    expect(screen.getByRole('button', { name: 'Exposer Gelée · complet' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getAllByText('Exposition pleine — libère une place.', { exact: false })).toHaveLength(1);
  });

  it('RG-23 : la confirmation de suppression (menu de la fiche) annonce les photos du journal', async () => {
    renderWithToast(
      <ReserveClient initialCards={[makeCard('c1', 'Gelée')]} expositionFull={false} photoCountById={{ c1: 2 }} />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Consulter Gelée' }));
    await userEvent.click(screen.getByRole('button', { name: 'Actions de la carte' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Supprimer…' }));

    expect(screen.getByRole('alertdialog')).toHaveTextContent('ses 2 photos du journal');
  });

  it('#192 : la carte quitte la liste fiche ouverte → la fiche se démonte (Review Focus 4)', async () => {
    const { rerender } = renderWithToast(
      <ReserveClient initialCards={[makeCard('c1', 'Gelée'), makeCard('c2', 'Autre')]} expositionFull={false} />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Consulter Gelée' }));
    expect(screen.getByRole('dialog', { name: 'Inspecteur : Gelée' })).toBeInTheDocument();

    rerender(
      <ToastProvider>
        <ReserveClient initialCards={[makeCard('c2', 'Autre')]} expositionFull={false} />
      </ToastProvider>
    );

    expect(screen.queryByRole('dialog', { name: /Inspecteur/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Gelée')).not.toBeInTheDocument();
  });
});
