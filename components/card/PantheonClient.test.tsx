// @vitest-environment jsdom
// components/card/PantheonClient.test.tsx
// Grille Panthéon : compteur de cartes, ouverture/fermeture de l'inspecteur (issue #84), catalogue de
// planches (#193) : numéros de catalogue, ouverture par la plaque, filtre vide, carte supprimée.

import { describe, it, expect, vi, afterEach } from 'vitest';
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
  pickCard: vi.fn(),
  deleteCard: vi.fn(),
}));

import { PantheonClient, groupByRarity, RARITY_SECTION_ORDER } from './PantheonClient';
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

    expect(screen.queryByRole('dialog', { name: /Inspecteur/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    expect(screen.getByRole('dialog', { name: /Inspecteur/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: "Fermer l'inspecteur" }));
    expect(screen.queryByRole('dialog', { name: /Inspecteur/ })).not.toBeInTheDocument();
  });

  it('#177 : changer de carte sélectionnée ne garde pas le compte du journal de la précédente', async () => {
    renderWithToast(
      <PantheonClient
        initialCards={[makeCard('c1', 'Alpha'), makeCard('c2', 'Beta')]}
        stats={EMPTY_STATS}
        photoCountById={{ c1: 3 }}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    expect(screen.getByRole('tab', { name: 'Journal (3)' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Beta — Feu/ }));
    expect(screen.getByRole('tab', { name: 'Journal (0)' })).toBeInTheDocument();
  });

  it('issue #106 puis #113 : trie par rareté → sections groupées LR → UR → SR (prestige décroissant)', async () => {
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
    expect(names).toEqual(['Alpha', 'Gamma', 'Beta']);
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

describe('groupByRarity', () => {
  it('regroupe les cartes par rareté dans l\'ordre LR → UR → SSR → SR', () => {
    const cards = [
      makeCard('1', 'A', { rarity: 'SR' }),
      makeCard('2', 'B', { rarity: 'LR' }),
      makeCard('3', 'C', { rarity: 'UR' }),
    ];
    const groups = groupByRarity(cards);
    expect(groups.map(g => g.rarity)).toEqual(['LR', 'UR', 'SR']);
  });

  it('masque les raretés sans aucune carte', () => {
    const cards = [makeCard('1', 'A', { rarity: 'SR' })];
    const groups = groupByRarity(cards);
    expect(groups).toEqual([{ rarity: 'SR', cards: [cards[0]] }]);
  });

  it('retourne un tableau vide sur une collection vide', () => {
    expect(groupByRarity([])).toEqual([]);
  });

  it('RARITY_SECTION_ORDER est bien LR, UR, SSR, SR', () => {
    expect(RARITY_SECTION_ORDER).toEqual(['LR', 'UR', 'SSR', 'SR']);
  });
});

describe('PantheonClient — sections par rareté (issue #113)', () => {
  const CARDS = [
    makeCard('1', 'Carte SR', { rarity: 'SR', category: 'Jardinage' }),
    makeCard('2', 'Carte LR', { rarity: 'LR', category: 'Tech' }),
  ];

  it('grille plate par défaut (tri archived_desc), pas d\'en-tête de section', () => {
    renderWithToast(<PantheonClient initialCards={CARDS} stats={EMPTY_STATS} />);
    expect(screen.queryByText('Légendaires (LR)')).not.toBeInTheDocument();
  });

  it('tri "Rareté" affiche des sections avec en-têtes, dans l\'ordre LR puis SR', async () => {
    renderWithToast(<PantheonClient initialCards={CARDS} stats={EMPTY_STATS} />);
    await userEvent.selectOptions(screen.getByLabelText('Trier par'), 'rarity');

    // getAllByRole('heading') matcherait aussi le <h2> du nom de chaque carte
    // (CardBase.tsx) — même pattern que ReserveClient (groupes par catégorie),
    // on filtre donc par le texte propre aux en-têtes de section.
    const sectionHeaders = screen.getAllByText(/^(Légendaires|Ultra Rares|Super Rares)/);
    expect(sectionHeaders.map(h => h.textContent)).toEqual(['Légendaires (LR)', 'Super Rares (SR)']);
  });

  it('une rareté absente de la collection filtrée n\'affiche pas sa section', async () => {
    renderWithToast(<PantheonClient initialCards={CARDS} stats={EMPTY_STATS} />);
    await userEvent.selectOptions(screen.getByLabelText('Trier par'), 'rarity');

    expect(screen.queryByText('Ultra Rares (UR)')).not.toBeInTheDocument();
  });

  it('le filtre catégorie s\'applique avant le sectionnement', async () => {
    renderWithToast(<PantheonClient initialCards={CARDS} stats={EMPTY_STATS} />);
    await userEvent.selectOptions(screen.getByLabelText('Trier par'), 'rarity');
    await userEvent.selectOptions(screen.getByLabelText('Filtrer'), 'Tech');

    expect(screen.queryByText('Super Rares (SR)')).not.toBeInTheDocument();
    expect(screen.getByText('Légendaires (LR)')).toBeInTheDocument();
  });
});

describe('PantheonClient — catalogue de planches (#193)', () => {
  const DATED = [
    makeCard('c1', 'Alpha', { archived_at: '2026-09-01T00:00:00Z', created_at: '2026-08-01T00:00:00Z' }),
    makeCard('c2', 'Beta', { archived_at: '2026-07-01T00:00:00Z', created_at: '2026-06-01T00:00:00Z' }),
    makeCard('c3', 'Gamma', { archived_at: '2026-10-01T00:00:00Z', created_at: '2026-09-01T00:00:00Z' }),
  ];

  it('un seul h1 « Panthéon », aucune classe hero', () => {
    const { container } = renderWithToast(<PantheonClient initialCards={DATED} stats={EMPTY_STATS} />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Panthéon' })).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/hero/);
  });

  it('numéros de catalogue = rang d’archivage, indépendants du tri affiché', async () => {
    renderWithToast(<PantheonClient initialCards={DATED} stats={EMPTY_STATS} />);
    const noOf = (name: string) =>
      within(screen.getByRole('listitem', { name })).getByText(/^N° \d+ du catalogue/).textContent;

    // Beta (juillet) est la plus ancienne, Gamma (octobre) la plus récente.
    expect(noOf('Beta')).toMatch(/^N° 1 /);
    expect(noOf('Alpha')).toMatch(/^N° 2 /);
    expect(noOf('Gamma')).toMatch(/^N° 3 /);

    await userEvent.selectOptions(screen.getByLabelText('Trier par'), 'archived_asc');
    expect(noOf('Beta')).toMatch(/^N° 1 /);
    expect(noOf('Gamma')).toMatch(/^N° 3 /);

    await userEvent.selectOptions(screen.getByLabelText('Trier par'), 'rarity');
    expect(noOf('Beta')).toMatch(/^N° 1 /);
  });

  it('le filtre de catégorie ne change pas les numéros de catalogue', async () => {
    renderWithToast(
      <PantheonClient
        initialCards={[
          makeCard('c1', 'Alpha', { category: 'Tech', archived_at: '2026-09-01T00:00:00Z' }),
          makeCard('c2', 'Beta', { category: 'Jardinage', archived_at: '2026-07-01T00:00:00Z' }),
        ]}
        stats={EMPTY_STATS}
      />
    );
    await userEvent.selectOptions(screen.getByLabelText('Filtrer'), 'Tech');
    expect(within(screen.getByRole('listitem', { name: 'Alpha' })).getByText(/^N° 2 /)).toBeInTheDocument();
  });

  it('« Ouvrir la fiche » de la plaque ouvre l’inspecteur comme le clic sur la carte', async () => {
    renderWithToast(<PantheonClient initialCards={[makeCard('c1', 'Alpha')]} stats={EMPTY_STATS} />);
    const li = screen.getByRole('listitem', { name: 'Alpha' });
    await userEvent.click(within(li).getByRole('button', { name: 'Ouvrir la fiche' }));
    expect(screen.getByRole('dialog', { name: /Inspecteur/ })).toBeInTheDocument();
  });

  it('aucune planche ne porte de bouton Actions ni de « Supprimer » (la suppression est dans l’inspecteur)', () => {
    renderWithToast(<PantheonClient initialCards={DATED} stats={EMPTY_STATS} />);
    for (const li of screen.getAllByRole('listitem')) {
      expect(within(li).queryByRole('button', { name: /^Actions/ })).not.toBeInTheDocument();
      expect(li.textContent).not.toMatch(/Supprimer/);
    }
  });

  it('Review Focus 4 : filtre sans résultat = un message d’état et un bouton qui rétablit', async () => {
    renderWithToast(
      <PantheonClient
        initialCards={[
          makeCard('c1', 'Alpha', { category: 'Tech' }),
          makeCard('c2', 'Beta', { category: 'Jardinage' }),
        ]}
        stats={EMPTY_STATS}
      />
    );
    await userEvent.selectOptions(screen.getByLabelText('Filtrer'), '__none__');

    // La zone de toasts est aussi un `status` (« Notifications ») : cibler le message, pas le rôle seul.
    expect(screen.getByText('Aucune carte dans cette catégorie.').closest('[role="status"]')).not.toBeNull();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: /toutes les catégories/i }));
    expect(screen.getByLabelText('Filtrer')).toHaveValue('__all__');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByText('Aucune carte dans cette catégorie.')).not.toBeInTheDocument();
  });

  it('vide, aligné sur l’état vide serveur : ni puces de rareté ni intro, un seul h1, aucun sous-titre', () => {
    const { container } = renderWithToast(<PantheonClient initialCards={[]} stats={EMPTY_STATS} />);
    expect(screen.queryByText('SR')).not.toBeInTheDocument();
    expect(screen.queryByText(/Le catalogue des projets menés à leur terme/)).not.toBeInTheDocument();
    expect(container.querySelector('header [class*="aside"]')).toBeNull();
    expect(container.textContent).not.toMatch(/carte terminée/);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('avec des cartes : puces de rareté et intro présentes', () => {
    const stats: CardStats = { ...EMPTY_STATS, byRarity: { SR: 2, SSR: 0, UR: 0, LR: 0 } };
    renderWithToast(<PantheonClient initialCards={DATED} stats={stats} />);
    expect(screen.getByText('SR')).toBeInTheDocument();
    expect(screen.getByText(/Le catalogue des projets menés à leur terme/)).toBeInTheDocument();
  });

  it('en tri par rareté, seule la première section annule sa marge haute (first-of-type, pas first-child)', async () => {
    renderWithToast(
      <PantheonClient
        initialCards={[makeCard('c1', 'Alpha', { rarity: 'LR' }), makeCard('c2', 'Beta', { rarity: 'SR' })]}
        stats={EMPTY_STATS}
      />
    );
    await userEvent.selectOptions(screen.getByLabelText('Trier par'), 'rarity');
    const sections = document.querySelectorAll('main section, section');
    expect(sections).toHaveLength(2);
    for (const section of sections) {
      expect(section).toHaveClass('first-of-type:mt-0');
      expect(section).not.toHaveClass('first:mt-0');
    }
    // La section est bien la première de son type parmi ses frères (l'en-tête et les contrôles sont d'autres balises).
    expect(sections[0].parentElement?.querySelector(':scope > section')).toBe(sections[0]);
  });

  it('la grille pose data-hydrated une fois React monté (signal des e2e, comme l’Exposition)', () => {
    renderWithToast(<PantheonClient initialCards={DATED} stats={EMPTY_STATS} />);
    expect(document.querySelector('[role="list"]')).toHaveAttribute('data-hydrated', 'true');
  });

  it('Review Focus 4 : collection vide = l’état vide, pas le message de filtre', () => {
    renderWithToast(<PantheonClient initialCards={[]} stats={EMPTY_STATS} />);
    expect(screen.queryByText('Aucune carte dans cette catégorie.')).not.toBeInTheDocument();
    expect(screen.getByText('Aucune carte au Panthéon pour l’instant.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Filtrer')).not.toBeInTheDocument();
  });

  it('Review Focus 5 : carte supprimée depuis l’inspecteur = la planche part, l’inspecteur se démonte, les numéros sont recalculés', async () => {
    const cards = [
      makeCard('c1', 'Alpha', { archived_at: '2026-07-01T00:00:00Z' }),
      makeCard('c2', 'Beta', { archived_at: '2026-08-01T00:00:00Z' }),
      makeCard('c3', 'Gamma', { archived_at: '2026-09-01T00:00:00Z' }),
    ];
    const { rerender } = renderWithToast(<PantheonClient initialCards={cards} stats={EMPTY_STATS} />);

    await userEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    expect(screen.getByRole('dialog', { name: /Inspecteur/ })).toBeInTheDocument();

    // Revalidation après « Supprimer » (chemin de l'inspecteur, PR 0c) : Alpha n'est plus dans les props.
    rerender(
      <ToastProvider>
        <PantheonClient initialCards={cards.slice(1)} stats={EMPTY_STATS} />
      </ToastProvider>
    );
    expect(screen.queryByRole('dialog', { name: /Inspecteur/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('listitem', { name: 'Alpha' })).not.toBeInTheDocument();
    expect(within(screen.getByRole('listitem', { name: 'Beta' })).getByText(/^N° 1 /)).toBeInTheDocument();
    expect(within(screen.getByRole('listitem', { name: 'Gamma' })).getByText(/^N° 2 /)).toBeInTheDocument();
    // Le focus ne tombe pas sur <body> : premier « Ouvrir la fiche » restant.
    expect(document.activeElement).toBe(
      within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: 'Ouvrir la fiche' })
    );

    // Dernière suppression : état vide.
    rerender(
      <ToastProvider>
        <PantheonClient initialCards={[]} stats={EMPTY_STATS} />
      </ToastProvider>
    );
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    expect(screen.getByText('Aucune carte au Panthéon pour l’instant.')).toBeInTheDocument();
    // Plus de planche : le focus se replie sur le titre de la salle.
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Panthéon' }));
  });
});
