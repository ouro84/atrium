// @vitest-environment jsdom
// components/card/QuestEditor.test.tsx
// Mode édition des quêtes (RG-19, issue #158) : champs, brouillons d'ajout,
// bornes 1–15, éléments temporaires, clavier.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { QuestEditor } from './QuestEditor';
import type { Quest } from '@/types';

afterEach(() => cleanup());

function q(id: string, order: number, o: Partial<Quest> = {}): Quest {
  return { id, card_id: 'c1', title: `Quête ${id}`, instruction_details: '', sequence_order: order, is_completed: false, ...o };
}

function setup(quests: Quest[]) {
  const onEdit = vi.fn();
  const onDone = vi.fn();
  render(<QuestEditor quests={quests} onEdit={onEdit} onDone={onDone} />);
  return { onEdit, onDone };
}

describe('QuestEditor', () => {
  it('renommer une quête : commit au blur avec le titre nettoyé', () => {
    const { onEdit } = setup([q('q1', 1, { instruction_details: 'Détail' })]);
    const input = screen.getByRole('textbox', { name: 'Titre de la quête 1' });
    fireEvent.change(input, { target: { value: '  Poncer  ' } });
    fireEvent.blur(input);
    expect(onEdit).toHaveBeenCalledWith({ type: 'updateQuest', questId: 'q1', title: 'Poncer', details: 'Détail' });
  });

  it('Entrée commit, valeur inchangée n’émet rien', () => {
    const { onEdit } = setup([q('q1', 1)]);
    const input = screen.getByRole('textbox', { name: 'Titre de la quête 1' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('vider un titre restaure l’ancien et n’appelle rien', () => {
    const { onEdit } = setup([q('q1', 1)]);
    const input = screen.getByRole('textbox', { name: 'Titre de la quête 1' });
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.blur(input);
    expect(onEdit).not.toHaveBeenCalled();
    expect(input).toHaveValue('Quête q1');
    expect(screen.getByRole('alert')).toHaveTextContent('Le titre est obligatoire.');
  });

  it('Échap restaure sans émettre', () => {
    const { onEdit } = setup([q('q1', 1)]);
    const input = screen.getByRole('textbox', { name: 'Titre de la quête 1' });
    fireEvent.change(input, { target: { value: 'Autre' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input).toHaveValue('Quête q1');
    fireEvent.blur(input);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('détail : commit au blur avec le titre courant', () => {
    const { onEdit } = setup([q('q1', 1)]);
    const area = screen.getByRole('textbox', { name: 'Détail de la quête 1' });
    fireEvent.change(area, { target: { value: 'Grain 120' } });
    fireEvent.blur(area);
    expect(onEdit).toHaveBeenCalledWith({ type: 'updateQuest', questId: 'q1', title: 'Quête q1', details: 'Grain 120' });
  });

  it('ajouter une quête via le brouillon (Entrée)', () => {
    const { onEdit } = setup([q('q1', 1)]);
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une quête' }));
    const draft = screen.getByRole('textbox', { name: 'Nouvelle quête' });
    expect(draft).toHaveFocus();
    fireEvent.change(draft, { target: { value: 'Peindre' } });
    fireEvent.keyDown(draft, { key: 'Enter' });
    expect(onEdit).toHaveBeenCalledWith({ type: 'addQuest', tempId: expect.stringMatching(/^tmp-/), title: 'Peindre' });
    expect(screen.queryByRole('textbox', { name: 'Nouvelle quête' })).toBeNull();
  });

  it('brouillon vide quitté → fermé sans rien émettre', () => {
    const { onEdit } = setup([q('q1', 1)]);
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une quête' }));
    fireEvent.blur(screen.getByRole('textbox', { name: 'Nouvelle quête' }));
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox', { name: 'Nouvelle quête' })).toBeNull();
  });

  it('ajouter une sous-étape', () => {
    const { onEdit } = setup([q('q1', 1)]);
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter une sous-étape à la quête 1' }));
    const draft = screen.getByRole('textbox', { name: 'Nouvelle sous-étape' });
    fireEvent.change(draft, { target: { value: 'Scotcher' } });
    fireEvent.blur(draft);
    expect(onEdit).toHaveBeenCalledWith({ type: 'addStep', questId: 'q1', tempId: expect.stringMatching(/^tmp-/), label: 'Scotcher' });
  });

  it('renommer et supprimer une sous-étape', () => {
    const { onEdit } = setup([
      q('q1', 1, { steps: [{ id: 's1', quest_id: 'q1', sequence_order: 1, label: 'Scotcher', is_completed: false }] }),
    ]);
    const input = screen.getByRole('textbox', { name: 'Sous-étape 1 de la quête 1' });
    fireEvent.change(input, { target: { value: 'Bâcher' } });
    fireEvent.blur(input);
    expect(onEdit).toHaveBeenCalledWith({ type: 'updateStep', questId: 'q1', stepId: 's1', label: 'Bâcher' });
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la sous-étape « Scotcher »' }));
    expect(onEdit).toHaveBeenCalledWith({ type: 'deleteStep', questId: 'q1', stepId: 's1' });
  });

  it('supprimer une quête émet deleteQuest', () => {
    const { onEdit } = setup([q('q1', 1), q('q2', 2)]);
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la quête « Quête q2 »' }));
    expect(onEdit).toHaveBeenCalledWith({ type: 'deleteQuest', questId: 'q2' });
  });

  it('dernière quête : 🗑 désactivé avec aide', () => {
    setup([q('q1', 1)]);
    const del = screen.getByRole('button', { name: 'Supprimer la quête « Quête q1 »' });
    expect(del).toBeDisabled();
    expect(del).toHaveAccessibleDescription('Une carte garde au moins une quête');
  });

  it('15 quêtes : ajout désactivé avec aide', () => {
    setup(Array.from({ length: 15 }, (_, i) => q(`q${i + 1}`, i + 1)));
    const add = screen.getByRole('button', { name: '+ Ajouter une quête' });
    expect(add).toBeDisabled();
    expect(add).toHaveAccessibleDescription('15 quêtes maximum');
  });

  it("un élément temporaire n'est ni renommable ni supprimable", () => {
    setup([q('q1', 1), q('tmp-9', 2, { title: 'En cours' })]);
    expect(screen.getByRole('textbox', { name: 'Titre de la quête 2' })).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: 'Supprimer la quête « En cours »' })).toBeDisabled();
  });

  it('coches visibles mais désactivées, reflétant l’état ; « Terminé » appelle onDone', () => {
    const { onDone } = setup([
      q('q1', 1, { is_completed: true }),
      q('q2', 2, {
        steps: [
          { id: 's1', quest_id: 'q2', sequence_order: 1, label: 'Faite', is_completed: true },
          { id: 's2', quest_id: 'q2', sequence_order: 2, label: 'À faire', is_completed: false },
        ],
      }),
    ]);
    const done = screen.getByRole('checkbox', { name: 'Quête 1 terminée' });
    const open = screen.getByRole('checkbox', { name: 'Quête 2 terminée' });
    const stepDone = screen.getByRole('checkbox', { name: 'Sous-étape 1 de la quête 2 terminée' });
    const stepOpen = screen.getByRole('checkbox', { name: 'Sous-étape 2 de la quête 2 terminée' });
    for (const cb of [done, open, stepDone, stepOpen]) expect(cb).toBeDisabled();
    expect(done).toBeChecked();
    expect(open).not.toBeChecked();
    expect(stepDone).toBeChecked();
    expect(stepOpen).not.toBeChecked();
    // Les noms des coches ne collisionnent pas avec ceux des champs texte.
    expect(screen.getByRole('textbox', { name: 'Sous-étape 1 de la quête 2' })).toHaveValue('Faite');
    fireEvent.click(screen.getByRole('button', { name: 'Terminé' }));
    expect(onDone).toHaveBeenCalled();
  });

  it('détail invalide (> 2000) : valeur restaurée, alerte, aucun onEdit', () => {
    const { onEdit } = setup([q('q1', 1, { instruction_details: 'Détail' })]);
    const area = screen.getByRole('textbox', { name: 'Détail de la quête 1' });
    fireEvent.change(area, { target: { value: 'x'.repeat(2001) } });
    fireEvent.blur(area);
    expect(onEdit).not.toHaveBeenCalled();
    expect(area).toHaveValue('Détail');
    expect(screen.getByRole('alert')).toHaveTextContent('Le détail dépasse 2000 caractères.');
    expect(area).toHaveAttribute('aria-invalid', 'true');
  });

  it('le focus reste sur le champ quand le parent applique le nouveau titre', () => {
    const onEdit = vi.fn();
    const props = { onEdit, onDone: vi.fn() };
    const { rerender } = render(<QuestEditor quests={[q('q1', 1)]} {...props} />);
    const input = screen.getByRole('textbox', { name: 'Titre de la quête 1' });
    input.focus();
    fireEvent.change(input, { target: { value: 'Poncer' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    rerender(<QuestEditor quests={[q('q1', 1, { title: 'Poncer' })]} {...props} />);
    const same = screen.getByRole('textbox', { name: 'Titre de la quête 1' });
    expect(same).toBe(input);
    expect(same).toHaveFocus();
    expect(same).toHaveValue('Poncer');
  });

  it('Entrée dans le brouillon de quête rend le focus à « + Ajouter une quête »', () => {
    setup([q('q1', 1)]);
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une quête' }));
    const draft = screen.getByRole('textbox', { name: 'Nouvelle quête' });
    fireEvent.change(draft, { target: { value: 'Peindre' } });
    fireEvent.keyDown(draft, { key: 'Enter' });
    expect(screen.getByRole('button', { name: '+ Ajouter une quête' })).toHaveFocus();
  });

  it('Échap dans le brouillon de sous-étape rend le focus à son bouton', () => {
    setup([q('q1', 1)]);
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter une sous-étape à la quête 1' }));
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Nouvelle sous-étape' }), { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Ajouter une sous-étape à la quête 1' })).toHaveFocus();
  });

  it('changement + Entrée + blur n’émet qu’une seule fois', () => {
    const { onEdit } = setup([q('q1', 1)]);
    const input = screen.getByRole('textbox', { name: 'Titre de la quête 1' });
    fireEvent.change(input, { target: { value: 'Poncer' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('boutons « + » et 🗑 jamais bloqués par une opération en cours (ni disabled ni aria-disabled)', () => {
    setup([q('q1', 1), q('q2', 2, { steps: [{ id: 's1', quest_id: 'q2', sequence_order: 1, label: 'Un', is_completed: false }] })]);
    const buttons = [
      screen.getByRole('button', { name: '+ Ajouter une quête' }),
      screen.getByRole('button', { name: 'Ajouter une sous-étape à la quête 1' }),
      screen.getByRole('button', { name: 'Supprimer la quête « Quête q1 »' }),
      screen.getByRole('button', { name: 'Supprimer la sous-étape « Un »' }),
    ];
    for (const btn of buttons) {
      expect(btn).toBeEnabled();
      expect(btn).not.toHaveAttribute('aria-disabled');
    }
  });

  it('commit au blur puis clic sur « + Sous-étape » : le rename est émis et le brouillon s’ouvre', () => {
    const { onEdit } = setup([q('q1', 1)]);
    const input = screen.getByRole('textbox', { name: 'Titre de la quête 1' });
    fireEvent.change(input, { target: { value: 'Poncer' } });
    fireEvent.blur(input);
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter une sous-étape à la quête 1' }));
    expect(onEdit).toHaveBeenCalledWith({ type: 'updateQuest', questId: 'q1', title: 'Poncer', details: '' });
    expect(screen.getByRole('textbox', { name: 'Nouvelle sous-étape' })).toHaveFocus();
  });
});
