// lib/reserve.ts
// Logique pure de la Réserve en chemises (Cabinet des feuilles, PR 2, issue #191) : onglets de
// catégorie, filtre, regroupement en chemises, tri, avancement et stades d'une carte. Aucun import
// de React : importable côté client comme côté serveur, testable sans navigateur.
// Les stades (seuils, atteignabilité) viennent de lib/card-evolution.ts, seule source (RG-04) ;
// ReserveCard vient de @/types (déclaré une fois par la PR 0c).

import { getProgressPercent, getStage, isStageReachable, STAGE_UNLOCK_THRESHOLDS } from '@/lib/card-evolution';
import { VALID_RARITIES } from '@/lib/rarity';
import type { Card, CardStage, ReserveCard } from '@/types';

export type ReserveSortKey = 'created_desc' | 'created_asc' | 'rarity';

export const RESERVE_SORTS: readonly { key: ReserveSortKey; label: string }[] = [
  { key: 'created_desc', label: 'Récent d’abord' },
  { key: 'created_asc', label: 'Ancien d’abord' },
  { key: 'rarity', label: 'Rareté (SR d’abord)' },
];

export const FILTER_ALL = 'all';
export const FILTER_NONE = 'none';

/** Libellé des chemises et onglets sans catégorie. */
export const UNCATEGORIZED_LABEL = 'Sans catégorie';

const CATEGORY_PREFIX = 'cat:';

/** Catégorie d'une carte, trimée ; `null` si absente, vide ou blanche. */
function categoryName(card: Pick<Card, 'category'>): string | null {
  const name = card.category?.trim();
  return name ? name : null;
}

/**
 * Clé de filtre d'une carte : `cat:${nom trimé}` ou `none`. Jamais dérivée pour un id DOM : une
 * catégorie peut contenir espaces, accents, guillemets ou s'appeler « Sans catégorie » (clé
 * distincte de `none`).
 */
export function categoryKeyOf(card: Pick<Card, 'category'>): string {
  const name = categoryName(card);
  return name === null ? FILTER_NONE : `${CATEGORY_PREFIX}${name}`;
}

export interface CategoryTab {
  key: string;
  label: string;
  count: number;
}

/** Libellé affiché d'une clé de catégorie (hors `all`). */
function labelOfKey(key: string): string {
  return key === FILTER_NONE ? UNCATEGORIZED_LABEL : key.slice(CATEGORY_PREFIX.length);
}

function countByKey(cards: readonly ReserveCard[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const card of cards) {
    const key = categoryKeyOf(card);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** « Toutes » d'abord, catégories par ordre alphabétique français, « Sans catégorie » en dernier s'il en existe. */
export function categoryTabs(cards: readonly ReserveCard[]): CategoryTab[] {
  const counts = countByKey(cards);
  const named = [...counts.entries()]
    .filter(([key]) => key !== FILTER_NONE)
    .map(([key, count]): CategoryTab => ({ key, label: labelOfKey(key), count }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr') || a.key.localeCompare(b.key));
  const tabs: CategoryTab[] = [{ key: FILTER_ALL, label: 'Toutes', count: cards.length }, ...named];
  const none = counts.get(FILTER_NONE);
  if (none) tabs.push({ key: FILTER_NONE, label: UNCATEGORIZED_LABEL, count: none });
  return tabs;
}

/** Filtre effectif : `all` si la clé n'existe plus (dernière carte exposée ou supprimée). */
export function resolveFilter(filter: string, cards: readonly ReserveCard[]): string {
  if (filter === FILTER_ALL) return FILTER_ALL;
  return cards.some(card => categoryKeyOf(card) === filter) ? filter : FILTER_ALL;
}

export interface ReserveFolder {
  key: string;
  label: string;
  cards: ReserveCard[];
}

function createdAt(card: Pick<Card, 'created_at'>): string {
  return card.created_at ?? '';
}

function sortCards(cards: readonly ReserveCard[], sort: ReserveSortKey): ReserveCard[] {
  const sorted = [...cards];
  sorted.sort((a, b) => {
    switch (sort) {
      case 'created_asc':
        return createdAt(a).localeCompare(createdAt(b));
      case 'created_desc':
        return createdAt(b).localeCompare(createdAt(a));
      case 'rarity':
        return (
          VALID_RARITIES.indexOf(a.rarity) - VALID_RARITIES.indexOf(b.rarity) ||
          createdAt(b).localeCompare(createdAt(a))
        );
    }
  });
  return sorted;
}

/**
 * Chemises de la Réserve : de la plus garnie à la moins garnie, égalité départagée par libellé,
 * « Sans catégorie » toujours dernière ; le tri s'applique dans chaque chemise. `filter` doit
 * déjà être résolu (`resolveFilter`).
 */
export function buildFolders(cards: readonly ReserveCard[], filter: string, sort: ReserveSortKey): ReserveFolder[] {
  const groups = new Map<string, ReserveCard[]>();
  for (const card of cards) {
    const key = categoryKeyOf(card);
    if (filter !== FILTER_ALL && key !== filter) continue;
    const group = groups.get(key);
    if (group) group.push(card);
    else groups.set(key, [card]);
  }
  return [...groups.entries()]
    .map(([key, group]): ReserveFolder => ({ key, label: labelOfKey(key), cards: sortCards(group, sort) }))
    .sort((a, b) => {
      if (a.key === FILTER_NONE) return 1;
      if (b.key === FILTER_NONE) return -1;
      return b.cards.length - a.cards.length || a.label.localeCompare(b.label, 'fr') || a.key.localeCompare(b.key);
    });
}

/** Avancement d'une carte, dérivé de ses quêtes (aucune division par zéro : `percent` vaut 0 sans quête). */
export function progressOf(card: Pick<ReserveCard, 'quests'>): { done: number; total: number; percent: number } {
  const total = card.quests.length;
  const done = card.quests.filter(quest => quest.is_completed).length;
  return { done, total, percent: getProgressPercent(done, total) };
}

export interface StageRow {
  stage: CardStage;
  label: 'Base' | 'Nv. 1' | 'Nv. 2';
  state: 'reached' | 'current' | 'locked';
  hint: string;
}

const STAGE_LABELS: Record<CardStage, StageRow['label']> = { base: 'Base', nv1: 'Nv. 1', nv2: 'Nv. 2' };
const STAGE_ORDER: readonly CardStage[] = ['base', 'nv1', 'nv2'];

/** Bande de stades : Base toujours, Nv. 1 et Nv. 2 seulement si le total de quêtes permet de les atteindre. */
export function stageRows(done: number, total: number): StageRow[] {
  const current = getStage(done, total);
  const currentIndex = STAGE_ORDER.indexOf(current);
  return STAGE_ORDER.filter(stage => isStageReachable(stage, total)).map((stage, index): StageRow => {
    if (index < currentIndex) return { stage, label: STAGE_LABELS[stage], state: 'reached', hint: 'atteint' };
    if (index === currentIndex) return { stage, label: STAGE_LABELS[stage], state: 'current', hint: 'actuel' };
    return {
      stage,
      label: STAGE_LABELS[stage],
      state: 'locked',
      hint: `à ${STAGE_UNLOCK_THRESHOLDS[stage as 'nv1' | 'nv2']}`,
    };
  });
}

/** « Aucune quête », « 1 quête sur 4 », « 3 quêtes sur 12 » (pluriel dès deux quêtes cochées). */
export function progressLabel(done: number, total: number): string {
  if (total === 0) return 'Aucune quête';
  return `${done} quête${done > 1 ? 's' : ''} sur ${total}`;
}

/** Nom du projet d'origine, seulement s'il existe et diffère du nom de la carte (sinon `getByText(nom)` serait double). */
export function projectLabel(card: Pick<Card, 'origin_title' | 'name_base'>): string | null {
  const title = card.origin_title?.trim();
  if (!title || title === card.name_base.trim()) return null;
  return title;
}
