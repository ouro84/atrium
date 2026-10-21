// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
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

const EMPTY: CardStats = {
  totalCreated: 0,
  totalArchived: 0,
  totalHours: 0,
  byRarity: { SR: 0, SSR: 0, UR: 0, LR: 0 },
  byCategory: [],
};

describe('StatsClient (#196)', () => {
  it('vue unique : plus d’onglets Chiffres/Graphique', () => {
    render(<StatsClient stats={STATS} />);
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  });

  it('trois chiffres clés avec leur valeur', () => {
    render(<StatsClient stats={STATS} />);
    expect(screen.getByText('cartes créées').parentElement).toHaveTextContent('12');
    expect(screen.getByText('cartes archivées').parentElement).toHaveTextContent('8');
    expect(screen.getByText('h investies').parentElement).toHaveTextContent('42.5');
  });

  it('barres par rareté : 4 entrées SR→LR avec leur valeur en texte', () => {
    render(<StatsClient stats={STATS} />);
    const list = screen.getByRole('list', { name: 'Cartes archivées par rareté' });
    expect(within(list).getAllByRole('listitem').map(li => li.textContent)).toEqual(['SR4', 'SSR2', 'UR1', 'LR1']);
  });

  it('barres par catégorie, « Sans catégorie » compris', () => {
    render(<StatsClient stats={STATS} />);
    const list = screen.getByRole('list', { name: 'Cartes archivées par catégorie' });
    expect(within(list).getByText('Bricolage')).toBeInTheDocument();
    expect(within(list).getByText('Sans catégorie')).toBeInTheDocument();
  });

  it('aucune carte archivée : phrase d’état vide, chiffres à 0, aucune liste de barres', () => {
    render(<StatsClient stats={EMPTY} />);
    expect(screen.getByText('Aucune carte au Panthéon pour l’instant.')).toBeInTheDocument();
    expect(screen.getByText('cartes créées').parentElement).toHaveTextContent('0');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('toutes les barres à zéro : aucune largeur NaN, chaque 0 écrit en texte', () => {
    const zero: CardStats = { ...EMPTY, totalArchived: 1, byCategory: [{ category: 'Bricolage', count: 0 }] };
    const { container } = render(<StatsClient stats={zero} />);
    const list = screen.getByRole('list', { name: 'Cartes archivées par rareté' });
    expect(within(list).getAllByRole('listitem').map(li => li.textContent)).toEqual(['SR0', 'SSR0', 'UR0', 'LR0']);
    for (const el of container.querySelectorAll('[style]')) expect(el.getAttribute('style')).not.toContain('NaN');
  });

  it('une très grande valeur : la plus grande barre à 100 %, la plus petite non nulle à 2 % au moins', () => {
    const big: CardStats = { ...STATS, byRarity: { SR: 1_000_000, SSR: 1, UR: 0, LR: 0 } };
    render(<StatsClient stats={big} />);
    const list = screen.getByRole('list', { name: 'Cartes archivées par rareté' });
    const widths = within(list)
      .getAllByRole('listitem')
      .map(li => (li.querySelector('[style]') as HTMLElement | null)?.style.width);
    expect(widths).toEqual(['100%', '2%', '0%', '0%']);
  });
});
