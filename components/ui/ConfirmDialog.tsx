// components/ui/ConfirmDialog.tsx
'use client';

import { useEffect, useRef } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, description, confirmLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);

  // Rend le focus à l'élément actif à l'ouverture quand la modale se ferme
  // (open → false ou démontage par le parent), s'il est toujours dans le DOM.
  // Effet distinct, dépendant de `open` seul : un `onCancel` inline change
  // d'identité à chaque rendu et ne doit pas re-capturer le focus (qui est
  // alors dans la modale). Déclaré AVANT l'effet qui focalise « Annuler ».
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    cancelButtonRef.current?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onCancel();
        return;
      }
      if (e.key !== 'Tab') return;
      const first = cancelButtonRef.current;
      const last = confirmButtonRef.current;
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-[var(--z-confirm-backdrop)] bg-scrim/40 backdrop-blur-sm"
        onClick={onCancel}
        aria-hidden="true"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
        className="fixed left-1/2 top-1/2 z-[var(--z-confirm)] w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-md border border-surface-raised bg-surface p-6 shadow-xl"
      >
        <h2 id="confirm-dialog-title" className="font-display text-sm font-semibold text-ink">
          {title}
        </h2>
        <p id="confirm-dialog-description" className="mt-2 text-sm text-muted">
          {description}
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onCancel}
            className="flex min-h-11 items-center justify-center rounded-md border border-surface-raised px-4 text-xs font-medium text-ink transition-colors hover:bg-surface-raised"
          >
            Annuler
          </button>
          <button
            ref={confirmButtonRef}
            type="button"
            onClick={onConfirm}
            className="flex min-h-11 items-center justify-center rounded-md bg-danger px-4 text-xs font-semibold text-on-danger transition-opacity hover:opacity-90"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </>
  );
}
