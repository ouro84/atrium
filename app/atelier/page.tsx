// app/atelier/page.tsx
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { AtelierForm } from '@/components/atelier/AtelierForm';
import type { Category } from '@/types';

export const metadata: Metadata = { title: 'Atelier' };

export default async function AtelierPage() {
  const supabase = await createClient();

  const { data: categories } = await supabase
    .from('categories')
    .select('*')
    .eq('is_active', true)
    .order('name');

  return <AtelierForm categories={(categories ?? []) as Category[]} />;
}
