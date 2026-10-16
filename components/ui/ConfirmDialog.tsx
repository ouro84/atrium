// components/ui/ConfirmDialog.tsx
'use client';

import { useId, useRef } from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

// Dialogue d'alerte (#187) : focus initial sur « Annuler » (action destructive,
// pas de confirmation par défaut au clavier), Échap et clic sur le voile =
// annuler. Focus, piège de Tab et retour du focus viennent de `Dialog`.
export function ConfirmDialog({ open, title, description, confirmLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      role="alertdialog"
      layer="confirm"
      labelledBy={titleId}
      describedBy={descriptionId}
      initialFocusRef={cancelButtonRef}
      backdropClassName="bg-scrim/40 backdrop-blur-sm"
      panelClassName="fixed left-1/2 top-1/2 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-md border border-surface-raised bg-surface p-6 shadow-xl"
    >
      <h2 id={titleId} className="font-display text-sm font-semibold text-ink">
        {title}
      </h2>
      <p id={descriptionId} className="mt-2 text-sm text-muted">
        {description}
      </p>
      <div className="mt-6 flex justify-end gap-3">
        <Button ref={cancelButtonRef} variant="secondary" onClick={onCancel}>
          Annuler
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
