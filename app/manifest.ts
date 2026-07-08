import type { MetadataRoute } from 'next';

// theme_color/background_color = conversion sRGB des tokens --color-primary/
// --color-void de app/globals.css (voir scripts/generate-icons.mjs) — garder en
// synchronisation si ces tokens oklch() changent.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Atrium',
    short_name: 'Atrium',
    description: 'Tes projets comme des cartes à collectionner — gamifié, évolutif, vivant.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f2f3f8',
    theme_color: '#4436c5',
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
