// Configuration de `next/image` pour les illustrations de carte (issue #154, PR 2).
// Les illustrations (webp 1024 x 720, jusqu'à ~300 Ko) sont servies par l'optimiseur de Next :
// variantes à la taille réellement affichée, mises en cache. Choix :
//  - WebP seulement, pas d'AVIF : 20 % de plus de compression, mais 50 % de temps d'encodage en plus,
//    payé à la première demande de chaque variante (le premier affichage d'une carte neuve serait lent).
//  - Peu de largeurs : chaque largeur est une variante à produire et à stocker. Les cartes s'affichent
//    de ~206 à ~436 px CSS (lib/card-image-sizes.ts) et jusqu'à ~770 px en plein écran, au DPR 1 à 3 ;
//    la source mesure 1024 px (l'optimiseur n'agrandit jamais), donc 1024 plafonne. Six largeurs :
//    256 (aperçus), 384, 512 (carte à 206-256 px en 2x, 436 px en 1x), 640 (274 px en 2x), 768, 1024.
//    `imageSizes` doit rester sous le plus petit `deviceSizes` (doc Next).
//  - `minimumCacheTTL` d'un an : l'URL d'une illustration porte `?v=<horodatage>` (lib/CLAUDE.md), une
//    régénération change donc l'URL, jamais le contenu d'une URL. Pas d'invalidation à prévoir.
//  - `qualities` : obligatoire depuis Next 16 ; une seule valeur, celle de CardImage.
//  - `remotePatterns` : le seul dossier public `card-art` du projet Supabase, lu dans
//    NEXT_PUBLIC_SUPABASE_URL (jamais d'hôte en dur). `search` volontairement absent : `?v=` varie.
//    Sans la variable, aucun motif : l'optimiseur refuse ces URL (400) et CardImage retombe sur l'URL brute.
// Module chargé par le transpileur de config de Next (next.config.ts) : imports RELATIFS seulement,
// jamais d'alias `@/`.

import type { NextConfig } from 'next';
import { CARD_IMAGE_QUALITY } from './card-image-sizes';

type ImagesConfig = NonNullable<NextConfig['images']>;

const SUPABASE_CARD_ART_PATH = '/storage/v1/object/public/card-art/**';

/** Motifs distants autorisés ; vide (avec un avertissement, sans l'URL) si l'hôte est absent ou illisible. */
function remotePatternsFrom(env: Record<string, string | undefined>): NonNullable<ImagesConfig['remotePatterns']> {
  const raw = env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) {
    console.warn('[image-config] NEXT_PUBLIC_SUPABASE_URL absente : aucune image distante optimisée.');
    return [];
  }
  try {
    const { hostname } = new URL(raw);
    return [{ protocol: 'https', hostname, pathname: SUPABASE_CARD_ART_PATH }];
  } catch {
    console.warn('[image-config] NEXT_PUBLIC_SUPABASE_URL illisible : aucune image distante optimisée.');
    return [];
  }
}

/** Valeur de la clé `images` de next.config.ts. `env` est un paramètre pour pouvoir le tester. */
export function imageConfig(env: Record<string, string | undefined> = process.env): ImagesConfig {
  return {
    formats: ['image/webp'],
    minimumCacheTTL: 31_536_000,
    deviceSizes: [512, 640, 768, 1024],
    imageSizes: [256, 384],
    qualities: [CARD_IMAGE_QUALITY],
    remotePatterns: remotePatternsFrom(env),
  };
}
