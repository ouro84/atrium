import type { CardStage, CardRarity, ShineTier } from '@/types';

export const STAGE_UNLOCK_THRESHOLDS = { nv1: 4, nv2: 10 } as const;

export function getStage(questsCompleted: number, questsTotal: number): CardStage {
  if (questsTotal === 0) return 'base';
  if (questsCompleted >= STAGE_UNLOCK_THRESHOLDS.nv2) return 'nv2';
  if (questsCompleted >= STAGE_UNLOCK_THRESHOLDS.nv1) return 'nv1';
  return 'base';
}

export function isStageUnlocked(stage: CardStage, questsCompleted: number): boolean {
  if (stage === 'base') return true;
  return questsCompleted >= STAGE_UNLOCK_THRESHOLDS[stage];
}

// Un stade peut être verrouillé (pas encore assez de quêtes cochées) OU
// carrément inatteignable (le projet n'a pas assez de quêtes AU TOTAL pour
// jamais atteindre ce seuil : nv2 exige 10 quêtes complétées, impossible sur
// un projet de 8 quêtes). isStageUnlocked seul ne distingue pas les deux cas
// (issue #89) — utiliser isStageReachable pour décider si un stade doit même
// être PROPOSÉ (tab visible, génération LLM/image), indépendamment de la
// progression actuelle.
export function isStageReachable(stage: CardStage, questsTotal: number): boolean {
  if (stage === 'base') return true;
  return questsTotal >= STAGE_UNLOCK_THRESHOLDS[stage];
}

export function getShineTier(rarity: CardRarity): ShineTier {
  if (rarity === 'LR') return 'holo-supreme';
  if (rarity === 'UR') return 'holo';
  return 'none';
}

export function getProgressPercent(questsCompleted: number, questsTotal: number): number {
  if (questsTotal === 0) return 0;
  return Math.round((questsCompleted / questsTotal) * 100);
}
