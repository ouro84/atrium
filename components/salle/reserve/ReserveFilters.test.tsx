// @vitest-environment jsdom
// components/salle/reserve/ReserveFilters.test.tsx
// Filtres compacts de la Réserve (#191) : groupe d'onglets à tabulation itinérante, un seul rôle de rangée,
// focus qui survit au re-rendu, contrat de libellés lu par e2e/touch-targets.spec.ts.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { ReserveFilters, type ReserveFiltersProps } from './ReserveFilters';
import type { CategoryTab } from '@/lib/reserve';

afterEach(cleanup);

const TABS: CategoryTab[] = [
  { key: 'all', label: 'Toutes', count: 4 },
  { key: 'cat:Bricolage', label: 'Bricolage', count: 1 },
  { key: 'cat:Jardinage', label: 'Jardinage', count: 2 },
  { key: 'none', label: 'Sans catégorie', count: 1 },
];

function setup(overrides: Partial<ReserveFiltersProps> = {}) {
  const props: ReserveFiltersProps = {
    tabs: TABS,
    value: 'all',
    onValueChange: vi.fn(),
    sort: 'created_desc',
    onSortChange: vi.fn(),
    ...overrides,
  };
  const view = render(<ReserveFilters {...props} />);
  return { props, ...view };
}

describe('ReserveFilters', () => {
  it('aria-checked correct et un seul onglet dans l’ordre de tabulation', () => {
    setup({ value: 'cat:Jardinage' });
    const radios = screen.getAllByRole('radio');
    expect(radios.map(r => r.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true', 'false']);
    expect(radios.filter(r => r.getAttribute('tabindex') === '0')).toEqual([radios[2]]);
  });

  it('le nom d’un onglet est son libellé : l’effectif est masqué', () => {
    setup();
    expect(screen.getByRole('radio', { name: 'Bricolage' })).toBeInTheDocument();
  });

  it('ArrowRight sur « Toutes » choisit la catégorie suivante', async () => {
    const { props } = setup();
    screen.getByRole('radio', { name: 'Toutes' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(props.onValueChange).toHaveBeenCalledWith('cat:Bricolage');
  });

  it('End choisit le dernier, Home le premier, ArrowLeft boucle', async () => {
    const { props, rerender } = setup();
    screen.getByRole('radio', { name: 'Toutes' }).focus();
    await userEvent.keyboard('{End}');
    expect(props.onValueChange).toHaveBeenLastCalledWith('none');
    await userEvent.keyboard('{ArrowLeft}');
    // `value` est contrôlé : resté sur « Toutes », ArrowLeft boucle vers le dernier.
    expect(props.onValueChange).toHaveBeenLastCalledWith('none');
    rerender(<ReserveFilters {...props} value="none" />);
    await userEvent.keyboard('{Home}');
    expect(props.onValueChange).toHaveBeenLastCalledWith('all');
  });

  it('après le re-rendu avec la nouvelle valeur, le focus est sur l’onglet choisi', async () => {
    const { props, rerender } = setup();
    screen.getByRole('radio', { name: 'Toutes' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    rerender(<ReserveFilters {...props} value="cat:Bricolage" />);
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Bricolage' }));
    expect(screen.getByRole('radio', { name: 'Bricolage' })).toHaveAttribute('tabindex', '0');
  });

  it('un clic choisit l’onglet', async () => {
    const { props } = setup();
    await userEvent.click(screen.getByRole('radio', { name: 'Jardinage' }));
    expect(props.onValueChange).toHaveBeenCalledWith('cat:Jardinage');
  });

  it('ni select ni case à cocher : une seule rangée dans un groupe « Filtres »', () => {
    const { container } = setup();
    expect(container.querySelector('select')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByRole('group', { name: 'Filtres' })).toBeInTheDocument();
  });

  it('getByLabelText(« Trier par ») et getByLabelText(« Filtrer ») trouvent chacun un seul élément', () => {
    setup();
    expect(screen.getByLabelText('Trier par', { exact: false })).toBeInTheDocument();
    expect(screen.getByLabelText('Filtrer', { exact: false })).toBeInTheDocument();
  });
});
