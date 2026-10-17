import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { IdentiteClient } from '@/components/profil/IdentiteClient';
import { ReferentielsClient } from '@/components/profil/ReferentielsClient';
import { StatsClient } from '@/components/profil/StatsClient';
import { DodojoClient } from '@/components/profil/DodojoClient';
import { ThemeSetting } from '@/components/profil/ThemeSetting';
import { ProfilLayout } from '@/components/profil/ProfilLayout';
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

  const [{ data: categories, error: categoriesError }, statsCardsResult, dodojoStatus] = await Promise.all([
    supabase.from('categories').select('*').order('name'),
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
    <ProfilLayout
      identite={
        <IdentiteClient
          email={user.email ?? ''}
          createdAt={user.created_at}
          firstName={metadata.first_name ?? ''}
          lastName={metadata.last_name ?? ''}
        />
      }
      stats={<StatsClient stats={stats} />}
      apparence={<ThemeSetting initialTheme={theme} />}
      categories={<ReferentielsClient initialCategories={(categories ?? []) as Category[]} />}
      dodojo={<DodojoClient status={dodojoStatus} oauthError={dodojo === 'error'} dodojoUrl={dodojoBaseUrl()} />}
    />
  );
}
