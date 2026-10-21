'use client';

import { useEffect } from 'react';

/**
 * Met en pause les couches d'air des salles (issue #186, puis salles 0b) quand
 * l'onglet est masqué : pose `data-idle="paused"` sur <html> pendant `document.hidden`,
 * le retire au retour et au démontage. Le CSS (components/salle/Air.module.css) fait
 * le reste via `animation-play-state` : aucun JS d'animation, aucune horloge. Les
 * animations reprennent là où elles s'étaient arrêtées, sans saut.
 */
export function IdlePause(): null {
  useEffect(() => {
    const root = document.documentElement;
    const sync = (): void => {
      if (document.hidden) root.dataset.idle = 'paused';
      else delete root.dataset.idle;
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      delete root.dataset.idle;
    };
  }, []);

  return null;
}
