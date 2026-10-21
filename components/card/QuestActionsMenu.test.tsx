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

describe('QuestActionsMenu — nom complet, déclencheur stylable, entrées nommées et danger (#192)', () => {
  it('ariaLabel remplace « Actions : {label} » sur le bouton et le menu', async () => {
    render(<QuestActionsMenu label="x" ariaLabel="Actions de la carte" items={items()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Actions de la carte' }));
    expect(screen.getByRole('menu', { name: 'Actions de la carte' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Actions : x')).not.toBeInTheDocument();
  });

  it('entrée tone danger → text-danger ; sans tone → text-ink', async () => {
    render(
      <QuestActionsMenu
        label="x"
        items={[
          { id: 'other', label: 'Autre', onSelect: vi.fn() },
          { id: 'delete', label: 'Supprimer…', tone: 'danger', onSelect: vi.fn() },
        ]}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Actions : x' }));
    const danger = screen.getByRole('menuitem', { name: 'Supprimer…' });
    expect(danger).toHaveClass('text-danger');
    expect(danger).not.toHaveClass('text-ink');
    expect(screen.getByRole('menuitem', { name: 'Autre' })).toHaveClass('text-ink');
  });

  it('triggerClassName remplace les classes de couleur du déclencheur, taille et nom inchangés', () => {
    const { unmount } = render(<QuestActionsMenu label="x" items={items()} />);
    const plain = screen.getByRole('button', { name: 'Actions : x' });
    expect(plain).toHaveClass('text-muted', 'h-11', 'w-11');
    unmount();

    render(<QuestActionsMenu label="x" items={items()} triggerClassName="text-mat-plate-ink" />);
    const styled = screen.getByRole('button', { name: 'Actions : x' });
    expect(styled).toHaveClass('text-mat-plate-ink', 'h-11', 'w-11');
    expect(styled).not.toHaveClass('text-muted');
    expect(styled).not.toHaveClass('hover:text-ink');
  });

  it('ariaLabel d’entrée → nom du menuitem, texte visible = label', async () => {
    render(
      <QuestActionsMenu
        label="x"
        items={[
          { id: 'remiser', label: 'Remiser', ariaLabel: 'Remiser Alpha', onSelect: vi.fn() },
          { id: 'other', label: 'Autre', onSelect: vi.fn() },
        ]}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Actions : x' }));
    const named = screen.getByRole('menuitem', { name: 'Remiser Alpha' });
    expect(named).toHaveTextContent(/^Remiser$/);
    expect(screen.getByRole('menuitem', { name: 'Autre' })).not.toHaveAttribute('aria-label');
  });
});
