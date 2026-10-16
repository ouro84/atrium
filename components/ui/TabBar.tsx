'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NavIcon } from './nav-icons';
import { TAB_ITEMS, isActive } from './nav-items';

// Barre d'onglets mobile (< md), fixe en bas (issue #189). Sa hauteur (h-16 = 4rem) est reprise
// par --app-bottom-inset dans app/globals.css : les deux valeurs vont ensemble.
export function TabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Onglets"
      className="fixed inset-x-0 bottom-0 z-[var(--z-sticky)] border-t border-surface-raised bg-void/95 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur-sm md:hidden"
    >
      <ul role="list" className="grid h-16 grid-cols-5">
        {TAB_ITEMS.map(({ href, label, icon }) => {
          const active = isActive(pathname, href);
          const isAtelier = href === '/atelier';
          const tone = isAtelier || active ? 'font-semibold text-primary' : 'text-muted';
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex h-full min-h-11 flex-col items-center justify-center gap-0.5 text-xs ${tone}`}
              >
                {isAtelier ? (
                  <span className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-on-primary shadow-md">
                    <NavIcon name={icon} />
                  </span>
                ) : (
                  <NavIcon name={icon} />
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
