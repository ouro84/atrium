import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { IdentiteClient } from '@/components/profil/IdentiteClient';
import { ReferentielsClient } from '@/components/profil/ReferentielsClient';
import { StatsClient } from '@/components/profil/StatsClient';
import { DodojoClient } from '@/components/profil/DodojoClient';
import { ThemeSetting } from '@/components/profil/ThemeSetting';
import { SessionSection } from '@/components/profil/SessionSection';
import { RoomTitle } from '@/components/ui/RoomTitle';
import { THEME_COOKIE, parseTheme } from '@/lib/theme';
import { getDodojoStatus } from '@/lib/dodojo/connection';
import { dodojoBaseUrl } from '@/lib/dodojo/oauth';
import { computeCardStats } from '@/lib/stats';
import type { Category } from '@/types';

export const metadata: Metadata = { title: 'Profil' };

export default async function ProfilPage({
  searchParams,
}: {
  searchParams: Promise<{ dodojo?: string | string[] }>;
}) {
  const { dodojo } = await searchParams;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('Non authentifié');
  }

  const [{ data: categories, error: categoriesError }, archivedResult, activeResult, statsCardsResult, dodojoStatus] =
    await Promise.all([
    supabase.from('categories').select('*').order('name'),
    supabase.from('cards').select('*', { count: 'exact', head: true }).eq('status', 'ARCHIVED'),
    supabase.from('categories').select('*', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('cards').select('status, rarity, hp, category'),
    getDodojoStatus(supabase, user.id),
  ]);

  if (categoriesError) {
    throw new Error(categoriesError.message);
  }
  if (statsCardsResult.error) {
    throw new Error(statsCardsResult.error.message);
  }

  const metadata = (user.user_metadata ?? {}) as { first_name?: string; last_name?: string };
  const stats = computeCardStats(statsCardsResult.data ?? []);
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <div className="mx-auto flex max-w-page flex-col gap-12 px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      <div>
        <RoomTitle className="mb-8" title="Profil" />
        <IdentiteClient
          email={user.email ?? ''}
          createdAt={user.created_at}
          firstName={metadata.first_name ?? ''}
          lastName={metadata.last_name ?? ''}
          archivedCount={archivedResult.count ?? 0}
          activeCategoriesCount={activeResult.count ?? 0}
        />
      </div>

      <div role="region" aria-label="Apparence">
        <h2 className="font-display mb-6 text-lg font-semibold text-ink">Apparence</h2>
        <ThemeSetting initialTheme={theme} />
      </div>

      <div role="region" aria-label="Statistiques">
        <h2 className="font-display mb-6 text-lg font-semibold text-ink">Statistiques</h2>
        <StatsClient stats={stats} />
      </div>

      <div>
        <h2 className="font-display mb-6 text-lg font-semibold text-ink">Catégories</h2>
        <ReferentielsClient initialCategories={(categories ?? []) as Category[]} />
      </div>

      <div role="region" aria-label="Dodojo">
        <h2 className="font-display mb-6 text-lg font-semibold text-ink">Dodojo</h2>
        <DodojoClient status={dodojoStatus} oauthError={dodojo === 'error'} dodojoUrl={dodojoBaseUrl()} />
      </div>

      <SessionSection />
    </div>
  );
}
