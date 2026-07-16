'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from '@/lib/auth-actions';
import { getInitials, getAvatarColor } from '@/lib/profile';
import { Logo } from './Logo';

const NAV_ITEMS = [
  { href: '/exposition', label: 'Exposition' },
  { href: '/reserve',    label: 'Réserve' },
  { href: '/pantheon',   label: 'Panthéon' },
] as const;

interface AppNavProps {
  email: string;
  firstName?: string;
  lastName?: string;
}

export function AppNav({ email, firstName, lastName }: AppNavProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const initials = getInitials(firstName, lastName, email);
  const avatarColor = getAvatarColor(email);
  const onProfil = pathname.startsWith('/profil');

  return (
    <header className="sticky top-0 z-[var(--z-sticky)] border-b border-surface-raised bg-void/90 backdrop-blur-sm">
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

        <ul className="hidden items-center gap-1 md:flex" role="list">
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

        <div className="hidden items-center gap-3 md:flex">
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
          <Link
            href="/profil"
            aria-label="Profil"
            aria-current={onProfil ? 'page' : undefined}
            className={`flex h-9 w-9 items-center justify-center rounded-full font-display text-xs font-semibold text-white transition-opacity hover:opacity-90 ${avatarColor}`}
          >
            {initials}
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          aria-expanded={open}
          aria-controls="app-nav-drawer"
          aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-md border border-surface-raised text-ink md:hidden"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            {open ? (
              <path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            ) : (
              <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </nav>

      {open && (
        <div id="app-nav-drawer" className="border-t border-surface-raised bg-void px-4 py-4 md:hidden">
          <ul className="flex flex-col gap-1" role="list">
            {NAV_ITEMS.map(({ href, label }) => {
              const active = pathname.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setOpen(false)}
                    className={[
                      'block rounded-md px-3 py-2 text-sm font-medium transition-colors',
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
          <div className="mt-3 flex flex-col gap-2 border-t border-surface-raised pt-3">
            <Link
              href="/profil"
              aria-current={onProfil ? 'page' : undefined}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-ink"
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full font-display text-[0.65rem] font-semibold text-white ${avatarColor}`}
                aria-hidden="true"
              >
                {initials}
              </span>
              Profil
            </Link>
            <Link
              href="/atelier"
              onClick={() => setOpen(false)}
              className="rounded-md bg-primary px-3 py-2 text-center text-sm font-semibold text-white transition-opacity hover:opacity-90"
            >
              + Créer
            </Link>
            <form action={signOut}>
              <button
                type="submit"
                aria-label="Se déconnecter"
                className="w-full rounded-md border border-surface-raised px-3 py-2 text-sm text-muted transition-colors hover:text-ink"
              >
                Déconnexion
              </button>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}
