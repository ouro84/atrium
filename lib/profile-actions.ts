// lib/profile-actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { getUserOrError } from '@/lib/auth-user';

export async function updateProfile(
  firstName: string,
  lastName: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { error } = await supabase.auth.updateUser({
    data: { first_name: firstName, last_name: lastName },
  });

  if (error) {
    console.error('[updateProfile]', error);
    return { error: 'Erreur base de données' };
  }

  return {};
}

export async function updatePassword(
  password: string,
  confirmation: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  if (password !== confirmation) {
    return { error: 'La confirmation ne correspond pas' };
  }

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    console.error('[updatePassword]', error);
    return { error: 'Erreur base de données' };
  }

  return {};
}
