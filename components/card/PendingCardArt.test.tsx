// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { Card } from '@/types';

const pollState: { ready: boolean; card: Card | null; skip: ReturnType<typeof vi.fn> } = {
  ready: false,
  card: null,
  skip: vi.fn(),
};

vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ...pollState }),
}));

import { PendingCardArt } from './PendingCardArt';

function makeCard(overrides: Partial<Card> = {}): Card {
  return {
    id: 'c1',
    status: 'HAND',
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    image_prompt_base: 'a monster',
    name_base: 'Alpha',
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    ...overrides,
  };
}

afterEach(() => cleanup());

describe('PendingCardArt', () => {
  it('image déjà présente → rend CardBase directement (pas de skeleton)', () => {
    const { container } = render(
      <PendingCardArt
        card={makeCard({ image_url_base: 'https://cdn.test/base.png' })}
        questsCompleted={0}
        questsTotal={3}
        stage="base"
      />
    );
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/base.png');
    expect(screen.queryByLabelText('Chargement de la carte…')).not.toBeInTheDocument();
  });

  it('pas d’image et poll pas prêt → skeleton', () => {
    pollState.ready = false;
    pollState.card = null;
    render(<PendingCardArt card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(screen.getByLabelText('Chargement de la carte…')).toBeInTheDocument();
  });

  it('poll résout avec image → bascule sur CardBase avec les données fraîches du poll', () => {
    pollState.ready = true;
    pollState.card = makeCard({ image_url_base: 'https://cdn.test/fresh.png' });
    const { container } = render(
      <PendingCardArt card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" />
    );
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/fresh.png');
  });

  it('poll ready au timeout sans image → retombe sur CardBase sans image (pas de skeleton bloqué)', () => {
    pollState.ready = true;
    pollState.card = makeCard(); // toujours sans image_url_base
    const { container } = render(
      <PendingCardArt card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" />
    );
    expect(screen.queryByLabelText('Chargement de la carte…')).not.toBeInTheDocument();
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });
});
