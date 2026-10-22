// components/salle/exposition/useCarousel.ts
// Carrousel mobile de l'Exposition (#190) : la carte courante se déduit du défilement du <ul>
// (scroll-snap), les flèches et les pastilles défilent par `goTo`. L'index est DÉRIVÉ au rendu
// (`clampSlot(rawIndex, count)`) : une carte qui quitte la salle (Remiser, archivage) pendant qu'on est
// sur la dernière re-borne l'index sans effet. Aucun accès à `window` ni `document` pendant le rendu
// (hydratation) ; l'écouteur de défilement est passif et posé par un effet.
'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { clampSlot, slotFromScroll, slotScrollLeft } from '@/lib/exposition-carousel';

/** Pas entre deux cartes : écart des `offsetLeft` des deux premières (repli : largeur de la première). */
function stepOf(list: HTMLElement): number {
  const [first, second] = [list.children[0], list.children[1]] as Array<HTMLElement | undefined>;
  if (!first) return 0;
  return second ? second.offsetLeft - first.offsetLeft : first.offsetWidth;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useCarousel(count: number): {
  listRef: RefObject<HTMLUListElement | null>;
  current: number;
  goTo: (index: number) => void;
} {
  const listRef = useRef<HTMLUListElement | null>(null);
  const [rawIndex, setRawIndex] = useState(0);
  const current = clampSlot(rawIndex, count);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    let frame = 0;
    function onScroll() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (list) setRawIndex(slotFromScroll(list.scrollLeft, stepOf(list), count));
      });
    }
    list.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      list.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [count]);

  const goTo = useCallback(
    (index: number) => {
      const list = listRef.current;
      if (!list) return;
      list.scrollTo({
        left: slotScrollLeft(index, stepOf(list), count),
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
      // Retour immédiat : la pastille suit le clic sans attendre la fin du défilement.
      setRawIndex(clampSlot(index, count));
    },
    [count],
  );

  return { listRef, current, goTo };
}
