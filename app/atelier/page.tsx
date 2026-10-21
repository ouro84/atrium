// app/atelier/page.tsx
// L'Atelier (issue #194, PR c) : l'établi du graveur. Charge les catégories actives et rend Etabli ;
// chargement et erreur de lecture : loading.tsx / error.tsx du segment.
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { Etabli } from '@/components/atelier/etabli/Etabli';
import type { Category } from '@/types';

export const metadata: Metadata = { title: 'Atelier' };

export default async function AtelierPage() {
  const supabase = await createClient();

  const { data: categories, error } = await supabase
    .from('categories')
    .select('*')
    .eq('is_active', true)
    .order('name');
  // Une lecture en échec n'est pas « aucune catégorie active » : elle va à error.tsx.
  if (error) throw new Error(error.message);

  return <Etabli categories={(categories ?? []) as Category[]} />;
}
