'use client';

import { useState } from 'react';
import type { CardStats } from '@/lib/stats';
import { StatsChart } from './StatsChart';
import { VALID_RARITIES } from '@/lib/rarity';

type Tab = 'chiffres' | 'graphique';

export function StatsClient({ stats }: { stats: CardStats }) {
  const [tab, setTab] = useState<Tab>('chiffres');

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" className="flex gap-2 border-b border-surface-raised">
        <button
          role="tab"
          type="button"
          aria-selected={tab === 'chiffres'}
          onClick={() => setTab('chiffres')}
          className="min-h-11 px-3 py-2 text-xs font-medium uppercase tracking-wider text-muted aria-selected:text-ink aria-selected:border-b-2 aria-selected:border-primary"
        >
          Chiffres
        </button>
        <button
          role="tab"
          type="button"
          aria-selected={tab === 'graphique'}
          onClick={() => setTab('graphique')}
          className="min-h-11 px-3 py-2 text-xs font-medium uppercase tracking-wider text-muted aria-selected:text-ink aria-selected:border-b-2 aria-selected:border-primary"
        >
          Graphique
        </button>
      </div>

      {tab === 'chiffres' && (
        <div className="flex flex-col gap-4 text-sm">
          <div className="flex flex-wrap gap-6">
            <p className="text-muted">
              <span className="font-display font-semibold text-ink">{stats.totalCreated}</span> cartes créées
            </p>
            <p className="text-muted">
              <span className="font-display font-semibold text-ink">{stats.totalArchived}</span> cartes archivées
            </p>
            <p className="text-muted">
              <span className="font-display font-semibold text-ink">{stats.totalHours}</span> h investies
            </p>
          </div>

          <ul className="flex flex-col gap-1">
            {VALID_RARITIES.map(r => (
              <li key={r} className="flex justify-between text-muted">
                <span>{r}</span>
                <span className="font-mono">{stats.byRarity[r]}</span>
              </li>
            ))}
          </ul>

          <ul className="flex flex-col gap-1">
            {stats.byCategory.map(c => (
              <li key={c.category} className="flex justify-between text-muted">
                <span>{c.category}</span>
                <span className="font-mono">{c.count}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === 'graphique' && <StatsChart stats={stats} />}
    </div>
  );
}
