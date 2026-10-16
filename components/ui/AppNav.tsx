'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getInitials, getAvatarColor } from '@/lib/profile';
import { Logo } from './Logo';
import { TabBar } from './TabBar';
import { ROOM_ITEMS, isActive } from './nav-items';

interface AppNavProps {
  email: string;
  firstName?: string;
  lastName?: string;
}

const ACTIVE_RING = 'ring-2 ring-primary ring-offset-2 ring-offset-void';

// Barre du haut (desktop, >= md) + barre d'onglets du bas (mobile, < md, voir TabBar).
// Sous md il n'y a plus d'en-tête du tout (issue #189).
export function AppNav({ email, firstName, lastName }: AppNavProps) {
  const pathname = usePathname();

  const initials = getInitials(firstName, lastName, email);
  const avatarColor = getAvatarColor(email);
  const onAtelier = isActive(pathname, '/atelier');
  const onProfil = isActive(pathname, '/profil');

  return (
    <>
      <header className="sticky top-0 z-[var(--z-sticky)] hidden border-b border-surface-raised bg-void/90 backdrop-blur-sm md:block">
        <nav
          className="mx-auto flex max-w-page items-center justify-between px-4 py-3 sm:px-6 lg:px-10"
          aria-label="Navigation principale"
        >
          <Link
            href="/exposition"
            className="flex items-center gap-2 font-display text-sm font-semibold tracking-widest text-primary uppercase"
          >
            <Logo size={20} />
            Atrium
          </Link>

          <ul className="flex items-center gap-1" role="list">
            {ROOM_ITEMS.map(({ href, label }) => {
              const active = isActive(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={[
                      'inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium transition-colors',
                      active ? 'bg-surface text-ink' : 'text-muted hover:text-ink',
                    ].join(' ')}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center gap-3">
            <Link
              href="/atelier"
              aria-current={onAtelier ? 'page' : undefined}
              className={[
                'inline-flex min-h-11 items-center rounded-md bg-primary px-3 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90',
                onAtelier ? ACTIVE_RING : '',
              ].join(' ')}
            >
              Atelier
            </Link>
            <Link
              href="/profil"
              aria-label="Profil"
              aria-current={onProfil ? 'page' : undefined}
              className={[
                'flex h-11 w-11 items-center justify-center rounded-full font-display text-xs font-semibold transition-opacity hover:opacity-90',
                avatarColor,
                onProfil ? ACTIVE_RING : '',
              ].join(' ')}
            >
              {initials}
            </Link>
          </div>
        </nav>
      </header>

      <TabBar />
    </>
  );
}
