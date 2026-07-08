// app/sw.ts
// Service worker Serwist : precache l'app shell (JS/CSS/polices/logo, généré par
// le build), NetworkOnly strict sur /api/* et Supabase — jamais de cache sur les
// données. Fallback offline sur app/offline/page.tsx (navigation ratée).
//
// clientsClaim volontairement DÉSACTIVÉ (issue #68) : avec clientsClaim:true, le
// tout premier SW installé prend le contrôle de la page déjà ouverte qui l'a
// enregistré (ex. /login) en pleine session — créant une race condition avec un
// fetch en cours (ex. signInWithPassword), plus probable sur un runner CI plus
// lent. Sans clientsClaim, une page déjà ouverte reste non-contrôlée jusqu'à sa
// prochaine navigation (comportement standard, sans risque). Le reload après mise
// à jour (UpdateToast) ne dépend donc plus de l'event 'controlling' : il déclenche
// un reload direct après messageSkipWaiting(), la nouvelle navigation récupère
// naturellement le SW actif sans avoir besoin de clientsClaim.
import { defaultCache } from '@serwist/next/worker';
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist';
import { NetworkOnly, Serwist } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ url }) => url.pathname.startsWith('/api/'),
      handler: new NetworkOnly(),
    },
    {
      matcher: ({ url }) => url.origin === new URL(process.env.NEXT_PUBLIC_SUPABASE_URL as string).origin,
      handler: new NetworkOnly(),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: '/offline',
        matcher({ request }) {
          return request.destination === 'document';
        },
      },
    ],
  },
});

serwist.addEventListeners();
