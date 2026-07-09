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

export function getShineTier(rarity: CardRarity): ShineTier {
  if (rarity === 'LR') return 'holo-supreme';
  if (rarity === 'UR') return 'holo';
  return 'none';
}

export function getProgressPercent(questsCompleted: number, questsTotal: number): number {
  if (questsTotal === 0) return 0;
  return Math.round((questsCompleted / questsTotal) * 100);
}
