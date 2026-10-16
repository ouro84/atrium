export const AVATAR_COLORS = [
  'bg-type-metal text-type-metal-ink',
  'bg-type-earth text-type-earth-ink',
  'bg-type-plant text-type-plant-ink',
  'bg-type-fire text-type-fire-ink',
  'bg-type-water text-type-water-ink',
  'bg-type-lightning text-type-lightning-ink',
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
