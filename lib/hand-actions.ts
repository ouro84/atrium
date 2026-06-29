// lib/hand-actions.ts
'use server';

import { pauseCard } from '@/lib/actions';

export async function pauseCardAction(cardId: string): Promise<void> {
  const result = await pauseCard(cardId);
  if (result.error) console.error('[pauseCardAction]', result.error);
}
