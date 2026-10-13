// @vitest-environment jsdom
// components/card/NextQuestsPanel.test.tsx
// Bandeau « Prochaines quêtes » (RG-21) : rendu, repli, noms accessibles, badges.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { NextQuestsPanel, type NextQuestRow } from './NextQuestsPanel';

function row(over: Partial<NextQuestRow> = {}): NextQuestRow {
  return {
    cardId: 'a',
    projectLabel: 'Refaire le garage',
    action: { kind: 'quest', questId: 'q1', label: 'Poncer les murs' },
    badges: [],
    ...over,
  };
}

function viewport(desktop: boolean) {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: desktop })));
}

function renderPanel(rows: NextQuestRow[], pending: ReadonlySet<string> = new Set()) {
  const onCheck = vi.fn();
  const onOpen = vi.fn();
  render(<NextQuestsPanel rows={rows} pendingCardIds={pending} onCheck={onCheck} onOpen={onOpen} />);
  return { onCheck, onOpen };
}

beforeEach(() => {
  window.localStorage.clear();
  viewport(false);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('NextQuestsPanel', () => {
  it('rien si aucune ligne', () => {
    renderPanel([]);
    expect(screen.queryByRole('region', { name: 'Prochaines quêtes' })).not.toBeInTheDocument();
  });

  it('mobile : déplié, case et libellé déclenchent leurs callbacks', () => {
    const r = row();
    const { onCheck, onOpen } = renderPanel([r]);
    const region = screen.getByRole('region', { name: 'Prochaines quêtes' });
    expect(within(region).getByRole('button', { name: 'Prochaines quêtes' })).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(within(region).getByRole('button', { name: 'Cocher « Poncer les murs » — Refaire le garage' }));
    expect(onCheck).toHaveBeenCalledWith(r);

    // Le libellé a pour nom son contenu texte ; la case commence par « Cocher ».
    fireEvent.click(within(region).getByRole('button', { name: /^Refaire le garage/ }));
    expect(onOpen).toHaveBeenCalledWith('a');
  });

  it('sous-étape : libellé de la sous-étape et titre de sa quête', () => {
    renderPanel([row({ action: { kind: 'step', questId: 'q1', stepId: 's2', label: 'Acheter la lasure', questTitle: 'Peindre' } })]);
    const item = within(screen.getByRole('region', { name: 'Prochaines quêtes' })).getByRole('listitem');
    expect(item).toHaveTextContent('Acheter la lasure');
    expect(item).toHaveTextContent('Peindre');
  });

  it('badges : rendus s’ils sont fournis, aucun sinon', () => {
    renderPanel([row(), row({ cardId: 'b', badges: [{ id: 'dormant', label: 'Assoupie · 15 j' }] })]);
    const items = within(screen.getByRole('region', { name: 'Prochaines quêtes' })).getAllByRole('listitem');
    expect(items[0]).not.toHaveTextContent('Assoupie');
    expect(items[1]).toHaveTextContent('Assoupie · 15 j');
  });

  it('desktop : replié par défaut, la liste apparaît au clic', () => {
    viewport(true);
    renderPanel([row()]);
    const toggle = screen.getByRole('button', { name: 'Prochaines quêtes' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listitem')).toBeInTheDocument();
  });

  it('case désactivée pendant la coche de cette carte', () => {
    renderPanel([row(), row({ cardId: 'b', projectLabel: 'Potager' })], new Set(['a']));
    expect(screen.getByRole('button', { name: 'Cocher « Poncer les murs » — Refaire le garage' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cocher « Poncer les murs » — Potager' })).toBeEnabled();
  });

  it('la liste n’a pas d’attribut role="list" (sélecteurs e2e de la grille)', () => {
    const { container } = render(
      <NextQuestsPanel rows={[row()]} pendingCardIds={new Set()} onCheck={vi.fn()} onOpen={vi.fn()} />
    );
    expect(container.querySelector('[role="list"]')).toBeNull();
  });
});
