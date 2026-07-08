import { createClient } from '@/lib/supabase/server';
import { ReferentielsClient } from '@/components/admin/ReferentielsClient';
import type { Category } from '@/types';

export default async function ReferentielsPage() {
  const supabase = await createClient();

  const { data: categories, error } = await supabase
    .from('categories')
    .select('*')
    .order('name');

  if (error) {
    return (
      <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <h1 className="font-display mb-8 text-xl font-semibold text-ink">Référentiels</h1>
        <p role="alert" className="text-sm text-red-600">Erreur de chargement. Réessaie.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <h1 className="font-display mb-8 text-xl font-semibold text-ink">Référentiels</h1>
      <ReferentielsClient initialCategories={(categories ?? []) as Category[]} />
    </div>
  );
}
