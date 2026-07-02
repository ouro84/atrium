// @vitest-environment jsdom
// components/card/CardInspector.test.tsx
// Drawer inspecteur : toggle quête (!état), tri par sequence_order, styles
// complété / acquis, fermeture (backdrop + bouton).

import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/actions', () => ({ toggleQuest: vi.fn() }));

import { CardInspector } from './CardInspector';
import { toggleQuest } from '@/lib/actions';
import type { Card, Quest, Material } from '@/types';

const CARD: Card = {
  id: 'card-1',
  status: 'HAND',
  type: 'FIRE',
  rarity: 'SSR',
  hp: 40,
  name_base: 'Base',
  lore_base: 'Lore',
  attack_1_name: 'Frappe',
  attack_1_dmg: 20,
};

function quest(o: Partial<Quest> & Pick<Quest, 'id' | 'sequence_order' | 'title'>): Quest {
  return { card_id: 'card-1', instruction_details: 'détail', is_completed: false, ...o };
}

beforeEach(() => {
  vi.clearAllMocks();
  (toggleQuest as unknown as Mock).mockResolvedValue({});
});
afterEach(() => cleanup());

describe('CardInspector', () => {
  it('C-20 : cocher une quête appelle toggleQuest(id, cardId, !état)', async () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Quête A', is_completed: false })];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Quête A' }));

    expect(toggleQuest).toHaveBeenCalledWith('q1', 'card-1', true);
  });

  it('C-21 : quêtes triées par sequence_order', () => {
    const quests = [
      quest({ id: 'q2', sequence_order: 2, title: 'Deuxième' }),
      quest({ id: 'q1', sequence_order: 1, title: 'Première' }),
      quest({ id: 'q3', sequence_order: 3, title: 'Troisième' }),
    ];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    const titles = screen.getAllByRole('checkbox').map(cb => cb.getAttribute('aria-label'));
    expect(titles).toEqual(['Première', 'Deuxième', 'Troisième']);
  });

  it('C-23a : quête complétée → line-through + instruction masquée', () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Faite', is_completed: true, instruction_details: 'secret' })];
    render(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.getByText('Faite')).toHaveClass('line-through');
    expect(screen.queryByText('secret')).not.toBeInTheDocument();
  });

  it('C-23b : matériel acquis → line-through', () => {
    const materials: Material[] = [
      { id: 'm1', card_id: 'card-1', name: 'Vis', quantity: '20', is_acquired: true },
      { id: 'm2', card_id: 'card-1', name: 'Colle', quantity: '1', is_acquired: false },
    ];
    render(<CardInspector card={CARD} quests={[]} materials={materials} onClose={vi.fn()} />);

    expect(screen.getByText('Vis')).toHaveClass('line-through');
    expect(screen.getByText('Colle')).not.toHaveClass('line-through');
  });

  it('C-24a : bouton fermer appelle onClose', async () => {
    const onClose = vi.fn();
    render(<CardInspector card={CARD} quests={[]} materials={[]} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: "Fermer l'inspecteur" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('C-24b : clic sur le backdrop appelle onClose', async () => {
    const onClose = vi.fn();
    const { container } = render(<CardInspector card={CARD} quests={[]} materials={[]} onClose={onClose} />);
    const backdrop = container.querySelector('[aria-hidden="true"]') as HTMLElement;
    await userEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('C-inspector : préview carte présente (complémentaire)', () => {
    render(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    // La préview CardBase rend le nom de la carte comme titre.
    expect(within(screen.getByRole('complementary')).getByRole('heading', { name: 'Base' })).toBeInTheDocument();
  });
});
