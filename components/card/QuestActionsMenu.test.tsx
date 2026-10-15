// @vitest-environment jsdom
// Menu « ⋯ » partagé (issue #162) : ouverture, focus, navigation clavier,
// fermeture (Échap, Tab, clic extérieur), sélection, désactivation.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { QuestActionsMenu, type QuestMenuItem } from './QuestActionsMenu';

afterEach(() => cleanup());

function items(): QuestMenuItem[] {
  return [
    { id: 'split', label: 'Découper avec l’IA', onSelect: vi.fn() },
    { id: 'dodojo', label: 'Envoyer vers Dodojo', onSelect: vi.fn() },
  ];
}
const trigger = () => screen.getByRole('button', { name: 'Actions : Poser le carrelage' });
const item = (name: string) => screen.getByRole('menuitem', { name });

describe('QuestActionsMenu', () => {
  it('aucune entrée → rien n’est rendu', () => {
    const { container } = render(<QuestActionsMenu label="Poser le carrelage" items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('ouvre le menu, focus sur la première entrée, toutes les entrées dans l’ordre', async () => {
    render(<QuestActionsMenu label="Poser le carrelage" items={items()} />);
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(trigger());
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('menuitem').map(el => el.textContent)).toEqual(['Découper avec l’IA', 'Envoyer vers Dodojo']);
    expect(item('Découper avec l’IA')).toHaveFocus();
  });

  it('flèches, Home et End déplacent le focus en boucle', async () => {
    render(<QuestActionsMenu label="Poser le carrelage" items={items()} />);
    await userEvent.click(trigger());
    await userEvent.keyboard('{ArrowDown}');
    expect(item('Envoyer vers Dodojo')).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(item('Découper avec l’IA')).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(item('Envoyer vers Dodojo')).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(item('Découper avec l’IA')).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(item('Envoyer vers Dodojo')).toHaveFocus();
  });

  it('sélection → menu fermé, focus rendu au bouton, onSelect appelé une fois', async () => {
    const list = items();
    render(<QuestActionsMenu label="Poser le carrelage" items={list} />);
    await userEvent.click(trigger());
    await userEvent.click(item('Envoyer vers Dodojo'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
    expect(list[1].onSelect).toHaveBeenCalledTimes(1);
    expect(list[0].onSelect).not.toHaveBeenCalled();
  });

  it('Échap ferme et rend le focus ; Tab ferme ; clic extérieur ferme', async () => {
    render(
      <>
        <QuestActionsMenu label="Poser le carrelage" items={items()} />
        <button type="button">Ailleurs</button>
      </>
    );
    await userEvent.click(trigger());
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();

    await userEvent.click(trigger());
    await userEvent.tab();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await userEvent.click(trigger());
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Ailleurs' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('disabled → bouton « ⋯ » désactivé', () => {
    render(<QuestActionsMenu label="Poser le carrelage" items={items()} disabled />);
    expect(trigger()).toBeDisabled();
  });
});
