export const PUBLIC_PATHS = [
  '/login',
  '/reset-password',
  '/auth',
  // Manifeste PWA + service worker (issue #68) : doivent rester accessibles
  // sans session pour que l'installation/le SW fonctionnent avant connexion.
  '/manifest.webmanifest',
  '/sw.js',
  '/offline',
] as const;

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
