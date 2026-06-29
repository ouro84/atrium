// lib/hand-actions.ts
'use server';

import { pauseCard } from '@/lib/actions';

export async function pauseCardAction(cardId: string): Promise<void> {
  await pauseCard(cardId);
}
