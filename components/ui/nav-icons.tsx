import type { ReactNode } from 'react';
import type { NavIconName } from './nav-items';

// Icônes au trait faites maison (24 px, currentColor) — aucune dépendance (issue #189).
const PATHS: Record<NavIconName, ReactNode> = {
  // Colonne à chapiteau
  exposition: (
    <>
      <path d="M5 4h14" />
      <path d="M6.5 7h11" />
      <path d="M9 7v11M15 7v11" />
      <path d="M6 20h12" />
      <path d="M7.5 18h9" />
    </>
  ),
  // Étagère à deux planches
  reserve: (
    <>
      <rect x="4" y="3.5" width="16" height="17" rx="1.5" />
      <path d="M4 12h16" />
      <path d="M8 7.5h3M13 16h3" />
    </>
  ),
  // Marteau
  atelier: (
    <>
      <path d="M13.5 4.5l6 6" />
      <path d="M11 7l5.5-3 3.5 3.5L17 13z" />
      <path d="M12.5 11.5L5 19" />
    </>
  ),
  // Couronne de laurier
  pantheon: (
    <>
      <path d="M12 20c-4.5 0-7.5-3.5-7.5-8" />
      <path d="M12 20c4.5 0 7.5-3.5 7.5-8" />
      <path d="M4.5 12c1.8 0 3-1 3-2.5" />
      <path d="M6 16c1.8 0 3-1 3-2.5" />
      <path d="M19.5 12c-1.8 0-3-1-3-2.5" />
      <path d="M18 16c-1.8 0-3-1-3-2.5" />
    </>
  ),
  // Buste : tête + épaules
  profil: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6" />
    </>
  ),
};

export function NavIcon({ name, className }: { name: NavIconName; className?: string }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {PATHS[name]}
    </svg>
  );
}
