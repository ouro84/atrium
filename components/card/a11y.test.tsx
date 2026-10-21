// @vitest-environment jsdom
// components/card/a11y.test.tsx
// Accessibilité (P2, sans dépendance axe) : assertions ARIA déterministes sur
// CardBase (N-01) et CardInspector (N-02).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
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
vi.mock('@/lib/actions', () => ({ toggleQuest: vi.fn(), regenerateCard: vi.fn(), pickCard: vi.fn() }));
vi.mock('@/lib/quest-edit-actions', () => ({
  addQuest: vi.fn(),
  updateQuest: vi.fn(),
  deleteQuest: vi.fn(),
  addQuestStep: vi.fn(),
  updateQuestStep: vi.fn(),
  deleteQuestStep: vi.fn(),
  generateMissingStage: vi.fn(),
  splitQuest: vi.fn(),
}));

import { CardBase } from './CardBase';
import { CardInspector } from './CardInspector';
import { ToastProvider } from '@/components/ui/ToastProvider';
import type { Card, Quest, Material } from '@/types';

function renderWithToast(ui: React.ReactElement) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

function makeCard(overrides: Partial<Card> = {}): Card {
  return {
    id: 'c1',
    status: 'HAND',
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    image_prompt_base: 'a salamander',
    name_base: 'Salamandre',
    lore_base: 'Lore',
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    ...overrides,
  };
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('CardBase — a11y (N-01)', () => {
  it('carte cliquable (HAND) : role=button + tabIndex 0', () => {
    render(<CardBase card={makeCard({ status: 'HAND' })} questsCompleted={0} questsTotal={3} stage="base" onClick={vi.fn()} />);
    const el = screen.getByRole('button');
    expect(el).toHaveAttribute('tabindex', '0');
  });

  it('carte non cliquable (DECK) : ni role=button ni tabIndex', () => {
    const { container } = render(
      <CardBase card={makeCard({ status: 'DECK' })} questsCompleted={0} questsTotal={3} stage="base" onClick={vi.fn()} />
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(container.querySelector('article')).not.toHaveAttribute('tabindex');
  });

  it('aria-label de la carte : nom, type lisible, rareté, PV', () => {
    render(<CardBase card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(screen.getByLabelText('Salamandre — Feu, SSR, 40 PV')).toBeInTheDocument();
  });

  it('progressbar : valeurs aria min/max/now + libellé quêtes', () => {
    render(<CardBase card={makeCard()} questsCompleted={2} questsTotal={4} stage="nv1" />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(bar).toHaveAttribute('aria-valuenow', '50');
    expect(bar).toHaveAttribute('aria-label', 'Progression : 2/4 quêtes');
  });
});

describe('CardInspector — a11y (N-02)', () => {
  const CARD = makeCard();

  it('dialogue modal nommé + bouton fermer accessible, qui reçoit le focus à l’ouverture', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: /Inspecteur/ });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const close = screen.getByRole('button', { name: "Fermer l'inspecteur" });
    expect(close).toBeInTheDocument();
    expect(close).toHaveFocus();
  });

  it('chaque checkbox de quête a pour nom accessible le titre de la quête', () => {
    const quests: Quest[] = [
      { id: 'q1', card_id: 'c1', title: 'Poncer', instruction_details: 'D', sequence_order: 1, is_completed: false },
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByRole('checkbox', { name: 'Poncer' })).toBeInTheDocument();
  });

  it('les listes quêtes/matériaux exposent role=list', () => {
    const materials: Material[] = [{ id: 'm1', card_id: 'c1', name: 'Vis', quantity: '20', is_acquired: false }];
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={materials} onClose={vi.fn()} />);
    expect(screen.getAllByRole('list').length).toBeGreaterThanOrEqual(2);
  });

  it('le déclencheur de flip est un bouton nommé avec aria-pressed', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    const flipBtn = screen.getByRole('button', { name: 'Retourner la carte' });
    expect(flipBtn).toHaveAttribute('aria-pressed', 'false');
  });

  it('sous-étape a pour nom accessible son label', () => {
    const quests: Quest[] = [
      {
        id: 'q1',
        card_id: 'c1',
        title: 'Composée',
        instruction_details: 'D',
        sequence_order: 1,
        is_completed: false,
        steps: [{ id: 's1', quest_id: 'q1', sequence_order: 1, label: 'Poncer le bord', is_completed: false }],
      },
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByRole('checkbox', { name: 'Poncer le bord' })).toBeInTheDocument();
  });
});
