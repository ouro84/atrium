import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";
import { offlinePublicFiles, offlineRevision, publicPrecacheEntries, resolveBuildId } from "./lib/offline-precache";
import { staticCacheHeaders } from "./lib/static-cache";
import { imageConfig } from "./lib/image-config";

// Fichiers de public/ précachés pour le shell hors ligne : LISTE BLANCHE explicite
// (issues #186 puis #197), définie dans lib/offline-precache.ts : le papier du billet et la
// lampe du vestibule, 150 Ko au plus (budget gardé par lib/offline-precache.test.ts). Le mur,
// les textures (public/textures/), les décors de cartes (public/decors/, #188) et tout le reste
// de public/ sont servis normalement mais hors précache.
// Piège Serwist : dès que `additionalPrecacheEntries` est défini, l'option
// `globPublicPatterns` est IGNORÉE (index.mjs : le glob de public/ n'est évalué que
// si cette option est absente) — d'où une liste explicite plutôt qu'un glob. La
// révision de chaque fichier est son empreinte : remplacer une image invalide l'entrée précachée.
// Chaque entrée doit exister (la lecture de l'empreinte casserait `next build`).
// Révision de /offline : identité du build (VERCEL_GIT_COMMIT_SHA, sinon git HEAD, sinon UUID) +
// empreinte des fichiers. Le HTML précaché référence des chunks hachés : sans l'identité du build,
// un nouveau SW garderait l'ancien HTML et purgerait ses chunks. Aucun bump manuel.
const PRECACHED_PUBLIC_FILES = offlinePublicFiles();

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  cacheOnNavigation: true,
  additionalPrecacheEntries: [
    { url: "/offline", revision: offlineRevision(process.cwd(), PRECACHED_PUBLIC_FILES, resolveBuildId()) },
    ...publicPrecacheEntries(process.cwd(), PRECACHED_PUBLIC_FILES),
  ],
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
  // Optimiseur d'images pour les illustrations de carte (issue #154, PR 2) : largeurs, WebP, cache d'un an,
  // hôte Supabase lu dans NEXT_PUBLIC_SUPABASE_URL (lib/image-config.ts).
  images: imageConfig(),
  // Cache d'un jour sur les dossiers d'assets de public/ (issue #154) : valeurs, dossiers et
  // raison du refus d'`immutable` dans lib/static-cache.ts. Rien pour /sw.js, /_next ni /dev.
  async headers() {
    return staticCacheHeaders();
  },
};

export default withSerwist(nextConfig);
