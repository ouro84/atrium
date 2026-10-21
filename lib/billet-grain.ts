// Ids de grain du billet d'entrée (Cabinet des feuilles, PR 4, issue #197). Module PUR, sans import
// Node : importé par le composant Billet (bundle client) ET par lib/offline-precache.ts (config).
// Talon et corps tombent sur la MÊME variante de papier, pour qu'un seul fichier de papier soit
// précaché hors ligne (suffixe -4 choisi pour cela ; gardé par lib/offline-precache.test.ts).
export const BILLET_GRAIN_IDS = { stub: 'entree-talon-4', body: 'entree-billet-4' } as const;
