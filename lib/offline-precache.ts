// Précache hors ligne de /offline (Cabinet des feuilles, PR 4 Entrée, issue #197).
// LISTE BLANCHE explicite des fichiers de public/ précachés avec la page « Le musée est fermé » :
// le papier du billet (talon et corps, une seule variante) et la lampe du vestibule. Budget
// 150 Ko, gardé par lib/offline-precache.test.ts. Tout le reste de public/ est servi hors précache.
// Module chargé par le transpileur de config de Next (next.config.ts) : imports RELATIFS seulement,
// jamais d'alias `@/`.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { grainPlacement } from './salle-grain';

/** Ids de grain du billet : talon et corps tombent sur la MÊME variante de papier (un seul fichier précaché ; suffixe -4 choisi pour cela, voir le test). */
export const BILLET_GRAIN_IDS = { stub: 'entree-talon-4', body: 'entree-billet-4' } as const;

/** Préfixe de la révision de /offline : à bumper si app/offline/page.tsx ou components/salle/entree/ change. */
export const OFFLINE_REVISION_BASE = 'offline-v2';

/** Somme maximale, en octets, des fichiers de public/ précachés pour /offline. */
export const OFFLINE_PRECACHE_BUDGET_BYTES = 150 * 1024;

/** Fichiers de public/ précachés, chemins relatifs à public/ sans `/` initial, dédupliqués et triés. */
export function offlinePublicFiles(): string[] {
  const paper = grainPlacement(BILLET_GRAIN_IDS.stub, 'paper').src.replace(/^\//, '');
  return [...new Set([paper, 'salles/lumiere/lamp.webp'])].sort();
}

/** Empreinte md5 (hex) d'un fichier de public/. */
export function fileHash(root: string, file: string): string {
  return createHash('md5').update(readFileSync(join(root, 'public', file))).digest('hex');
}

/** Révision de l'entrée /offline : change dès qu'un fichier ou la liste change. */
export function offlineRevision(root: string, files: readonly string[]): string {
  const lines = files.map(file => `${file}:${fileHash(root, file)}`).sort().join('\n');
  return `${OFFLINE_REVISION_BASE}-${createHash('md5').update(lines).digest('hex').slice(0, 12)}`;
}

/** Entrées de précache de la liste blanche (`url` absolue, révision = empreinte du fichier). */
export function publicPrecacheEntries(root: string, files: readonly string[]): { url: string; revision: string }[] {
  return files.map(file => ({ url: `/${file}`, revision: fileHash(root, file) }));
}
