// @vitest-environment jsdom
// components/card/ExpositionClient.nextQuests.test.tsx
// Bandeau « Prochaines quêtes » (RG-21, issue #159) : coche optimiste, toasts,
// célébration sur la grille, carte archivée retenue le temps de sa célébration.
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

const panel = () => screen.getByRole('region', { name: 'Prochaines quêtes' });
const checkBox = (label: string, project: string) =>
  within(panel()).getByRole('button', { name: `Cocher « ${label} » — ${project}` });

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  // Viewport mobile : bandeau déplié par défaut (RG-21).
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('ExpositionClient — Prochaines quêtes (RG-21)', () => {
  it('aucun bandeau quand l’Exposition est vide', () => {
    renderExpo([]);
    expect(screen.queryByRole('region', { name: 'Prochaines quêtes' })).not.toBeInTheDocument();
  });

  // migré en T8
  it.skip('une ligne par carte, dans l’ordre de la grille, libellée par le titre du projet', () => {
    renderExpo([
      makeCard('a', 'Alpha', [makeQuest('a', 1)], 'Refaire le garage'),
      makeCard('b', 'Beta', [makeQuest('b', 1, true), makeQuest('b', 2)]),
    ]);
    const items = within(panel()).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Refaire le garage');
    expect(items[0]).toHaveTextContent('Étape 1');
    expect(items[1]).toHaveTextContent('Beta');
    expect(items[1]).toHaveTextContent('Étape 2');
  });

  // migré en T8
  it.skip('coche optimiste, toast « Coché » puis « Annuler » qui décoche', async () => {
    const pending = deferred<{ error?: string }>();
    vi.mocked(toggleQuest).mockReturnValueOnce(pending.promise);
    const { rerenderExpo } = renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2), makeQuest('a', 3)])]);

    act(() => { fireEvent.click(checkBox('Étape 1', 'Alpha')); });
    expect(toggleQuest).toHaveBeenCalledWith('a-q1', 'a', true);
    // Optimiste : la ligne passe à l'action suivante avant la réponse serveur.
    expect(within(panel()).getByText('Étape 2')).toBeInTheDocument();

    await act(async () => { pending.resolve({}); });
    rerenderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1, true), makeQuest('a', 2), makeQuest('a', 3)])]);
    expect(screen.getByRole('status')).toHaveTextContent('Cochée : Étape 1');

    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Annuler' })); });
    expect(toggleQuest).toHaveBeenLastCalledWith('a-q1', 'a', false);
  });

  // migré en T8
  it.skip('sous-étape : coche la première non cochée via toggleQuestStep', async () => {
    vi.mocked(toggleQuestStep).mockResolvedValueOnce({});
    const q1 = makeQuest('a', 1, false, [makeStep('a-q1', 1, true), makeStep('a-q1', 2)]);
    renderExpo([makeCard('a', 'Alpha', [q1, makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(checkBox('Sous-étape 2', 'Alpha')); });
    expect(toggleQuestStep).toHaveBeenCalledWith('a-q1-s2', 'a-q1', 'a', true);
  });

  // migré en T8
  it.skip('refus serveur : retour arrière et toast du message, sans « Annuler »', async () => {
    vi.mocked(toggleQuest).mockResolvedValueOnce({ error: "Cette carte n'est plus dans l'Exposition." });
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(checkBox('Étape 1', 'Alpha')); });
    expect(within(panel()).getByText('Étape 1')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent("Cette carte n'est plus dans l'Exposition.");
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
  });

  // migré en T8
  it.skip('Server Action qui rejette : retour arrière et toast générique, sans error boundary', async () => {
    vi.mocked(toggleQuest).mockRejectedValueOnce(new Error('network'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(checkBox('Étape 1', 'Alpha')); });
    expect(within(panel()).getByText('Étape 1')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(CHECK_FAILED);
  });

  // migré en T8
  it.skip('double tap : la case de la carte est inerte tant que sa coche est en cours', () => {
    vi.mocked(toggleQuest).mockReturnValueOnce(new Promise(() => {}));
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2)])]);

    act(() => { fireEvent.click(checkBox('Étape 1', 'Alpha')); });
    const next = checkBox('Étape 2', 'Alpha');
    expect(next).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(next);
    expect(toggleQuest).toHaveBeenCalledTimes(1);
  });

  // migré en T8
  it.skip('montée de stade : célébration sur la carte de la grille, toast sans « Annuler »', async () => {
    vi.useFakeTimers();
    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    // 3 quêtes cochées sur 6 : la 4e fait passer Base → Nv. 1 (seuil absolu, RG-04).
    const quests = [1, 2, 3].map(n => makeQuest('a', n, true)).concat([4, 5, 6].map(n => makeQuest('a', n)));
    const { container } = renderExpo([makeCard('a', 'Alpha', quests)]);

    await act(async () => { fireEvent.click(checkBox('Étape 4', 'Alpha')); });
    expect(container.querySelector('[class*="celebrateStage"]')).not.toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Évolution : Nv. 1');
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(1400); });
    expect(container.querySelector('[class*="celebrateStage"]')).toBeNull();
  });

  // migré en T8
  it.skip('archivage de la dernière carte : célébration visible, puis état vide', async () => {
    vi.useFakeTimers();
    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    const { container, rerenderExpo } = renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1, true), makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(checkBox('Étape 2', 'Alpha')); });
    // Revalidation : la carte archivée quitte initialCards (filtre status = HAND).
    rerenderExpo([]);

    const celebrating = container.querySelector('[class*="celebrateComplete"]');
    expect(celebrating).not.toBeNull();
    expect(celebrating).toHaveTextContent('Alpha');
    expect(screen.queryByRole('button', { name: 'Remiser Alpha' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Prochaines quêtes' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(ARCHIVED_TOAST);
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(1600); });
    expect(container.querySelector('[class*="celebrateComplete"]')).toBeNull();
    expect(screen.getByText(/Ton exposition est vide/)).toBeInTheDocument();
  });

  // migré en T8
  it.skip('le libellé ouvre l’inspecteur de la carte', () => {
    renderExpo([makeCard('a', 'Alpha', [makeQuest('a', 1)], 'Refaire le garage')]);
    fireEvent.click(within(panel()).getByRole('button', { name: /^Refaire le garage/ }));
    expect(screen.getByRole('dialog', { name: /Inspecteur/ })).toBeInTheDocument();
  });

  // migré en T8
  it.skip('badge « Dans Dodojo » sur la ligne dont la prochaine quête est envoyée, pas sur les autres', () => {
    const sent = { ...makeQuest('a', 1), dodojo_task_id: 't1' };
    renderExpo([makeCard('a', 'Alpha', [sent]), makeCard('b', 'Beta', [makeQuest('b', 1)])]);
    const items = within(panel()).getAllByRole('listitem');
    expect(within(items[0]).getByText('Dans Dodojo')).toBeInTheDocument();
    expect(within(items[1]).queryByText('Dans Dodojo')).not.toBeInTheDocument();
  });
});
