// lib/card-actions.ts
'use server';

import { deleteCard } from '@/lib/actions';

export async function deleteCardAction(cardId: string): Promise<{ error?: string }> {
  const result = await deleteCard(cardId);
  if (result.error) console.error('[deleteCardAction]', result.error);
  return result;
}
