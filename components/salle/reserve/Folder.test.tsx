// @vitest-environment jsdom
// components/salle/reserve/Folder.test.tsx
// Chemise de la Réserve (#191) : h2 de la catégorie, ids jamais dérivés du nom, un seul role="list".

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('@/components/card/useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ready: true, card: null, skip: vi.fn() }),
}));

import { Folder } from './Folder';
import type { ReserveFolder } from '@/lib/reserve';
import type { ReserveCard } from '@/types';

afterEach(cleanup);

function makeCard(id: string): ReserveCard {
  return {
    id,
    status: 'DECK',
    type: 'EARTH',
    rarity: 'SR',
    hp: 30,
    image_prompt_base: 'a monster',
    image_url_base: 'https://example.test/art.png',
    name_base: `Carte ${id}`,
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    quests: [],
    materials: [],
  };
}

function makeFolder(label: string, ids: string[], key = `cat:${label}`): ReserveFolder {
  return { key, label, cards: ids.map(makeCard) };
}

describe('Folder', () => {
  it('un h2 du libellé, relié à la section par aria-labelledby', () => {
    render(<Folder folder={makeFolder('Jardinage', ['a', 'b'])} onOpen={vi.fn()} />);
    const heading = screen.getByRole('heading', { level: 2, name: 'Jardinage' });
    const section = screen.getByRole('region', { name: 'Jardinage' });
    expect(section.getAttribute('aria-labelledby')).toBe(heading.id);
  });

  it('deux chemises au libellé quelconque ont des ids différents', () => {
    const label = 'Mon projet & co "x"';
    render(
      <>
        <Folder folder={makeFolder(label, ['a'], 'cat:1')} onOpen={vi.fn()} />
        <Folder folder={makeFolder(label, ['b'], 'cat:2')} onOpen={vi.fn()} />
      </>,
    );
    const ids = screen.getAllByRole('region', { name: label }).map(s => s.getAttribute('aria-labelledby'));
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it('la liste a autant de <li> que de cartes, et c’est le seul role="list"', () => {
    const { container } = render(<Folder folder={makeFolder('Tech', ['a', 'b', 'c'])} onOpen={vi.fn()} />);
    const lists = container.querySelectorAll('[role="list"]');
    expect(lists).toHaveLength(1);
    expect(container.querySelectorAll('[role="list"] > li')).toHaveLength(3);
  });

  it('l’onglet n’écrit pas « carte » : l’effectif est un chiffre masqué', () => {
    render(<Folder folder={makeFolder('Tech', ['a', 'b'])} onOpen={vi.fn()} />);
    const tab = screen.getByRole('heading', { level: 2, name: 'Tech' }).parentElement as HTMLElement;
    expect(tab.textContent).not.toMatch(/carte/i);
    expect(tab.querySelector('[aria-hidden="true"]:not([data-grain])')).toHaveTextContent('2');
  });

  it('« Sans catégorie » est un libellé comme un autre', () => {
    render(<Folder folder={makeFolder('Sans catégorie', ['a'], 'none')} onOpen={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Sans catégorie' })).toBeInTheDocument();
  });
});
