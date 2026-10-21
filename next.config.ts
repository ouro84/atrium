import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Fichiers de public/ précachés pour le shell hors ligne : LISTE BLANCHE explicite
// (issue #186). Vide depuis les salles 0b : les fonds photo de l'atrium ont disparu
// (le mur des salles est fait de textures servies normalement). La liste reste le
// SEUL moyen de précacher un fichier de public/ (la PR 4, offline, y ajoutera un jeu
// minimal de textures). Les textures, les décors de cartes (public/decors/, #188) et
// tout le reste de public/ sont servis normalement mais hors précache.
// Piège Serwist : dès que `additionalPrecacheEntries` est défini, l'option
// `globPublicPatterns` est IGNORÉE (index.mjs : le glob de public/ n'est évalué que
// si cette option est absente) — d'où une liste explicite plutôt qu'un glob. La
// révision est le hash du fichier : remplacer une image invalide l'entrée précachée.
// Chaque entrée doit exister (readFileSync ci-dessous casserait `next build`) :
// vérifié par lib/__tests__/precache-list.test.ts.
const PRECACHED_PUBLIC_FILES: string[] = [];
const publicPrecacheEntries = PRECACHED_PUBLIC_FILES.map((file) => ({
  url: `/${file}`,
  revision: createHash("md5").update(readFileSync(join(process.cwd(), "public", file))).digest("hex"),
}));

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  cacheOnNavigation: true,
  additionalPrecacheEntries: [
    // Revision fixe : bump cette chaîne si le contenu de app/offline/page.tsx change,
    // pour forcer Workbox à refetch l'entrée précachée.
    { url: "/offline", revision: "offline-v1" },
    ...publicPrecacheEntries,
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
};

export default withSerwist(nextConfig);
