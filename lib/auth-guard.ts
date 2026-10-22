export const PUBLIC_PATHS = [
  '/login',
  '/reset-password',
  '/auth',
  // Manifeste PWA + service worker (issue #68) : doivent rester accessibles
  // sans session pour que l'installation/le SW fonctionnent avant connexion.
  '/manifest.webmanifest',
  '/sw.js',
  '/offline',
  // Cron Vercel (RG-26, ADR-09) : appelé sans session, protégé par CRON_SECRET
  // dans la route elle-même (401 sans en-tête valide).
  '/api/cron/dodojo-sync',
] as const;

/**
 * Fichiers générés dont le nom porte un hash (hors `PUBLIC_PATHS`, qui sont des préfixes de routes) :
 * `/swe-worker-<hash>.js` est le worker de navigation de Serwist (`cacheOnNavigation`), chargé par la
 * page sur CHAQUE visite, connectée ou non. Redirigé vers /login, il renvoie du HTML (200) à un
 * `<script>` et la page lève `Unexpected token '<'`.
 */
const PUBLIC_FILE_PATTERNS: readonly RegExp[] = [/^\/swe-worker-[\w-]+\.js$/];

export function isPublicPath(path: string): boolean {
  return PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + '/')) || PUBLIC_FILE_PATTERNS.some((re) => re.test(path));
}

export type GuardDecision = 'allow' | 'redirect-login' | 'unauthorized';

export function guardDecision(path: string, hasUser: boolean): GuardDecision {
  if (hasUser) return 'allow';
  if (isPublicPath(path)) return 'allow';
  if (path.startsWith('/api')) return 'unauthorized';
  return 'redirect-login';
}
