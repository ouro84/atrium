'use client';

import type { CardStats } from '@/lib/stats';
import { VALID_RARITIES } from '@/lib/rarity';
import { StatBars } from './StatBars';

function KeyFigure({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col">
      <span className="font-display text-2xl font-semibold text-ink">{value}</span>
      <span className="text-sm text-muted">{label}</span>
    </div>
  );
}

export function StatsClient({ stats }: { stats: CardStats }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-x-10 gap-y-4">
        <KeyFigure value={stats.totalCreated} label="cartes créées" />
        <KeyFigure value={stats.totalArchived} label="cartes archivées" />
        <KeyFigure value={stats.totalHours} label="h investies" />
      </div>

      {stats.totalArchived === 0 ? (
        <p className="text-sm text-muted">Aucune carte au Panthéon pour l’instant.</p>
      ) : (
        <>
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
        </>
      )}
    </div>
  );
}
