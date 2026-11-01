// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { Card } from '@/types';
import { CARD_IMAGE_SIZES } from '@/lib/card-image-sizes';
import { imgSrc, optimizedSrc } from './test-utils/optimized-src';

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
    expect(imgSrc(container.querySelector('img'))).toBe(optimizedSrc('https://cdn.test/base.png', CARD_IMAGE_SIZES.default));
    expect(screen.queryByLabelText('Chargement de la carte…')).not.toBeInTheDocument();
  });

  it('pas d’image et poll pas prêt → carte complète et cliquable, seule la zone d’art est en attente', () => {
    pollState.ready = false;
    pollState.card = null;
    const onClick = vi.fn();
    render(
      <PendingCardArt card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" onClick={onClick} />
    );
    // Régression prod : le skeleton plein masquait nom/détails et n'était pas
    // cliquable pendant 25s à chaque visite pour une carte dont l'image a échoué.
    expect(screen.queryByLabelText('Chargement de la carte…')).not.toBeInTheDocument();
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Illustration en cours…' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Alpha/ }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('poll résout avec image → bascule sur CardBase avec les données fraîches du poll', () => {
    pollState.ready = true;
    pollState.card = makeCard({ image_url_base: 'https://cdn.test/fresh.png' });
    const { container } = render(
      <PendingCardArt card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" />
    );
    expect(imgSrc(container.querySelector('img'))).toBe(optimizedSrc('https://cdn.test/fresh.png', CARD_IMAGE_SIZES.default));
  });

  it('poll ready au timeout sans image → retombe sur CardBase sans image (pas de skeleton bloqué)', () => {
    pollState.ready = true;
    pollState.card = makeCard(); // toujours sans image_url_base
    const { container } = render(
      <PendingCardArt card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" />
    );
    expect(screen.queryByRole('status', { name: 'Illustration en cours…' })).not.toBeInTheDocument();
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });
});
