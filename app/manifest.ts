import type { MetadataRoute } from 'next';

// theme_color/background_color = pierre jour, conversion sRGB du token --color-void
// de app/globals.css, oklch(0.925 0.02 78) -> #eee5d8 (voir scripts/generate-icons.mjs)
// — garder en synchronisation si ce token change. Le manifeste est statique : il ne
// peut pas suivre le thème nuit, donc le splash/la barre de titre PWA restent clairs
// même sur un téléphone en mode sombre (compromis assumé).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Atrium',
    short_name: 'Atrium',
    description: 'Tes projets comme des cartes à collectionner — gamifié, évolutif, vivant.',
    start_url: '/',
    display: 'standalone',
    background_color: '#eee5d8',
    theme_color: '#eee5d8',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
