import type { CardStats } from '@/lib/stats';

const RARITY_ORDER = ['SR', 'SSR', 'UR', 'LR'] as const;
const BAR_HEIGHT = 22;
const GAP = 10;
const LABEL_WIDTH = 34;
const CHART_WIDTH = 240;

export function StatsChart({ stats }: { stats: CardStats }) {
  const max = Math.max(1, ...RARITY_ORDER.map(r => stats.byRarity[r]));
  const trackWidth = CHART_WIDTH - LABEL_WIDTH - 30;

  return (
    <svg
      role="img"
      aria-label="Répartition des cartes archivées par rareté"
      width={CHART_WIDTH}
      height={RARITY_ORDER.length * (BAR_HEIGHT + GAP)}
      className="text-primary"
    >
      {RARITY_ORDER.map((r, i) => {
        const value = stats.byRarity[r];
        const barWidth = Math.max(2, (value / max) * trackWidth);
        const y = i * (BAR_HEIGHT + GAP);
        return (
          <g key={r}>
            <text x={0} y={y + BAR_HEIGHT / 2} dy="0.35em" fontSize="11" fill="currentColor">{r}</text>
            <rect x={LABEL_WIDTH} y={y} width={barWidth} height={BAR_HEIGHT} rx={4} fill="currentColor" opacity={value === 0 ? 0.15 : 1} />
            <text x={LABEL_WIDTH + barWidth + 6} y={y + BAR_HEIGHT / 2} dy="0.35em" fontSize="11" fill="currentColor">{value}</text>
          </g>
        );
      })}
    </svg>
  );
}
