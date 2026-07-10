// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { StatsChart } from './StatsChart';
import type { CardStats } from '@/lib/stats';

afterEach(() => cleanup());

const STATS: CardStats = {
  totalCreated: 10,
  totalArchived: 6,
  byRarity: { SR: 3, SSR: 2, UR: 1, LR: 0 },
  byCategory: [],
  totalHours: 20,
};

describe('StatsChart', () => {
  it('rend une barre par rareté avec sa valeur', () => {
    render(<StatsChart stats={STATS} />);
    const svg = screen.getByRole('img', { name: /répartition/i });
    expect(svg.querySelectorAll('rect').length).toBe(4);
    expect(svg.textContent).toContain('SR');
    expect(svg.textContent).toContain('LR');
  });

  it('ne casse pas sur une répartition à zéro partout', () => {
    render(<StatsChart stats={{ ...STATS, byRarity: { SR: 0, SSR: 0, UR: 0, LR: 0 } }} />);
    expect(screen.getByRole('img', { name: /répartition/i })).toBeInTheDocument();
  });
});
