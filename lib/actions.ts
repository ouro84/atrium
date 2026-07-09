// lib/actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { generateCardImage } from '@/lib/image-gen';
import { uploadCardImage, type ImageStage } from '@/lib/image-storage';

export async function getUserOrError(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<{ error?: string }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Non authentifié' };
  return {};
}

export async function pickCard(cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { count } = await supabase
    .from('cards')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'HAND');

  if ((count ?? 0) >= 5) {
    return { error: "Exposition pleine — libère un emplacement avant d'exposer." };
  }

  const { error } = await supabase
    .from('cards')
    .update({ status: 'HAND' })
    .eq('id', cardId)
    .eq('status', 'DECK');

  if (error) {
    console.error('[pickCard]', error);
    return { error: 'Erreur base de données' };
  }

  revalidatePath('/reserve');
  revalidatePath('/exposition');
  return {};
}

export async function pauseCard(cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error } = await supabase
    .from('cards')
    .update({ status: 'DECK' })
    .eq('id', cardId)
    .eq('status', 'HAND');

  if (error) {
    console.error('[pauseCard]', error);
    return { error: 'Erreur base de données' };
  }

  revalidatePath('/exposition');
  revalidatePath('/reserve');
  return {};
}

async function maybeArchiveCard(
  supabase: Awaited<ReturnType<typeof createClient>>,
  cardId: string
): Promise<{ error?: string }> {
  const { count: total } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId);

  const { count: done } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId)
    .eq('is_completed', true);

  if (total !== null && done !== null && done >= total && total > 0) {
    const { error: archiveError } = await supabase
      .from('cards')
      .update({ status: 'ARCHIVED' })
      .eq('id', cardId);
    if (archiveError) {
      console.error('[maybeArchiveCard]', archiveError);
      return { error: 'Erreur archivage automatique' };
    }
    revalidatePath('/pantheon');
    revalidatePath('/reserve');
  }
  return {};
}

export async function toggleQuest(
  questId: string,
  cardId: string,
  completed: boolean
): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error } = await supabase
    .from('quests')
    .update({ is_completed: completed })
    .eq('id', questId);

  if (error) {
    console.error('[toggleQuest]', error);
    return { error: 'Erreur base de données' };
  }

  const archiveResult = await maybeArchiveCard(supabase, cardId);
  if (archiveResult.error) return archiveResult;

  revalidatePath('/exposition');
  return {};
}

export async function toggleQuestStep(
  stepId: string,
  questId: string,
  cardId: string,
  completed: boolean
): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error: stepError } = await supabase
    .from('quest_steps')
    .update({ is_completed: completed })
    .eq('id', stepId);

  if (stepError) {
    console.error('[toggleQuestStep]', stepError);
    return { error: 'Erreur base de données' };
  }

  const { data: steps, error: stepsError } = await supabase
    .from('quest_steps')
    .select('is_completed')
    .eq('quest_id', questId);

  if (stepsError) {
    console.error('[toggleQuestStep] steps fetch error:', stepsError);
    return { error: 'Erreur base de données' };
  }

  if (steps && steps.length > 0) {
    const allCompleted = (steps as Array<{ is_completed: boolean }>).every(s => s.is_completed);
    const { error: questError } = await supabase
      .from('quests')
      .update({ is_completed: allCompleted })
      .eq('id', questId);

    if (questError) {
      console.error('[toggleQuestStep] quest update error:', questError);
      return { error: 'Erreur base de données' };
    }
  }

  const archiveResult = await maybeArchiveCard(supabase, cardId);
  if (archiveResult.error) return archiveResult;

  revalidatePath('/exposition');
  return {};
}

export async function regenerateCardImage(
  cardId: string,
  stage: ImageStage
): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const promptColumn = `image_prompt_${stage}` as const;
  const { data: cardRow, error: fetchError } = await supabase
    .from('cards')
    .select(promptColumn)
    .eq('id', cardId)
    .single();

  if (fetchError || !cardRow) return { error: 'Carte introuvable' };
  const prompt = (cardRow as Record<string, string | null>)[promptColumn];
  if (!prompt) return { error: 'Aucun prompt disponible pour ce stade' };

  const result = await generateCardImage(prompt);
  if (!result.ok) return { error: 'Génération image échouée — réessaie plus tard' };

  const url = await uploadCardImage(supabase, cardId, stage, result.buffer, result.contentType);
  if (!url) return { error: "Échec de sauvegarde de l'image" };

  const { error: updateError } = await supabase
    .from('cards')
    .update({ [`image_url_${stage}`]: url })
    .eq('id', cardId);

  if (updateError) {
    console.error('[regenerateCardImage]', updateError);
    return { error: 'Erreur base de données' };
  }

  revalidatePath('/exposition');
  revalidatePath('/reserve');
  return {};
}

export async function deleteCard(cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error, count } = await supabase
    .from('cards')
    .delete({ count: 'exact' })
    .eq('id', cardId)
    .eq('status', 'DECK'); // RG-06 : suppression DECK uniquement

  if (error) {
    console.error('[deleteCard]', error);
    return { error: 'Erreur base de données' };
  }
  if (count === null || count === 0) {
    return { error: 'Carte introuvable ou non supprimable depuis la Réserve.' };
  }

  revalidatePath('/reserve');
  return {};
}
