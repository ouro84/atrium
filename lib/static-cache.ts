// En-têtes de cache des assets statiques de public/ (issue #154, PR 1).
// Sans en-tête, Next sert public/ en `Cache-Control: public, max-age=0` : chaque visite revalide
// chaque fichier (décors, textures, lumières des salles), un aller-retour réseau par image.
// Ces dossiers reçoivent un cache d'un jour, puis une semaine de revalidation en arrière-plan.
// PAS `immutable` : les noms de fichier sont stables (`salles/lumiere/lamp.webp`, `decors/fire-1.webp`…),
// ils ne portent pas d'empreinte ; un asset régénéré sous le même nom doit pouvoir arriver chez le
// visiteur. Compromis assumé : après une régénération, l'ancien fichier peut être servi jusqu'à 1 jour,
// puis encore une ou deux visites (stale-while-revalidate HTTP, puis le service worker :
// `static-image-assets` en StaleWhileRevalidate). `next dev` n'applique aucun en-tête (rien en dev).
// Dossiers couverts = ceux que les CSS et composants référencent par URL absolue (`salles`, `decors`,
// `textures`, `reveal`). Rien d'autre : ni `/sw.js` ni `/manifest.webmanifest` (le service worker doit
// rester revalidé), ni `/_next/*` (Next pose déjà ses propres en-têtes, hachés), ni `/dev/*`, ni `/brand`.
// Module chargé par le transpileur de config de Next (next.config.ts) : imports RELATIFS seulement,
// jamais d'alias `@/`.

/** Valeur de `Cache-Control` des assets statiques : 1 jour frais, 7 jours de revalidation en arrière-plan. */
export const STATIC_CACHE_CONTROL = 'public, max-age=86400, stale-while-revalidate=604800';

/** Motifs de source (syntaxe `headers()` de Next) des dossiers de public/ concernés. */
export const STATIC_CACHE_SOURCES: readonly string[] = [
  '/salles/:path*',
  '/decors/:path*',
  '/textures/:path*',
  '/reveal/:path*',
];

/**
 * Entrées pour la clé `headers()` de next.config.ts : une par source en production, aucune sinon.
 * `next dev` applique aussi `headers()` : sans ce garde-fou, un asset régénéré en local resterait
 * servi un jour par le navigateur. `env` est un paramètre pour pouvoir le tester.
 */
export function staticCacheHeaders(
  env: string | undefined = process.env.NODE_ENV,
): Array<{ source: string; headers: Array<{ key: 'Cache-Control'; value: string }> }> {
  if (env !== 'production') return [];
  return STATIC_CACHE_SOURCES.map(source => ({
    source,
    headers: [{ key: 'Cache-Control', value: STATIC_CACHE_CONTROL }],
  }));
}
