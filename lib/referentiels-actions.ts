// lib/referentiels-actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { getUserOrError } from '@/lib/auth-user';
import type { CardType } from '@/types';

export async function createCategory(name: string, element: CardType): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const trimmed = name.trim();
  if (!trimmed) return { error: 'Nom requis' };

  // `categories.user_id` est NOT NULL sans `default auth.uid()` (contrairement
  // à `cards`) : sans user_id explicite, le `with check` RLS refuse l'insert
  // (42501) et l'ajout depuis /profil échouait toujours.
  const { error } = await supabase
    .from('categories')
    .insert({ name: trimmed, element, user_id: auth.userId });

  if (error) {
    console.error('[createCategory]', error);
    return { error: (error as { code?: string }).code === '23505' ? 'Ce nom existe déjà' : 'Erreur base de données' };
  }

  revalidatePath('/profil');
  revalidatePath('/atelier');
  return {};
}

export async function updateCategory(
  id: string,
  name: string,
  element: CardType
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const trimmed = name.trim();
  if (!trimmed) return { error: 'Nom requis' };

  const { error } = await supabase.from('categories').update({ name: trimmed, element }).eq('id', id);

  if (error) {
    console.error('[updateCategory]', error);
    return { error: (error as { code?: string }).code === '23505' ? 'Ce nom existe déjà' : 'Erreur base de données' };
  }

  revalidatePath('/profil');
  revalidatePath('/atelier');
  return {};
}

export async function toggleCategoryActive(id: string, isActive: boolean): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error } = await supabase.from('categories').update({ is_active: isActive }).eq('id', id);

  if (error) {
    console.error('[toggleCategoryActive]', error);
    return { error: 'Erreur base de données' };
  }

  revalidatePath('/profil');
  revalidatePath('/atelier');
  return {};
}

export async function deleteCategory(id: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error, count } = await supabase
    .from('categories')
    .delete({ count: 'exact' })
    .eq('id', id);

  if (error) {
    console.error('[deleteCategory]', error);
    return { error: 'Erreur base de données' };
  }
  if (count === null || count === 0) {
    return { error: 'Catégorie introuvable' };
  }

  revalidatePath('/profil');
  revalidatePath('/atelier');
  return {};
}
