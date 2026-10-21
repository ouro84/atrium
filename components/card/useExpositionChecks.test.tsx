// @vitest-environment jsdom
// components/card/useExpositionChecks.test.tsx
// Coches de l'Exposition (#159, #190) : toast nommé, pulsation après la réponse serveur seulement,
// réveil d'une carte assoupie. Le hook est monté par un composant d'essai (HookProbe) : la salle
// complète est testée dans ExpositionClient.nextQuests.test.tsx.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/actions', () => ({ toggleQuest: vi.fn(), toggleQuestStep: vi.fn() }));

import { toggleQuest } from '@/lib/actions';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { getNextAction } from '@/lib/next-quests';
import { useExpositionChecks } from './useExpositionChecks';
import type { Card, Material, Quest } from '@/types';

type CardFull = Card & { quests: Quest[]; materials: Material[] };

function makeQuest(cardId: string, n: number, done = false): Quest {
  return { id: `${cardId}-q${n}`, card_id: cardId, title: `Étape ${n}`, instruction_details: 'D', sequence_order: n, is_completed: done, steps: [] };
}

function makeCard(id: string, name: string, quests: Quest[]): CardFull {
  return {
    id, status: 'HAND', type: 'FIRE', rarity: 'SSR', hp: 40,
    image_prompt_base: 'a monster', image_url_base: 'https://example.test/a.png',
    name_base: name, lore_base: 'Lore', attack_1_name: 'Frappe', attack_1_dmg: 20,
    origin_title: null, quests, materials: [],
  };
}

function HookProbe({ cards, dormant }: { cards: CardFull[]; dormant?: Record<string, number> }) {
  const checks = useExpositionChecks(cards, dormant);
  const card = checks.liveCards[0];
  const action = card ? getNextAction(card.quests) : null;
  return (
    <>
      <button type="button" onClick={() => card && action && checks.check(card.id, action)}>cocher</button>
      <div data-testid="pulses">{JSON.stringify(checks.pulses)}</div>
    </>
  );
}

const pulses = () => JSON.parse(screen.getByTestId('pulses').textContent ?? '{}') as Record<string, number>;
const notifications = () => screen.getByRole('status');

function renderProbe(cards: CardFull[], dormant?: Record<string, number>) {
  return render(<ToastProvider><HookProbe cards={cards} dormant={dormant} /></ToastProvider>);
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('useExpositionChecks — pulsation et toast nommé (#190)', () => {
  it('(a) coche simple réussie : toast nommé et pulses[cardId] === 1', async () => {
    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    renderProbe([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2), makeQuest('a', 3)])]);

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'cocher' })); });
    expect(notifications()).toHaveTextContent('Cochée : Étape 1');
    expect(notifications()).toHaveTextContent('Coché');
    expect(pulses()).toEqual({ a: 1 });
  });

  it('(b) refus serveur : pulses inchangé, toast du message d’erreur', async () => {
    vi.mocked(toggleQuest).mockResolvedValueOnce({ error: 'Refusé.' });
    renderProbe([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'cocher' })); });
    expect(notifications()).toHaveTextContent('Refusé.');
    expect(pulses()).toEqual({});
  });

  it('(c) archivage : pas de pulsation', async () => {
    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    renderProbe([makeCard('a', 'Alpha', [makeQuest('a', 1, true), makeQuest('a', 2)])]);

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'cocher' })); });
    expect(notifications()).toHaveTextContent('Projet terminé');
    expect(pulses()).toEqual({});
  });

  it('(c) montée de stade : pas de pulsation', async () => {
    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    const quests = [1, 2, 3].map(n => makeQuest('a', n, true)).concat([4, 5, 6].map(n => makeQuest('a', n)));
    renderProbe([makeCard('a', 'Alpha', quests)]);

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'cocher' })); });
    expect(notifications()).toHaveTextContent('Évolution : Nv. 1');
    expect(pulses()).toEqual({});
  });

  it('(d) carte assoupie : le toast annonce que la lumière se rallume', async () => {
    vi.mocked(toggleQuest).mockResolvedValueOnce({});
    renderProbe([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2), makeQuest('a', 3)])], { a: 20 });

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'cocher' })); });
    expect(notifications()).toHaveTextContent('Cochée : Étape 1 — la lumière se rallume sur Alpha');
  });

  it('(e) Annuler : toggleQuest(…, false) et pulses inchangé', async () => {
    vi.mocked(toggleQuest).mockResolvedValue({});
    renderProbe([makeCard('a', 'Alpha', [makeQuest('a', 1), makeQuest('a', 2), makeQuest('a', 3)])]);

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'cocher' })); });
    expect(pulses()).toEqual({ a: 1 });

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Annuler' })); });
    expect(toggleQuest).toHaveBeenLastCalledWith('a-q1', 'a', false);
    expect(pulses()).toEqual({ a: 1 });
  });
});
