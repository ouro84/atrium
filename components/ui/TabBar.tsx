'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NavIcon } from './nav-icons';
import { TAB_ITEMS, isActive } from './nav-items';

// Barre d'onglets mobile (< md), fixe en bas (issue #189). Sa hauteur (h-16 = 4rem) est reprise
// par --app-bottom-inset dans app/globals.css : les deux valeurs vont ensemble. Salles 0b
// (prototype d/boucle-11 §7) : barre opaque `surface`, filet `mat-rule-strong`, sans flou ;
// onglet actif en encre avec l'icône en primary ; Atelier en disque pourpre surélevé.
export function TabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Onglets"
      className="fixed inset-x-0 bottom-0 z-[var(--z-sticky)] border-t border-mat-rule-strong bg-surface pb-[env(safe-area-inset-bottom,0px)] md:hidden"
    >
      <ul role="list" className="grid h-16 grid-cols-5">
        {TAB_ITEMS.map(({ href, label, icon }) => {
          const active = isActive(pathname, href);
          const isAtelier = href === '/atelier';
          // Un seul poids par onglet : deux classes font-* se départageraient par l'ordre de génération.
          const tone = isAtelier ? 'font-semibold text-primary' : active ? 'font-bold text-ink' : 'font-bold text-muted';
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex h-full min-h-11 flex-col items-center justify-center gap-0.5 text-[0.8125rem] tracking-[0.02em] ${tone}`}
              >
                {isAtelier ? (
                  <span className="-mt-[22px] flex h-[54px] w-[54px] items-center justify-center rounded-full bg-primary text-on-primary shadow-[0_0_0_4px_var(--color-surface),0_8px_18px_-8px_var(--color-mat-shadow-deep)]">
                    <NavIcon name={icon} />
                  </span>
                ) : (
                  <NavIcon name={icon} className={active ? 'text-primary' : undefined} />
                )}
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
