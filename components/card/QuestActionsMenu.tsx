// components/card/QuestActionsMenu.tsx
// Menu « ⋯ » d'une quête ou d'une sous-étape (issue #162) : coquille partagée
// par les actions de quête (envoi Dodojo RG-25, découpage IA RG-24). Ne sait
// rien des actions : chaque entrée apporte son libellé et son onSelect.
'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';

export interface QuestMenuItem {
  id: string;
  label: string;
  onSelect: () => void;
}

interface QuestActionsMenuProps {
  /** Titre de la quête ou libellé de la sous-étape (nom accessible du bouton). */
  label: string;
  items: QuestMenuItem[];
  /** Action en cours (ex. envoi Dodojo) : le bouton « ⋯ » est inerte. */
  disabled?: boolean;
}

export function QuestActionsMenu({ label, items, disabled = false }: QuestActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[0]?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      // Touche consommée : le Dialog parent (inspecteur) ignore un Échap déjà traité (#187).
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  if (items.length === 0) return null;

  function onMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    const buttons = itemRefs.current.filter((b): b is HTMLButtonElement => b !== null);
    const last = buttons.length - 1;
    const current = buttons.findIndex(b => b === document.activeElement);
    const targets: Partial<Record<string, number>> = {
      ArrowDown: current >= last ? 0 : current + 1,
      ArrowUp: current <= 0 ? last : current - 1,
      Home: 0,
      End: last,
    };
    const next = targets[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[next]?.focus();
  }

  // L'entrée se démonte avec le menu : le focus revient au déclencheur AVANT
  // l'action, qu'un ConfirmDialog ouvert par onSelect restaure à sa fermeture.
  function select(item: QuestMenuItem) {
    setOpen(false);
    triggerRef.current?.focus();
    item.onSelect();
  }

  return (
    <div ref={containerRef} className="relative flex-shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Actions : ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={disabled}
        onClick={() => setOpen(value => !value)}
        className="flex h-11 w-11 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={`Actions : ${label}`}
          onKeyDown={onMenuKeyDown}
          className="absolute right-0 top-full z-10 mt-1 w-56 rounded-md border border-surface-raised bg-surface p-1 shadow-lg"
        >
          {items.map((item, index) => (
            <button
              key={item.id}
              ref={el => {
                itemRefs.current[index] = el;
              }}
              type="button"
              role="menuitem"
              onClick={() => select(item)}
              className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm text-ink transition-colors hover:bg-surface-raised"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
