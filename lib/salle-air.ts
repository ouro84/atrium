// Zones d'air des salles (Cabinet des feuilles, PR 0b ; contrat §6 de
// docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md).
// Une zone d'air est une couche de lumière pré-rendue (feuillage, soleil du tilleul, lampe,
// poussière) posée par une salle dans les marges de son mur, sous le contenu. Ce module dit où
// elle se pose (variables CSS lues par components/salle/Air.module.css), quand elle est visible
// (thème de la couche, retrait sur téléphone ou sur bureau) et vérifie le budget d'idle
// (au plus 3 couches visibles sur téléphone, 6 sur bureau, par thème).
// Module PUR : aucun import, utilisable côté client comme côté serveur.

export type AirLayer = 'leaves' | 'lamp' | 'motes' | 'sun';

/**
 * Zone d'air. Longueurs CSS relatives au conteneur `RoomShell`, jamais à la page.
 * - `lo` / `hi` : opacités plancher et crête de la respiration.
 * - `period` : durée du mouvement principal, en secondes (fondu × 0,86, pulsation × 1,18).
 * - `delay` : en secondes, rendu en `animation-delay` NÉGATIF (la couche démarre en milieu de course).
 * - `mobile` : surcharges sous 768 px (géométrie, `lo`, `hi`, `period`, `delay` ; `layer`, `mobile`
 *   et `desktop` y sont ignorés) ; `null` retire la zone sous 768 px.
 * - `desktop` : `null` retire la zone dès 768 px (symétrique de `mobile: null`). La géométrie de
 *   bureau est celle de la zone elle-même.
 */
export interface AirZone {
  layer: AirLayer;
  x: string;
  y: string;
  w: string;
  h: string;
  lo: number;
  hi: number;
  period: number;
  delay?: number;
  mobile?: Partial<AirZone> | null;
  desktop?: null;
}

export type AirViewport = 'phone' | 'desktop';
export type AirTheme = 'day' | 'night';

/** Couches d'air visibles au plus, par largeur et par thème (spec §3 et §6). */
export const AIR_LIMITS: Readonly<Record<AirViewport, number>> = Object.freeze({ phone: 3, desktop: 6 });

/** Thème où vit une couche : feuillage et soleil le jour, lampe et poussière la nuit. */
export function airLayerTheme(layer: AirLayer): AirTheme {
  return layer === 'leaves' || layer === 'sun' ? 'day' : 'night';
}

/** Vrai si la zone est affichée sur cette largeur et dans ce thème. */
export function isZoneVisible(zone: AirZone, viewport: AirViewport, theme: AirTheme): boolean {
  if (airLayerTheme(zone.layer) !== theme) return false;
  if (viewport === 'phone') return zone.mobile !== null;
  return zone.desktop !== null;
}

export function countVisibleZones(zones: readonly AirZone[], viewport: AirViewport, theme: AirTheme): number {
  return zones.filter(zone => isZoneVisible(zone, viewport, theme)).length;
}

/** Un avertissement par couple largeur × thème au-dessus de `AIR_LIMITS`. */
export function airBudgetWarnings(zones: readonly AirZone[]): string[] {
  const warnings: string[] = [];
  for (const viewport of ['phone', 'desktop'] as const) {
    for (const theme of ['day', 'night'] as const) {
      const n = countVisibleZones(zones, viewport, theme);
      if (n > AIR_LIMITS[viewport]) {
        warnings.push(
          `[Air] zones visibles sur ${viewport === 'phone' ? 'téléphone' : 'bureau'} de ${theme === 'day' ? 'jour' : 'nuit'} : ${n} (max ${AIR_LIMITS[viewport]})`,
        );
      }
    }
  }
  return warnings;
}

type Tunable = Pick<AirZone, 'x' | 'y' | 'w' | 'h' | 'lo' | 'hi' | 'period' | 'delay'>;

/** Clés réglables, dans l'ordre d'écriture des variables. */
const KEYS = ['x', 'y', 'w', 'h', 'lo', 'hi', 'period', 'delay'] as const;

function cssValue(key: (typeof KEYS)[number], value: string | number): string {
  if (key === 'period') return `${String(value)}s`;
  if (key === 'delay') return `-${String(value)}s`;
  return String(value);
}

/** Variables CSS d'une zone (`--air-*`, puis `--air-*-m` pour les clés surchargées sous 768 px). */
export function airZoneStyle(zone: AirZone): Record<string, string> {
  const style: Record<string, string> = {};
  const base: Required<Tunable> = { ...zone, delay: zone.delay ?? 0 };
  for (const key of KEYS) style[`--air-${key}`] = cssValue(key, base[key]);
  const mobile = zone.mobile;
  if (mobile) {
    for (const key of KEYS) {
      const value = mobile[key];
      if (value !== undefined) style[`--air-${key}-m`] = cssValue(key, value);
    }
  }
  return style;
}
