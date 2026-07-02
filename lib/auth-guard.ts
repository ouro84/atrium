export const PUBLIC_PATHS = ['/login', '/reset-password', '/auth'] as const;

export function isPublicPath(path: string): boolean {
  return PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + '/'));
}

export type GuardDecision = 'allow' | 'redirect-login' | 'unauthorized';

export function guardDecision(path: string, hasUser: boolean): GuardDecision {
  if (hasUser) return 'allow';
  if (isPublicPath(path)) return 'allow';
  if (path.startsWith('/api')) return 'unauthorized';
  return 'redirect-login';
}
