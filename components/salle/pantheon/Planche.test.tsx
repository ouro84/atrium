// @vitest-environment jsdom
// components/salle/pantheon/Planche.test.tsx
// Planche du Panthéon (#193) : structure, plaque (n°, projet, date, durée, stades), cas limites
// (Review Focus 1 à 3), ouverture seule (aucune suppression locale), hors-texte, cachet.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { Planche } from './Planche';
import { Cachet } from './Cachet';
import { CARD_IMAGE_SIZES } from '@/lib/card-image-sizes';
import { imgSrc, optimizedSrc } from '@/components/card/test-utils/optimized-src';
import type { Card, Quest } from '@/types';

afterEach(() => cleanup());

type CardFull = Card & { quests: Quest[] };

function makeCard(overrides: Partial<CardFull> = {}, questsTotal = 5): CardFull {
  const id = overrides.id ?? 'c1';
  return {
    id,
    status: 'ARCHIVED',
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    image_prompt_base: 'a monster',
    name_base: 'Alpha',
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    created_at: '2026-08-03T10:00:00Z',
    archived_at: '2026-09-14T10:00:00Z',
    quests: Array.from({ length: questsTotal }, (_, i) => ({
      id: `${id}-q${i + 1}`,
      card_id: id,
      title: `Q${i + 1}`,
      instruction_details: 'D',
      sequence_order: i + 1,
      is_completed: true,
    })),
    ...overrides,
  };
}

function renderPlanche(card: CardFull, catalogueNo = 4, onOpen = vi.fn()) {
  const utils = render(
    <ul role="list">
      <Planche card={card} catalogueNo={catalogueNo} onOpen={onOpen} />
    </ul>,
  );
  return { ...utils, onOpen };
}

describe('Planche : structure', () => {
  it('li nommé par name_base, la carte est un bouton, un clic ouvre', async () => {
    const { onOpen } = renderPlanche(makeCard());
    const li = screen.getByRole('listitem', { name: 'Alpha' });
    await userEvent.click(within(li).getByRole('button', { name: /^Alpha — Feu/ }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('la planche n’est ni un article ni porteuse des attributs réservés à CardBase', () => {
    renderPlanche(makeCard());
    const li = screen.getByRole('listitem', { name: 'Alpha' });
    expect(li.tagName).toBe('LI');
    expect(li).not.toHaveAttribute('data-rarity');
    expect(li).not.toHaveAttribute('data-status');
    expect(li).not.toHaveAttribute('data-stage');
  });
});

describe('Planche : plaque nominale', () => {
  it('n° de catalogue et rareté en une ligne', () => {
    renderPlanche(makeCard(), 4);
    expect(screen.getByText('N° 4 du catalogue · Super rare spéciale')).toBeInTheDocument();
  });

  it('date d’achèvement et durée', () => {
    renderPlanche(makeCard());
    const plaque = document.querySelector('[data-plaque]') as HTMLElement;
    expect(within(plaque).getByText('Achevé le').tagName).toBe('DT');
    expect(within(plaque).getByText(/14 sept/).tagName).toBe('DD');
    expect(within(plaque).getByText('Durée').tagName).toBe('DT');
    expect(within(plaque).getByText('42 jours').tagName).toBe('DD');
  });

  it('stades atteints : Base et Nv. 1 pour 5 quêtes, le dernier est courant', () => {
    renderPlanche(makeCard());
    const group = screen.getByRole('group', { name: 'Stades atteints' });
    expect(within(group).getByText('Base')).toBeInTheDocument();
    expect(within(group).getByText('Nv. 1')).toHaveAttribute('aria-current', 'true');
    expect(within(group).queryByText('Nv. 2')).not.toBeInTheDocument();
    expect(within(group).getByText('Base')).not.toHaveAttribute('aria-current');
  });

  it('les stades ne sont ni une liste ni des listitem (comptages des specs)', () => {
    renderPlanche(makeCard());
    const group = screen.getByRole('group', { name: 'Stades atteints' });
    expect(within(group).queryByRole('listitem')).not.toBeInTheDocument();
    expect(within(group).queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });
});

describe('Planche : Review Focus 1 et 2 (dates absentes ou incohérentes)', () => {
  it('sans archived_at : aucun dl, aucun « Achevé le », ni NaN ni Invalid', () => {
    const { container } = renderPlanche(makeCard({ archived_at: null }));
    expect(container.querySelector('dl')).toBeNull();
    expect(screen.queryByText('Achevé le')).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/NaN|Invalid/);
  });

  it('archived_at avant created_at : date présente, pas de durée', () => {
    renderPlanche(makeCard({ created_at: '2026-09-14T10:00:00Z', archived_at: '2026-08-03T10:00:00Z' }));
    expect(screen.getByText('Achevé le')).toBeInTheDocument();
    expect(screen.queryByText('Durée')).not.toBeInTheDocument();
  });

  it('created_at absent : date seule', () => {
    renderPlanche(makeCard({ created_at: undefined }));
    expect(screen.getByText('Achevé le')).toBeInTheDocument();
    expect(screen.queryByText('Durée')).not.toBeInTheDocument();
  });

  it('archived_at illisible : aucune date, aucune erreur', () => {
    const { container } = renderPlanche(makeCard({ archived_at: 'pas une date' }));
    expect(screen.queryByText('Achevé le')).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/NaN|Invalid/);
  });
});

describe('Planche : Review Focus 3 (projet)', () => {
  it('sans origin_title : le nom de la carte n’apparaît qu’une fois', () => {
    renderPlanche(makeCard({ origin_title: null }));
    expect(screen.getAllByText('Alpha')).toHaveLength(1);
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  });

  it('origin_title vide ou d’espaces : traité comme absent', () => {
    renderPlanche(makeCard({ origin_title: '   ' }));
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  });

  it('avec origin_title : un h3 à ce texte', () => {
    renderPlanche(makeCard({ origin_title: 'Entretenir le poêle' }));
    expect(screen.getByRole('heading', { level: 3, name: 'Entretenir le poêle' })).toBeInTheDocument();
  });

  it('titre de 200 caractères sans espace : le h3 coupe, son conteneur peut rétrécir', () => {
    renderPlanche(makeCard({ origin_title: 'x'.repeat(200) }));
    const h3 = screen.getByRole('heading', { level: 3 });
    expect(h3).toHaveClass('break-words');
    expect(h3.parentElement).toHaveClass('min-w-0');
  });
});

describe('Planche : ouverture, jamais de suppression locale', () => {
  it('« Ouvrir la fiche » est dans la planche et appelle onOpen', async () => {
    const { onOpen } = renderPlanche(makeCard());
    const li = screen.getByRole('listitem', { name: 'Alpha' });
    await userEvent.click(within(li).getByRole('button', { name: 'Ouvrir la fiche' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('aucun bouton « Actions », aucun menu, aucun « Supprimer »', () => {
    const { container } = renderPlanche(makeCard());
    expect(screen.queryByRole('button', { name: /^Actions/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/Supprimer/);
  });
});

describe('Planche : hors-texte', () => {
  it.each(['UR', 'LR'] as const)('%s : data-hors-texte="true"', rarity => {
    renderPlanche(makeCard({ rarity }));
    expect(screen.getByRole('listitem', { name: 'Alpha' })).toHaveAttribute('data-hors-texte', 'true');
  });

  it.each(['SR', 'SSR'] as const)('%s : pas de hors-texte', rarity => {
    renderPlanche(makeCard({ rarity }));
    expect(screen.getByRole('listitem', { name: 'Alpha' })).not.toHaveAttribute('data-hors-texte');
  });

  it('le cachet est décoratif et ne dit pas « Achevé »', () => {
    const { container } = renderPlanche(makeCard({ rarity: 'LR' }));
    const cachet = container.querySelector('[data-cachet]') as SVGElement;
    expect(cachet).toHaveAttribute('aria-hidden', 'true');
    expect(cachet.textContent).not.toMatch(/Achev/i);
    expect(cachet.textContent).toContain('CATALOGUE');
    expect(cachet.textContent).toContain('2026');
  });
});

describe('Cachet', () => {
  it('deux cachets sur une page n’ont pas le même id de textPath', () => {
    const { container } = render(
      <>
        <Cachet year="2026" />
        <Cachet year="2026" />
      </>,
    );
    const hrefs = [...container.querySelectorAll('textPath')].map(t => t.getAttribute('href'));
    expect(hrefs).toHaveLength(2);
    expect(hrefs[0]).not.toBe(hrefs[1]);
    for (const href of hrefs) {
      expect(container.querySelector(href as string)).not.toBeNull();
    }
  });

  it('année absente : tiret', () => {
    const { container } = render(<Cachet year={null} />);
    expect(container.querySelector('[data-cachet]')?.textContent).toContain('—');
  });
});

describe('Planche : image de la carte (issue #154, PR 2)', () => {
  it('l’illustration porte le preset pantheon et reste lazy', () => {
    const url = 'https://cdn.test/alpha.webp?v=1';
    const { container } = renderPlanche(makeCard({ image_url_base: url }));
    const art = container.querySelectorAll('article img[sizes]');
    expect(art).toHaveLength(1);
    expect(art[0].getAttribute('sizes')).toBe(CARD_IMAGE_SIZES.pantheon);
    expect(imgSrc(art[0])).toBe(optimizedSrc(url, CARD_IMAGE_SIZES.pantheon));
    for (const img of container.querySelectorAll('article img')) expect(img.getAttribute('loading')).toBe('lazy');
  });
});
