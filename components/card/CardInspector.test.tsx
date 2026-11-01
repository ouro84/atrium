// @vitest-environment jsdom
// components/card/CardInspector.test.tsx
// Drawer inspecteur : toggle quête (!état), tri par sequence_order, styles
// complété / acquis, fermeture (backdrop + bouton), flip recto/verso,
// sous-étapes cochables (issue #23).

import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { render, screen, cleanup, within, fireEvent, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
vi.mock('@/lib/actions', () => ({
  toggleQuest: vi.fn(),
  toggleQuestStep: vi.fn(),
  regenerateCardImage: vi.fn(),
  regenerateCard: vi.fn(),
  deleteCard: vi.fn(),
  pickCard: vi.fn(),
}));

vi.mock('@/lib/dodojo-send-actions', () => ({ sendToDodojo: vi.fn() }));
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
vi.mock('@/lib/quest-split-client', () => ({ requestQuestSplit: vi.fn() }));
vi.mock('@/components/card/useDodojoSend', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/card/useDodojoSend')>()),
  isQuestSendingToDodojo: vi.fn(() => false),
}));

import { CardInspector } from './CardInspector';
import { toggleQuest, toggleQuestStep, regenerateCardImage, regenerateCard, deleteCard, pickCard } from '@/lib/actions';
import { addQuest, updateQuest, deleteQuest, deleteQuestStep, generateMissingStage, splitQuest } from '@/lib/quest-edit-actions';
import { requestQuestSplit } from '@/lib/quest-split-client';
import { isQuestSendingToDodojo } from '@/components/card/useDodojoSend';
import { SPLIT_MESSAGES } from '@/lib/quest-split';
import { CARD_IMAGE_SIZES } from '@/lib/card-image-sizes';
import { imgSrc, optimizedSrc } from './test-utils/optimized-src';
import { ToastProvider } from '@/components/ui/ToastProvider';
import type { Card, Quest, Material, QuestStep } from '@/types';

function renderWithToast(ui: React.ReactElement) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

const CARD: Card = {
  id: 'card-1',
  status: 'HAND',
  type: 'FIRE',
  rarity: 'SSR',
  hp: 40,
  image_prompt_base: 'a base monster',
  name_base: 'Base',
  lore_base: 'Lore',
  attack_1_name: 'Frappe',
  attack_1_dmg: 20,
  // Carte « récente » (stades générés) : le bouton RG-20 « Générer le stade »
  // n'apparaît pas dans les tests sans rapport (issue #158).
  name_nv1: 'N1',
  name_nv2: 'N2',
};

function quest(o: Partial<Quest> & Pick<Quest, 'id' | 'sequence_order' | 'title'>): Quest {
  return { card_id: 'card-1', instruction_details: 'détail', is_completed: false, ...o };
}

function step(o: Partial<QuestStep> & Pick<QuestStep, 'id' | 'sequence_order' | 'label'>): QuestStep {
  return { quest_id: 'q1', is_completed: false, ...o };
}

beforeEach(() => {
  vi.clearAllMocks();
  (toggleQuest as unknown as Mock).mockResolvedValue({});
  (toggleQuestStep as unknown as Mock).mockResolvedValue({});
  (regenerateCardImage as unknown as Mock).mockResolvedValue({});
  (regenerateCard as unknown as Mock).mockResolvedValue({});
  (deleteCard as unknown as Mock).mockResolvedValue({});
  (addQuest as unknown as Mock).mockResolvedValue({});
  (updateQuest as unknown as Mock).mockResolvedValue({});
  (deleteQuest as unknown as Mock).mockResolvedValue({});
  (deleteQuestStep as unknown as Mock).mockResolvedValue({});
  (generateMissingStage as unknown as Mock).mockResolvedValue({});
  (splitQuest as unknown as Mock).mockResolvedValue({});
  (requestQuestSplit as unknown as Mock).mockResolvedValue({ steps: ['Poncer le mur', 'Poser la colle'] });
  (isQuestSendingToDodojo as unknown as Mock).mockReturnValue(false);
});
afterEach(() => cleanup());

describe('CardInspector', () => {
  it('C-20 : cocher une quête appelle toggleQuest(id, cardId, !état)', async () => {
    // 2 quêtes : compléter la première n'est pas la complétion finale de la
    // carte (issue #44), donc l'appel reste synchrone — cf. suite dédiée
    // "célébration de complétion" plus bas pour le cas final retardé.
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Quête A', is_completed: false }),
      quest({ id: 'q2', sequence_order: 2, title: 'Quête B', is_completed: false }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Quête A' }));

    expect(toggleQuest).toHaveBeenCalledWith('q1', 'card-1', true);
  });

  it('C-21 : quêtes triées par sequence_order', () => {
    const quests = [
      quest({ id: 'q2', sequence_order: 2, title: 'Deuxième' }),
      quest({ id: 'q1', sequence_order: 1, title: 'Première' }),
      quest({ id: 'q3', sequence_order: 3, title: 'Troisième' }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    const titles = screen.getAllByRole('checkbox').map(cb => cb.getAttribute('aria-label'));
    expect(titles).toEqual(['Première', 'Deuxième', 'Troisième']);
  });

  it('C-23a : quête complétée → line-through + instruction masquée', () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Faite', is_completed: true, instruction_details: 'secret' })];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.getByText('Faite')).toHaveClass('line-through');
    expect(screen.queryByText('secret')).not.toBeInTheDocument();
  });

  it('C-23b : matériel acquis → line-through', () => {
    const materials: Material[] = [
      { id: 'm1', card_id: 'card-1', name: 'Vis', quantity: '20', is_acquired: true },
      { id: 'm2', card_id: 'card-1', name: 'Colle', quantity: '1', is_acquired: false },
    ];
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={materials} onClose={vi.fn()} />);

    expect(screen.getByText('Vis')).toHaveClass('line-through');
    expect(screen.getByText('Colle')).not.toHaveClass('line-through');
  });

  it('C-24a : bouton fermer appelle onClose', async () => {
    const onClose = vi.fn();
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: "Fermer l'inspecteur" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('C-24b : clic sur le backdrop appelle onClose', async () => {
    const onClose = vi.fn();
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={onClose} />);
    const backdrop = document.body.querySelector('[data-dialog-backdrop]') as HTMLElement;
    await userEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('C-inspector : préview carte présente (dialogue)', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    // La préview CardBase rend le nom de la carte comme titre.
    expect(within(screen.getByRole('dialog', { name: /Inspecteur/ })).getByRole('heading', { level: 2, name: 'Base' })).toBeInTheDocument();
  });

  it('#187 : Échap appelle onClose', () => {
    const onClose = vi.fn();
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={onClose} />);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('#187 : confirmation de suppression ouverte + Échap → seule la confirmation se ferme, l’inspecteur redevient interactif', async () => {
    const onClose = vi.fn();
    const archived: Card = { ...CARD, status: 'ARCHIVED' };
    renderWithToast(<CardInspector card={archived} quests={[]} materials={[]} onClose={onClose} />);
    const inspector = screen.getByRole('dialog', { name: /Inspecteur/ });
    const inspectorRoot = inspector.closest('[data-dialog-root]') as HTMLElement;

    await userEvent.click(screen.getByRole('button', { name: 'Actions de la carte' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Supprimer…' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    // La pose d'inert est différée d'une image (#154) : on attend, jamais on ne l'affaiblit.
    await waitFor(() => expect(inspectorRoot).toHaveAttribute('inert'));

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(inspectorRoot).not.toHaveAttribute('inert');
    expect(inspector).toContainElement(document.activeElement as HTMLElement);
  });

  it('C-25a : flip fermé par défaut (aria-pressed=false)', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Retourner la carte' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('C-25b : clic sur la preview bascule aria-pressed', async () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    const flipBtn = screen.getByRole('button', { name: 'Retourner la carte' });
    await userEvent.click(flipBtn);
    expect(flipBtn).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(flipBtn);
    expect(flipBtn).toHaveAttribute('aria-pressed', 'false');
  });

  it('C-25c : touche Entrée bascule le flip', async () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    const flipBtn = screen.getByRole('button', { name: 'Retourner la carte' });
    flipBtn.focus();
    await userEvent.keyboard('{Enter}');
    expect(flipBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('#91 : clic sur le libellé "Retourner" (pas la carte) bascule aussi aria-pressed', async () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    const flipBtn = screen.getByRole('button', { name: 'Retourner la carte' });
    expect(flipBtn).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(screen.getByText('Retourner'));

    expect(flipBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('C-26a : quête avec sous-étapes → checkbox parente désactivée, cochée seulement si toutes les steps le sont', () => {
    const quests = [
      quest({
        id: 'q1',
        sequence_order: 1,
        title: 'Composée',
        is_completed: false,
        steps: [
          step({ id: 's1', sequence_order: 1, label: 'Sous 1', is_completed: true }),
          step({ id: 's2', sequence_order: 2, label: 'Sous 2', is_completed: false }),
        ],
      }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    const parent = screen.getByRole('checkbox', { name: 'Composée' });
    expect(parent).toBeDisabled();
    expect(parent).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Sous 1' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Sous 2' })).not.toBeChecked();
  });

  it('C-26b : cocher une sous-étape appelle toggleQuestStep(stepId, questId, cardId, !état)', async () => {
    // 2 quêtes (voir commentaire C-20) : compléter "Composée" via sa dernière
    // sous-étape ne complète pas la carte entière ici.
    const quests = [
      quest({
        id: 'q1',
        sequence_order: 1,
        title: 'Composée',
        steps: [step({ id: 's1', sequence_order: 1, label: 'Sous 1', is_completed: false })],
      }),
      quest({ id: 'q2', sequence_order: 2, title: 'Autre', is_completed: false }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Sous 1' }));

    expect(toggleQuestStep).toHaveBeenCalledWith('s1', 'q1', 'card-1', true);
  });

  it('C-26c : quête sans sous-étape → comportement legacy inchangé (checkbox active)', async () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Simple', is_completed: false }),
      quest({ id: 'q2', sequence_order: 2, title: 'Autre', is_completed: false }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    const cb = screen.getByRole('checkbox', { name: 'Simple' });
    expect(cb).not.toBeDisabled();
    await userEvent.click(cb);
    expect(toggleQuest).toHaveBeenCalledWith('q1', 'card-1', true);
  });

  it('C-27a (révisé issues #97/#98) : dernière quête → coche instantanée + mutation immédiate (plus de délai)', () => {
    // Assertion synchrone (fireEvent+act, pas userEvent) : useOptimistic ne
    // maintient son état que pendant que la transition est en vol — une fois
    // la Server Action mockée résolue (attendre via userEvent la ferait
    // retomber sur le prop `quests` statique, non ré-alimenté ici par un
    // revalidatePath réel). On vérifie ici l'instantanéité, pas l'état après
    // résolution complète.
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Dernière', is_completed: false })];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    const cb = screen.getByRole('checkbox', { name: 'Dernière' });
    act(() => { fireEvent.click(cb); });

    expect(cb).toBeChecked();
    expect(toggleQuest).toHaveBeenCalledWith('q1', 'card-1', true);
  });

  it('C-27b (révisé) : dès la complétion optimiste à 100%, les autres checkboxes passent en lecture seule', async () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Dernière', is_completed: false }),
      quest({ id: 'q2', sequence_order: 2, title: 'Autre', is_completed: true }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Dernière' }));

    expect(screen.getByRole('checkbox', { name: 'Autre' })).toBeDisabled();
  });

  it('issue #97 : coche visuelle instantanée avant résolution de la Server Action (optimistic UI)', async () => {
    let resolveToggle: (value: { error?: string }) => void = () => {};
    (toggleQuest as unknown as Mock).mockReturnValue(
      new Promise(resolve => { resolveToggle = resolve; })
    );
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Quête A', is_completed: false }),
      quest({ id: 'q2', sequence_order: 2, title: 'Quête B', is_completed: false }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    act(() => { fireEvent.click(screen.getByRole('checkbox', { name: 'Quête A' })); });

    expect(screen.getByRole('checkbox', { name: 'Quête A' })).toBeChecked();

    await act(async () => { resolveToggle({}); });
  });

  it('issue #98 : questsCompleted===questsTotal (optimiste) → readOnly même si card.status reste HAND', async () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Dernière', is_completed: false })];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Dernière' }));

    expect(screen.getByRole('checkbox', { name: 'Dernière' })).toBeDisabled();
  });

  it('issue #97 : échec de toggleQuest → message d’erreur affiché (role=alert)', async () => {
    (toggleQuest as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Quête A', is_completed: false }),
      quest({ id: 'q2', sequence_order: 2, title: 'Quête B', is_completed: false }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Quête A' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
  });
});

describe('CardInspector — retry illustration par stade (issue #25)', () => {
  it('stade base débloqué sans image → bouton de génération visible', () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false })];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.getByRole('button', { name: /Générer l'illustration \(Base\)/ })).toBeInTheDocument();
  });

  it('image_url_base déjà présente → bouton absent pour ce stade', () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false })];
    renderWithToast(
      <CardInspector
        card={{ ...CARD, image_url_base: 'https://cdn.test/base.png' }}
        quests={quests}
        materials={[]}
        onClose={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: /Générer l'illustration \(Base\)/ })).not.toBeInTheDocument();
  });

  it('stade nv1 verrouillé (< 4 quêtes complétées) → bouton absent', () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false })];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /Générer l'illustration \(Nv\. 1\)/ })).not.toBeInTheDocument();
  });

  it('stade nv1 débloqué (≥ 4 quêtes complétées) sans image → bouton visible', () => {
    const quests = Array.from({ length: 5 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: i < 4 })
    );
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.getByRole('button', { name: /Générer l'illustration \(Nv\. 1\)/ })).toBeInTheDocument();
  });

  it('clic sur le bouton → appelle regenerateCardImage(cardId, stade)', async () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false })];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Générer l'illustration \(Base\)/ }));

    expect(regenerateCardImage).toHaveBeenCalledWith('card-1', 'base');
  });

  it('échec de regenerateCardImage → message d’erreur affiché (role=alert)', async () => {
    (regenerateCardImage as unknown as Mock).mockResolvedValue({ error: 'Aucun prompt disponible pour ce stade' });
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false })];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Générer l'illustration \(Base\)/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Aucun prompt disponible pour ce stade');
  });
});

describe('CardInspector — stage switcher (issue #84)', () => {
  it('carte ARCHIVED avec 5 quêtes complétées → tabs Base/Nv.1 visibles, Nv.2 absent, Nv.1 sélectionné', () => {
    const quests = Array.from({ length: 5 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: true })
    );
    renderWithToast(
      <CardInspector
        card={{ ...CARD, status: 'ARCHIVED' }}
        quests={quests}
        materials={[]}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByRole('tab', { name: 'Base' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Nv. 1' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('tab', { name: 'Nv. 2' })).not.toBeInTheDocument();
  });

  it('clic sur le tab Base affiche le nom du stade Base sans changer la progression affichée', async () => {
    const quests = Array.from({ length: 5 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: true })
    );
    renderWithToast(
      <CardInspector
        card={{ ...CARD, status: 'ARCHIVED', name_nv1: 'Forme Nv1', lore_nv1: 'Lore Nv1' }}
        quests={quests}
        materials={[]}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Forme Nv1' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Base' }));

    expect(screen.getByRole('heading', { level: 2, name: 'Base' })).toBeInTheDocument();
    expect(document.getElementById('inspector-progress')).toHaveTextContent('5 / 5 quêtes cochées');
  });

  // issue #89 : le filtre isStageReachable ne doit pas régresser le Panthéon
  // — une carte archivée avec assez de quêtes doit toujours pouvoir afficher
  // et switcher les 3 stades (questsCompleted === questsTotal pour toute
  // carte ARCHIVED, donc isStageReachable(s, questsTotal) et
  // isStageUnlocked(s, questsCompleted) valent la même chose ici).
  it('carte ARCHIVED avec 10 quêtes complétées (100%) → tabs Base/Nv.1/Nv.2 tous visibles et switchables', async () => {
    const quests = Array.from({ length: 10 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: true })
    );
    renderWithToast(
      <CardInspector
        card={{ ...CARD, status: 'ARCHIVED', name_nv1: 'Forme Nv1', name_nv2: 'Forme Nv2' }}
        quests={quests}
        materials={[]}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByRole('tab', { name: 'Base' })).toBeEnabled();
    expect(screen.getByRole('tab', { name: 'Nv. 1' })).toBeEnabled();
    expect(screen.getByRole('tab', { name: 'Nv. 2' })).toBeEnabled();
    expect(screen.getByRole('tab', { name: 'Nv. 2' })).toHaveAttribute('aria-selected', 'true');

    await userEvent.click(screen.getByRole('tab', { name: 'Nv. 1' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Forme Nv1' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Base' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Base' })).toBeInTheDocument();
  });

  it('carte ARCHIVED avec 2 quêtes (jamais sortie de Base) → aucune barre de tabs', () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: true }),
      quest({ id: 'q2', sequence_order: 2, title: 'Q2', is_completed: true }),
    ];
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.queryByRole('tablist', { name: 'Stade affiché' })).not.toBeInTheDocument();
  });

  it('carte HAND avec 1/5 quêtes → tab Nv. 1 visible mais désactivé (verrouillé)', () => {
    const quests = Array.from({ length: 5 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: i === 0 })
    );
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.getByRole('tab', { name: 'Nv. 1' })).toBeDisabled();
  });

  // issue #89 : un projet de 4 à 9 quêtes AU TOTAL ne peut jamais débloquer
  // nv2 (seuil = 10 quêtes complétées, borné par le total) — le tab ne doit
  // même pas être proposé, verrouillé ou pas, plutôt qu'affiché comme
  // "à débloquer plus tard" alors que c'est mécaniquement impossible.
  it('carte HAND avec 6 quêtes au total (nv2 mécaniquement inatteignable) → tab Nv. 2 absent', () => {
    const quests = Array.from({ length: 6 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: false })
    );
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.getByRole('tab', { name: 'Nv. 1' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Nv. 2' })).not.toBeInTheDocument();
  });

  it('carte HAND avec 3 quêtes au total (nv1 et nv2 tous les deux inatteignables) → aucune barre de tabs', () => {
    const quests = Array.from({ length: 3 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: false })
    );
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.queryByRole('tablist', { name: 'Stade affiché' })).not.toBeInTheDocument();
  });
});

describe('CardInspector — lore du verso verrouillé sur la vraie progression (issue #89)', () => {
  it('lore_nv1 déjà généré par le LLM mais < 4 quêtes complétées → message verrouillé, pas le vrai lore', async () => {
    const quests = Array.from({ length: 9 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: i === 0 })
    );
    renderWithToast(
      <CardInspector
        card={{ ...CARD, lore_nv1: 'Lore Nv1 déjà écrit' }}
        quests={quests}
        materials={[]}
        onClose={vi.fn()}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));

    expect(screen.getByText('Verrouillé — atteins le niveau 1.')).toBeInTheDocument();
    expect(screen.queryByText('Lore Nv1 déjà écrit')).not.toBeInTheDocument();
  });

  it('4 quêtes complétées (Nv.1 débloqué) → le vrai lore_nv1 s\'affiche au verso', async () => {
    const quests = Array.from({ length: 9 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: i < 4 })
    );
    renderWithToast(
      <CardInspector
        card={{ ...CARD, lore_nv1: 'Lore Nv1 déjà écrit' }}
        quests={quests}
        materials={[]}
        onClose={vi.fn()}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));

    expect(screen.getAllByText('Lore Nv1 déjà écrit').length).toBeGreaterThan(0);
    expect(screen.queryByText('Verrouillé — atteins le niveau 1.')).not.toBeInTheDocument();
  });

  it('projet de 6 quêtes au total (nv2 mécaniquement inatteignable) → pas de paragraphe nv2 au verso, même verrouillé', async () => {
    const quests = Array.from({ length: 6 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: false })
    );
    renderWithToast(
      <CardInspector card={{ ...CARD, lore_nv2: 'Lore Nv2 déjà écrit' }} quests={quests} materials={[]} onClose={vi.fn()} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));

    expect(screen.getByText('Verrouillé — atteins le niveau 1.')).toBeInTheDocument();
    expect(screen.queryByText('Verrouillé — atteins le niveau 2.')).not.toBeInTheDocument();
    expect(screen.queryByText('Lore Nv2 déjà écrit')).not.toBeInTheDocument();
  });

  it('projet de 3 quêtes au total (nv1 et nv2 inatteignables) → seul le lore de base au verso', async () => {
    const quests = Array.from({ length: 3 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: false })
    );
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));

    expect(screen.queryByText('Verrouillé — atteins le niveau 1.')).not.toBeInTheDocument();
    expect(screen.queryByText('Verrouillé — atteins le niveau 2.')).not.toBeInTheDocument();
  });
});

describe('CardInspector — lecture seule pour une carte archivée (issue #84)', () => {
  it('carte ARCHIVED → checkbox de quête désactivée même sans sous-étapes', () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: true })];
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.getByRole('checkbox', { name: 'Q1' })).toBeDisabled();
  });

  it('carte ARCHIVED avec sous-étapes → checkbox de sous-étape désactivée', () => {
    const quests = [
      quest({
        id: 'q1',
        sequence_order: 1,
        title: 'Composée',
        is_completed: true,
        steps: [step({ id: 's1', sequence_order: 1, label: 'Sous 1', is_completed: true })],
      }),
    ];
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.getByRole('checkbox', { name: 'Sous 1' })).toBeDisabled();
  });

  it('carte HAND → checkbox de quête reste active (non régression)', () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false }),
      quest({ id: 'q2', sequence_order: 2, title: 'Q2', is_completed: false }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);

    expect(screen.getByRole('checkbox', { name: 'Q1' })).not.toBeDisabled();
  });
});

describe('CardInspector — le focus reste sur la case pendant l’enregistrement (#187)', () => {
  // Une case `disabled` pendant la transition perdait le focus (renvoyé sur <body>) :
  // au clavier, on perdait sa place dans l'inspecteur après chaque coche.
  it('quête : la case garde le focus et n’est pas désactivée pendant l’envoi ; un second clic est ignoré', async () => {
    let resolve: (v: object) => void = () => {};
    (toggleQuest as unknown as Mock).mockImplementation(() => new Promise(r => { resolve = r; }));
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false }),
      quest({ id: 'q2', sequence_order: 2, title: 'Q2', is_completed: false }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    const cb = screen.getByRole('checkbox', { name: 'Q1' });
    cb.focus();
    await userEvent.keyboard(' ');
    expect(cb).not.toBeDisabled();
    expect(cb).toHaveAttribute('aria-disabled', 'true');
    expect(cb).toHaveFocus();
    await userEvent.keyboard(' ');
    expect(toggleQuest).toHaveBeenCalledTimes(1);
    await act(async () => resolve({}));
    expect(cb).not.toHaveAttribute('aria-disabled');
    expect(cb).toHaveFocus();
  });

  it('sous-étape : la case garde le focus pendant l’envoi', async () => {
    let resolve: (v: object) => void = () => {};
    (toggleQuestStep as unknown as Mock).mockImplementation(() => new Promise(r => { resolve = r; }));
    const quests = [
      quest({
        id: 'q1', sequence_order: 1, title: 'Composée', is_completed: false,
        steps: [step({ id: 's1', sequence_order: 1, label: 'Sous 1' }), step({ id: 's2', sequence_order: 2, label: 'Sous 2' })],
      }),
      quest({ id: 'q2', sequence_order: 2, title: 'Q2', is_completed: false }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    const cb = screen.getByRole('checkbox', { name: 'Sous 1' });
    cb.focus();
    await userEvent.keyboard(' ');
    expect(cb).not.toBeDisabled();
    expect(cb).toHaveFocus();
    await act(async () => resolve({}));
    expect(cb).toHaveFocus();
  });
});

describe('CardInspector — bouton "Régénérer toute la carte" (issue #107)', () => {
  it('visible si 0 quête cochée et origin_title présent', () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false })];
    renderWithToast(
      <CardInspector card={{ ...CARD, origin_title: 'Etagère' }} quests={quests} materials={[]} onClose={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: 'Régénérer toute la carte' })).toBeInTheDocument();
  });

  it('absent si au moins une quête cochée', () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: true })];
    renderWithToast(
      <CardInspector card={{ ...CARD, origin_title: 'Etagère' }} quests={quests} materials={[]} onClose={vi.fn()} />
    );
    expect(screen.queryByRole('button', { name: 'Régénérer toute la carte' })).not.toBeInTheDocument();
  });

  it('absent si origin_title null (carte pré-migration)', () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false })];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Régénérer toute la carte' })).not.toBeInTheDocument();
  });

  it('D6 (#156) : clic → confirmation explicite, rien n’est régénéré avant validation', async () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false })];
    renderWithToast(
      <CardInspector card={{ ...CARD, origin_title: 'Etagère' }} quests={quests} materials={[]} onClose={vi.fn()} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Régénérer toute la carte' }));

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Régénérer toute la carte ?');
    expect(dialog).toHaveTextContent(
      'Nom, lore, quêtes, matériel et illustrations seront remplacés. Tes modifications de quêtes seront perdues. Le journal photo est conservé.'
    );
    expect(regenerateCard).not.toHaveBeenCalled();
  });

  it('D6 (#156) : annuler la confirmation ne régénère rien', async () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false })];
    renderWithToast(
      <CardInspector card={{ ...CARD, origin_title: 'Etagère' }} quests={quests} materials={[]} onClose={vi.fn()} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Régénérer toute la carte' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(regenerateCard).not.toHaveBeenCalled();
  });

  it('confirmer → appelle regenerateCard, toast succès puis onClose', async () => {
    (regenerateCard as unknown as Mock).mockResolvedValue({});
    const onClose = vi.fn();
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false })];
    renderWithToast(
      <CardInspector card={{ ...CARD, origin_title: 'Etagère' }} quests={quests} materials={[]} onClose={onClose} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Régénérer toute la carte' }));
    await userEvent.click(screen.getByRole('button', { name: 'Régénérer' }));

    expect(regenerateCard).toHaveBeenCalledWith('card-1');
    expect(await screen.findByRole('status')).toHaveTextContent('Carte régénérée');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('échec → message d’erreur affiché, onClose pas appelé', async () => {
    (regenerateCard as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données (carte)' });
    const onClose = vi.fn();
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1', is_completed: false })];
    renderWithToast(
      <CardInspector card={{ ...CARD, origin_title: 'Etagère' }} quests={quests} materials={[]} onClose={onClose} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Régénérer toute la carte' }));
    await userEvent.click(screen.getByRole('button', { name: 'Régénérer' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données (carte)');
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('CardInspector — holo de l’aperçu (issues #111 puis #153, PR b)', () => {
  const previewArticle = () =>
    within(screen.getByRole('dialog', { name: /^Inspecteur/ })).getAllByRole('article', { hidden: true })[0];

  function renderUr() {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1' })];
    renderWithToast(
      <CardInspector card={{ ...CARD, rarity: 'UR' }} quests={quests} materials={[]} onClose={vi.fn()} />
    );
  }

  it('l’aperçu est en holo vivant (démonstration répétée) et le lore est clampé à 2 lignes', () => {
    renderUr();
    const article = previewArticle();
    expect(article.className).toMatch(/holoLive/);
    expect(article.className).not.toMatch(/holoInteractive/);
    expect(article.style.getPropertyValue('--lore-lines')).toBe('2');
    expect(article).not.toHaveAttribute('data-holo-paused');
  });

  it('« Retourner la carte » suspend la démonstration ; « Revenir » la reprend', async () => {
    renderUr();
    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));
    expect(previewArticle()).toHaveAttribute('data-holo-paused', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Retourner la carte' }));
    expect(previewArticle()).not.toHaveAttribute('data-holo-paused');
  });

  it('le plein écran ouvert suspend la démonstration de l’aperçu', async () => {
    renderUr();
    await userEvent.click(screen.getByRole('button', { name: /^Agrandir/ }));
    // Deux articles coexistent : l'aperçu (dans l'inspecteur) et celui du plein écran.
    expect(previewArticle()).toHaveAttribute('data-holo-paused', 'true');
    const fullscreen = within(screen.getByRole('dialog', { name: /^Vue plein écran/ })).getByRole('article', { hidden: true });
    expect(fullscreen.className).toMatch(/holoInteractive/);
    expect(fullscreen).not.toHaveAttribute('data-holo-paused');
  });
});

describe('CardInspector — suppression par le menu de la fiche (RG-06, #192 #193)', () => {
  async function openDelete() {
    await userEvent.click(screen.getByRole('button', { name: 'Actions de la carte' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Supprimer…' }));
  }

  it('carte HAND → ni menu « Actions de la carte » ni « Supprimer… »', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Actions de la carte' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Supprimer/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Supprimer…' })).not.toBeInTheDocument();
  });

  it.each([
    ['ARCHIVED', 'Achevée'],
    ['DECK', 'Gelée'],
  ] as const)('carte %s → menu, « Supprimer… », confirmation, deleteCard après validation, toast', async (status, name) => {
    renderWithToast(<CardInspector card={{ ...CARD, status, name_base: name }} quests={[]} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument();

    await openDelete();
    expect(screen.getByRole('alertdialog', { name: `Supprimer ${name} ?` })).toBeInTheDocument();
    expect(deleteCard).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));
    expect(deleteCard).toHaveBeenCalledWith('card-1');
    expect(await screen.findByText('Carte supprimée')).toBeInTheDocument();
  });

  it('annuler la confirmation ne supprime rien, le focus revient au menu', async () => {
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={[]} materials={[]} onClose={vi.fn()} />);

    await openDelete();
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(deleteCard).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Actions de la carte' })).toHaveFocus();
  });

  it('échec de suppression → message d’erreur affiché, inspecteur ouvert', async () => {
    (deleteCard as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={[]} materials={[]} onClose={vi.fn()} />);

    await openDelete();
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
    expect(screen.getByRole('dialog', { name: /Inspecteur/ })).toBeInTheDocument();
  });

  it('Échap menu ouvert → seul le menu se ferme, focus au déclencheur (Review Focus 3)', async () => {
    const onClose = vi.fn();
    renderWithToast(<CardInspector card={{ ...CARD, status: 'DECK' }} quests={[]} materials={[]} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Actions de la carte' }));
    expect(screen.getByRole('menu', { name: 'Actions de la carte' })).toBeInTheDocument();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Actions de la carte' }));
  });

  it('photoCount → la confirmation annonce les photos du journal', async () => {
    renderWithToast(
      <CardInspector card={{ ...CARD, status: 'DECK' }} quests={[]} materials={[]} onClose={vi.fn()} photoCount={2} />
    );
    await openDelete();
    expect(screen.getByRole('alertdialog')).toHaveTextContent('ses 2 photos du journal');
  });
});

describe('célébration de stade — hausse uniquement (RG-19)', () => {
  it('décocher la 4e quête (Nv1 → Base) ne joue aucune célébration', () => {
    vi.useFakeTimers();
    const quests = Array.from({ length: 6 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: i < 4 })
    );
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    act(() => { fireEvent.click(screen.getByRole('checkbox', { name: 'Q1' })); });
    expect(document.body.querySelector('[class*="celebrateStage"]')).toBeNull();
    vi.useRealTimers();
  });

  it('montée puis rétrogradation immédiate : la classe de stade est retirée, une nouvelle montée la rejoue', () => {
    vi.useFakeTimers();
    const make = (done: number) =>
      Array.from({ length: 6 }, (_, i) =>
        quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: i < done })
      );
    const ui = (done: number) => (
      <ToastProvider>
        <CardInspector card={CARD} quests={make(done)} materials={[]} onClose={vi.fn()} />
      </ToastProvider>
    );
    const { rerender } = render(ui(3));
    rerender(ui(4));
    expect(document.body.querySelector('[class*="celebrateStage"]')).not.toBeNull();
    rerender(ui(3));
    expect(document.body.querySelector('[class*="celebrateStage"]')).toBeNull();
    rerender(ui(4));
    expect(document.body.querySelector('[class*="celebrateStage"]')).not.toBeNull();
    vi.useRealTimers();
  });

  it('cocher la 4e quête (Base → Nv1) joue la célébration de stade', () => {
    vi.useFakeTimers();
    const quests = Array.from({ length: 6 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: i < 3 })
    );
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    act(() => { fireEvent.click(screen.getByRole('checkbox', { name: 'Q4' })); });
    expect(document.body.querySelector('[class*="celebrateStage"]')).not.toBeNull();
    vi.useRealTimers();
  });
});

it('onCompleted reçoit les quêtes finales (toutes cochées) quand la coche finale est acceptée', async () => {
  const onCompleted = vi.fn();
  const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Seule', is_completed: false })];
  renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} onCompleted={onCompleted} />);
  await act(async () => {
    fireEvent.click(screen.getByRole('checkbox', { name: 'Seule' }));
  });
  expect(onCompleted).toHaveBeenCalledWith([expect.objectContaining({ id: 'q1', is_completed: true })]);
});

it('onCompleted reçoit les quêtes finales quand la dernière sous-étape est cochée', async () => {
  const onCompleted = vi.fn();
  const quests = [
    quest({ id: 'q1', sequence_order: 1, title: 'Seule', steps: [step({ id: 's1', sequence_order: 1, label: 'Étape' })] }),
  ];
  renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} onCompleted={onCompleted} />);
  await act(async () => {
    fireEvent.click(screen.getByRole('checkbox', { name: 'Étape' }));
  });
  expect(onCompleted).toHaveBeenCalledWith([
    expect.objectContaining({
      id: 'q1',
      is_completed: true,
      steps: [expect.objectContaining({ id: 's1', is_completed: true })],
    }),
  ]);
});

describe('édition des quêtes (RG-19, issue #158)', () => {
  const two = () => [
    quest({ id: 'q1', sequence_order: 1, title: 'Quête A' }),
    quest({ id: 'q2', sequence_order: 2, title: 'Quête B' }),
  ];

  it('bouton « Modifier » visible en HAND, absent en ARCHIVED', () => {
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Modifier les quêtes' })).toBeInTheDocument();
    cleanup();
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={two()} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Modifier les quêtes' })).toBeNull();
  });

  it('mode édition : coches visibles mais désactivées, « Terminé » rend le focus au bouton Modifier', () => {
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    const checks = screen.getAllByRole('checkbox');
    expect(checks.map(cb => cb.getAttribute('aria-label'))).toEqual(['Quête 1 terminée', 'Quête 2 terminée']);
    for (const cb of checks) expect(cb).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Titre de la quête 1' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Terminé' }));
    expect(screen.getByRole('button', { name: 'Modifier les quêtes' })).toHaveFocus();
  });

  it('ajouter une quête appelle addQuest(cardId, titre), l’affiche aussitôt et la retire si le serveur refuse', async () => {
    let resolveAdd!: (r: { error?: string }) => void;
    (addQuest as unknown as Mock).mockImplementation(
      () => new Promise(resolve => { resolveAdd = resolve; })
    );
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une quête' }));
    const draft = screen.getByRole('textbox', { name: 'Nouvelle quête' });
    fireEvent.change(draft, { target: { value: 'Peindre' } });
    await act(async () => {
      fireEvent.keyDown(draft, { key: 'Enter' });
    });
    expect(addQuest).toHaveBeenCalledWith('card-1', 'Peindre');
    // Affichage optimiste avant la réponse serveur.
    expect(screen.getByDisplayValue('Peindre')).toBeInTheDocument();

    await act(async () => {
      resolveAdd({ error: 'Erreur base de données' });
    });
    // Fin de transition : retour à l'état serveur (rollback) + toast.
    expect(screen.queryByDisplayValue('Peindre')).toBeNull();
    expect(screen.getByText('Modification non enregistrée — réessaie.')).toBeInTheDocument();
  });

  it('Server Action qui rejette (réseau coupé) → toast générique, aucune exception', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    (addQuest as unknown as Mock).mockRejectedValue(new Error('Failed to fetch'));
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une quête' }));
    const draft = screen.getByRole('textbox', { name: 'Nouvelle quête' });
    fireEvent.change(draft, { target: { value: 'Peindre' } });
    await act(async () => {
      fireEvent.keyDown(draft, { key: 'Enter' });
    });
    expect(screen.getByText('Modification non enregistrée — réessaie.')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Peindre')).toBeNull();
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('focus : supprimer une sous-étape place le focus sur « + Sous-étape » de sa quête', async () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Première' }),
      quest({
        id: 'q2', sequence_order: 2, title: 'Avec étapes',
        steps: [step({ id: 's1', quest_id: 'q2', sequence_order: 1, label: 'Un' }), step({ id: 's2', quest_id: 'q2', sequence_order: 2, label: 'Deux' })],
      }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    // Promesse différée : sous act, une Server Action déjà résolue termine la
    // transition avant le commit de l'état optimiste — on observe donc l'état
    // intermédiaire (sous-étape retirée) comme dans le navigateur.
    let resolveDelete!: (r: { error?: string }) => void;
    (deleteQuestStep as unknown as Mock).mockImplementation(
      () => new Promise(resolve => { resolveDelete = resolve; })
    );
    const trash = screen.getByRole('button', { name: 'Supprimer la sous-étape « Un »' });
    trash.focus();
    await act(async () => {
      fireEvent.click(trash);
    });
    expect(screen.queryByRole('button', { name: 'Supprimer la sous-étape « Un »' })).toBeNull();
    const trigger = screen.getByRole('button', { name: 'Ajouter une sous-étape à la quête 2' });
    expect(trigger).toHaveFocus();
    await act(async () => {
      resolveDelete({});
    });
    expect(trigger).toHaveFocus();
  });

  it('focus : suppression de quête confirmée → focus sur « + Ajouter une quête »', async () => {
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    let resolveDelete!: (r: { error?: string }) => void;
    (deleteQuest as unknown as Mock).mockImplementation(
      () => new Promise(resolve => { resolveDelete = resolve; })
    );
    const trash = screen.getByRole('button', { name: 'Supprimer la quête « Quête B »' });
    trash.focus();
    fireEvent.click(trash);
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    });
    expect(screen.queryByRole('button', { name: 'Supprimer la quête « Quête B »' })).toBeNull();
    const trigger = screen.getByRole('button', { name: '+ Ajouter une quête' });
    expect(trigger).toHaveFocus();
    await act(async () => {
      resolveDelete({});
    });
    expect(trigger).toHaveFocus();
  });

  it('premier clic après un commit au blur : « + Sous-étape » répond malgré la transition en cours', async () => {
    let resolveUpdate!: (r: { error?: string }) => void;
    (updateQuest as unknown as Mock).mockImplementation(
      () => new Promise(resolve => { resolveUpdate = resolve; })
    );
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    const title = screen.getByRole('textbox', { name: 'Titre de la quête 1' });
    fireEvent.change(title, { target: { value: 'Poncer' } });
    // Le blur (causé par le clic à venir) démarre la Server Action : elle reste en attente.
    await act(async () => {
      fireEvent.blur(title);
    });
    expect(updateQuest).toHaveBeenCalledWith('q1', 'card-1', 'Poncer', 'détail');
    const addStep = screen.getByRole('button', { name: 'Ajouter une sous-étape à la quête 1' });
    expect(addStep).toBeEnabled();
    expect(addStep).not.toHaveAttribute('aria-disabled');
    fireEvent.click(addStep);
    expect(screen.getByRole('textbox', { name: 'Nouvelle sous-étape' })).toHaveFocus();
    await act(async () => {
      resolveUpdate({});
    });
  });

  it('focus : confirmation annulée → focus rendu au bouton 🗑', () => {
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    const trash = screen.getByRole('button', { name: 'Supprimer la quête « Quête B »' });
    trash.focus();
    fireEvent.click(trash);
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(trash).toHaveFocus();
  });

  it('suppression finale refusée : célébration annulée, une montée ultérieure est de nouveau célébrée', async () => {
    vi.useFakeTimers();
    (deleteQuest as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    const make = (done: number, total: number) =>
      Array.from({ length: total }, (_, i) =>
        quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: i < done })
      );
    const ui = (done: number, total: number) => (
      <ToastProvider>
        <CardInspector card={CARD} quests={make(done, total)} materials={[]} onClose={vi.fn()} />
      </ToastProvider>
    );
    const { rerender } = render(ui(4, 5));
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la quête « Q5 »' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Terminer le projet ?');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Supprimer et terminer' }));
    });
    expect(screen.getByText('Modification non enregistrée — réessaie.')).toBeInTheDocument();
    expect(document.body.querySelector('[class*="celebrateComplete"]')).toBeNull();

    rerender(ui(3, 6));
    rerender(ui(4, 6));
    expect(document.body.querySelector('[class*="celebrateStage"]')).not.toBeNull();
    vi.useRealTimers();
  });

  it('supprimer une quête demande confirmation (texte de la fiche) puis appelle deleteQuest', async () => {
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la quête « Quête B »' }));
    // ConfirmDialog expose role="alertdialog" (components/ui/ConfirmDialog.tsx).
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Supprimer la quête ?');
    expect(screen.getByRole('alertdialog')).toHaveTextContent('« Quête B » sera supprimée.');
    expect(deleteQuest).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    });
    expect(deleteQuest).toHaveBeenCalledWith('q2', 'card-1');
  });

  it('annuler la confirmation n’appelle rien', () => {
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la quête « Quête B »' }));
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(deleteQuest).not.toHaveBeenCalled();
  });

  it('suppression qui archive : confirmation « Terminer le projet ? », célébration complète, onCompleted(quêtes finales)', async () => {
    vi.useFakeTimers();
    (deleteQuest as unknown as Mock).mockResolvedValue({ archived: true });
    const onCompleted = vi.fn();
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Faite', is_completed: true }),
      quest({ id: 'q2', sequence_order: 2, title: 'Inutile' }),
    ];
    renderWithToast(
      <CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} onCompleted={onCompleted} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la quête « Inutile »' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Terminer le projet ?');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Supprimer et terminer' }));
    });
    expect(document.body.querySelector('[class*="celebrateComplete"]')).not.toBeNull();
    expect(onCompleted).toHaveBeenCalledWith([expect.objectContaining({ id: 'q1', is_completed: true })]);
    vi.useRealTimers();
  });

  it('suppression d’une sous-étape sans effet de stade : immédiate, sans dialogue', async () => {
    const quests = [
      quest({
        id: 'q1', sequence_order: 1, title: 'Avec étapes',
        steps: [step({ id: 's1', sequence_order: 1, label: 'Un' }), step({ id: 's2', sequence_order: 2, label: 'Deux' })],
      }),
      quest({ id: 'q2', sequence_order: 2, title: 'Autre' }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Supprimer la sous-étape « Un »' }));
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(deleteQuestStep).toHaveBeenCalledWith('s1', 'q1', 'card-1');
  });

  it('échec serveur → toast « Modification non enregistrée — réessaie. »', async () => {
    (addQuest as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une quête' }));
    const draft = screen.getByRole('textbox', { name: 'Nouvelle quête' });
    fireEvent.change(draft, { target: { value: 'X' } });
    await act(async () => {
      fireEvent.keyDown(draft, { key: 'Enter' });
    });
    expect(await screen.findByText('Modification non enregistrée — réessaie.')).toBeInTheDocument();
  });

  it('refus NOT_IN_HAND → toast dédié', async () => {
    (addQuest as unknown as Mock).mockResolvedValue({ error: "Cette carte n'est plus dans l'Exposition." });
    renderWithToast(<CardInspector card={CARD} quests={two()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une quête' }));
    const draft = screen.getByRole('textbox', { name: 'Nouvelle quête' });
    fireEvent.change(draft, { target: { value: 'X' } });
    await act(async () => {
      fireEvent.keyDown(draft, { key: 'Enter' });
    });
    expect(await screen.findByText("Cette carte n'est plus dans l'Exposition.")).toBeInTheDocument();
  });
});

describe('RG-20 — bouton « Générer le stade »', () => {
  const four = () => Array.from({ length: 4 }, (_, i) => quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}` }));

  it('ancienne carte à 4 quêtes sans Nv1 → bouton, appel generateMissingStage', async () => {
    renderWithToast(<CardInspector card={{ ...CARD, name_nv1: null }} quests={four()} materials={[]} onClose={vi.fn()} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Générer le stade (Nv. 1)' }));
    });
    expect(generateMissingStage).toHaveBeenCalledWith('card-1', 'nv1');
  });

  it('carte récente (name_nv1 présent) → pas de bouton', () => {
    renderWithToast(<CardInspector card={{ ...CARD, name_nv1: 'N1' }} quests={four()} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Générer le stade/ })).toBeNull();
  });

  it('échec → message role=alert, bouton toujours là', async () => {
    (generateMissingStage as unknown as Mock).mockResolvedValue({ error: 'Génération du stade indisponible — réessaie plus tard.' });
    renderWithToast(<CardInspector card={{ ...CARD, name_nv1: null }} quests={four()} materials={[]} onClose={vi.fn()} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Générer le stade (Nv. 1)' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Génération du stade indisponible — réessaie plus tard.');
    expect(screen.getByRole('button', { name: 'Générer le stade (Nv. 1)' })).toBeInTheDocument();
  });

  it('Server Action qui rejette (timeout, réseau) → message role=alert, aucune exception', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    (generateMissingStage as unknown as Mock).mockRejectedValue(new Error('FUNCTION_INVOCATION_TIMEOUT'));
    renderWithToast(<CardInspector card={{ ...CARD, name_nv1: null }} quests={four()} materials={[]} onClose={vi.fn()} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Générer le stade (Nv. 1)' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Génération du stade indisponible — réessaie plus tard.');
    expect(screen.getByRole('button', { name: 'Générer le stade (Nv. 1)' })).not.toBeDisabled();
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});

describe('RG-22 — carte assoupie (issue #160)', () => {
  const quests = [quest({ id: 'q1', sequence_order: 1, title: 'Q1' })];

  it('encart et bouton « Remiser la carte » pour une carte assoupie', () => {
    const onRemiser = vi.fn();
    renderWithToast(
      <CardInspector card={CARD} quests={quests} materials={[]} onClose={() => {}} dormantDays={21} onRemiser={onRemiser} />
    );

    expect(screen.getByText('Aucune activité depuis 21 jours. La remiser libère une place dans l’Exposition.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remiser la carte' }));
    expect(onRemiser).toHaveBeenCalledTimes(1);
  });

  it('carte active (pas de dormantDays) → pas d’encart', () => {
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={() => {}} onRemiser={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Remiser la carte' })).not.toBeInTheDocument();
  });

  it('carte hors HAND → pas d’encart même avec dormantDays', () => {
    renderWithToast(
      <CardInspector card={{ ...CARD, status: 'DECK' }} quests={quests} materials={[]} onClose={() => {}} dormantDays={21} onRemiser={() => {}} />
    );
    expect(screen.queryByRole('button', { name: 'Remiser la carte' })).not.toBeInTheDocument();
  });
});

describe('Journal photo (RG-23, issue #161)', () => {
  it('onglets « Quêtes » (ouvert par défaut) et « Journal (n) »', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} photoCount={3} />);

    const tabs = within(screen.getByRole('tablist', { name: 'Contenu de la carte' })).getAllByRole('tab');
    expect(tabs.map(t => t.textContent)).toEqual(['Quêtes', 'Journal (3)']);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('region', { name: 'Quêtes' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Matériaux' })).toBeInTheDocument();
  });

  it('ouvrir Journal masque quêtes et matériel et charge le journal', async () => {
    const { listCardPhotos } = await import('@/lib/journal-actions');
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Journal (0)' }));

    expect(screen.queryByRole('region', { name: 'Quêtes' })).not.toBeInTheDocument();
    expect(await screen.findByText("Aucune photo. Garde une trace de l'avancement.")).toBeInTheDocument();
    expect(listCardPhotos).toHaveBeenCalledWith('card-1');
    expect(screen.getByLabelText('Ajouter des photos')).toBeInTheDocument();
  });

  it('revenir sur Quêtes garde le journal monté : rouvrir ne recharge pas', async () => {
    const { listCardPhotos } = await import('@/lib/journal-actions');
    (listCardPhotos as Mock).mockClear();
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);

    // Paresseux : pas monté avant la première ouverture.
    expect(listCardPhotos).not.toHaveBeenCalled();
    expect(document.getElementById('inspector-panel-journal')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Journal (0)' }));
    expect(await screen.findByLabelText('Ajouter des photos')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Quêtes' }));
    expect(screen.getByRole('region', { name: 'Quêtes' })).toBeInTheDocument();
    const panel = document.getElementById('inspector-panel-journal');
    expect(panel).not.toBeNull();
    expect(panel).toHaveAttribute('hidden');
    expect(panel).toContainElement(screen.getByLabelText('Ajouter des photos', { selector: 'input' }));

    fireEvent.click(screen.getByRole('tab', { name: 'Journal (0)' }));
    expect(panel).not.toHaveAttribute('hidden');
    expect(listCardPhotos).toHaveBeenCalledTimes(1);
  });

  it('carte ARCHIVED (Panthéon) : ajout autorisé (exception RG-06)', async () => {
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={[]} materials={[]} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Journal (0)' }));

    expect(await screen.findByLabelText('Ajouter des photos')).toBeInTheDocument();
  });

  it('suppression d’une carte ARCHIVED : la confirmation annonce les photos', async () => {
    renderWithToast(
      <CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={[]} materials={[]} onClose={vi.fn()} photoCount={2} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Actions de la carte' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Supprimer…' }));

    expect(screen.getByRole('alertdialog')).toHaveTextContent('ainsi que ses 2 photos du journal.');
  });

  it('#177 : la carte quitte la liste (archivée) → « Journal (n) » garde le dernier nombre connu', () => {
    const { rerender } = renderWithToast(
      <CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} photoCount={3} />
    );
    expect(screen.getByRole('tab', { name: 'Journal (3)' })).toBeInTheDocument();

    rerender(
      <ToastProvider>
        <CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={[]} materials={[]} onClose={vi.fn()} photoCount={undefined} />
      </ToastProvider>
    );

    expect(screen.getByRole('tab', { name: 'Journal (3)' })).toBeInTheDocument();
  });

  it('#177 : un nouveau nombre connu remplace l’ancien', () => {
    const { rerender } = renderWithToast(
      <CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} photoCount={3} />
    );
    rerender(
      <ToastProvider>
        <CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} photoCount={4} />
      </ToastProvider>
    );
    expect(screen.getByRole('tab', { name: 'Journal (4)' })).toBeInTheDocument();
  });
});

describe('Dodojo — menu « ⋯ » et badge (RG-25, issue #151)', () => {
  const DODOJO = { status: 'connected' as const, url: 'https://dodojo.vercel.app' };
  const quests = () => [
    quest({ id: 'q1', sequence_order: 1, title: 'Poser le carrelage' }),
    quest({ id: 'q2', sequence_order: 2, title: 'Peindre', is_completed: true }),
    quest({
      id: 'q3', sequence_order: 3, title: 'Monter le meuble', dodojo_task_id: 't3', dodojo_sent_at: '2026-10-15T08:00:00.000Z',
      steps: [
        step({ id: 's1', quest_id: 'q3', sequence_order: 1, label: 'Déballer', dodojo_task_id: 't-s1' }),
        step({ id: 's2', quest_id: 'q3', sequence_order: 2, label: 'Visser', is_completed: true }),
      ],
    }),
  ];

  it('connecté : un menu par élément non coché, aucun sur un élément coché', () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={DODOJO} />);
    expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions : Monter le meuble' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions : Déballer' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions : Peindre' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions : Visser' })).not.toBeInTheDocument();
  });

  it('élément envoyé : badge « Dans Dodojo » et entrée « Renvoyer »', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={DODOJO} />);
    expect(screen.getAllByText('Dans Dodojo')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Actions : Monter le meuble' }));
    expect(screen.getByRole('menuitem', { name: 'Renvoyer vers Dodojo' })).toBeInTheDocument();
  });

  it.each([
    ['sans prop dodojo', undefined],
    ['connexion absente', { status: 'absent' as const, url: 'https://dodojo.vercel.app' }],
  ])('%s → aucun menu Dodojo, entrée découpage seule sur la quête éligible', async (_label, dodojo) => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={dodojo} />);
    expect(screen.queryByRole('button', { name: 'Actions : Monter le meuble' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions : Déballer' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Actions : Poser le carrelage' }));
    expect(screen.getAllByRole('menuitem').map(el => el.textContent)).toEqual([SPLIT_MESSAGES.menuEntry]);
  });

  it('carte hors HAND → aucun menu', () => {
    renderWithToast(
      <CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={DODOJO} />
    );
    expect(screen.queryByRole('button', { name: /^Actions :/ })).not.toBeInTheDocument();
  });

  it('quête cochée synchronisée : badge « Coché via Dodojo » à la place de « Dans Dodojo »', () => {
    renderWithToast(
      <CardInspector
        card={CARD}
        quests={[quest({ id: 'q1', sequence_order: 1, title: 'Peindre', is_completed: true, dodojo_task_id: 't1', synced_from_dodojo_at: '2026-10-15T21:00:00.000Z' })]}
        materials={[]}
        onClose={vi.fn()}
        dodojo={DODOJO}
      />
    );
    expect(screen.getByText('Coché via Dodojo')).toBeInTheDocument();
    expect(screen.queryByText('Dans Dodojo')).not.toBeInTheDocument();
  });

  it('sous-étape cochée synchronisée : badge « Coché via Dodojo »', () => {
    renderWithToast(
      <CardInspector
        card={CARD}
        quests={[
          quest({
            id: 'q1', sequence_order: 1, title: 'Monter', is_completed: false,
            steps: [
              step({ id: 's1', quest_id: 'q1', sequence_order: 1, label: 'Visser', is_completed: true, dodojo_task_id: 't-s1', synced_from_dodojo_at: '2026-10-15T21:00:00.000Z' }),
              step({ id: 's2', quest_id: 'q1', sequence_order: 2, label: 'Déballer', dodojo_task_id: 't-s2' }),
            ],
          }),
        ]}
        materials={[]}
        onClose={vi.fn()}
        dodojo={DODOJO}
      />
    );
    expect(screen.getAllByText('Coché via Dodojo')).toHaveLength(1);
    expect(screen.getAllByText('Dans Dodojo')).toHaveLength(1);
  });

  it('quête décochée envoyée (marqueur de synchro périmé) : toujours « Dans Dodojo »', () => {
    renderWithToast(
      <CardInspector
        card={CARD}
        quests={[quest({ id: 'q1', sequence_order: 1, title: 'Peindre', is_completed: false, dodojo_task_id: 't1', synced_from_dodojo_at: '2026-10-15T21:00:00.000Z' })]}
        materials={[]}
        onClose={vi.fn()}
        dodojo={DODOJO}
      />
    );
    expect(screen.getByText('Dans Dodojo')).toBeInTheDocument();
    expect(screen.queryByText('Coché via Dodojo')).not.toBeInTheDocument();
  });

  it('à reconnecter → menu visible', () => {
    renderWithToast(
      <CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={{ ...DODOJO, status: 'reconnect' }} />
    );
    expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toBeInTheDocument();
  });
});

describe('Découpage IA (RG-24, issue #162)', () => {
  const DODOJO = { status: 'connected' as const, url: 'https://dodojo.vercel.app' };
  const quests = () => [
    quest({ id: 'q1', sequence_order: 1, title: 'Poser le carrelage' }),
    quest({ id: 'q2', sequence_order: 2, title: 'Peindre', is_completed: true }),
    quest({
      id: 'q3', sequence_order: 3, title: 'Monter le meuble',
      steps: [step({ id: 's1', quest_id: 'q3', sequence_order: 1, label: 'Déballer' })],
    }),
    quest({ id: 'q4', sequence_order: 4, title: 'Joints', dodojo_task_id: 't4', dodojo_sent_at: '2026-10-15T08:00:00.000Z' }),
  ];
  const trigger = (title: string) => screen.getByRole('button', { name: `Actions : ${title}` });

  async function openSplit(title = 'Poser le carrelage') {
    await userEvent.click(trigger(title));
    await userEvent.click(screen.getByRole('menuitem', { name: SPLIT_MESSAGES.menuEntry }));
  }

  it('entrée visible seulement sur une quête éligible (non cochée, sans sous-étape)', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Actions : Peindre' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions : Monter le meuble' })).not.toBeInTheDocument();
    await userEvent.click(trigger('Poser le carrelage'));
    expect(screen.getByRole('menuitem', { name: SPLIT_MESSAGES.menuEntry })).toBeInTheDocument();
  });

  it('Dodojo connecté : « Découper avec l’IA » puis l’entrée Dodojo dans le même menu ; quête à sous-étapes : Dodojo seul', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={DODOJO} />);
    await userEvent.click(trigger('Poser le carrelage'));
    expect(screen.getAllByRole('menuitem').map(el => el.textContent)).toEqual([SPLIT_MESSAGES.menuEntry, 'Envoyer vers Dodojo']);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(trigger('Monter le meuble'));
    expect(screen.getAllByRole('menuitem').map(el => el.textContent)).toEqual(['Envoyer vers Dodojo']);
  });

  it.each(['DECK', 'ARCHIVED'] as const)('carte %s → aucune entrée', status => {
    renderWithToast(<CardInspector card={{ ...CARD, status }} quests={quests()} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /^Actions :/ })).not.toBeInTheDocument();
  });

  it('id temporaire (tmp-) → aucune entrée', () => {
    renderWithToast(
      <CardInspector card={CARD} quests={[quest({ id: 'tmp-1', sequence_order: 1, title: 'Nouvelle' })]} materials={[]} onClose={vi.fn()} />
    );
    expect(screen.queryByRole('button', { name: 'Actions : Nouvelle' })).not.toBeInTheDocument();
  });

  it('choisir l’entrée → prévisualisation sous la quête, requête lancée, « ⋯ » désactivé', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    await openSplit();
    expect(screen.getByRole('region', { name: 'Découpage de « Poser le carrelage »' })).toBeInTheDocument();
    await waitFor(() => expect(requestQuestSplit).toHaveBeenCalledWith('q1', 'card-1', expect.any(AbortSignal)));
    expect(trigger('Poser le carrelage')).toBeDisabled();
  });

  it('Annuler → prévisualisation fermée, focus rendu au bouton « ⋯ », rien n’est écrit', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    await openSplit();
    await userEvent.click(await screen.findByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('region', { name: /^Découpage de/ })).not.toBeInTheDocument();
    expect(trigger('Poser le carrelage')).toHaveFocus();
    expect(splitQuest).not.toHaveBeenCalled();
  });

  it('Valider → splitQuest, prévisualisation fermée, toast « Quête découpée »', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    await openSplit();
    await userEvent.click(await screen.findByRole('button', { name: 'Valider' }));
    expect(splitQuest).toHaveBeenCalledWith('q1', 'card-1', ['Poncer le mur', 'Poser la colle']);
    expect(await screen.findByText(SPLIT_MESSAGES.saved)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^Découpage de/ })).not.toBeInTheDocument();
  });

  it('Valider → focus sur la ligne de la quête, qui survit à la disparition du menu « ⋯ »', async () => {
    const { rerender } = renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    await openSplit();
    await userEvent.click(await screen.findByRole('button', { name: 'Valider' }));
    // Revalidation : la quête a désormais des sous-étapes, son menu disparaît (sans Dodojo).
    const split = quests().map(q =>
      q.id === 'q1'
        ? { ...q, steps: [step({ id: 's9', quest_id: 'q1', sequence_order: 1, label: 'Poncer le mur' })] }
        : q
    );
    rerender(
      <ToastProvider>
        <CardInspector card={CARD} quests={split} materials={[]} onClose={vi.fn()} />
      </ToastProvider>
    );
    expect(screen.queryByRole('button', { name: 'Actions : Poser le carrelage' })).not.toBeInTheDocument();
    await waitFor(() => expect(document.getElementById('inspector-quest-q1')).toHaveFocus());
  });

  it('clic sur l’onglet « Quêtes » déjà actif → prévisualisation conservée, une seule requête', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    await openSplit();
    await waitFor(() => expect(requestQuestSplit).toHaveBeenCalledTimes(1));
    const tabs = within(screen.getByRole('tablist', { name: 'Contenu de la carte' }));
    await userEvent.click(tabs.getByRole('tab', { name: 'Quêtes' }));
    expect(screen.getByRole('region', { name: 'Découpage de « Poser le carrelage »' })).toBeInTheDocument();
    expect(requestQuestSplit).toHaveBeenCalledTimes(1);
  });

  it('quête dans Dodojo → avertissement dans la prévisualisation', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={DODOJO} />);
    await openSplit('Joints');
    expect(screen.getByText(SPLIT_MESSAGES.dodojoWarning)).toBeInTheDocument();
  });

  it('envoi Dodojo en cours sur la quête → toast, aucune prévisualisation ni requête', async () => {
    (isQuestSendingToDodojo as unknown as Mock).mockReturnValue(true);
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} dodojo={DODOJO} />);
    await openSplit();
    expect(await screen.findByText(SPLIT_MESSAGES.dodojoBusy)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^Découpage de/ })).not.toBeInTheDocument();
    expect(requestQuestSplit).not.toHaveBeenCalled();
  });

  it('une seule prévisualisation à la fois : en ouvrir une autre ferme la première', async () => {
    const twoEligible = [
      quest({ id: 'q1', sequence_order: 1, title: 'Poser le carrelage' }),
      quest({ id: 'q5', sequence_order: 2, title: 'Poncer' }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={twoEligible} materials={[]} onClose={vi.fn()} />);
    await openSplit('Poser le carrelage');
    await userEvent.click(await screen.findByRole('button', { name: 'Annuler' }));
    await openSplit('Poncer');
    expect(screen.getAllByRole('region', { name: /^Découpage de/ })).toHaveLength(1);
    expect(screen.getByRole('region', { name: 'Découpage de « Poncer »' })).toBeInTheDocument();
  });

  it('aller-retour par l’onglet Journal → la prévisualisation ne revient pas, une seule requête', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    await openSplit();
    await waitFor(() => expect(requestQuestSplit).toHaveBeenCalledTimes(1));
    const tabs = within(screen.getByRole('tablist', { name: 'Contenu de la carte' }));
    await userEvent.click(tabs.getByRole('tab', { name: /Journal/ }));
    await userEvent.click(tabs.getByRole('tab', { name: 'Quêtes' }));
    expect(screen.queryByRole('region', { name: /^Découpage de/ })).not.toBeInTheDocument();
    expect(requestQuestSplit).toHaveBeenCalledTimes(1);
  });

  it('quête cochée puis décochée → la prévisualisation ne revient pas', async () => {
    const { rerender } = renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    await openSplit();
    await waitFor(() => expect(requestQuestSplit).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Poser le carrelage' }));
    expect(screen.queryByRole('region', { name: /^Découpage de/ })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Poser le carrelage' })).toHaveFocus();
    const unchecked = quests().map(q => (q.id === 'q1' ? { ...q, is_completed: false } : q));
    rerender(
      <ToastProvider>
        <CardInspector card={CARD} quests={unchecked} materials={[]} onClose={vi.fn()} />
      </ToastProvider>
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Poser le carrelage' }));
    expect(screen.queryByRole('region', { name: /^Découpage de/ })).not.toBeInTheDocument();
    expect(requestQuestSplit).toHaveBeenCalledTimes(1);
  });

  it('passage en mode édition → prévisualisation fermée', async () => {
    renderWithToast(<CardInspector card={CARD} quests={quests()} materials={[]} onClose={vi.fn()} />);
    await openSplit();
    await userEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    await userEvent.click(screen.getByRole('button', { name: 'Terminé' }));
    expect(screen.queryByRole('region', { name: /^Découpage de/ })).not.toBeInTheDocument();
  });
});

describe('Échap imbriqués : seul l’élément ouvert se ferme, jamais l’inspecteur (#187)', () => {
  const eligible = () => [quest({ id: 'q1', sequence_order: 1, title: 'Poser le carrelage' })];

  it('menu « ⋯ » ouvert + Échap → le menu se ferme, onClose n’est pas appelé', async () => {
    const onClose = vi.fn();
    renderWithToast(<CardInspector card={CARD} quests={eligible()} materials={[]} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Actions : Poser le carrelage' }));
    expect(screen.getByRole('menuitem', { name: SPLIT_MESSAGES.menuEntry })).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('édition de quête en cours + Échap → l’édition est annulée, l’inspecteur reste', () => {
    const onClose = vi.fn();
    renderWithToast(<CardInspector card={CARD} quests={eligible()} materials={[]} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une quête' }));
    const draft = screen.getByRole('textbox', { name: 'Nouvelle quête' });

    fireEvent.keyDown(draft, { key: 'Escape' });

    expect(screen.queryByRole('textbox', { name: 'Nouvelle quête' })).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /Inspecteur/ })).toBeInTheDocument();
  });

  it('panneau de découpage ouvert + Échap → le panneau se ferme, onClose n’est pas appelé', async () => {
    const onClose = vi.fn();
    renderWithToast(<CardInspector card={CARD} quests={eligible()} materials={[]} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Actions : Poser le carrelage' }));
    await userEvent.click(screen.getByRole('menuitem', { name: SPLIT_MESSAGES.menuEntry }));
    const panel = await screen.findByRole('region', { name: /^Découpage de/ });

    fireEvent.keyDown(within(panel).getByRole('heading'), { key: 'Escape' });

    expect(screen.queryByRole('region', { name: /^Découpage de/ })).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});

const DECK_CARD: Card = { ...CARD, status: 'DECK', name_base: 'Gelée' };

describe('Réserve — fiche gelée (RG-03, #192)', () => {
  const frozenQuests = () => [
    quest({ id: 'q1', sequence_order: 1, title: 'Sans étape' }),
    quest({
      id: 'q2', sequence_order: 2, title: 'Avec étapes',
      steps: [
        step({ id: 's1', quest_id: 'q2', sequence_order: 1, label: 'Étape 1' }),
        step({ id: 's2', quest_id: 'q2', sequence_order: 2, label: 'Étape 2' }),
      ],
    }),
  ];
  const inspector = () => screen.getByRole('dialog', { name: 'Inspecteur : Gelée' });

  it('toutes les cases sont désactivées ; un clic ne coche rien', () => {
    renderWithToast(<CardInspector card={DECK_CARD} quests={frozenQuests()} materials={[]} onClose={vi.fn()} />);
    const boxes = within(inspector()).getAllByRole('checkbox');
    expect(boxes.length).toBeGreaterThanOrEqual(4);
    for (const box of boxes) expect(box).toBeDisabled();

    fireEvent.click(within(inspector()).getByRole('checkbox', { name: 'Sans étape' }));
    fireEvent.click(within(inspector()).getByRole('checkbox', { name: 'Étape 1' }));
    expect(toggleQuest).not.toHaveBeenCalled();
    expect(toggleQuestStep).not.toHaveBeenCalled();
  });

  it('ni « Modifier les quêtes », ni menu « ⋯ » de quête (Dodojo, découpage)', () => {
    renderWithToast(
      <CardInspector
        card={DECK_CARD}
        quests={frozenQuests()}
        materials={[]}
        onClose={vi.fn()}
        dodojo={{ status: 'connected', url: 'https://dodojo.vercel.app' }}
      />
    );
    expect(screen.queryByRole('button', { name: 'Modifier les quêtes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Actions : / })).not.toBeInTheDocument();
  });

  it('« Régénérer toute la carte » absent en DECK, présent en HAND (Review Focus 5)', () => {
    const { unmount } = renderWithToast(
      <CardInspector card={{ ...DECK_CARD, origin_title: 'Projet' }} quests={frozenQuests()} materials={[]} onClose={vi.fn()} />
    );
    expect(screen.queryByRole('button', { name: 'Régénérer toute la carte' })).not.toBeInTheDocument();
    unmount();

    renderWithToast(
      <CardInspector card={{ ...DECK_CARD, status: 'HAND', origin_title: 'Projet' }} quests={frozenQuests()} materials={[]} onClose={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: 'Régénérer toute la carte' })).toBeInTheDocument();
  });

  it('« Générer l’illustration (Base) » reste proposé sans image (RG-13)', () => {
    renderWithToast(<CardInspector card={DECK_CARD} quests={frozenQuests()} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: "Générer l'illustration (Base)" })).toBeInTheDocument();
  });

  it('10 quêtes, 0 cochée → 3 onglets de stade, Nv. 1 et Nv. 2 désactivés', () => {
    const ten = Array.from({ length: 10 }, (_, i) => quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}` }));
    renderWithToast(<CardInspector card={DECK_CARD} quests={ten} materials={[]} onClose={vi.fn()} />);
    const tabs = within(screen.getByRole('tablist', { name: 'Stade affiché' })).getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).not.toBeDisabled();
    expect(tabs[1]).toBeDisabled();
    expect(tabs[2]).toBeDisabled();
  });

  it('journal consultable sans ajout (RG-23)', async () => {
    const { listCardPhotos } = await import('@/lib/journal-actions');
    renderWithToast(<CardInspector card={DECK_CARD} quests={frozenQuests()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Journal (0)' }));
    await waitFor(() => expect(listCardPhotos).toHaveBeenCalledWith('card-1'));
    expect(await screen.findByText("Aucune photo. Garde une trace de l'avancement.")).toBeInTheDocument();
    expect(screen.queryByLabelText('Ajouter des photos')).not.toBeInTheDocument();
  });
});

describe('Réserve — Exposer depuis la fiche (RG-01, RG-02, #192)', () => {
  const twoQuests = () => [
    quest({ id: 'q1', sequence_order: 1, title: 'Q1' }),
    quest({ id: 'q2', sequence_order: 2, title: 'Q2' }),
  ];
  const FULL_REASON = 'L’Exposition est pleine (5 sur 5) : remise d’abord une carte pour exposer celle-ci.';

  beforeEach(() => {
    (pickCard as unknown as Mock).mockResolvedValue({});
  });

  it('Exposition non pleine → note de gel, « Exposer Gelée » appelle pickCard, toast', async () => {
    renderWithToast(<CardInspector card={DECK_CARD} quests={twoQuests()} materials={[]} onClose={vi.fn()} />);
    const expose = screen.getByRole('button', { name: 'Exposer Gelée' });
    expect(expose).not.toHaveAttribute('aria-disabled');
    expect(expose).not.toBeDisabled();
    expect(screen.getByText(/En Réserve, ses quêtes sont gelées\..*\(0 sur 2\)\./)).toBeInTheDocument();

    await userEvent.click(expose);

    expect(pickCard).toHaveBeenCalledWith('card-1');
    expect(await screen.findByText('Carte exposée en Exposition')).toBeInTheDocument();
  });

  it('refus serveur (Exposition devenue pleine) → alerte, pas de toast, fiche ouverte (Review Focus 1)', async () => {
    (pickCard as unknown as Mock).mockResolvedValue({ error: "Exposition pleine — libère un emplacement avant d'exposer." });
    renderWithToast(<CardInspector card={DECK_CARD} quests={twoQuests()} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Exposer Gelée' }));

    expect(await screen.findByRole('alert')).toHaveTextContent("Exposition pleine — libère un emplacement avant d'exposer.");
    expect(screen.queryByText('Carte exposée en Exposition')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Inspecteur : Gelée' })).toBeInTheDocument();
  });

  it('pickCard rejette → alerte « Erreur base de données »', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    (pickCard as unknown as Mock).mockRejectedValue(new Error('network'));
    renderWithToast(<CardInspector card={DECK_CARD} quests={twoQuests()} materials={[]} onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Exposer Gelée' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('double clic pendant l’envoi → un seul appel, libellé « Exposition en cours… » (Review Focus 2)', async () => {
    // Promesse résolue en fin de test (#195) : React 19 enchevêtre les actions asynchrones en cours,
    // une action jamais résolue gèlerait l'état optimiste des tests suivants.
    let resolve: (value: object) => void = () => {};
    (pickCard as unknown as Mock).mockImplementation(() => new Promise(r => { resolve = r; }));
    renderWithToast(<CardInspector card={DECK_CARD} quests={twoQuests()} materials={[]} onClose={vi.fn()} />);
    const expose = screen.getByRole('button', { name: 'Exposer Gelée' });

    fireEvent.click(expose);
    fireEvent.click(expose);

    expect(pickCard).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Exposition en cours…')).toBeInTheDocument();
    expect(expose).not.toBeDisabled();
    expect(expose).not.toHaveAttribute('aria-disabled');
    expect(expose).toHaveAttribute('aria-busy', 'true');
    await act(async () => resolve({}));
  });

  it('au repos, « Exposer Gelée » n’est pas aria-busy', () => {
    renderWithToast(<CardInspector card={DECK_CARD} quests={twoQuests()} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Exposer Gelée' })).not.toHaveAttribute('aria-busy');
  });

  it('Exposition pleine → « Exposer Gelée · complet » indisponible avec sa raison, lien vers l’Exposition', async () => {
    renderWithToast(<CardInspector card={DECK_CARD} quests={twoQuests()} materials={[]} onClose={vi.fn()} expositionFull />);
    const full = screen.getByRole('button', { name: 'Exposer Gelée · complet' });
    expect(full).toHaveAttribute('aria-disabled', 'true');
    expect(full).toHaveAccessibleDescription(FULL_REASON);
    expect(full).toHaveTextContent('Exposer · complet');
    expect(screen.getByRole('link', { name: 'Voir l’Exposition' })).toHaveAttribute('href', '/exposition');
    expect(screen.queryByText(/En Réserve, ses quêtes sont gelées/)).not.toBeInTheDocument();

    await userEvent.click(full);
    expect(pickCard).not.toHaveBeenCalled();
  });

  it.each(['ARCHIVED', 'HAND'] as const)('carte %s → aucun bouton Exposer', status => {
    renderWithToast(
      <CardInspector card={{ ...DECK_CARD, status }} quests={twoQuests()} materials={[]} onClose={vi.fn()} expositionFull={status === 'ARCHIVED'} />
    );
    expect(screen.queryByRole('button', { name: /^Exposer/ })).not.toBeInTheDocument();
  });

  it('carte HAND sans expositionFull → aucune note de gel', () => {
    renderWithToast(<CardInspector card={{ ...DECK_CARD, status: 'HAND' }} quests={twoQuests()} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByText(/En Réserve, ses quêtes sont gelées/)).not.toBeInTheDocument();
  });
});

describe('CardInspector — fiche de conservation : en-tête et carte (#195)', () => {
  it('en-tête : nom du vrai stade en h1, sur-titre, projet', () => {
    renderWithToast(<CardInspector card={{ ...CARD, origin_title: 'Restaurer une tondeuse' }} quests={[]} materials={[]} onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: /Inspecteur/ });
    const h1 = within(dialog).getByRole('heading', { level: 1, name: 'Base' });
    expect(h1).toBeInTheDocument();
    expect(within(dialog).getByText('Fiche de conservation')).toBeInTheDocument();
    // Le recto (CardBase) écrit aussi le projet : la ligne de l'en-tête se cherche dans <header>.
    expect(within(h1.closest('header')!).getByText('Restaurer une tondeuse')).toBeInTheDocument();
    expect(within(dialog).queryByText('Inspecteur')).toBeNull();
  });

  it('en-tête : le h1 suit le vrai stade, pas l’onglet affiché', async () => {
    const quests = Array.from({ length: 5 }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: true })
    );
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED', name_nv1: 'Forme Nv1' }} quests={quests} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Forme Nv1' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Base' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Forme Nv1' })).toBeInTheDocument();
  });

  it('sans origin_title : aucune ligne de projet vide', () => {
    renderWithToast(<CardInspector card={{ ...CARD, origin_title: null }} quests={[]} materials={[]} onClose={vi.fn()} />);
    const header = screen.getByRole('heading', { level: 1 }).closest('header')!;
    expect(header.querySelectorAll('p')).toHaveLength(0);
  });

  it('nom long : le titre passe à la ligne, « ⋯ » et « × » restent dans l’en-tête à 44 px', () => {
    const name = 'Carte au nom vraiment très long pour la fiche';
    renderWithToast(
      <CardInspector
        card={{ ...CARD, status: 'ARCHIVED', name_base: name }}
        quests={[quest({ id: 'q1', sequence_order: 1, title: 'A', is_completed: true })]}
        materials={[]}
        onClose={vi.fn()}
      />
    );
    const h1 = screen.getByRole('heading', { level: 1, name });
    expect(h1.className).toMatch(/overflow-wrap:anywhere/);
    const header = h1.closest('header')!;
    const titles = h1.parentElement!;
    expect(titles.className).toMatch(/\bmin-w-0\b/);
    expect(titles.className).toMatch(/\bflex-1\b/);
    const menu = within(header).getByRole('button', { name: 'Actions de la carte' });
    const close = within(header).getByRole('button', { name: "Fermer l'inspecteur" });
    expect(menu.className).toMatch(/\bh-11\b/);
    expect(menu.className).toMatch(/\bw-11\b/);
    expect(close.className).toMatch(/\bmin-h-11\b/);
    expect(close.className).toMatch(/\bmin-w-11\b/);
    // Ordre : titres, puis menu, puis fermeture (les deux boutons à droite).
    expect(titles.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(menu.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('un seul déclencheur Agrandir, et le clic sur la carte ouvre aussi le plein écran', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    expect(screen.getAllByRole('button', { name: /^Agrandir/ })).toHaveLength(1);
    fireEvent.click(within(screen.getByRole('dialog', { name: /Inspecteur/ })).getAllByRole('article', { hidden: true })[0]);
    expect(screen.getByRole('dialog', { name: /Vue plein écran/ })).toBeInTheDocument();
  });

  it('la carte n’est plus un bouton : aucun article dans un bouton', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    const article = within(screen.getByRole('dialog', { name: /Inspecteur/ })).getAllByRole('article', { hidden: true })[0];
    expect(article.closest('button')).toBeNull();
  });

  it('outils : « Retourner » et « Agrandir » écrits en clair, quel que soit le côté', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    const flip = screen.getByRole('button', { name: 'Retourner la carte' });
    expect(flip).toHaveTextContent('Retourner');
    expect(screen.getByRole('button', { name: /^Agrandir/ })).toHaveTextContent('Agrandir');
    fireEvent.click(flip);
    expect(flip).toHaveAttribute('aria-pressed', 'true');
    expect(flip).toHaveTextContent('Retourner');
  });

  it('voile sans flou', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    expect(document.body.querySelector('[data-dialog-backdrop]')!.className).not.toMatch(/backdrop-blur/);
  });
});

describe('CardInspector — fiche de conservation : progression et stades (#195)', () => {
  const many = (total: number, done: number) =>
    Array.from({ length: total }, (_, i) =>
      quest({ id: `q${i + 1}`, sequence_order: i + 1, title: `Q${i + 1}`, is_completed: i < done })
    );

  it('progression sans pourcentage', () => {
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={many(5, 5)} materials={[]} onClose={vi.fn()} />);
    expect(document.getElementById('inspector-progress')).toHaveTextContent('5 / 5 quêtes cochées');
    expect(screen.getByRole('dialog', { name: /Inspecteur/ })).not.toHaveTextContent('%');
  });

  it('note du stade affiché + invariant PV/attaques, en panneau de la tablist', () => {
    renderWithToast(
      <CardInspector card={{ ...CARD, name_nv1: 'Tranchefer', hp: 160 }} quests={many(11, 7)} materials={[]} onClose={vi.fn()} />
    );
    const panel = screen.getByRole('tabpanel', { name: 'Nv. 1' });
    expect(panel).toHaveTextContent('Atteint à 4 quêtes.');
    expect(panel).toHaveTextContent('Nouveau nom (Tranchefer), nouvelle illustration, nouvelle légende.');
    expect(panel).toHaveTextContent('Les PV (160) et les attaques ne changent à aucun stade.');
    fireEvent.click(screen.getByRole('tab', { name: 'Base' }));
    expect(screen.getByRole('tabpanel', { name: 'Base' })).toHaveTextContent('Forme de départ, de 0 à 3 quêtes.');
  });

  it('onglets : ids, aria-controls vers le panneau de la note', () => {
    renderWithToast(<CardInspector card={CARD} quests={many(11, 7)} materials={[]} onClose={vi.fn()} />);
    const tab = screen.getByRole('tab', { name: 'Nv. 1' });
    expect(tab).toHaveAttribute('id', 'inspector-stage-nv1');
    const panelId = tab.getAttribute('aria-controls')!;
    expect(document.getElementById(panelId)).toHaveAttribute('role', 'tabpanel');
  });

  it('stade inatteignable expliqué sans onglet (9 quêtes)', () => {
    renderWithToast(<CardInspector card={CARD} quests={many(9, 5)} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('tab', { name: 'Nv. 2' })).toBeNull();
    expect(screen.getByText('Pas de Nv. 2 : il faut 10 quêtes, ce projet en a 9.')).toBeInTheDocument();
    expect(screen.getByText('Ajouter 1 quête (Modifier) le rendrait atteignable.')).toBeInTheDocument();
  });

  it('3 quêtes : pas de tablist mais la note est là', () => {
    renderWithToast(<CardInspector card={CARD} quests={many(3, 1)} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByRole('tablist', { name: 'Stade affiché' })).toBeNull();
    expect(screen.getByText('Pas de Nv. 1 : il faut 4 quêtes, ce projet en a 3.')).toBeInTheDocument();
    expect(screen.getByText('Forme de départ, de 0 à 3 quêtes.')).toBeInTheDocument();
    expect(screen.queryByRole('tabpanel', { name: 'Base' })).toBeNull();
  });

  it('Panthéon : stade inatteignable sans indice « Modifier »', () => {
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={many(3, 3)} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByText('Pas de Nv. 1 : il faut 4 quêtes, ce projet en a 3.')).toBeInTheDocument();
    expect(screen.queryByText(/le rendrait atteignable/)).toBeNull();
  });

  it('onglets discrets : jamais bg-primary', () => {
    renderWithToast(<CardInspector card={CARD} quests={many(11, 7)} materials={[]} onClose={vi.fn()} />);
    for (const tab of screen.getAllByRole('tab')) expect(tab.className).not.toMatch(/\bbg-primary\b/);
  });

  it('entretien en boutons discrets, jamais primaires', () => {
    renderWithToast(<CardInspector card={{ ...CARD, image_url_base: null }} quests={many(3, 0)} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: "Générer l'illustration (Base)" }).className).not.toMatch(/\bbg-primary\b/);
  });
});

describe('CardInspector — fiche de conservation : une action principale par état (#195)', () => {
  const threeQuests = () => [
    quest({ id: 'q1', sequence_order: 1, title: 'Démonter', is_completed: true }),
    quest({ id: 'q2', sequence_order: 2, title: 'Poncer' }),
    quest({ id: 'q3', sequence_order: 3, title: 'Peindre' }),
  ];
  const sheetAct = () => document.body.querySelector('[class*="_sheetAct_"]') as HTMLElement;

  it('HAND : « Cocher la prochaine quête » coche la première quête ouverte', async () => {
    renderWithToast(<CardInspector card={CARD} quests={threeQuests()} materials={[]} onClose={vi.fn()} />);
    const btn = screen.getByRole('button', { name: /^Cocher la prochaine quête/ });
    expect(btn).toHaveTextContent('Poncer');
    expect(sheetAct()).toContainElement(btn);
    await act(async () => {
      fireEvent.click(btn);
    });
    expect(toggleQuest).toHaveBeenCalledWith('q2', 'card-1', true);
  });

  it('prochaine action = sous-étape', async () => {
    const quests = [
      quest({
        id: 'q1', sequence_order: 1, title: 'Remonter',
        steps: [
          step({ id: 's1', sequence_order: 1, label: 'Aligner', is_completed: true }),
          step({ id: 's2', sequence_order: 2, label: 'Serrer' }),
        ],
      }),
      quest({ id: 'q2', sequence_order: 2, title: 'Peindre' }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    const btn = screen.getByRole('button', { name: /^Cocher la prochaine quête/ });
    expect(btn).toHaveTextContent('Serrer · Remonter');
    await act(async () => {
      fireEvent.click(btn);
    });
    expect(toggleQuestStep).toHaveBeenCalledWith('s2', 'q1', 'card-1', true);
  });

  it('double tap : un seul appel, le bouton garde le focus', async () => {
    // Promesse résolue en fin de test : React 19 enchevêtre les actions asynchrones en cours, une
    // action jamais résolue gèlerait l'état optimiste des tests suivants.
    let resolve: (value: object) => void = () => {};
    (toggleQuest as unknown as Mock).mockImplementation(() => new Promise(r => { resolve = r; }));
    renderWithToast(<CardInspector card={CARD} quests={threeQuests()} materials={[]} onClose={vi.fn()} />);
    const btn = screen.getByRole('button', { name: /^Cocher la prochaine quête/ });
    btn.focus();
    fireEvent.click(btn);
    fireEvent.click(btn);
    expect(toggleQuest).toHaveBeenCalledTimes(1);
    expect(btn).toHaveAttribute('aria-disabled', 'true');
    expect(btn).not.toBeDisabled();
    expect(btn).toHaveFocus();
    await act(async () => resolve({}));
  });

  it('refus serveur : alerte et même quête proposée', async () => {
    (toggleQuest as unknown as Mock).mockResolvedValue({ error: 'Refusé' });
    renderWithToast(<CardInspector card={CARD} quests={threeQuests()} materials={[]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /^Cocher la prochaine quête/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Refusé');
    // La coche optimiste se défait à la fin de la transition : la même quête est reproposée.
    await waitFor(() => expect(screen.getByRole('button', { name: /^Cocher la prochaine quête/ })).toHaveTextContent('Poncer'), { timeout: 3000 });
    expect(screen.getByRole('checkbox', { name: 'Poncer' })).not.toBeChecked();
  });

  it('dernière quête : la prochaine action complète la carte (célébration et onCompleted inchangés)', async () => {
    const onCompleted = vi.fn();
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'A', is_completed: true }),
      quest({ id: 'q2', sequence_order: 2, title: 'B' }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} onCompleted={onCompleted} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Cocher la prochaine quête/ }));
    });
    expect(toggleQuest).toHaveBeenCalledWith('q2', 'card-1', true);
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('assoupie : action principale + « Remiser la carte » secondaire', () => {
    renderWithToast(
      <CardInspector card={CARD} quests={threeQuests()} materials={[]} onClose={vi.fn()} dormantDays={21} onRemiser={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: /^Cocher la prochaine quête/ })).toBeInTheDocument();
    expect(screen.getByText('Assoupie · 21 j')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remiser la carte' }).className).not.toMatch(/\bbg-primary\b/);
  });

  it('Panthéon : aucune action, cachet et ligne d’achèvement', () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'A', is_completed: true })];
    renderWithToast(
      <CardInspector
        card={{ ...CARD, status: 'ARCHIVED', created_at: '2026-08-03T09:00:00Z', archived_at: '2026-09-14T09:00:00Z' }}
        quests={quests}
        materials={[]}
        onClose={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: /^Cocher la prochaine quête/ })).toBeNull();
    const zone = sheetAct();
    expect(zone.querySelector('[data-cachet]')).not.toBeNull();
    expect(within(zone).getByText(/, en 42 jours\.$/)).toBeInTheDocument();
    expect(within(zone).getByText('Lecture seule : la fiche se consulte, rien ne se coche plus.')).toBeInTheDocument();
    expect(within(zone).queryByRole('button')).toBeNull();
  });

  it('Panthéon sans dates : ni « Le , en NaN jours » ni ligne vide', () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'A', is_completed: true })];
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED', archived_at: null }} quests={quests} materials={[]} onClose={vi.fn()} />);
    const zone = sheetAct();
    expect(zone).not.toHaveTextContent(/NaN|Le ,/);
    expect(zone.querySelector('[data-cachet]')).not.toBeNull();
  });

  it('Réserve pleine : le bloc de 0c est dans la zone d’action, Exposer dessiné verrouillé', () => {
    renderWithToast(
      <CardInspector card={{ ...CARD, status: 'DECK', name_base: 'Gelée' }} quests={threeQuests()} materials={[]} onClose={vi.fn()} expositionFull />
    );
    const btn = screen.getByRole('button', { name: 'Exposer Gelée · complet' });
    expect(btn.closest('[class*="_sheetAct_"]')).not.toBeNull();
    expect(btn).toHaveAttribute('aria-disabled', 'true');
    expect(btn).toHaveAttribute('data-locked');
  });

  it('carte complétée pendant la visite : la notice remplace l’action', () => {
    const quests = [quest({ id: 'q1', sequence_order: 1, title: 'A', is_completed: true })];
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={quests} materials={[]} onClose={vi.fn()} archivedNotice />);
    const zone = sheetAct();
    expect(zone).toHaveTextContent('Projet terminé — la carte a rejoint le Panthéon.');
    expect(zone.querySelector('[data-cachet]')).toBeNull();
  });

  it('édition en cours : pas d’action principale', async () => {
    renderWithToast(<CardInspector card={CARD} quests={threeQuests()} materials={[]} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Modifier les quêtes' }));
    expect(screen.queryByRole('button', { name: /^Cocher la prochaine quête/ })).toBeNull();
  });
});

describe('CardInspector — fiche de conservation : quêtes ouvertes d’abord (#195)', () => {
  it('ouvertes d’abord, terminées repliées et comptées', () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'A', is_completed: true }),
      quest({ id: 'q2', sequence_order: 2, title: 'B' }),
      quest({ id: 'q3', sequence_order: 3, title: 'C', is_completed: true }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    const region = screen.getByRole('region', { name: 'Quêtes' });
    expect(within(region).getByText('Quêtes ouvertes · 1')).toBeInTheDocument();
    const details = region.querySelector('details')!;
    expect(details).not.toHaveAttribute('open');
    expect(within(details).getByText('2 quêtes terminées')).toBeInTheDocument();
    expect(within(details).getByRole('checkbox', { name: 'A' })).toBeChecked();
    expect(within(details).queryByRole('checkbox', { name: 'B' })).toBeNull();
    // La liste ouverte vient avant le repli.
    const open = within(region).getByRole('checkbox', { name: 'B' });
    expect(open.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('aucune quête terminée : pas de repli', () => {
    renderWithToast(<CardInspector card={CARD} quests={[quest({ id: 'q1', sequence_order: 1, title: 'A' })]} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByRole('region', { name: 'Quêtes' }).querySelector('details')).toBeNull();
  });

  it('une quête cochée pendant la visite reste à sa place et garde le focus', async () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Q1' }),
      quest({ id: 'q2', sequence_order: 2, title: 'Q2' }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    const cb = screen.getByRole('checkbox', { name: 'Q1' });
    cb.focus();
    fireEvent.click(cb);
    await act(async () => {});
    expect(screen.getByRole('checkbox', { name: 'Q1' })).toBe(cb);
    expect(cb.closest('details')).toBeNull();
    expect(cb).toHaveFocus();
  });

  it('case verrouillée expliquée', () => {
    const quests = [
      quest({
        id: 'q1', sequence_order: 1, title: 'Composée',
        steps: [
          step({ id: 's1', sequence_order: 1, label: 'S1', is_completed: true }),
          step({ id: 's2', sequence_order: 2, label: 'S2' }),
        ],
      }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    const parent = screen.getByRole('checkbox', { name: 'Composée' });
    expect(parent).toBeDisabled();
    expect(parent).toHaveAccessibleDescription('Case verrouillée : elle se coche toute seule quand ses 2 sous-étapes sont faites (1 sur 2).');
  });

  it('Réserve : gelées', () => {
    renderWithToast(<CardInspector card={{ ...CARD, status: 'DECK' }} quests={[quest({ id: 'q1', sequence_order: 1, title: 'A' })]} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByText('Gelées tant que la carte est en Réserve.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'A' })).toBeDisabled();
  });

  it('Panthéon : achevé, repli ouvert', () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'A', is_completed: true }),
      quest({ id: 'q2', sequence_order: 2, title: 'B', is_completed: true }),
    ];
    renderWithToast(<CardInspector card={{ ...CARD, status: 'ARCHIVED' }} quests={quests} materials={[]} onClose={vi.fn()} />);
    expect(screen.getByText('Projet achevé : toutes les quêtes sont cochées, en lecture seule.')).toBeInTheDocument();
    const region = screen.getByRole('region', { name: 'Quêtes' });
    expect(region.querySelector('details')).toHaveAttribute('open');
    expect(within(region).getByText('Quêtes')).toBeInTheDocument();
  });

  it('Exposition : aucune ligne de gel', () => {
    renderWithToast(<CardInspector card={CARD} quests={[quest({ id: 'q1', sequence_order: 1, title: 'A' })]} materials={[]} onClose={vi.fn()} />);
    expect(screen.queryByText('Gelées tant que la carte est en Réserve.')).toBeNull();
    expect(screen.queryByText(/Projet achevé/)).toBeNull();
  });

  it('détails vides masqués, détails de la prochaine quête entiers', () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Q1', instruction_details: '  ' }),
      quest({ id: 'q2', sequence_order: 2, title: 'Q2', instruction_details: 'Grain 120' }),
      quest({ id: 'q3', sequence_order: 3, title: 'Q3', instruction_details: 'Sous-couche, deux couches fines.' }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    const shown = screen.getAllByText(/./, { selector: '[data-quest-details]' });
    expect(shown).toHaveLength(2);
    // Q1 est la prochaine quête (sans détail) : Q2 et Q3 sont coupés à deux lignes, texte entier dans le DOM.
    expect(shown[0]).toHaveTextContent('Grain 120');
    expect(shown[0].className).toMatch(/line-clamp-2/);
    expect(shown[1]).toHaveTextContent('Sous-couche, deux couches fines.');
  });

  it('la prochaine quête montre ses détails en entier', () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Q1', instruction_details: 'Grain 120 puis 240.' }),
      quest({ id: 'q2', sequence_order: 2, title: 'Q2', instruction_details: 'Plus tard.' }),
    ];
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    const [first, second] = screen.getAllByText(/./, { selector: '[data-quest-details]' });
    expect(first.className).not.toMatch(/line-clamp-2/);
    expect(second.className).toMatch(/line-clamp-2/);
  });
});

describe('CardInspector — fiche de conservation : lumière (#195)', () => {
  it('lumière : jamais dans l’en-tête, montée dans la fiche', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    const header = screen.getByRole('heading', { level: 1 }).closest('header')!;
    expect(header.querySelector('[data-air]')).toBeNull();
    const dialog = screen.getByRole('dialog', { name: /Inspecteur/ });
    const air = dialog.querySelector('[data-testid="salle-air"]');
    expect(air).not.toBeNull();
    // La lumière vit dans la boîte de la carte et de sa colonne, jamais sur la carte elle-même.
    expect(air!.closest('[class*="_sheetLight_"]')).not.toBeNull();
    expect(air!.closest('[class*="_sheetCard_"]')).toBeNull();
  });

  it('pendant que la fiche est ouverte, <html> porte data-modal-open', () => {
    const { unmount } = renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    expect(document.documentElement).toHaveAttribute('data-modal-open');
    unmount();
    expect(document.documentElement).not.toHaveAttribute('data-modal-open');
  });
});

describe('CardInspector — fiche de conservation : correctifs de revue (#195)', () => {
  const lightBox = () => document.body.querySelector('[class*="_sheetLight_"]') as HTMLElement;

  it('la lumière de la fiche se met en pause sous le plein écran', () => {
    renderWithToast(<CardInspector card={CARD} quests={[]} materials={[]} onClose={vi.fn()} />);
    expect(lightBox()).not.toHaveAttribute('data-paused');
    fireEvent.click(screen.getByRole('button', { name: /^Agrandir/ }));
    expect(lightBox()).toHaveAttribute('data-paused');
    fireEvent.click(screen.getByRole('button', { name: 'Fermer la vue plein écran' }));
    expect(lightBox()).not.toHaveAttribute('data-paused');
  });

  it('la lumière de la fiche se met en pause sous une confirmation', async () => {
    renderWithToast(<CardInspector card={{ ...CARD, status: 'DECK' }} quests={[]} materials={[]} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Actions de la carte' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Supprimer…' }));
    expect(lightBox()).toHaveAttribute('data-paused');
  });

  it('« Quêtes ouvertes · n » ne compte que les quêtes non cochées ; la quête cochée garde sa place', async () => {
    const quests = [
      quest({ id: 'q1', sequence_order: 1, title: 'Q1' }),
      quest({ id: 'q2', sequence_order: 2, title: 'Q2' }),
    ];
    // Coche en cours (promesse résolue en fin de test) : l'état optimiste porte la quête cochée.
    let resolve: (value: object) => void = () => {};
    (toggleQuest as unknown as Mock).mockImplementation(() => new Promise(r => { resolve = r; }));
    renderWithToast(<CardInspector card={CARD} quests={quests} materials={[]} onClose={vi.fn()} />);
    const region = screen.getByRole('region', { name: 'Quêtes' });
    expect(within(region).getByText('Quêtes ouvertes · 2')).toBeInTheDocument();
    const cb = screen.getByRole('checkbox', { name: 'Q1' });
    fireEvent.click(cb);
    expect(cb).toBeChecked();
    expect(within(region).getByText('Quêtes ouvertes · 1')).toBeInTheDocument();
    expect(cb.closest('details')).toBeNull();
    await act(async () => resolve({}));
  });
});

describe('CardInspector — image de la carte (issue #154, PR 2)', () => {
  it('l’illustration de l’aperçu porte le preset inspector', () => {
    const url = 'https://cdn.test/base.webp?v=1';
    renderWithToast(
      <CardInspector card={{ ...CARD, image_url_base: url }} quests={[]} materials={[]} onClose={vi.fn()} />,
    );
    const art = document.body.querySelectorAll('article img[sizes]');
    expect(art).toHaveLength(1);
    expect(art[0].getAttribute('sizes')).toBe(CARD_IMAGE_SIZES.inspector);
    expect(imgSrc(art[0])).toBe(optimizedSrc(url, CARD_IMAGE_SIZES.inspector));
  });
});
