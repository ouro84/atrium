'use client';

import type { CardStats } from '@/lib/stats';
import { VALID_RARITIES } from '@/lib/rarity';
import { StatBars } from './StatBars';

function KeyFigure({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex min-w-0 flex-1 basis-28 flex-col bg-surface px-3 py-2.5 ring-1 ring-mat-rule md:basis-auto md:flex-row md:items-baseline md:gap-2.5">
      <span className="font-display text-[1.75rem] leading-tight font-semibold text-ink">{value}</span>
      <span className="text-sm text-muted">{label}</span>
    </div>
  );
}

export function StatsClient({ stats }: { stats: CardStats }) {
  return (
    <div className="flex flex-col gap-5 md:grid md:grid-cols-[220px_minmax(0,1fr)] md:items-start md:gap-8">
      <div className="flex flex-wrap gap-2 md:flex-col">
        <KeyFigure value={stats.totalCreated} label="cartes créées" />
        <KeyFigure value={stats.totalArchived} label="cartes archivées" />
        <KeyFigure value={stats.totalHours} label="h investies" />
      </div>

      {stats.totalArchived === 0 ? (
        <p className="text-sm text-muted">Aucune carte au Panthéon pour l’instant.</p>
      ) : (
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-col gap-3">
            <h3 className="font-display text-sm font-semibold text-ink">Par rareté</h3>
            <StatBars
              label="Cartes archivées par rareté"
              items={VALID_RARITIES.map(r => ({ key: r, label: r, value: stats.byRarity[r] }))}
            />
          </div>
          <div className="flex flex-col gap-3">
            <h3 className="font-display text-sm font-semibold text-ink">Par catégorie</h3>
            <StatBars
              label="Cartes archivées par catégorie"
              items={stats.byCategory.map(c => ({ key: c.category, label: c.category, value: c.count }))}
            />
          </div>
        </div>
      )}
    </div>
  );
}
