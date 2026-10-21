// @vitest-environment jsdom
// components/card/ExpositionClient.dormant.test.tsx
// RG-22 (issue #160) : badge « Assoupie · N j » et désaturation sur la grille et
// dans Prochaines quêtes. Le calcul est fait côté serveur (dormantDaysById).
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
  screen.getAllByRole('listitem').find(li => within(li).queryByRole('button', { name: `Remiser ${name}` }))!;

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ExpositionClient — cartes assoupies (RG-22)', () => {
  it('badge et désaturation sur la carte assoupie seulement', () => {
    renderExpo([makeCard('a', 'Alpha'), makeCard('b', 'Beta')], { a: 21 });

    const alpha = gridItem('Alpha');
    expect(within(alpha).getByText('Assoupie · 21 j')).toBeInTheDocument();
    expect(alpha.querySelector('[data-dormant="true"]')).not.toBeNull();

    const beta = gridItem('Beta');
    expect(within(beta).queryByText(/Assoupie/)).not.toBeInTheDocument();
    expect(beta.querySelector('[data-dormant="true"]')).toBeNull();
  });

  // migré en T8
  it.skip('badge « dormant » dans la ligne Prochaines quêtes', () => {
    renderExpo([makeCard('a', 'Alpha'), makeCard('b', 'Beta')], { a: 21 });
    const panel = screen.getByRole('region', { name: 'Prochaines quêtes' });
    expect(within(panel).getAllByText('Assoupie · 21 j')).toHaveLength(1);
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
