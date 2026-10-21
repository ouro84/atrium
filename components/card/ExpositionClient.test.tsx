// @vitest-environment jsdom
// components/card/ExpositionClient.test.tsx
// Grille Exposition : état empty, compteur N/5, ouverture/fermeture de l'inspecteur,
// bouton remiser présent par carte + toast de confirmation (issue #102).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within, act } from '@testing-library/react';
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
vi.mock('@/lib/actions', () => ({ toggleQuest: vi.fn(), toggleQuestStep: vi.fn(), pauseCard: vi.fn(), pickCard: vi.fn() }));
vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ready: true, card: null, skip: vi.fn() }),
}));

import { ExpositionClient } from './ExpositionClient';
import { toggleQuest, toggleQuestStep, pauseCard } from '@/lib/actions';
import { ToastProvider } from '@/components/ui/ToastProvider';
import type { Card, Quest, Material } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

function makeCard(id: string, name: string): CardFull {
  return {
    id,
    status: 'HAND',
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    image_prompt_base: 'a monster',
    name_base: name,
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    quests: [{ id: `${id}-q1`, card_id: id, title: 'Q', instruction_details: 'D', sequence_order: 1, is_completed: false }],
    materials: [],
  };
}

function renderWithToast(ui: React.ReactElement) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});
afterEach(() => cleanup());

describe('ExpositionClient', () => {
  it('C-30 : état empty → message + lien vers /reserve', () => {
    renderWithToast(<ExpositionClient initialCards={[]} />);
    expect(screen.getByText(/Ton exposition est vide/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Expose une carte/ })).toHaveAttribute('href', '/reserve');
  });

  it('C-31 : compteur N/5 cartes actives', () => {
    renderWithToast(<ExpositionClient initialCards={[makeCard('c1', 'Alpha'), makeCard('c2', 'Beta')]} />);
    expect(screen.getByText('2/5 cartes actives')).toBeInTheDocument();
  });

  it('C-33 : un bouton remiser par carte', () => {
    renderWithToast(<ExpositionClient initialCards={[makeCard('c1', 'Alpha')]} />);
    expect(screen.getByRole('button', { name: 'Remiser Alpha' })).toBeInTheDocument();
  });

  it('C-32 : sélection ouvre l’inspecteur, fermeture le retire', async () => {
    renderWithToast(<ExpositionClient initialCards={[makeCard('c1', 'Alpha')]} />);

    expect(screen.queryByRole('dialog', { name: /Inspecteur/ })).not.toBeInTheDocument();

    // La carte (role=button via onClick, aria-label « Alpha — Feu… ») ouvre l'inspecteur
    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    expect(screen.getByRole('dialog', { name: /Inspecteur/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: "Fermer l'inspecteur" }));
    expect(screen.queryByRole('dialog', { name: /Inspecteur/ })).not.toBeInTheDocument();
  });

  it('issue #98 : la carte sélectionnée reste affichée dans l’inspecteur même si initialCards ne la contient plus (post-archivage)', async () => {
    const card = makeCard('c1', 'Alpha');
    const { rerender } = renderWithToast(<ExpositionClient initialCards={[card]} />);

    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    expect(screen.getByRole('dialog', { name: /Inspecteur/ })).toBeInTheDocument();

    // Simule le revalidatePath('/exposition') qui suit l'archivage : le
    // Server Component refetch ne renvoie plus la carte (status devenu
    // 'ARCHIVED', donc exclue du filtre status='HAND').
    rerender(
      <ToastProvider>
        <ExpositionClient initialCards={[]} />
      </ToastProvider>
    );

    expect(screen.getByRole('dialog', { name: /Inspecteur/ })).toBeInTheDocument();
    expect(
      within(screen.getByRole('dialog', { name: /Inspecteur/ })).getByRole('heading', { name: 'Alpha' })
    ).toBeInTheDocument();
  });

  it('issue #102 : cliquer Remiser appelle pauseCard et affiche un toast de confirmation', async () => {
    (pauseCard as ReturnType<typeof vi.fn>).mockResolvedValue({});
    renderWithToast(<ExpositionClient initialCards={[makeCard('c1', 'Alpha')]} />);

    await userEvent.click(screen.getByRole('button', { name: 'Remiser Alpha' }));

    expect(pauseCard).toHaveBeenCalledWith('c1');
    expect(await screen.findByRole('status')).toHaveTextContent('Carte remisée en Réserve');
  });

  it('D2 (#156) : Remiser en échec → toast d’erreur, jamais le toast de succès', async () => {
    (pauseCard as ReturnType<typeof vi.fn>).mockResolvedValue({ error: 'Carte introuvable ou déjà remisée.' });
    renderWithToast(<ExpositionClient initialCards={[makeCard('c1', 'Alpha')]} />);

    await userEvent.click(screen.getByRole('button', { name: 'Remiser Alpha' }));

    const toast = await screen.findByRole('status');
    expect(toast).toHaveTextContent('Carte introuvable ou déjà remisée.');
    expect(toast).not.toHaveTextContent('Carte remisée en Réserve');
  });

  it('issue #110 : cocher une quête ne revient pas en arrière une fois la Server Action résolue', async () => {
    let resolveToggle: () => void;
    (toggleQuest as ReturnType<typeof vi.fn>).mockReturnValue(
      new Promise(resolve => {
        resolveToggle = () => resolve({});
      })
    );

    const card = makeCard('c1', 'Alpha');
    const { rerender } = renderWithToast(<ExpositionClient initialCards={[card]} />);

    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    const checkbox = screen.getByRole('checkbox', { name: 'Q' });

    await userEvent.click(checkbox);
    expect(checkbox).toBeChecked();

    // Simule la résolution de la Server Action + le revalidatePath('/exposition')
    // qui suit : le Server Component refetch renvoie la quête déjà cochée.
    const updatedCard = makeCard('c1', 'Alpha');
    updatedCard.quests[0].is_completed = true;
    resolveToggle!();
    rerender(
      <ToastProvider>
        <ExpositionClient initialCards={[updatedCard]} />
      </ToastProvider>
    );

    expect(await screen.findByRole('checkbox', { name: 'Q' })).toBeChecked();
  });
  it('dernière quête cochée → la carte archivée reste cochée dans l’inspecteur (plus de décoche après revalidation)', async () => {
    let resolveToggle: () => void;
    (toggleQuest as ReturnType<typeof vi.fn>).mockReturnValue(
      new Promise(resolve => {
        resolveToggle = () => resolve({});
      })
    );
    const card = makeCard('c1', 'Alpha');
    const { rerender } = renderWithToast(<ExpositionClient initialCards={[card]} />);

    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Q' }));

    // Server Action résolue, puis revalidatePath('/exposition') : la carte,
    // désormais ARCHIVED, n'est plus dans la liste.
    await act(async () => resolveToggle!());
    rerender(
      <ToastProvider>
        <ExpositionClient initialCards={[]} />
      </ToastProvider>
    );

    const checkbox = await screen.findByRole('checkbox', { name: 'Q' });
    expect(checkbox).toBeChecked();
    expect(checkbox).toBeDisabled();
    const inspector = screen.getByRole('dialog', { name: /Inspecteur/ });
    expect(inspector).toHaveTextContent('Projet terminé — la carte a rejoint le Panthéon.');
    expect(within(inspector).getByRole('link', { name: 'Voir au Panthéon' })).toHaveAttribute('href', '/pantheon');
  });

  it('dernière quête en échec serveur → pas d’annonce Panthéon', async () => {
    (toggleQuest as ReturnType<typeof vi.fn>).mockResolvedValue({ error: "Cette carte n'est plus dans l'Exposition." });
    renderWithToast(<ExpositionClient initialCards={[makeCard('c1', 'Alpha')]} />);

    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Q' }));

    expect(await screen.findByRole('alert')).toHaveTextContent("Cette carte n'est plus dans l'Exposition.");
    expect(screen.queryByText(/a rejoint le Panthéon/)).not.toBeInTheDocument();
  });
  it('dernière sous-étape cochée → même correctif : carte archivée affichée cochée, en lecture seule', async () => {
    let resolveToggle: () => void;
    (toggleQuestStep as ReturnType<typeof vi.fn>).mockReturnValue(
      new Promise(resolve => {
        resolveToggle = () => resolve({});
      })
    );
    const card = makeCard('c1', 'Alpha');
    card.quests[0].steps = [{ id: 's1', quest_id: 'c1-q1', sequence_order: 1, label: 'Étape', is_completed: false }];
    const { rerender } = renderWithToast(<ExpositionClient initialCards={[card]} />);

    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Étape' }));
    await act(async () => resolveToggle!());
    rerender(
      <ToastProvider>
        <ExpositionClient initialCards={[]} />
      </ToastProvider>
    );

    const step = await screen.findByRole('checkbox', { name: 'Étape' });
    expect(step).toBeChecked();
    expect(step).toBeDisabled();
    expect(screen.getByRole('dialog', { name: /Inspecteur/ })).toHaveTextContent('la carte a rejoint le Panthéon');
  });
});

