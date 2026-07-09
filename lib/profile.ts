export const AVATAR_COLORS = [
  'bg-type-metal',
  'bg-type-earth',
  'bg-type-plant',
  'bg-type-fire',
  'bg-type-water',
  'bg-type-lightning',
] as const;

export function getInitials(firstName?: string, lastName?: string, email?: string): string {
  const first = (firstName ?? '').trim();
  const last = (lastName ?? '').trim();

  if (first || last) {
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  }

  const trimmedEmail = (email ?? '').trim();
  return trimmedEmail.slice(0, 2).toUpperCase();
}

export function getAvatarColor(userId: string): string {
  let sum = 0;
  for (let i = 0; i < userId.length; i++) {
    sum += userId.charCodeAt(i);
  }
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}
