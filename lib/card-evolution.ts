import type { CardStage } from '@/types';

export function getStage(questsCompleted: number, questsTotal: number): CardStage {
  if (questsTotal === 0) return 'base';
  if (questsCompleted >= questsTotal) return 'shiny';
  if (questsCompleted >= 10) return 'nv2';
  if (questsCompleted >= 4) return 'nv1';
  return 'base';
}

export function getProgressPercent(questsCompleted: number, questsTotal: number): number {
  if (questsTotal === 0) return 0;
  return Math.round((questsCompleted / questsTotal) * 100);
}
