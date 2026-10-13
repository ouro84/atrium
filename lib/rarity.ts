// lib/rarity.ts
// Source unique des raretés (RG-04a, tâche reprise de #163). L'UI importe d'ici,
// jamais depuis le module LLM : un composant client ne doit pas tirer le code
// serveur de génération dans son bundle.
import type { CardRarity } from '@/types';

export const VALID_RARITIES = ['SR', 'SSR', 'UR', 'LR'] as const satisfies readonly CardRarity[];

export const RARITY_LABELS: Record<CardRarity, string> = {
  SR: 'SR — Facile',
  SSR: 'SSR — Technique',
  UR: 'UR — Expert',
  LR: 'LR — Maîtrise rare',
};

export function isValidRarity(v: unknown): v is CardRarity {
  return typeof v === 'string' && (VALID_RARITIES as readonly string[]).includes(v);
}
