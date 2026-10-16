// lib/actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { getUserOrError } from '@/lib/auth-user';
import { revalidatePath } from 'next/cache';
import type { ImageStage } from '@/lib/image-storage';
import { renderAndStoreStageImage } from '@/lib/stage-image';
import { replaceCardContent } from '@/lib/card-creation';
import type { GenerateOptions } from '@/lib/llm-card';
import { purgeCardPhotos } from '@/lib/journal-storage';
import type { CardRarity, CardStatus, CardType } from '@/types';
import { resolveCardDesign, type CreatureFamily, type CreatureRegister } from '@/lib/creature-design';
import { MAX_HAND } from '@/lib/hand';
import { guardQuest, guardQuestStep, maybeArchiveCard, syncQuestCompletion, touchCardActivity } from '@/lib/quest-guards';

export async function pickCard(cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { count } = await supabase
    .from('cards')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'HAND');

  if ((count ?? 0) >= MAX_HAND) {
    return { error: "Exposition pleine — libère un emplacement avant d'exposer." };
  }

  // D3 (issue #156) : comme delete, un update qui ne matche aucune ligne
  // renvoie { error: null } — count exact obligatoire pour ne pas annoncer
  // un succès sur une carte qui n'était pas en Réserve.
  // RG-22 : remise à maintenant dans le MÊME update que le statut. Une écriture
  // séparée best-effort pourrait échouer et afficher assoupie une carte qu'on
  // vient d'exposer après des mois en Réserve.
  const { error, count: updated } = await supabase
    .from('cards')
    .update({ status: 'HAND', last_activity_at: new Date().toISOString() }, { count: 'exact' })
    .eq('id', cardId)
    .eq('status', 'DECK');

  if (error) {
    console.error('[pickCard]', error);
    return { error: 'Erreur base de données' };
  }
  if (!updated) return { error: 'Carte introuvable ou déjà exposée.' };

  revalidatePath('/reserve');
  revalidatePath('/exposition');
  return {};
}

export async function pauseCard(cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error, count: updated } = await supabase
    .from('cards')
    .update({ status: 'DECK' }, { count: 'exact' })
    .eq('id', cardId)
    .eq('status', 'HAND');

  if (error) {
    console.error('[pauseCard]', error);
    return { error: 'Erreur base de données' };
  }
  if (!updated) return { error: 'Carte introuvable ou déjà remisée.' };

  revalidatePath('/exposition');
  revalidatePath('/reserve');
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

  const guard = await guardQuest(supabase, questId, cardId);
  if (guard.error) return guard;

  const { error } = await supabase
    .from('quests')
    // RG-26 : décocher à la main retire la trace « Coché via Dodojo ».
    .update(completed ? { is_completed: true } : { is_completed: false, synced_from_dodojo_at: null })
    .eq('id', questId);

  if (error) {
    console.error('[toggleQuest]', error);
    return { error: 'Erreur base de données' };
  }

  const archiveResult = await maybeArchiveCard(supabase, cardId);
  if (archiveResult.error) return archiveResult;

  await touchCardActivity(supabase, cardId);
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

  const guard = await guardQuestStep(supabase, stepId, questId, cardId);
  if (guard.error) return guard;

  const { error: stepError } = await supabase
    .from('quest_steps')
    // RG-26 : décocher à la main retire la trace « Coché via Dodojo ».
    .update(completed ? { is_completed: true } : { is_completed: false, synced_from_dodojo_at: null })
    .eq('id', stepId);

  if (stepError) {
    console.error('[toggleQuestStep]', stepError);
    return { error: 'Erreur base de données' };
  }

  const sync = await syncQuestCompletion(supabase, questId);
  if (sync.error) return sync;

  const archiveResult = await maybeArchiveCard(supabase, cardId);
  if (archiveResult.error) return archiveResult;

  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  return {};
}

export async function regenerateCardImage(
  cardId: string,
  stage: ImageStage
): Promise<{ error?: string }> {
  const startedAt = Date.now();
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const promptColumn = `image_prompt_${stage}` as const;
  const { data: cardRow, error: fetchError } = await supabase
    .from('cards')
    .select(`${promptColumn}, type, origin_title, origin_creature_family, origin_creature_register`)
    .eq('id', cardId)
    .single();

  if (fetchError || !cardRow) return { error: 'Carte introuvable' };
  const row = cardRow as Record<string, string | null>;
  const prompt = row[promptColumn];
  if (!prompt) return { error: 'Aucun prompt disponible pour ce stade' };

  const design = resolveCardDesign({
    origin_title: row.origin_title,
    type: row.type as CardType,
    origin_creature_family: row.origin_creature_family as CreatureFamily | null,
    origin_creature_register: row.origin_creature_register as CreatureRegister | null,
  });

  const rendered = await renderAndStoreStageImage(
    supabase,
    cardId,
    stage,
    prompt,
    { ...design, type: row.type as CardType },
    startedAt
  );
  if (!rendered.ok) {
    if (rendered.reason === 'generation') return { error: 'Génération image échouée — réessaie plus tard' };
    if (rendered.reason === 'upload') return { error: "Échec de sauvegarde de l'image" };
    return { error: 'Erreur base de données' };
  }

  revalidatePath('/exposition');
  revalidatePath('/reserve');
  return {};
}

export async function deleteCard(cardId: string): Promise<{ error?: string }> {
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error !== undefined) return { error: auth.error };

  // RG-23 / ADR-10 : les photos du journal partent AVANT la ligne (une cascade
  // SQL ne supprime pas les objets Storage). Statut vérifié avant la purge :
  // un appel sur une carte en Exposition ne doit jamais vider son journal.
  const { data: cardRow, error: readError } = await supabase
    .from('cards')
    .select('status')
    .eq('id', cardId)
    .maybeSingle();
  if (readError) {
    console.error('[deleteCard] read', readError);
    return { error: 'Erreur base de données' };
  }
  const status = (cardRow as { status: CardStatus } | null)?.status;
  if (status !== 'DECK' && status !== 'ARCHIVED') {
    return { error: 'Carte introuvable ou non supprimable.' };
  }

  const purge = await purgeCardPhotos(supabase, auth.userId, cardId);
  if (purge.error) return { error: purge.error };

  const { error, count } = await supabase
    .from('cards')
    .delete({ count: 'exact' })
    .eq('id', cardId)
    .in('status', ['DECK', 'ARCHIVED']); // RG-06 : suppression Réserve + Panthéon, jamais en Exposition

  if (error) {
    console.error('[deleteCard]', error);
    return { error: 'Erreur base de données' };
  }
  if (count === null || count === 0) {
    return { error: 'Carte introuvable ou non supprimable.' };
  }

  revalidatePath('/reserve');
  revalidatePath('/pantheon');
  return {};
}

export async function regenerateCard(cardId: string): Promise<{ error?: string }> {
  const startedAt = Date.now();
  const supabase = await createClient();

  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { data: cardRow, error: fetchError } = await supabase
    .from('cards')
    .select('category, origin_title, origin_rarity_override, origin_duration_hours, origin_comment, origin_creature_family, origin_creature_register')
    .eq('id', cardId)
    .single();

  if (fetchError || !cardRow) return { error: 'Carte introuvable' };

  const card = cardRow as {
    category: string | null;
    origin_title: string | null;
    origin_rarity_override: CardRarity | null;
    origin_duration_hours: number | null;
    origin_comment: string | null;
    origin_creature_family: CreatureFamily | null;
    origin_creature_register: CreatureRegister | null;
  };

  if (!card.origin_title || !card.category) {
    return { error: 'Cette carte a été créée avant la fonctionnalité de régénération.' };
  }

  const { count: completedCount } = await supabase
    .from('quests')
    .select('*', { count: 'exact', head: true })
    .eq('card_id', cardId)
    .eq('is_completed', true);

  if ((completedCount ?? 0) > 0) {
    return { error: 'Impossible de régénérer : au moins une quête est déjà cochée.' };
  }

  // Re-résout catégorie → élément (RG-04c) : la catégorie a pu être renommée/
  // désactivée/supprimée depuis la création d'origine.
  const { data: categoryRow, error: categoryError } = await supabase
    .from('categories')
    .select('element')
    .eq('name', card.category)
    .eq('is_active', true)
    .maybeSingle();

  if (categoryError) {
    console.error('[regenerateCard] category lookup error:', categoryError);
    return { error: 'Erreur base de données (catégorie)' };
  }
  if (!categoryRow) {
    return { error: "Catégorie d'origine introuvable ou désactivée." };
  }
  const element = (categoryRow as { element: CardType }).element;

  const opts: GenerateOptions = {
    rarity: card.origin_rarity_override,
    durationHours: card.origin_duration_hours,
    comment: card.origin_comment,
    creatureFamily: card.origin_creature_family,
    creatureRegister: card.origin_creature_register,
  };

  // D5 (issue #156) : même id, même statut — la carte ne quitte jamais
  // l'Exposition (RG-06) et garde ce qui est rattaché à son id.
  const result = await replaceCardContent(supabase, cardId, card.origin_title, card.category, element, opts, { startedAt });

  if ('error' in result) return { error: result.error };

  // Décision #160 : une régénération complète est une activité (RG-22) ;
  // regenerateCardImage et generateMissingStage n'en sont pas.
  await touchCardActivity(supabase, cardId);
  revalidatePath('/exposition');
  revalidatePath('/reserve');
  return {};
}
