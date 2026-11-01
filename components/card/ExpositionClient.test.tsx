// @vitest-environment jsdom
// components/card/ExpositionClient.test.tsx
// Salle Exposition : état vide (lien Réserve ou Atelier), compteur N/5, ouverture/fermeture de
// l'inspecteur, « Remiser » dans le menu ⋯ du cartel + toast de confirmation (issue #102, #190).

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
import { MAX_HAND } from '@/lib/hand';
import { CARD_IMAGE_SIZES } from '@/lib/card-image-sizes';
import { imgSrc, optimizedSrc } from './test-utils/optimized-src';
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

// « Remiser » vit dans le menu ⋯ du cartel (#190) : on l'ouvre, puis on cible le menuitem.
async function openRemiser(name: string) {
  await userEvent.click(screen.getByRole('button', { name: `Actions : ${name}` }));
  return screen.getByRole('menuitem', { name: `Remiser ${name}` });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});
afterEach(() => cleanup());

describe('ExpositionClient', () => {
  it('C-30 : état vide → paragraphe + lien vers /reserve, cinq emplacements libres, un seul titre', () => {
    renderWithToast(<ExpositionClient initialCards={[]} />);
    const message = screen.getByText('Ton exposition est vide.');
    expect(message.tagName).toBe('P');
    expect(screen.getByRole('link', { name: 'Expose une carte depuis ta Réserve' })).toHaveAttribute('href', '/reserve');
    expect(within(screen.getByRole('group', { name: 'Cinq emplacements libres' })).getAllByText('Emplacement libre')).toHaveLength(5);
    // Recherche par sous-chaîne (e2e/isolation.spec.ts) : le h1 doit être le seul titre « exposition ».
    expect(screen.getAllByRole('heading', { name: /exposition/i })).toHaveLength(1);
  });

  it('C-30 : Réserve non vide (reserveCount=3) → lien vers /reserve', () => {
    renderWithToast(<ExpositionClient initialCards={[]} reserveCount={3} />);
    expect(screen.getByRole('link', { name: 'Expose une carte depuis ta Réserve' })).toHaveAttribute('href', '/reserve');
    expect(screen.queryByText(/La Réserve est vide elle aussi/)).not.toBeInTheDocument();
  });

  it('C-30 : Réserve vide aussi (reserveCount=0) → lien vers l’Atelier, plus de lien vers la Réserve', () => {
    renderWithToast(<ExpositionClient initialCards={[]} reserveCount={0} />);
    expect(screen.getByText(/La Réserve est vide elle aussi/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ouvrir l’Atelier' })).toHaveAttribute('href', '/atelier');
    expect(screen.queryByRole('link', { name: /Expose une carte/ })).not.toBeInTheDocument();
  });

  it('C-30 : Réserve illisible (reserveCount absent) → jamais l’Atelier par défaut', () => {
    renderWithToast(<ExpositionClient initialCards={[]} />);
    expect(screen.queryByRole('link', { name: 'Ouvrir l’Atelier' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Expose une carte/ })).toHaveAttribute('href', '/reserve');
  });

  it('C-31 : compteur N/5 cartes actives', () => {
    renderWithToast(<ExpositionClient initialCards={[makeCard('c1', 'Alpha'), makeCard('c2', 'Beta')]} />);
    expect(screen.getByText('2/5 cartes actives')).toBeInTheDocument();
  });

  it('C-33 : un menu ⋯ par carte, Remiser est un menuitem (RG-06 : jamais Supprimer)', async () => {
    renderWithToast(<ExpositionClient initialCards={[makeCard('c1', 'Alpha'), makeCard('c2', 'Beta')]} />);
    expect(screen.getAllByRole('button', { name: /^Actions : / })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Remiser Alpha' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Actions : Alpha' }));
    expect(screen.getByRole('menuitem', { name: 'Remiser Alpha' })).toHaveTextContent('Remiser');
    expect(screen.queryByRole('menuitem', { name: /Supprimer/ })).not.toBeInTheDocument();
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
      within(screen.getByRole('dialog', { name: /Inspecteur/ })).getByRole('heading', { level: 2, name: 'Alpha' })
    ).toBeInTheDocument();
  });

  it('issue #102 : cliquer Remiser appelle pauseCard et affiche un toast de confirmation', async () => {
    (pauseCard as ReturnType<typeof vi.fn>).mockResolvedValue({});
    renderWithToast(<ExpositionClient initialCards={[makeCard('c1', 'Alpha')]} />);

    await userEvent.click(await openRemiser('Alpha'));

    expect(pauseCard).toHaveBeenCalledWith('c1');
    expect(await screen.findByRole('status')).toHaveTextContent('Carte remisée en Réserve');
  });

  it('D2 (#156) : Remiser en échec → toast d’erreur, jamais le toast de succès', async () => {
    (pauseCard as ReturnType<typeof vi.fn>).mockResolvedValue({ error: 'Carte introuvable ou déjà remisée.' });
    renderWithToast(<ExpositionClient initialCards={[makeCard('c1', 'Alpha')]} />);

    await userEvent.click(await openRemiser('Alpha'));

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


describe('ExpositionClient — structure de la salle (#190)', () => {
  const five = () => ['a', 'b', 'c'].map((id, i) => makeCard(id, ['Alpha', 'Beta', 'Gamma'][i]));

  it('un ul[role="list"] dont les li directs sont les cartes puis les emplacements libres (aria-hidden)', () => {
    const { container } = renderWithToast(<ExpositionClient initialCards={five()} />);
    const list = container.querySelector('[role="list"]') as HTMLElement;
    const items = [...list.children];
    expect(items).toHaveLength(MAX_HAND);
    expect(items.slice(0, 3).every(li => li.getAttribute('aria-hidden') === null)).toBe(true);
    expect(items.slice(3).every(li => li.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(list).toHaveAttribute('data-hydrated', 'true');
  });

  it('la carte est dans le biseau d’un montage, et aucun ancêtre article ne contient une lampe', () => {
    const { container } = renderWithToast(<ExpositionClient initialCards={five()} />);
    const card = container.querySelector('article') as HTMLElement;
    expect(card.closest('[class*="_bevel_"]')).not.toBeNull();
    for (const article of container.querySelectorAll('article')) {
      expect(article.querySelector('[data-lamp]')).toBeNull();
    }
    expect(container.querySelectorAll('[data-lamp]').length).toBeGreaterThanOrEqual(3);
  });

  it('les attributs réservés à CardBase ne sont posés que sur les articles', () => {
    const { container } = renderWithToast(<ExpositionClient initialCards={five()} />);
    for (const el of container.querySelectorAll('[data-rarity], [data-stage], [data-shine], [data-status]')) {
      expect(el.tagName).toBe('ARTICLE');
    }
  });

  it('l’air : premier enfant du conteneur de la salle, chaque zone retirée dès 768 px (desktop: null)', () => {
    const { container } = renderWithToast(<ExpositionClient initialCards={five()} />);
    const shell = container.querySelector('[data-salle="exposition"]') as HTMLElement;
    expect(shell.firstElementChild).toBe(screen.getByTestId('salle-air'));
    const zones = shell.querySelectorAll('[data-testid="salle-air"] > span[data-air]');
    expect(zones.length).toBe(3);
    for (const zone of zones) expect(zone).toHaveAttribute('data-desktop', 'off');
  });

  it('le titre du projet n’est écrit que si origin_title existe (aucun texte dupliqué)', () => {
    const withTitle = { ...makeCard('a', 'Alpha'), origin_title: 'Refaire le garage' };
    renderWithToast(<ExpositionClient initialCards={[withTitle, makeCard('b', 'Beta')]} />);
    expect(screen.getAllByText('Refaire le garage').length).toBeGreaterThanOrEqual(1);
    // « Beta » n'a pas d'origin_title : seul le h2 de la carte écrit son nom.
    expect(screen.getAllByText('Beta')).toHaveLength(1);
  });
});

describe('ExpositionClient — images des cartes (issue #154, PR 2)', () => {
  const art = (id: string) => `https://cdn.test/${id}.webp?v=1`;
  const withArt = (id: string, name: string): CardFull => ({ ...makeCard(id, name), image_url_base: art(id) });

  it('chaque illustration porte le preset exposition', () => {
    const { container } = renderWithToast(
      <ExpositionClient initialCards={[withArt('a', 'Alpha'), withArt('b', 'Beta')]} />,
    );
    const arts = container.querySelectorAll('article img[sizes]');
    expect(arts).toHaveLength(2);
    expect([...arts].map(img => imgSrc(img))).toEqual([
      optimizedSrc(art('a'), CARD_IMAGE_SIZES.exposition),
      optimizedSrc(art('b'), CARD_IMAGE_SIZES.exposition),
    ]);
    for (const img of arts) expect(img.getAttribute('sizes')).toBe(CARD_IMAGE_SIZES.exposition);
  });

  it('seules les deux premières cartes sont en priorité, la troisième et la suite restent lazy', () => {
    const cards = [withArt('a', 'Alpha'), withArt('b', 'Beta'), withArt('c', 'Gamma'), withArt('d', 'Delta')];
    const { container } = renderWithToast(<ExpositionClient initialCards={cards} />);
    const articles = [...container.querySelectorAll('article')];
    expect(articles).toHaveLength(4);
    for (const [index, article] of articles.entries()) {
      const imgs = [...article.querySelectorAll('img')];
      expect(imgs.length).toBeGreaterThan(0);
      for (const img of imgs) {
        if (index < 2) {
          // Illustration optimisée et décor brut reçoivent tous deux eager + fetchpriority high.
          expect(img.getAttribute('loading')).toBe('eager');
          expect(img.getAttribute('fetchpriority')).toBe('high');
        } else {
          expect(img.getAttribute('loading')).toBe('lazy');
          expect(img.hasAttribute('fetchpriority')).toBe(false);
        }
      }
    }
  });
});
