// @vitest-environment jsdom
// components/ui/ConfirmDialog.test.tsx
// Modale de confirmation générique : ouverture conditionnelle, focus initial
// sur "Annuler" (action destructive — pas de confirmation par défaut au
// clavier), Escape, clic sur le fond.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog';

afterEach(() => cleanup());

describe('ConfirmDialog', () => {
  it('open=false → rien de rendu', () => {
    render(
      <ConfirmDialog
        open={false}
        title="Supprimer ?"
        description="Action définitive."
        confirmLabel="Supprimer"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('open=true → dialog affiché, focus initial sur "Annuler"', () => {
    render(
      <ConfirmDialog
        open={true}
        title="Supprimer ?"
        description="Action définitive."
        confirmLabel="Supprimer"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus();
  });

  it('clic sur "Annuler" → onCancel appelé, pas onConfirm', async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog open title="T" description="D" confirmLabel="Supprimer" onConfirm={onConfirm} onCancel={onCancel} />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('clic sur le bouton de confirmation → onConfirm appelé', async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog open title="T" description="D" confirmLabel="Supprimer définitivement" onConfirm={onConfirm} onCancel={vi.fn()} />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('Escape → onCancel appelé', () => {
    const onCancel = vi.fn();
    render(
      <ConfirmDialog open title="T" description="D" confirmLabel="Supprimer" onConfirm={vi.fn()} onCancel={onCancel} />
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('clic sur le fond (backdrop) → onCancel appelé', async () => {
    const onCancel = vi.fn();
    render(
      <ConfirmDialog open title="T" description="D" confirmLabel="Supprimer" onConfirm={vi.fn()} onCancel={onCancel} />
    );
    // Le dialogue est rendu dans un portal sur `body`, hors du conteneur de test.
    const backdrop = document.body.querySelector('[data-dialog-backdrop]') as HTMLElement;
    await userEvent.click(backdrop);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('fermeture → focus rendu à l’élément actif à l’ouverture (s’il est toujours dans le DOM)', () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Ouvrir</button>
          {/* onCancel inline : nouvelle identité à chaque rendu, ne doit pas re-capturer le focus. */}
          <ConfirmDialog open={open} title="T" description="D" confirmLabel="Supprimer" onConfirm={vi.fn()} onCancel={() => setOpen(false)} />
        </>
      );
    }
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Ouvrir' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('démontage (rendu conditionnel par le parent) → focus rendu au déclencheur', () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Ouvrir</button>
          {open && (
            <ConfirmDialog open title="T" description="D" confirmLabel="Supprimer" onConfirm={vi.fn()} onCancel={() => setOpen(false)} />
          )}
        </>
      );
    }
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Ouvrir' });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger).toHaveFocus();
  });

  it('deux ConfirmDialog ouverts en même temps ont des aria-labelledby différents (#187)', () => {
    render(
      <>
        <ConfirmDialog open title="Premier" description="D1" confirmLabel="Oui" onConfirm={vi.fn()} onCancel={vi.fn()} />
        <ConfirmDialog open title="Second" description="D2" confirmLabel="Oui" onConfirm={vi.fn()} onCancel={vi.fn()} />
      </>
    );
    const [first, second] = screen.getAllByRole('alertdialog', { hidden: true });
    expect(first.getAttribute('aria-labelledby')).not.toBe(second.getAttribute('aria-labelledby'));
    expect(first.getAttribute('aria-describedby')).not.toBe(second.getAttribute('aria-describedby'));
    expect(first).toHaveAccessibleName('Premier');
    expect(second).toHaveAccessibleName('Second');
  });
});
