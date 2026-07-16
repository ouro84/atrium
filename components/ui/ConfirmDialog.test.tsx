// @vitest-environment jsdom
// components/ui/ConfirmDialog.test.tsx
// Modale de confirmation générique : ouverture conditionnelle, focus initial
// sur "Annuler" (action destructive — pas de confirmation par défaut au
// clavier), Escape, clic sur le fond.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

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
    const { container } = render(
      <ConfirmDialog open title="T" description="D" confirmLabel="Supprimer" onConfirm={vi.fn()} onCancel={onCancel} />
    );
    const backdrop = container.querySelector('[aria-hidden="true"]') as HTMLElement;
    await userEvent.click(backdrop);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
