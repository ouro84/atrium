// components/salle/reserve/SortMenu.tsx
// Menu de tri de la Réserve (#191 ; prototype d/boucle-11 reserve.html `.sort`) : un bouton 44 px (icône seule
// sous 48rem, icône et libellé au-dessus) qui ouvre un menu de `menuitemradio`. Même grammaire clavier que
// QuestActionsMenu : ouverture au clic ou à ArrowDown, focus sur l'entrée cochée, flèches et Début/Fin en
// boucle, Entrée ou Espace choisit, ferme et rend le focus au bouton. ÉCHAP ferme, appelle `preventDefault()`
// (le Dialog parent ignore un Échap déjà traité, #187) et rend le focus au bouton ; Tab ferme ; un
// `pointerdown` hors du menu ferme. Le bouton passe par `Button` (secondaire, matière chemise).
'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { RESERVE_SORTS, type ReserveSortKey } from '@/lib/reserve';
import styles from './SortMenu.module.css';

function SortIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M7 4v16M3.5 16.5L7 20l3.5-3.5" />
      <path d="M13 7h8M13 12h6M13 17h4" />
    </svg>
  );
}

export function SortMenu({ value, onChange }: { value: ReserveSortKey; onChange: (key: ReserveSortKey) => void }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const current = RESERVE_SORTS.find(sort => sort.key === value) ?? RESERVE_SORTS[0];

  useEffect(() => {
    if (!open) return;
    const checked = Math.max(0, RESERVE_SORTS.findIndex(sort => sort.key === value));
    itemRefs.current[checked]?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      // Touche consommée : l'inspecteur (Dialog) ignore un Échap déjà traité.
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
    // `value` n'est lu qu'à l'ouverture (entrée cochée) : le menu ne se rouvre pas quand il change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function onTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' && !open) {
      event.preventDefault();
      setOpen(true);
    }
  }

  function onMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Tab') {
      // Le focus passe au bouton AVANT l'action par défaut : Tab part du bouton, pas d'une entrée démontée.
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    const buttons = itemRefs.current.filter((b): b is HTMLButtonElement => b !== null);
    const last = buttons.length - 1;
    const index = buttons.findIndex(b => b === document.activeElement);
    const targets: Partial<Record<string, number>> = {
      ArrowDown: index >= last ? 0 : index + 1,
      ArrowUp: index <= 0 ? last : index - 1,
      Home: 0,
      End: last,
    };
    const next = targets[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[next]?.focus();
  }

  function choose(key: ReserveSortKey) {
    setOpen(false);
    triggerRef.current?.focus();
    onChange(key);
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <Button
        ref={triggerRef}
        variant="secondary"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Trier par : ${current.label}`}
        onClick={() => setOpen(v => !v)}
        onKeyDown={onTriggerKeyDown}
        className="min-w-11 bg-mat-folder! border-mat-folder-edge! hover:bg-mat-folder-edge! px-2.5! md:px-3.5!"
      >
        <SortIcon />
        <span className="hidden md:inline">{current.label}</span>
      </Button>
      {open && (
        <div id={menuId} role="menu" aria-label="Ordre de tri" onKeyDown={onMenuKeyDown} className={styles.menu}>
          {RESERVE_SORTS.map((sort, index) => (
            <button
              key={sort.key}
              ref={el => {
                itemRefs.current[index] = el;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={sort.key === value}
              onClick={() => choose(sort.key)}
              className={styles.item}
            >
              {sort.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
