// Liste des salles et règle d'état actif, partagées par la barre du haut (desktop)
// et la barre d'onglets du bas (mobile) — issue #189.

export type NavIconName = 'exposition' | 'reserve' | 'atelier' | 'pantheon' | 'profil';

export interface NavItem {
  href: string;
  label: string;
  icon: NavIconName;
}

const EXPOSITION: NavItem = { href: '/exposition', label: 'Exposition', icon: 'exposition' };
const RESERVE: NavItem = { href: '/reserve', label: 'Réserve', icon: 'reserve' };
const ATELIER: NavItem = { href: '/atelier', label: 'Atelier', icon: 'atelier' };
const PANTHEON: NavItem = { href: '/pantheon', label: 'Panthéon', icon: 'pantheon' };
const PROFIL: NavItem = { href: '/profil', label: 'Profil', icon: 'profil' };

/** Liens texte de la barre du haut (desktop). */
export const ROOM_ITEMS: readonly NavItem[] = [EXPOSITION, RESERVE, PANTHEON];

/** Onglets de la barre du bas (mobile), Atelier au centre. */
export const TAB_ITEMS: readonly NavItem[] = [EXPOSITION, RESERVE, ATELIER, PANTHEON, PROFIL];

/** Actif si le chemin est exactement `href` ou une sous-route (`href/…`). `usePathname()` n'inclut jamais la query. */
export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
