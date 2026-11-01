// @vitest-environment jsdom
// components/salle/reserve/Sleeve.test.tsx
// Pochette de la Réserve (#191) : bouton d'ouverture superposé et frère de la carte, carte non cliquable
// (E-08), projet entier dans le DOM, aucune division par zéro sans quête.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('@/components/card/useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ready: true, card: null, skip: vi.fn() }),
}));

import { Sleeve } from './Sleeve';
import { CARD_IMAGE_SIZES } from '@/lib/card-image-sizes';
import { imgSrc, optimizedSrc } from '@/components/card/test-utils/optimized-src';
import type { ReserveCard } from '@/types';

afterEach(cleanup);

function makeCard(overrides: Partial<ReserveCard> = {}): ReserveCard {
  return {
    id: 'c1',
    status: 'DECK',
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    image_prompt_base: 'a monster',
    image_url_base: 'https://example.test/art.png',
    name_base: 'Alpha',
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    origin_title: 'Paver l’allée du cabanon',
    quests: Array.from({ length: 12 }, (_, i) => ({
      id: `q${i}`,
      card_id: 'c1',
      title: `Quête ${i}`,
      instruction_details: '',
      sequence_order: i + 1,
      is_completed: i < 3,
    })),
    materials: [],
    ...overrides,
  };
}

function renderSleeve(card: ReserveCard, onOpen = vi.fn()) {
  const view = render(
    <ul>
      <Sleeve card={card} onOpen={onOpen} />
    </ul>,
  );
  return { onOpen, ...view };
}

describe('Sleeve', () => {
  it('le bouton se nomme « Consulter Alpha » et appelle onOpen avec l’id', () => {
    const { onOpen } = renderSleeve(makeCard());
    fireEvent.click(screen.getByRole('button', { name: 'Consulter Alpha' }));
    expect(onOpen).toHaveBeenCalledWith('c1');
  });

  it('la carte DECK n’est pas un bouton (E-08), le bouton est vide et frère de la pochette', () => {
    const { container } = renderSleeve(makeCard());
    expect(screen.queryByRole('button', { name: /^Alpha — / })).toBeNull();
    const open = screen.getByRole('button', { name: 'Consulter Alpha' });
    const card = screen.getByRole('article', { name: /^Alpha — / });
    expect(open).toBeEmptyDOMElement();
    expect(open.contains(card)).toBe(false);
    expect(open.parentElement).toBe(container.querySelector('li'));
    expect(open).toHaveClass('absolute', 'inset-0');
  });

  it('la description du bouton contient le projet et l’avancement', () => {
    renderSleeve(makeCard());
    const open = screen.getByRole('button', { name: 'Consulter Alpha' });
    expect(open).toHaveAccessibleDescription(expect.stringContaining('Paver l’allée du cabanon'));
    expect(open).toHaveAccessibleDescription(expect.stringContaining('3 quêtes sur 12'));
  });

  it('un projet de 200 caractères est entier dans le DOM', () => {
    const long = 'x'.repeat(200);
    renderSleeve(makeCard({ origin_title: long }));
    // Deux occurrences : le sous-titre du recto (CardBase) et le projet de la pochette, entier (le clamp est du CSS).
    expect(screen.getAllByText(long)).toHaveLength(2);
  });

  it('un projet égal au nom de la carte n’est pas répété', () => {
    const { container } = renderSleeve(makeCard({ origin_title: 'Alpha' }));
    expect(container.querySelector('[class*="project"]')).toBeNull();
  });

  it('une carte sans quête affiche « Aucune quête » et une barre à 0 %', () => {
    const { container } = renderSleeve(makeCard({ quests: [] }));
    expect(screen.getByText('Aucune quête')).toBeInTheDocument();
    expect(container.querySelector<HTMLElement>('[data-bar-fill]')?.style.width).toBe('0%');
  });

  it('la barre suit l’avancement', () => {
    const { container } = renderSleeve(makeCard());
    expect(container.querySelector<HTMLElement>('[data-bar-fill]')?.style.width).toBe('25%');
  });

  it('hors la bande de stades, aucun élément role="list" dans la pochette', () => {
    const { container } = renderSleeve(makeCard());
    expect(container.querySelector('[role="list"]')).toBeNull();
    expect(screen.getByLabelText('Stades')).toBeInTheDocument();
  });
});

describe('Sleeve — image de la carte (issue #154, PR 2)', () => {
  it('l’illustration porte le preset reserve et reste lazy', () => {
    const { container } = renderSleeve(makeCard());
    const art = container.querySelectorAll('article img[sizes]');
    expect(art).toHaveLength(1);
    expect(art[0].getAttribute('sizes')).toBe(CARD_IMAGE_SIZES.reserve);
    expect(imgSrc(art[0])).toBe(optimizedSrc('https://example.test/art.png', CARD_IMAGE_SIZES.reserve));
    for (const img of container.querySelectorAll('article img')) expect(img.getAttribute('loading')).toBe('lazy');
  });
});
