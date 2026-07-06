'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from '@/lib/auth-actions';

const NAV_ITEMS = [
  { href: '/exposition', label: 'Exposition' },
  { href: '/reserve',    label: 'Réserve' },
  { href: '/pantheon',   label: 'Panthéon' },
] as const;

export function AppNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-[20] border-b border-surface-raised bg-void/90 backdrop-blur-sm">
      <nav
        className="mx-auto flex max-w-page items-center justify-between px-4 py-3 sm:px-6 lg:px-10"
        aria-label="Navigation principale"
      >
        <span className="font-display text-sm font-semibold tracking-widest text-primary uppercase">
          Atrium
        </span>

        <ul className="flex items-center gap-1" role="list">
          {NAV_ITEMS.map(({ href, label }) => {
            const active = pathname.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={[
                    'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                    active
                      ? 'bg-surface text-ink'
                      : 'text-muted hover:text-ink',
                  ].join(' ')}
                >
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-2">
          <Link
            href="/atelier"
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            + Créer
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              aria-label="Se déconnecter"
              className="rounded-md border border-surface-raised px-3 py-1.5 text-sm text-muted transition-colors hover:text-ink"
            >
              Déconnexion
            </button>
          </form>
        </div>
      </nav>
    </header>
  );
}
