'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getInitials, AVATAR_CLASSES } from '@/lib/profile';
import { Logo } from './Logo';
import { buttonClasses } from './Button';
import { TabBar } from './TabBar';
import { ROOM_ITEMS, isActive } from './nav-items';

interface AppNavProps {
  email: string;
  firstName?: string;
  lastName?: string;
}

const ACTIVE_RING = 'ring-2 ring-primary ring-offset-2 ring-offset-void';

// Barre du haut (desktop, >= md) + barre d'onglets du bas (mobile, < md, voir TabBar).
// Sous md il n'y a plus d'en-tête du tout (issue #189). Salles 0b (prototype d/boucle-11 §7) :
// la barre du haut est posée sur le mur, ni collante ni floutée (un backdrop-filter au-dessus de
// couches d'air animées recomposerait chaque image) ; lien de salle actif souligné en primary.
export function AppNav({ email, firstName, lastName }: AppNavProps) {
  const pathname = usePathname();

  const initials = getInitials(firstName, lastName, email);
  const onAtelier = isActive(pathname, '/atelier');
  const onProfil = isActive(pathname, '/profil');

  return (
    <>
      <header className="hidden border-b border-mat-rule md:block">
        <nav
          className="mx-auto flex h-16 max-w-page items-center gap-7 px-8"
          aria-label="Navigation principale"
        >
          <Link
            href="/exposition"
            className="inline-flex min-h-11 items-center gap-2.5 font-display text-sm font-bold tracking-[0.22em] text-ink"
          >
            <Logo size={26} className="text-primary" />
            Atrium
          </Link>

          <ul className="flex flex-1 items-center gap-1" role="list">
            {ROOM_ITEMS.map(({ href, label }) => {
              const active = isActive(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={[
                      'relative inline-flex min-h-11 items-center px-3.5 font-display text-sm font-semibold tracking-[0.08em] transition-colors',
                      active
                        ? 'text-ink after:absolute after:inset-x-3.5 after:bottom-1.5 after:h-0.5 after:bg-primary'
                        : 'text-muted hover:text-ink',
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
              className={buttonClasses({ variant: 'primary', className: onAtelier ? ACTIVE_RING : undefined })}
            >
              Atelier
            </Link>
            <Link
              href="/profil"
              aria-label="Profil"
              aria-current={onProfil ? 'page' : undefined}
              className={[
                'flex h-11 w-11 items-center justify-center rounded-full font-display text-xs font-semibold transition-opacity hover:opacity-90',
                AVATAR_CLASSES,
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
