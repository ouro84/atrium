// @vitest-environment jsdom
// components/salle/exposition/NextQuestsSheet.test.tsx
// Tiroir « Prochaines quêtes » (RG-21 réécrite, #190) : dialogue fermé par défaut, noms accessibles,
// badges, case inerte pendant la coche, bouton d'ouverture, clé localStorage héritée ignorée.
// Migration de NextQuestsPanel.test.tsx (le repli mémorisé n'existe plus).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { renderToString } from 'react-dom/server';
import { NextQuestsOpener, NextQuestsSheet, type NextQuestRow } from './NextQuestsSheet';

function row(over: Partial<NextQuestRow> = {}): NextQuestRow {
  return {
    cardId: 'a',
    projectLabel: 'Refaire le garage',
    action: { kind: 'quest', questId: 'q1', label: 'Poncer les murs' },
    badges: [],
    ...over,
  };
}

function renderSheet(rows: NextQuestRow[], opts: { open?: boolean; pending?: ReadonlySet<string> } = {}) {
  const onCheck = vi.fn();
  const onOpenCard = vi.fn();
  const onClose = vi.fn();
  render(
    <NextQuestsSheet
      open={opts.open ?? true}
      onClose={onClose}
      rows={rows}
      pendingCardIds={opts.pending ?? new Set()}
      onCheck={onCheck}
      onOpenCard={onOpenCard}
    />
  );
  return { onCheck, onOpenCard, onClose };
}

const dialog = () => screen.getByRole('dialog', { name: 'Prochaines quêtes' });

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe('NextQuestsSheet', () => {
  it('(a) fermé : rien dans le document', () => {
    renderSheet([row()], { open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Poncer les murs')).not.toBeInTheDocument();
  });

  it('(b) ouvert : la case et le libellé déclenchent leurs callbacks', () => {
    const r = row();
    const { onCheck, onOpenCard } = renderSheet([r]);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cocher « Poncer les murs » — Refaire le garage' }));
    expect(onCheck).toHaveBeenCalledWith(r);
    // Le libellé a pour nom son contenu texte ; la case commence par « Cocher ».
    fireEvent.click(within(dialog()).getByRole('button', { name: /^Refaire le garage/ }));
    expect(onOpenCard).toHaveBeenCalledWith('a');
  });

  it('(c) sous-étape : libellé de la sous-étape et titre de sa quête', () => {
    renderSheet([row({ action: { kind: 'step', questId: 'q1', stepId: 's2', label: 'Acheter la lasure', questTitle: 'Peindre' } })]);
    const item = within(dialog()).getByRole('listitem');
    expect(item).toHaveTextContent('Acheter la lasure');
    expect(item).toHaveTextContent('Peindre');
  });

  it('(d) badges : Assoupie une fois, Dans Dodojo, aucun sinon', () => {
    renderSheet([
      row(),
      row({ cardId: 'b', badges: [{ id: 'dormant', label: 'Assoupie · 21 j' }, { id: 'dodojo', label: 'Dans Dodojo' }] }),
    ]);
    const items = within(dialog()).getAllByRole('listitem');
    expect(items[0]).not.toHaveTextContent('Assoupie');
    expect(within(dialog()).getAllByText('Assoupie · 21 j')).toHaveLength(1);
    expect(items[1]).toHaveTextContent('Dans Dodojo');
  });

  it('(e) case inerte pendant la coche de cette carte (aria-disabled, jamais disabled)', () => {
    const { onCheck } = renderSheet([row(), row({ cardId: 'b', projectLabel: 'Potager' })], { pending: new Set(['a']) });
    const busy = screen.getByRole('button', { name: 'Cocher « Poncer les murs » — Refaire le garage' });
    // `disabled` sur le bouton focalisé renverrait le focus sur <body> (navigation clavier).
    expect(busy).toBeEnabled();
    expect(busy).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(busy);
    expect(onCheck).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Cocher « Poncer les murs » — Potager' })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('(f) aucune ligne : texte vide, jamais un dialogue sans contenu', () => {
    renderSheet([]);
    expect(within(dialog()).getByText('Aucune quête à cocher.')).toBeInTheDocument();
    expect(within(dialog()).queryByRole('listitem')).toBeNull();
  });

  it('(g) Échap ferme le tiroir', () => {
    const { onClose } = renderSheet([row()]);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('(g) le bouton Fermer ferme aussi', () => {
    const { onClose } = renderSheet([row()]);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Fermer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('(i) une clé localStorage héritée est ignorée sans erreur', () => {
    window.localStorage.setItem('atrium.nextQuests.open', 'true');
    renderSheet([row()], { open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    cleanup();
    renderSheet([row()]);
    expect(dialog()).toBeInTheDocument();
  });
});

describe('NextQuestsOpener', () => {
  it('(h) nom exact, aria-expanded absent au rendu serveur', () => {
    const html = renderToString(<NextQuestsOpener onClick={vi.fn()} expanded={false} />);
    expect(html).toContain('aria-label="Prochaines quêtes"');
    expect(html).not.toContain('aria-expanded');
  });

  it('(h) après montage : aria-expanded posé, reflète expanded', () => {
    const { rerender } = render(<NextQuestsOpener onClick={vi.fn()} expanded={false} />);
    const button = screen.getByRole('button', { name: 'Prochaines quêtes' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    rerender(<NextQuestsOpener onClick={vi.fn()} expanded />);
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });

  it('le clic appelle onClick', () => {
    const onClick = vi.fn();
    render(<NextQuestsOpener onClick={onClick} expanded={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Prochaines quêtes' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
