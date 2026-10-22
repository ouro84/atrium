// lib/pantheon-plaque.ts
// Logique pure de la plaque du Panthéon (issue #193, Cabinet des feuilles, PR 3) : numéro de
// catalogue, date d'achèvement, durée du projet, papier de la planche, stades atteints.
// Aucune donnée stockée : la durée se calcule à l'affichage (archived_at − created_at) et une date
// manquante ou incohérente donne `null`, jamais une valeur inventée. Module sans import serveur.

import { isStageReachable } from '@/lib/card-evolution';
import { fnv1a } from '@/lib/texture-placement';
import type { Card, CardRarity, CardStage } from '@/types';

/** Libellés de la plaque (singulier) : jamais ceux des `h2` de section (« Légendaires (LR) »…). */
export const PLAQUE_RARITY_LABELS: Record<CardRarity, string> = {
  SR: 'Super rare',
  SSR: 'Super rare spéciale',
  UR: 'Ultra rare',
  LR: 'Légendaire',
};

const DAY_MS = 86_400_000;
const TIME_ZONE = 'Europe/Paris';

function parseDate(value: string | null | undefined): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}

/** Jours entiers entre la création et l'archivage ; `null` si une date manque, est illisible ou si l'écart est négatif. */
export function projectDurationDays(createdAt?: string | null, archivedAt?: string | null): number | null {
  const created = parseDate(createdAt);
  const archived = parseDate(archivedAt);
  if (created === null || archived === null) return null;
  const diff = archived - created;
  if (diff < 0) return null;
  return Math.floor(diff / DAY_MS);
}

export function formatDuration(days: number | null): string | null {
  if (days === null) return null;
  if (days === 0) return 'moins d’un jour';
  return days === 1 ? '1 jour' : `${days} jours`;
}

const DATE_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: TIME_ZONE,
});
const YEAR_FORMAT = new Intl.DateTimeFormat('fr-FR', { year: 'numeric', timeZone: TIME_ZONE });

/** « 14 sept. 2026 » (Europe/Paris, comme lib/journal.ts) ; `null` si absente ou illisible. */
export function formatAchievedDate(archivedAt?: string | null): string | null {
  const t = parseDate(archivedAt);
  return t === null ? null : DATE_FORMAT.format(t);
}

export function achievedYear(archivedAt?: string | null): string | null {
  const t = parseDate(archivedAt);
  return t === null ? null : YEAR_FORMAT.format(t);
}

/** Clé de tri d'archivage : `archived_at`, sinon `created_at` (cartes d'avant la migration), sinon ''. */
export function archivedSortKey(card: Pick<Card, 'archived_at' | 'created_at'>): string {
  return card.archived_at ?? card.created_at ?? '';
}

/**
 * Numéro de catalogue = rang d'archivage sur toute la collection (1 = la plus ancienne), calculé
 * sur la collection entière : il ne bouge ni avec le filtre ni avec le tri affichés. Égalité de
 * clé départagée par `id` pour un résultat indépendant de l'ordre d'entrée.
 */
export function catalogueNumbers(
  cards: Array<Pick<Card, 'id' | 'archived_at' | 'created_at'>>,
): Record<string, number> {
  const ranked = [...cards].sort((a, b) => {
    const byKey = archivedSortKey(a).localeCompare(archivedSortKey(b));
    return byKey !== 0 ? byKey : a.id.localeCompare(b.id);
  });
  const out: Record<string, number> = {};
  ranked.forEach((card, i) => {
    out[card.id] = i + 1;
  });
  return out;
}

/** UR et LR sont tirées hors-texte : papier sombre, halo et lumière rasante. */
export function isHorsTexte(rarity: CardRarity): boolean {
  return rarity === 'UR' || rarity === 'LR';
}

/** Papier clair de la planche parmi quatre (`--color-mat-sheet-N`), tiré de l'identifiant. */
export function sheetIndex(id: string): 1 | 2 | 3 | 4 {
  return ((fnv1a('planche-' + id) % 4) + 1) as 1 | 2 | 3 | 4;
}

/** Papier sombre du hors-texte parmi deux (`mat-plate`, `mat-plate-2`). */
export function plateVariant(id: string): 1 | 2 {
  return ((fnv1a('plate-' + id) % 2) + 1) as 1 | 2;
}

/** Stades atteints à l'achèvement (RG-04 : Nv. 1 dès 4 quêtes, Nv. 2 dès 10). */
export function reachedStages(questsTotal: number): CardStage[] {
  return (['base', 'nv1', 'nv2'] as const).filter(stage => isStageReachable(stage, questsTotal));
}
