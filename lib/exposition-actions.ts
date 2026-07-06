// lib/exposition-actions.ts
'use server';

import { pauseCard } from '@/lib/actions';

export async function remiserCardAction(cardId: string): Promise<void> {
  const result = await pauseCard(cardId);
  if (result.error) console.error('[remiserCardAction]', result.error);
}
