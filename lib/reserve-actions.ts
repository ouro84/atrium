// lib/reserve-actions.ts
'use server';

import { pickCard } from '@/lib/actions';

export async function exposeCardAction(cardId: string): Promise<void> {
  const result = await pickCard(cardId);
  if (result.error) console.error('[exposeCardAction]', result.error);
}
