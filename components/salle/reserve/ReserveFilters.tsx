// components/salle/reserve/ReserveFilters.tsx
// Filtres compacts de la Réserve (#191 ; prototype d/boucle-11 reserve.html `.filters`) : UNE rangée avant la
// première carte, y compris sur téléphone. À gauche, les catégories sont les onglets d'un classeur
// (`radiogroup`, tabulation itinérante : un seul onglet à `tabIndex 0`, flèches, Début et Fin déplacent la
// sélection ET le focus, en boucle) ; la rangée défile à l'horizontale (fondu à droite sous 48rem) ; à
// droite, le menu de tri, qui ne défile pas. Le focus d'un onglet survit au re-rendu : les onglets sont
// clés par catégorie, jamais recréés. Ni `select` ni case à cocher. Effectif en CHIFFRE `aria-hidden`.
'use client';

import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { SortMenu } from '@/components/salle/reserve/SortMenu';
import type { CategoryTab, ReserveSortKey } from '@/lib/reserve';
import styles from './ReserveFilters.module.css';

export interface ReserveFiltersProps {
  tabs: CategoryTab[];
  value: string;
  onValueChange: (key: string) => void;
  sort: ReserveSortKey;
  onSortChange: (key: ReserveSortKey) => void;
}

export function ReserveFilters({ tabs, value, onValueChange, sort, onSortChange }: ReserveFiltersProps) {
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const mounted = useRef(false);

  // L'onglet choisi est ramené dans la vue (jsdom n'a pas scrollIntoView). Pas au premier rendu.
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const el = tabRefs.current.get(value);
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [value]);

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const count = tabs.length;
    if (count === 0) return;
    const index = Math.max(0, tabs.findIndex(tab => tab.key === value));
    const targets: Partial<Record<string, number>> = {
      ArrowRight: (index + 1) % count,
      ArrowDown: (index + 1) % count,
      ArrowLeft: (index - 1 + count) % count,
      ArrowUp: (index - 1 + count) % count,
      Home: 0,
      End: count - 1,
    };
    const next = targets[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const key = tabs[next].key;
    onValueChange(key);
    tabRefs.current.get(key)?.focus();
  }

  return (
    <div role="group" aria-label="Filtres" className={styles.row}>
      <div role="radiogroup" aria-label="Filtrer par catégorie" onKeyDown={onKeyDown} className={styles.cats}>
        {tabs.map(tab => {
          const checked = tab.key === value;
          return (
            <button
              key={tab.key}
              ref={el => {
                if (el) tabRefs.current.set(tab.key, el);
                else tabRefs.current.delete(tab.key);
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              onClick={() => onValueChange(tab.key)}
              className={styles.tab}
            >
              {tab.label}
              <small aria-hidden="true" className={styles.count}>
                {tab.count}
              </small>
            </button>
          );
        })}
      </div>
      <SortMenu value={sort} onChange={onSortChange} />
    </div>
  );
}
