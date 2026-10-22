// Précache hors ligne de /offline (Cabinet des feuilles, PR 4 Entrée, issue #197).
// LISTE BLANCHE explicite des fichiers de public/ précachés avec la page « Le musée est fermé » :
// le papier du billet (talon et corps, une seule variante) et la lampe du vestibule. Budget
// 150 Ko, gardé par lib/offline-precache.test.ts. Tout le reste de public/ est servi hors précache.
// Module chargé par le transpileur de config de Next (next.config.ts) : imports RELATIFS seulement,
// jamais d'alias `@/`.

import { execSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BILLET_GRAIN_IDS } from './billet-grain';
import { grainPlacement } from './salle-grain';

export { BILLET_GRAIN_IDS };

/** Préfixe (version du format) de la révision de /offline ; le contenu de la révision vient de l'identité du build, aucun bump manuel. */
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

/**
 * Identité du build : SHA du commit Vercel, sinon HEAD git, sinon un identifiant aléatoire (recette
 * de Serwist). Dépendances injectées pour rester testable ; chaque déploiement a donc une identité
 * différente et le HTML précaché de /offline est renouvelé avec ses chunks.
 */
export function resolveBuildId(
  env: Readonly<Record<string, string | undefined>> = process.env,
  gitHead: () => string | null = readGitHead,
  uuid: () => string = randomUUID,
): string {
  const fromEnv = env.VERCEL_GIT_COMMIT_SHA;
  if (fromEnv) return fromEnv;
  return gitHead() || uuid();
}

function readGitHead(): string | null {
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || null;
  } catch {
    // Pas de dépôt git (archive, conteneur) : l'appelant retombe sur un identifiant aléatoire.
    return null;
  }
}

/**
 * Révision de l'entrée /offline : change à chaque build (identité) et dès qu'un fichier ou la liste
 * change. Le HTML précaché référence des CSS/JS hachés précachés avec une révision nulle : sans
 * l'identité du build, un nouveau service worker garderait l'ancien HTML en purgeant ses chunks
 * (page hors ligne sans style).
 */
export function offlineRevision(root: string, files: readonly string[], buildId: string): string {
  const lines = [`build:${buildId}`, ...files.map(file => `${file}:${fileHash(root, file)}`).sort()].join('\n');
  return `${OFFLINE_REVISION_BASE}-${createHash('md5').update(lines).digest('hex').slice(0, 12)}`;
}

/** Entrées de précache de la liste blanche (`url` absolue, révision = empreinte du fichier). */
export function publicPrecacheEntries(root: string, files: readonly string[]): { url: string; revision: string }[] {
  return files.map(file => ({ url: `/${file}`, revision: fileHash(root, file) }));
}
