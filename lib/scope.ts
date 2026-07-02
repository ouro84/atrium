export function requireUserId(user: { id: string } | null): string {
  if (!user) throw new Error('UNAUTHENTICATED');
  return user.id;
}
