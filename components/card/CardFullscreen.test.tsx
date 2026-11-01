// @vitest-environment jsdom
// components/card/CardFullscreen.test.tsx
// Plein écran (tilt réel) — même piège que CardInspector (issue #89) : le
// lore verso doit masquer un stade mécaniquement inatteignable, pas juste
// afficher "Verrouillé" comme si c'était une question de temps.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { readFileSync } from 'node:fs';
import { CardFullscreen } from './CardFullscreen';
import { VALID_RARITIES } from '@/lib/rarity';
import { CARD_IMAGE_SIZES } from '@/lib/card-image-sizes';
import { imgSrc, optimizedSrc } from './test-utils/optimized-src';
import type { Card } from '@/types';

afterEach(() => cleanup());

const CARD: Card = {
  id: 'card-1',
  status: 'HAND',
  type: 'FIRE',
  rarity: 'SR', // pas de reflet coloré : garde ces tests centrés sur le verso et le dialogue
  hp: 40,
  image_prompt_base: 'a base monster',
  name_base: 'Base',
  lore_base: 'Lore',
  attack_1_name: 'Frappe',
  attack_1_dmg: 20,
};

describe('CardFullscreen — lore du verso verrouillé sur la vraie progression (issue #89)', () => {
  it('projet de 6 quêtes au total (nv2 mécaniquement inatteignable) → pas de paragraphe nv2 au verso', async () => {
    render(
      <CardFullscreen
        card={{ ...CARD, lore_nv2: 'Lore Nv2 déjà écrit' }}
        questsCompleted={0}
        questsTotal={6}
        stage="base"
        onClose={() => {}}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));

    expect(screen.getByText('Verrouillé — atteins le niveau 1.')).toBeInTheDocument();
    expect(screen.queryByText('Verrouillé — atteins le niveau 2.')).not.toBeInTheDocument();
    expect(screen.queryByText('Lore Nv2 déjà écrit')).not.toBeInTheDocument();
  });

  it('projet de 3 quêtes au total (nv1 et nv2 inatteignables) → seul le lore de base au verso', async () => {
    render(
      <CardFullscreen card={CARD} questsCompleted={0} questsTotal={3} stage="base" onClose={() => {}} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));

    expect(screen.queryByText('Verrouillé — atteins le niveau 1.')).not.toBeInTheDocument();
    expect(screen.queryByText('Verrouillé — atteins le niveau 2.')).not.toBeInTheDocument();
  });

  it('4 quêtes complétées (Nv.1 débloqué, atteignable) → le vrai lore_nv1 s\'affiche au verso', async () => {
    render(
      <CardFullscreen
        card={{ ...CARD, lore_nv1: 'Lore Nv1 déjà écrit' }}
        questsCompleted={4}
        questsTotal={9}
        stage="nv1"
        onClose={() => {}}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));

    expect(screen.getAllByText('Lore Nv1 déjà écrit').length).toBeGreaterThan(0);
    expect(screen.queryByText('Verrouillé — atteins le niveau 1.')).not.toBeInTheDocument();
  });
});

describe('CardFullscreen — holo interactif (#153, PR b)', () => {
  it.each(VALID_RARITIES)('rareté %s : la carte est en holo interactif (ressort maison)', rarity => {
    render(<CardFullscreen card={{ ...CARD, rarity }} questsCompleted={0} questsTotal={3} stage="base" onClose={() => {}} />);
    const article = within(screen.getByRole('dialog', { name: /^Vue plein écran/ })).getByRole('article', { hidden: true });
    expect(article.className).toMatch(/holoInteractive/);
    expect(article.className).toMatch(/holoLive/);
  });

  it('le flip au bouton reste possible : la carte est suspendue au verso, reprise au recto', async () => {
    render(<CardFullscreen card={{ ...CARD, rarity: 'UR' }} questsCompleted={0} questsTotal={3} stage="base" onClose={() => {}} />);
    const dialog = screen.getByRole('dialog', { name: /^Vue plein écran/ });
    const article = within(dialog).getByRole('article', { hidden: true });
    expect(article).not.toHaveAttribute('data-holo-paused');

    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));
    expect(screen.getByRole('button', { name: 'Retourner la carte' })).toHaveAttribute('aria-pressed', 'true');
    expect(article).toHaveAttribute('data-holo-paused', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));
    expect(article).not.toHaveAttribute('data-holo-paused');
  });
});

describe('CardFullscreen — dialogue modal accessible (#187)', () => {
  it('à l’ouverture, le focus est dans le dialogue « Vue plein écran » (bouton « Retour »)', () => {
    render(<CardFullscreen card={CARD} questsCompleted={0} questsTotal={3} stage="base" onClose={() => {}} />);
    const dialog = screen.getByRole('dialog', { name: 'Vue plein écran : Base' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('button', { name: 'Fermer la vue plein écran' })).toHaveFocus();
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it('Échap appelle onClose sans que le focus ait été placé à la main', () => {
    const onClose = vi.fn();
    render(<CardFullscreen card={CARD} questsCompleted={0} questsTotal={3} stage="base" onClose={onClose} />);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('CardFullscreen — plein écran de nuit à hauteur d’écran (#195)', () => {
  it('voile opaque sans flou, commandes hors de la scène de la carte', () => {
    render(<CardFullscreen card={CARD} questsCompleted={0} questsTotal={3} stage="base" onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: /Vue plein écran/ });
    const scene = dialog.querySelector('[class*="_flipScene_"]')!;
    expect(scene).not.toContainElement(screen.getByRole('button', { name: 'Fermer la vue plein écran' }));
    expect(scene).not.toContainElement(screen.getByRole('button', { name: 'Retourner la carte' }));
    expect(within(dialog).getAllByRole('article', { hidden: true })[0].className).toMatch(/max-w-none!/);
  });

  it('barre haute : nom de la carte et « Retour » ; clic dans le vide de la scène ferme, clic sur la carte non', () => {
    const onClose = vi.fn();
    render(<CardFullscreen card={CARD} questsCompleted={0} questsTotal={3} stage="base" onClose={onClose} />);
    const dialog = screen.getByRole('dialog', { name: /Vue plein écran/ });
    expect(screen.getByRole('button', { name: 'Fermer la vue plein écran' })).toHaveTextContent('Retour');
    fireEvent.click(within(dialog).getAllByRole('article', { hidden: true })[0]);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(dialog.querySelector('[class*="_stage_"]')!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('CSS : scrim opaque, aucun backdrop-filter, carte réglée sur la hauteur', () => {
    const css = readFileSync('components/card/CardFullscreen.module.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/backdrop-filter/);
    expect(css).toMatch(/background:\s*var\(--color-scrim\)/);
    expect(css).toMatch(/container-type:\s*size/);
    expect(css).toMatch(/100cqh \* 5 \/ 7/);
  });
});

describe('CardFullscreen — image de la carte (issue #154, PR 2)', () => {
  it('l’illustration porte le preset fullscreen', () => {
    const url = 'https://cdn.test/base.webp?v=1';
    render(
      <CardFullscreen card={{ ...CARD, image_url_base: url }} questsCompleted={0} questsTotal={6} stage="base" onClose={() => {}} />,
    );
    const art = screen.getByRole('dialog').querySelectorAll('article img[sizes]');
    expect(art).toHaveLength(1);
    expect(art[0].getAttribute('sizes')).toBe(CARD_IMAGE_SIZES.fullscreen);
    expect(imgSrc(art[0])).toBe(optimizedSrc(url, CARD_IMAGE_SIZES.fullscreen));
  });
});
