// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { StatsClient } from './StatsClient';
import type { CardStats } from '@/lib/stats';

afterEach(() => cleanup());

const STATS: CardStats = {
  totalCreated: 12,
  totalArchived: 8,
  byRarity: { SR: 4, SSR: 2, UR: 1, LR: 1 },
  byCategory: [{ category: 'Bricolage', count: 5 }, { category: 'Sans catégorie', count: 3 }],
  totalHours: 42.5,
};

describe('StatsClient', () => {
  it("affiche l'onglet Chiffres par défaut avec les totaux", () => {
    render(<StatsClient stats={STATS} />);
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(screen.getByText('42.5')).toBeInTheDocument();
  });

  it('affiche la répartition par rareté et par catégorie', () => {
    render(<StatsClient stats={STATS} />);
    expect(screen.getByText('Bricolage')).toBeInTheDocument();
    expect(screen.getByText('Sans catégorie')).toBeInTheDocument();
  });

  it("bascule vers l'onglet Graphique au clic, un seul onglet visible à la fois", () => {
    render(<StatsClient stats={STATS} />);
    expect(screen.queryByRole('img', { name: /répartition/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Graphique' }));

    expect(screen.getByRole('img', { name: /répartition/i })).toBeInTheDocument();
    expect(screen.queryByText('Bricolage')).not.toBeInTheDocument();
  });
});
