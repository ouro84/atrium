import type { CardStats } from '@/lib/stats';

export function StatsChart({ stats: _stats }: { stats: CardStats }) {
  return <svg role="img" aria-label="Répartition des cartes archivées par rareté" width={1} height={1} />;
}
