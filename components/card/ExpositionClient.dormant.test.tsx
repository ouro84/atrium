// @vitest-environment jsdom
// components/card/ExpositionClient.dormant.test.tsx
// RG-22 (issues #160, #190) : fiche « Assoupie · N j » (une seule fois dans la grille, jamais de
// désaturation) et badge dans le tiroir Prochaines quêtes. Le calcul est fait côté serveur (dormantDaysById).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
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
import { ToastProvider } from '@/components/ui/ToastProvider';
import { pauseCard } from '@/lib/actions';
import type { Card, Quest, Material } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

function makeCard(id: string, name: string): CardFull {
  return {
    id, status: 'HAND', type: 'FIRE', rarity: 'SSR', hp: 40,
    image_prompt_base: 'a monster', image_url_base: 'https://example.test/a.png',
    name_base: name, lore_base: 'Lore', attack_1_name: 'Frappe', attack_1_dmg: 20,
    origin_title: name,
    quests: [{ id: `${id}-q1`, card_id: id, title: 'Étape 1', instruction_details: 'D', sequence_order: 1, is_completed: false, steps: [] }],
    materials: [],
  };
}

function renderExpo(cards: CardFull[], dormantDaysById?: Record<string, number>) {
  return render(<ToastProvider><ExpositionClient initialCards={cards} dormantDaysById={dormantDaysById} /></ToastProvider>);
}

const gridItem = (name: string) =>
  screen.getAllByRole('listitem').find(li => within(li).queryByRole('button', { name: `Actions : ${name}` }))!;

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ExpositionClient — cartes assoupies (RG-22)', () => {
  it('fiche une seule fois dans la grille, sur la carte assoupie seulement', () => {
    const { container } = renderExpo([makeCard('a', 'Alpha'), makeCard('b', 'Beta')], { a: 21 });

    const alpha = gridItem('Alpha');
    expect(within(alpha).getByText('Assoupie · 21 j')).toBeInTheDocument();
    expect(alpha.querySelector('[data-dormant="true"]')).not.toBeNull();
    expect(screen.getAllByText('Assoupie · 21 j')).toHaveLength(1);
    // Le cartel ne répète pas le mot : il dit que la lampe est éteinte.
    expect(within(alpha).getByText('Lampe éteinte · une quête la rallume')).toBeInTheDocument();

    const beta = gridItem('Beta');
    expect(within(beta).queryByText(/Assoupie/)).not.toBeInTheDocument();
    expect(beta.querySelector('[data-dormant="true"]')).toBeNull();
    expect(container.querySelectorAll('[data-dormant="true"]')).toHaveLength(1);
  });

  it('jamais de désaturation : ni classe saturate, ni data-dormant sur un wrapper de filtre', () => {
    const { container } = renderExpo([makeCard('a', 'Alpha'), makeCard('b', 'Beta')], { a: 21 });
    expect(container.innerHTML).not.toMatch(/saturate/);
    for (const el of container.querySelectorAll('[data-dormant="true"]')) {
      expect(el.getAttribute('class') ?? '').not.toMatch(/saturate|filter/);
      // Le montage porte l'attribut, jamais le wrapper qui contient la carte.
      expect(el.querySelector(':scope > [class*="_mat_"]')).not.toBeNull();
    }
  });

  it('une carte assoupie n’a plus de lampe, les autres si', () => {
    const { container } = renderExpo([makeCard('a', 'Alpha'), makeCard('b', 'Beta')], { a: 21 });
    expect(within(gridItem('Alpha')).queryByText('Assoupie · 21 j')).toBeInTheDocument();
    expect(gridItem('Alpha').querySelector('[data-lamp]')).toBeNull();
    expect(gridItem('Beta').querySelector('[data-lamp]')).not.toBeNull();
    expect(container.querySelectorAll('[data-crown]').length).toBeGreaterThan(0);
  });

  it('badge « dormant » dans le tiroir Prochaines quêtes (une fois)', () => {
    renderExpo([makeCard('a', 'Alpha'), makeCard('b', 'Beta')], { a: 21 });
    fireEvent.click(screen.getByRole('button', { name: 'Prochaines quêtes' }));
    const dialog = screen.getByRole('dialog', { name: 'Prochaines quêtes' });
    expect(within(dialog).getAllByText('Assoupie · 21 j')).toHaveLength(1);
  });

  it('cinq cartes toutes assoupies : aucune fiche dupliquée, aucune couronne animée', () => {
    const cards = ['a', 'b', 'c', 'd', 'e'].map((id, i) => makeCard(id, `Carte ${i}`));
    const days = Object.fromEntries(cards.map((c, i) => [c.id, 15 + i]));
    const { container } = renderExpo(cards, days);
    expect(container.querySelectorAll('[data-dormant="true"]')).toHaveLength(5);
    for (const d of Object.values(days)) expect(screen.getAllByText(`Assoupie · ${d} j`)).toHaveLength(1);
    expect(container.querySelector('[data-crown]')).toBeNull();
    expect(container.querySelector('[data-lamp]')).toBeNull();
  });

  it('« Remiser la carte » de l’inspecteur remise la carte et ferme l’inspecteur', async () => {
    (pauseCard as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({});
    renderExpo([makeCard('a', 'Alpha')], { a: 21 });

    fireEvent.click(screen.getByRole('button', { name: /^Alpha — Feu/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remiser la carte' }));

    expect(pauseCard).toHaveBeenCalledWith('a');
    expect(screen.queryByRole('button', { name: "Fermer l'inspecteur" })).not.toBeInTheDocument();
  });

  it('sans map (défaut) → aucune carte assoupie', () => {
    renderExpo([makeCard('a', 'Alpha')]);
    expect(screen.queryByText(/Assoupie/)).not.toBeInTheDocument();
  });
});
