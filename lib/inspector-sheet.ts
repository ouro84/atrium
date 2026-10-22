// lib/inspector-sheet.ts
// Textes et règles d'affichage de la fiche de conservation (CardInspector, issue #195) : note de
// stade (« ce qui change »), stade inatteignable, invariant PV/attaques, case verrouillée, partition
// des quêtes figée à l'ouverture, progression, ligne d'achèvement du Panthéon.
// Module PUR, sans React : la date et la durée d'achèvement viennent de lib/pantheon-plaque.ts
// (PR 3), jamais recalculées ici. Aucune règle métier ne change (RG-04, RG-05, RG-07, RG-20).
import { STAGE_UNLOCK_THRESHOLDS, getStage, isStageReachable, isStageUnlocked } from '@/lib/card-evolution';
import { formatAchievedDate, formatDuration, projectDurationDays } from '@/lib/pantheon-plaque';
import type { Card, CardStage, Quest } from '@/types';

/** Libellés de stade, identiques à `STAGE_LABELS` de CardBase (redéclarés pour rester sans React). */
export const SHEET_STAGE_LABELS: Record<CardStage, string> = { base: 'Base', nv1: 'Nv. 1', nv2: 'Nv. 2' };

export type StageState = 'reached' | 'current' | 'upcoming';

export interface StageNoteContext {
  card: Pick<Card, 'name_base' | 'name_nv1' | 'name_nv2' | 'status' | 'hp'>;
  questsCompleted: number;
  questsTotal: number;
  /** Carte HAND non complétée (CardInspector) : seule une telle carte peut gagner des quêtes. */
  canEdit: boolean;
}

export const FROZEN_MESSAGES = {
  deck: 'Gelées tant que la carte est en Réserve.',
  archived: 'Projet achevé : toutes les quêtes sont cochées, en lecture seule.',
} as const;

export const NEXT_QUEST_LABEL = 'Cocher la prochaine quête';

export const READ_ONLY_NOTE = 'Lecture seule : la fiche se consulte, rien ne se coche plus.';

const CHANGE_UPCOMING = 'Nouveau nom, nouvelle illustration, nouvelle légende.';

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** `current` = stade réel de la carte, `reached` = stade déjà franchi, sinon `upcoming`. */
export function stageState(stage: CardStage, questsCompleted: number, questsTotal: number): StageState {
  if (getStage(questsCompleted, questsTotal) === stage) return 'current';
  return isStageUnlocked(stage, questsCompleted) ? 'reached' : 'upcoming';
}

/** Quand le stade s'atteint et ce qu'il change (nom, illustration, légende ; jamais PV ni attaques). */
export function stageNote(stage: CardStage, ctx: StageNoteContext): { when: string; change: string } {
  const { card, questsCompleted } = ctx;
  if (stage === 'base') {
    return {
      when: `Forme de départ, de 0 à ${STAGE_UNLOCK_THRESHOLDS.nv1 - 1} quêtes.`,
      change: `${card.name_base}, sa première illustration et sa première légende.`,
    };
  }
  const threshold = STAGE_UNLOCK_THRESHOLDS[stage];
  if (isStageUnlocked(stage, questsCompleted)) {
    // Nom lu sans repli : un stade atteint mais jamais généré (ancienne carte, RG-20) ne
    // s'invente pas. Le bouton de génération n'existe que pour une carte de l'Exposition.
    const name = stage === 'nv1' ? card.name_nv1 : card.name_nv2;
    const change = name
      ? `Nouveau nom (${name}), nouvelle illustration, nouvelle légende.`
      : card.status === 'HAND'
        ? `Pas encore généré : « Générer le stade (${SHEET_STAGE_LABELS[stage]}) » le crée.`
        : 'Pas encore généré.';
    return { when: `Atteint à ${threshold} quêtes.`, change };
  }
  const left = threshold - questsCompleted;
  const frozen = card.status === 'DECK' ? ', une fois exposée' : '';
  // Stade à venir : son nom n'est jamais dévoilé.
  return { when: `À ${threshold} quêtes : encore ${left}${frozen}.`, change: CHANGE_UPCOMING };
}

/** Premier stade inatteignable (nv1 avant nv2), avec l'indice « Modifier » si la carte s'édite. */
export function unreachableNote(ctx: StageNoteContext): { text: string; hint: string | null } | null {
  const stage = (['nv1', 'nv2'] as const).find(s => !isStageReachable(s, ctx.questsTotal));
  if (!stage) return null;
  const threshold = STAGE_UNLOCK_THRESHOLDS[stage];
  const missing = threshold - ctx.questsTotal;
  return {
    text: `Pas de ${SHEET_STAGE_LABELS[stage]} : il faut ${threshold} quêtes, ce projet en a ${ctx.questsTotal}.`,
    hint: ctx.canEdit
      ? `Ajouter ${missing} ${plural(missing, 'quête', 'quêtes')} (Modifier) le rendrait atteignable.`
      : null,
  };
}

/** RG-05 : PV et attaques fixes. */
export function invariantNote(hp: number): string {
  return `Les PV (${hp}) et les attaques ne changent à aucun stade.`;
}

/** RG-07 : la case d'une quête à sous-étapes est dérivée, jamais cochée à la main. */
export function lockedQuestHint(steps: ReadonlyArray<{ is_completed: boolean }>): string {
  const total = steps.length;
  const done = steps.filter(s => s.is_completed).length;
  const when = total === 1 ? 'sa sous-étape est faite' : `ses ${total} sous-étapes sont faites`;
  return `Case verrouillée : elle se coche toute seule quand ${when} (${done} sur ${total}).`;
}

/**
 * Quêtes ouvertes d'abord, terminées repliées. La partition est FIGÉE À L'OUVERTURE
 * (`doneAtOpen`) : une quête cochée pendant la visite reste à sa place (sinon React démonte la
 * case focalisée et le focus tombe sur <body>), une quête décochée reste dans le repli.
 */
export function partitionQuests(quests: Quest[], doneAtOpen: ReadonlySet<string>): { open: Quest[]; done: Quest[] } {
  const sorted = [...quests].sort((a, b) => a.sequence_order - b.sequence_order);
  return {
    open: sorted.filter(q => !doneAtOpen.has(q.id)),
    done: sorted.filter(q => doneAtOpen.has(q.id)),
  };
}

export function doneSummary(n: number): string {
  return `${n} ${plural(n, 'quête terminée', 'quêtes terminées')}`;
}

/** Unité de la progression (« quêtes cochées »), affichée à part du compte « n / N ». */
export function progressUnit(total: number): string {
  return total > 1 ? 'quêtes cochées' : 'quête cochée';
}

export function progressLabel(done: number, total: number): string {
  return `${done} / ${total} ${progressUnit(total)}`;
}

/** « Le 14 sept. 2026, en 42 jours. » ; date seule sans création lisible ; `null` sans archivage lisible. */
export function achievementLine(card: Pick<Card, 'created_at' | 'archived_at'>): string | null {
  const date = formatAchievedDate(card.archived_at);
  if (date === null) return null;
  const duration = formatDuration(projectDurationDays(card.created_at, card.archived_at));
  return duration === null ? `Le ${date}.` : `Le ${date}, en ${duration}.`;
}
