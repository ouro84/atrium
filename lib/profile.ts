// Avatar unique, pourpre : jamais une couleur de type (#196).
export const AVATAR_CLASSES = 'bg-primary text-on-primary';

export function getInitials(firstName?: string, lastName?: string, email?: string): string {
  const first = (firstName ?? '').trim();
  const last = (lastName ?? '').trim();

  if (first || last) {
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  }

  const trimmedEmail = (email ?? '').trim();
  return trimmedEmail.slice(0, 2).toUpperCase();
}
