import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  cacheOnNavigation: true,
  // Revision fixe : bump cette chaîne si le contenu de app/offline/page.tsx change,
  // pour forcer Workbox à refetch l'entrée précachée.
  additionalPrecacheEntries: [{ url: "/offline", revision: "offline-v1" }],
});

const nextConfig: NextConfig = {
  // withSerwistInit (ci-dessus) injecte une clé `webpack` dans la config pour
  // bundler le service worker — `next build --webpack` (package.json, issue
  // #68) l'utilise en prod. `next dev` (Turbopack par défaut depuis Next 16)
  // n'a pas de config `turbopack` correspondante : depuis Next 16.2, l'absence
  // de clé `turbopack` aux côtés d'une clé `webpack` est devenue une erreur
  // FATALE au démarrage (pas juste un warning comme documenté à l'origine) —
  // `next dev` démarre puis crash juste après "Ready", server inutilisable.
  // Une config `turbopack` vide (suggestion officielle Next.js) suffit à lever
  // l'erreur sans changer quoi que ce soit au bundler réellement utilisé.
  turbopack: {},
};

export default withSerwist(nextConfig);
