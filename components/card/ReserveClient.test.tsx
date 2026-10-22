// @vitest-environment jsdom
// components/card/ReserveClient.test.tsx
// Réserve en chemises (#191) : état empty, frise, regroupement par catégorie, tri, filtre (dont le filtre
// périmé), message unique d'Exposition pleine ; depuis #192 la grille n'a plus de boutons : « Consulter {nom} »
// (bouton étiré de la pochette) ouvre la fiche en lecture seule (CardInspector), où vivent « Exposer » et
// « Supprimer… ».

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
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

function rerenderWithToast(rerender: (ui: React.ReactElement) => void, ui: React.ReactElement) {
  rerender(<ToastProvider>{ui}</ToastProvider>);
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('ReserveClient', () => {
  it('signal e2e : le conteneur des chemises (et celui de l’état vide) pose data-hydrated après l’hydratation', () => {
    const { container, unmount } = renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={false} />);
    expect(container.querySelector('[data-reserve-body][data-hydrated="true"]')).not.toBeNull();
    unmount();
    const empty = renderWithToast(<ReserveClient initialCards={[]} expositionFull={false} />);
    expect(empty.container.querySelector('[data-reserve-body][data-hydrated="true"]')).not.toBeNull();
  });

  it('US-03 : Exposition pleine → message et lien vers /exposition, un seul message', () => {
    renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Alpha')]} expositionFull={true} />);
    expect(screen.getAllByText(/Exposition pleine — libère une place/)).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Voir l’Exposition' })).toHaveAttribute('href', '/exposition');
  });

  it('US-03 : un seul message d’Exposition pleine, même avec un filtre actif', async () => {
    renderWithToast(
      <ReserveClient
        initialCards={[makeCard('c1', 'Alpha', { category: 'Bricolage' }), makeCard('c2', 'Beta', { category: 'Jardinage' })]}
        expositionFull={true}
      />,
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Bricolage' }));
    expect(screen.getAllByText(/Exposition pleine — libère une place/)).toHaveLength(1);
  });

  it('état empty → message + lien vers /atelier', () => {
    renderWithToast(<ReserveClient initialCards={[]} expositionFull={false} />);
    expect(screen.getByText(/Ta réserve est vide/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Invoque une carte/ })).toHaveAttribute('href', '/atelier');
  });

  it('#186 : la frise annonce le nombre de cartes (pluriel), une seule fois', () => {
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

  it('regroupement : une chemise par catégorie, la plus garnie d’abord, « Sans catégorie » en dernier', () => {
    renderWithToast(
      <ReserveClient
        initialCards={[
          makeCard('c1', 'Alpha', { category: 'Bricolage' }),
          makeCard('c2', 'Beta', { category: 'Jardinage' }),
          makeCard('c3', 'Gamma', { category: 'Jardinage' }),
          makeCard('c4', 'Delta', { category: null }),
          makeCard('c5', 'Epsilon', { category: null }),
          makeCard('c6', 'Zeta', { category: null }),
        ]}
        expositionFull={false}
      />,
    );
    const sections = screen.getAllByRole('region');
    expect(sections.map(s => s.querySelector('h2')?.textContent)).toEqual(['Jardinage', 'Bricolage', 'Sans catégorie']);
    expect(sections.map(s => s.querySelectorAll('[role="list"] > li').length)).toEqual([2, 1, 3]);
  });

  it('plus de « Grouper par catégorie », ni de select, ni de boutons Exposer / Supprimer fiche fermée', () => {
    const { container } = renderWithToast(
      <ReserveClient initialCards={[makeCard('c1', 'Alpha', { category: 'Bricolage' })]} expositionFull={false} />,
    );
    expect(screen.queryByLabelText('Grouper par catégorie')).not.toBeInTheDocument();
    expect(container.querySelector('select')).toBeNull();
    expect(screen.queryByRole('button', { name: /^(Exposer|Supprimer) / })).not.toBeInTheDocument();
  });

  it('issue #105 : trie par rareté (SR < SSR < UR < LR) dans la chemise', async () => {
    renderWithToast(
      <ReserveClient
        initialCards={[
          makeCard('c1', 'Alpha', { rarity: 'LR' }),
          makeCard('c2', 'Beta', { rarity: 'SR' }),
          makeCard('c3', 'Gamma', { rarity: 'UR' }),
        ]}
        expositionFull={false}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /^Trier par : / }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: /^Rareté/ }));

    // Noms lus DANS les pochettes (main [role="list"] > li) : les chemises ont aussi leur propre h2.
    const names = Array.from(screen.getByRole('region').querySelectorAll('[role="list"] > li')).map(
      li => within(li as HTMLElement).getAllByRole('heading', { level: 2 })[0].textContent,
    );
    expect(names).toEqual(['Beta', 'Gamma', 'Alpha']);
  });

  it('issue #105 : filtre par catégorie (onglets) puis « Sans catégorie »', async () => {
    renderWithToast(
      <ReserveClient
        initialCards={[
          makeCard('c1', 'Alpha', { category: 'Bricolage' }),
          makeCard('c2', 'Beta', { category: 'Jardinage' }),
          makeCard('c3', 'Gamma', { category: null }),
        ]}
        expositionFull={false}
      />,
    );

    await userEvent.click(screen.getByRole('radio', { name: 'Bricolage' }));
    expect(screen.getByRole('heading', { name: 'Alpha' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Beta' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Jardinage' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Sans catégorie' }));
    expect(screen.getByRole('heading', { name: 'Gamma' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Alpha' })).not.toBeInTheDocument();
  });

  it('filtre périmé : la dernière carte de la catégorie filtrée sort → retour à « Toutes »', async () => {
    const cards = [
      makeCard('c1', 'Alpha', { category: 'Bricolage' }),
      makeCard('c2', 'Beta', { category: 'Jardinage' }),
      makeCard('c3', 'Gamma', { category: 'Maison' }),
    ];
    const { rerender } = renderWithToast(<ReserveClient initialCards={cards} expositionFull={false} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Jardinage' }));
    expect(screen.queryByRole('region', { name: 'Maison' })).not.toBeInTheDocument();

    rerenderWithToast(rerender, <ReserveClient initialCards={[cards[0], cards[2]]} expositionFull={false} />);

    expect(screen.getByRole('radio', { name: 'Toutes' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByRole('radio', { name: 'Jardinage' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Bricolage' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Maison' })).toBeInTheDocument();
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

  it('#191 : « main [role="list"] > li » ne compte que les pochettes (un seul role="list" par chemise)', () => {
    const { container } = renderWithToast(
      <ReserveClient
        initialCards={[makeCard('c1', 'Alpha', { category: 'A' }), makeCard('c2', 'Beta', { category: 'B' })]}
        expositionFull={false}
      />,
    );
    expect(container.querySelectorAll('[role="list"] > li')).toHaveLength(2);
    expect(container.querySelectorAll('[role="list"]')).toHaveLength(2);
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

  it('#191 : un rerender qui bascule expositionFull atteint la fiche ouverte', async () => {
    const cards = [makeCard('c1', 'Alpha')];
    const { rerender } = renderWithToast(<ReserveClient initialCards={cards} expositionFull={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Consulter Alpha' }));
    expect(screen.getByRole('button', { name: 'Exposer Alpha' })).toBeInTheDocument();

    rerenderWithToast(rerender, <ReserveClient initialCards={cards} expositionFull={true} />);
    expect(screen.getByRole('button', { name: 'Exposer Alpha · complet' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('RG-23 : la confirmation de suppression (menu de la fiche) annonce les photos du journal', async () => {
    renderWithToast(
      <ReserveClient initialCards={[makeCard('c1', 'Gelée')]} expositionFull={false} photoCountById={{ c1: 2 }} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Consulter Gelée' }));
    await userEvent.click(screen.getByRole('button', { name: 'Actions de la carte' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Supprimer…' }));

    expect(screen.getByRole('alertdialog')).toHaveTextContent('ses 2 photos du journal');
  });

  it('#192 : la carte quitte la liste fiche ouverte → la fiche se démonte (Review Focus 4)', async () => {
    const { rerender } = renderWithToast(
      <ReserveClient initialCards={[makeCard('c1', 'Gelée'), makeCard('c2', 'Autre')]} expositionFull={false} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Consulter Gelée' }));
    expect(screen.getByRole('dialog', { name: 'Inspecteur : Gelée' })).toBeInTheDocument();

    rerenderWithToast(rerender, <ReserveClient initialCards={[makeCard('c2', 'Autre')]} expositionFull={false} />);

    expect(screen.queryByRole('dialog', { name: /Inspecteur/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Gelée')).not.toBeInTheDocument();
  });

  it('#191 : la carte partie, le focus passe à la pochette qui prend sa place (jamais sur body)', async () => {
    const { rerender } = renderWithToast(
      <ReserveClient initialCards={[makeCard('c1', 'Gelée'), makeCard('c2', 'Autre')]} expositionFull={false} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Consulter Gelée' }));

    rerenderWithToast(rerender, <ReserveClient initialCards={[makeCard('c2', 'Autre')]} expositionFull={false} />);

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Consulter Autre' }));
  });

  it('#191 : la dernière carte partie, le focus passe au lien de l’état vide', async () => {
    const { rerender } = renderWithToast(<ReserveClient initialCards={[makeCard('c1', 'Gelée')]} expositionFull={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Consulter Gelée' }));

    rerenderWithToast(rerender, <ReserveClient initialCards={[]} expositionFull={false} />);

    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Invoque une carte' }));
  });
});
