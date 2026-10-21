// @vitest-environment jsdom
// components/card/ExpositionClient.nextQuests.test.tsx
// Prochaines quêtes (RG-21 réécrite, issue #190) : la prochaine quête se coche depuis le cartel sans ouvrir
// l'inspecteur, ou depuis le tiroir mobile ; coche optimiste, toasts nommés, célébration sur la grille,
// carte archivée retenue le temps de sa célébration (sans menu ni case).
// useOptimistic retombe sur initialCards en fin de transition : la
// revalidation serveur est simulée par un rerender avec les cartes à jour.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent, within } from '@testing-library/react';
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
vi.mock('@/lib/dodojo-send-actions', () => ({ sendToDodojo: vi.fn() }));
vi.mock('@/lib/actions', () => ({ toggleQuest: vi.fn(), toggleQuestStep: vi.fn(), pauseCard: vi.fn(), pickCard: vi.fn() }));
vi.mock('./useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ready: true, card: null, skip: vi.fn() }),
}));

import { ExpositionClient } from './ExpositionClient';
import { toggleQuest, toggleQuestStep } from '@/lib/actions';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { ARCHIVED_TOAST, CHECK_FAILED } from './useExpositionChecks';
import type { Card, Quest, QuestStep, Material } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

function makeQuest(cardId: string, n: number, done = false, steps: QuestStep[] = []): Quest {
  return { id: `${cardId}-q${n}`, card_id: cardId, title: `Étape ${n}`, instruction_details: 'D', sequence_order: n, is_completed: done, steps };
}

function makeStep(questId: string, n: number, done = false): QuestStep {
  return { id: `${questId}-s${n}`, quest_id: questId, label: `Sous-étape ${n}`, sequence_order: n, is_completed: done };
}

function makeCard(id: string, name: string, quests: Quest[], originTitle: string | null = null): CardFull {
  return {
    id, status: 'HAND', type: 'FIRE', rarity: 'SSR', hp: 40,
    image_prompt_base: 'a monster', image_url_base: 'https://example.test/a.png',
    name_base: name, lore_base: 'Lore', attack_1_name: 'Frappe', attack_1_dmg: 20,
    origin_title: originTitle, quests, materials: [],
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => { resolve = res; });
  return { promise, resolve };
}

function renderExpo(cards: CardFull[]) {
  const utils = render(<ToastProvider><ExpositionClient initialCards={cards} /></ToastProvider>);
  const rerenderExpo = (next: CardFull[]) => utils.rerender(<ToastProvider><ExpositionClient initialCards={next} /></ToastProvider>);
  return { ...utils, rerenderExpo };
}

// Tiroir mobile : ouvert par le bouton de l'en-tête, nommé « Prochaines quêtes ».
function openSheet() {
  fireEvent.click(screen.getByRole('button', { name: 'Prochaines quêtes' }));
  return screen.getByRole('dialog', { name: 'Prochaines quêtes' });
}
const checkName = (label: string, project: string) => `Cocher « ${label} » — ${project}`;
// Tiroir fermé : la seule case de ce nom est celle du cartel.
const cartelCheck = (label: string, project: string) => screen.getByRole('button', { name: checkName(label, project) });
const inspector = () => screen.queryByRole('dialog', { name: /Inspecteur/ });

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollTo;
});

describe('ExpositionClient — Prochaines quêtes (RG-21, #190)', () => {
  it('aucun bouton ni tiroir quand l’Exposition est vide', () => {
    renderExpo([]);
    expect(screen.queryByRole('button', { name: 'Prochaines quêtes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('tiroir fermé par défaut ; une ligne par carte dans l’ordre de la grille, libellée par le titre du projet', () => {
    renderExpo([
      makeCard('a', 'Alpha', [makeQuest('a', 1)], 'Refaire le garage'),
      makeCard('b', 'Beta', [makeQuest('b', 1, true), makeQuest('b', 2)]),
    ]);
    expect(screen.queryByRole('dialog', { name: 'Prochaines quêtes' })).not.toBeInTheDocument();
    const dialog = openSheet();
    const items = within(dialog).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Refaire le garage');
    expect(items[0]).toHaveTextContent('Étape 1');
    expect(items[1]).toHaveTextContent('Beta');
    expect(items[1]).toHaveTextContent('Étape 2');
  });

  it('la case du cartel coche sans ouvrir l’inspecteur ; toast nommé, puis « Annuler » (tiroir fermé) qui décoche', async () => {
    const pending = deferred<{ error?: string }>();
    vi.mocked(toggleQuest).mockReturnValueOnce(pending.promise);
    const { rerenderExpo } = renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2), makeQuest('a', 3)])]);

    act(() => { fireEvent.click(cartelCheck('Étape 1', 'Alpha')); });
    expect(toggleQuest).toHaveBeenCalledWith('a-q1', 'a', true);
    expect(inspector()).toBeNull();
    // Optimiste : le cartel passe à l'action suivante avant la réponse serveur.
    expect(screen.getByText('Étape 2')).toBeInTheDocument();

    await act(async () => { pending.resolve({}); });
    rerenderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1, true), makeQuest('a', 2), makeQuest('a', 3)])]);
    expect(screen.getByRole('status')).toHaveTextContent('Cochée : Étape 1');
    expect(screen.queryByRole('dialog', { name: 'Prochaines quêtes' })).not.toBeInTheDocument();

    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Annuler' })); });
    expect(toggleQuest).toHaveBeenLastCalledWith('a-q1', 'a', false);
  });

  it('sous-étape : coche la première non cochée via toggleQuestStep', async () => {
    vi.mocked(toggleQuestStep).mockResolvedValueOnce({});
    const q1 = makeQuest('a', 1, false, [makeStep('a-q1', 1, true), makeStep('a-q1', 2)]);
    renderExpo([makeCard('a', 'Alpha', [q1, makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(cartelCheck('Sous-étape 2', 'Alpha')); });
    expect(toggleQuestStep).toHaveBeenCalledWith('a-q1-s2', 'a-q1', 'a', true);
  });

  it('refus serveur : retour arrière et toast du message, sans « Annuler »', async () => {
    vi.mocked(toggleQuest).mockResolvedValueOnce({ error: "Cette carte n'est plus dans l'Exposition." });
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(cartelCheck('Étape 1', 'Alpha')); });
    expect(screen.getByText('Étape 1')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent("Cette carte n'est plus dans l'Exposition.");
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
  });

  it('Server Action qui rejette : retour arrière et toast générique, sans error boundary', async () => {
    vi.mocked(toggleQuest).mockRejectedValueOnce(new Error('network'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(cartelCheck('Étape 1', 'Alpha')); });
    expect(screen.getByText('Étape 1')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(CHECK_FAILED);
  });

  it('double tap : la case de la carte est inerte tant que sa coche est en cours', () => {
    vi.mocked(toggleQuest).mockReturnValueOnce(new Promise(() => {}));
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2)])]);

    act(() => { fireEvent.click(cartelCheck('Étape 1', 'Alpha')); });
    const next = cartelCheck('Étape 2', 'Alpha');
    expect(next).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(next);
    expect(toggleQuest).toHaveBeenCalledTimes(1);
  });

  it('état pending partagé : la même carte cochée depuis le cartel puis le tiroir ouvert → les deux cases inertes, un seul appel', () => {
    vi.mocked(toggleQuest).mockReturnValueOnce(new Promise(() => {}));
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2)])]);

    act(() => { fireEvent.click(cartelCheck('Étape 1', 'Alpha')); });
    const dialog = openSheet();
    const fromSheet = within(dialog).getByRole('button', { name: checkName('Étape 2', 'Alpha') });
    const fromCartel = screen.getAllByRole('button', { name: checkName('Étape 2', 'Alpha') }).find(b => !dialog.contains(b))!;
    expect(fromSheet).toHaveAttribute('aria-disabled', 'true');
    expect(fromCartel).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(fromSheet);
    fireEvent.click(fromCartel);
    expect(toggleQuest).toHaveBeenCalledTimes(1);
  });

  it('coche depuis le tiroir : appelle l’action, le tiroir reste ouvert', async () => {
    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2), makeQuest('a', 3)])]);

    const dialog = openSheet();
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: checkName('Étape 1', 'Alpha') })); });
    expect(toggleQuest).toHaveBeenCalledWith('a-q1', 'a', true);
    expect(screen.getByRole('dialog', { name: 'Prochaines quêtes' })).toBeInTheDocument();
  });

  it('montée de stade : célébration sur la carte de la grille, toast sans « Annuler »', async () => {
    vi.useFakeTimers();
    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    // 3 quêtes cochées sur 6 : la 4e fait passer Base → Nv. 1 (seuil absolu, RG-04).
    const quests = [1, 2, 3].map(n => makeQuest('a', n, true)).concat([4, 5, 6].map(n => makeQuest('a', n)));
    const { container } = renderExpo([makeCard('a', 'Alpha', quests)]);

    await act(async () => { fireEvent.click(cartelCheck('Étape 4', 'Alpha')); });
    expect(container.querySelector('[class*="celebrateStage"]')).not.toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Évolution : Nv. 1');
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(1400); });
    expect(container.querySelector('[class*="celebrateStage"]')).toBeNull();
  });

  it('archivage de la dernière carte : célébration visible, carte sans menu ni case, puis état vide', async () => {
    vi.useFakeTimers();
    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    const { container, rerenderExpo } = renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1, true), makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(cartelCheck('Étape 2', 'Alpha')); });
    // Revalidation : la carte archivée quitte initialCards (filtre status = HAND).
    rerenderExpo([]);

    const celebrating = container.querySelector('[class*="celebrateComplete"]');
    expect(celebrating).not.toBeNull();
    expect(celebrating).toHaveTextContent('Alpha');
    // Retenue le temps de sa célébration : ni menu ⋯, ni case de coche, ni tiroir.
    expect(screen.queryByRole('button', { name: 'Actions : Alpha' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Cocher/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Prochaines quêtes' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(ARCHIVED_TOAST);
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(1600); });
    expect(container.querySelector('[class*="celebrateComplete"]')).toBeNull();
    expect(screen.getByText(/Ton exposition est vide/)).toBeInTheDocument();
  });

  it('une carte quitte la salle (remisée) pendant que le carrousel est sur la dernière : l’index se re-borne', () => {
    const cards = ['a', 'b', 'c'].map((id, i) => makeCard(id, ['Alpha', 'Beta', 'Gamma'][i], [makeQuest(id, 1)]));
    const scrollTo = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: scrollTo });
    const { rerenderExpo } = renderExpo(cards);

    fireEvent.click(screen.getByRole('button', { name: 'Carte 3 sur 3 : Gamma' }));
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
    rerenderExpo(cards.slice(0, 2));
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Carte \d sur 2 : / })).toHaveLength(2);
  });

  it('carrousel : « Carte suivante » défile vers la carte voisine', () => {
    const scrollTo = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: scrollTo });
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1)]), makeCard('b', 'Beta', [makeQuest('b', 1)])]);

    expect(screen.getByRole('button', { name: 'Carte précédente' })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Carte suivante' }));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Carte 2 sur 2 : Beta' })).toHaveAttribute('aria-current', 'true');
  });

  it('une seule carte : carrousel borné, flèches inertes, « 1 / 1 »', () => {
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1)])]);
    expect(screen.getByText('1 / 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Carte précédente' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Carte suivante' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('le libellé du tiroir ouvre l’inspecteur de la carte et ferme le tiroir', () => {
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1)], 'Refaire le garage')]);
    const dialog = openSheet();
    fireEvent.click(within(dialog).getByRole('button', { name: /^Refaire le garage/ }));
    expect(inspector()).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Prochaines quêtes' })).not.toBeInTheDocument();
  });

  it('badge « Dans Dodojo » sur le cartel dont la prochaine quête est envoyée, pas sur les autres', () => {
    const sent = { ...makeQuest('a', 1), dodojo_task_id: 't1' };
    renderExpo([makeCard('a', 'Alpha', [sent]), makeCard('b', 'Beta', [makeQuest('b', 1)])]);
    const dialog = openSheet();
    const items = within(dialog).getAllByRole('listitem');
    expect(within(items[0]).getByText('Dans Dodojo')).toBeInTheDocument();
    expect(within(items[1]).queryByText('Dans Dodojo')).not.toBeInTheDocument();
  });

  it('la clé localStorage de l’ancien bandeau est ignorée sans erreur', () => {
    window.localStorage.setItem('atrium.nextQuests.open', 'true');
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1)])]);
    expect(screen.queryByRole('dialog', { name: 'Prochaines quêtes' })).not.toBeInTheDocument();
  });
});
