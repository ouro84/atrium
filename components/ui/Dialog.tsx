'use client';
// components/ui/Dialog.tsx
// Dialogue modal maison (issue #187) : portal sur `body`, role dialog/alertdialog
// + aria-modal, focus initial, piège de Tab, Échap, retour du focus, verrou du
// scroll et pile (`dialog-stack`) qui rend inerte tout ce qui n'est pas le
// dialogue du dessus.
//
// Clavier : UN écouteur `keydown` sur `window`, en phase de bouillonnement,
// jamais en capture. Il passe donc après les écouteurs React et les écouteurs
// `document` des éléments imbriqués (menu « ⋯ », édition de quête…), qui
// doivent appeler `preventDefault()` quand ils consomment Échap : le dialogue
// ignore alors la touche.

import { useEffect, useRef, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { FOCUSABLE_SELECTOR } from './focus-trap';
import { exemptFocusables, isTopDialog, pushDialog, removeDialog } from './dialog-stack';

export type DialogLayer = 'modal' | 'viewer' | 'confirm';

export interface DialogProps {
  open: boolean;
  /** Échap (haut de pile) et clic sur le voile. */
  onClose: () => void;
  /** aria-label. */
  label?: string;
  /** aria-labelledby (prioritaire sur `label`). */
  labelledBy?: string;
  describedBy?: string;
  role?: 'dialog' | 'alertdialog';
  layer?: DialogLayer;
  /** Défaut : premier focusable du panneau, sinon le panneau (tabIndex -1). */
  initialFocusRef?: RefObject<HTMLElement | null>;
  closeOnBackdrop?: boolean;
  panelClassName?: string;
  backdropClassName?: string;
  children: ReactNode;
}

const LAYER_CLASSES: Record<DialogLayer, { backdrop: string; panel: string }> = {
  modal: { backdrop: 'z-[var(--z-modal-backdrop)]', panel: 'z-[var(--z-modal)]' },
  viewer: { backdrop: 'z-[var(--z-viewer)]', panel: 'z-[var(--z-viewer)]' },
  confirm: { backdrop: 'z-[var(--z-confirm-backdrop)]', panel: 'z-[var(--z-confirm)]' },
};

const subscribeNoop = () => () => {};

/** Piège de Tab : boucle sur les focusables du panneau suivis de ceux de la zone de toasts. */
function cycleTab(e: KeyboardEvent, panel: HTMLElement): void {
  const inPanel = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  const extra = exemptFocusables();
  const focusables = [...inPanel, ...extra];
  if (focusables.length === 0) {
    e.preventDefault();
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;

  // Cible explicite aux frontières ; entre deux frontières, le navigateur avance seul.
  let target: HTMLElement | null = null;
  if (!(active instanceof HTMLElement) || !focusables.includes(active)) {
    target = first;
  } else if (e.shiftKey) {
    if (active === first) target = last;
    else if (extra.length > 0 && inPanel.length > 0 && active === extra[0]) {
      target = inPanel[inPanel.length - 1];
    }
  } else if (active === last) {
    target = first;
  } else if (extra.length > 0 && inPanel.length > 0 && active === inPanel[inPanel.length - 1]) {
    target = extra[0];
  }
  if (target) {
    e.preventDefault();
    target.focus();
  }
}

export function Dialog({
  open,
  onClose,
  label,
  labelledBy,
  describedBy,
  role = 'dialog',
  layer = 'modal',
  initialFocusRef,
  closeOnBackdrop = true,
  panelClassName,
  backdropClassName = 'bg-scrim/40',
  children,
}: DialogProps) {
  // Pas de `document` au rendu serveur : rien avant le montage côté client.
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const active = open && mounted;

  // Enregistrement dans la pile, focus initial, retour du focus. Effet dépendant
  // de `active` seul : un `onClose` inline ne doit pas re-capturer le focus.
  useEffect(() => {
    if (!active) return;
    const root = rootRef.current;
    const panel = panelRef.current;
    if (!root || !panel) return;

    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    pushDialog(root);

    const target =
      initialFocusRef?.current ?? panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ?? panel;
    target.focus();

    return () => {
      removeDialog(root);
      if (previous?.isConnected) previous.focus();
    };
    // `initialFocusRef` est un ref stable, lu une seule fois à l'ouverture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => {
    if (!active) return;

    function handleKeyDown(e: KeyboardEvent) {
      const root = rootRef.current;
      const panel = panelRef.current;
      if (!root || !panel) return;
      if (e.defaultPrevented || !isTopDialog(root)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Tab') {
        cycleTab(e, panel);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [active, onClose]);

  if (!active) return null;

  const layerClasses = LAYER_CLASSES[layer];

  return createPortal(
    <div ref={rootRef} data-dialog-root="">
      <div
        data-dialog-backdrop=""
        className={`fixed inset-0 ${layerClasses.backdrop} ${backdropClassName}`}
        onClick={closeOnBackdrop ? onClose : undefined}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={`${layerClasses.panel} focus:outline-none ${panelClassName ?? ''}`.trim()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
