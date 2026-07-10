// lib/reserve-actions.ts
'use server';

import { pickCard, deleteCard } from '@/lib/actions';

export async function exposeCardAction(cardId: string): Promise<void> {
  const result = await pickCard(cardId);
  if (result.error) console.error('[exposeCardAction]', result.error);
}

export async function deleteCardAction(cardId: string): Promise<void> {
  const result = await deleteCard(cardId);
  if (result.error) console.error('[deleteCardAction]', result.error);
}
