// @vitest-environment jsdom
// components/salle/reserve/SortMenu.test.tsx
// Menu de tri de la Réserve (#191) : clavier complet, Échap consommé (preventDefault) sans fermer l'inspecteur.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { SortMenu } from './SortMenu';

afterEach(cleanup);

function setup(value: 'created_desc' | 'created_asc' | 'rarity' = 'created_desc') {
  const onChange = vi.fn();
  render(<SortMenu value={value} onChange={onChange} />);
  const trigger = screen.getByRole('button', { name: /^Trier par : / });
  return { onChange, trigger };
}

describe('SortMenu', () => {
  it('le bouton porte le tri courant dans son nom', () => {
    const { trigger } = setup('rarity');
    expect(trigger).toHaveAccessibleName('Trier par : Rareté (SR d’abord)');
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('un clic ouvre le menu et l’entrée cochée prend le focus', async () => {
    const { trigger } = setup('created_asc');
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menu', { name: 'Ordre de tri' })).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'Ancien d’abord' }));
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(3);
  });

  it('ArrowDown sur le bouton ouvre le menu', async () => {
    const { trigger } = setup();
    trigger.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('les flèches déplacent le focus en boucle, Entrée choisit, ferme et rend le focus au bouton', async () => {
    const { trigger, onChange } = setup();
    await userEvent.click(trigger);
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'Rareté (SR d’abord)' }));
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'Récent d’abord' }));
    await userEvent.keyboard('{End}');
    await userEvent.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('rarity');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('Échap ferme, consomme la touche (defaultPrevented) et rend le focus au bouton', async () => {
    const { trigger } = setup();
    // Simule le Dialog du dessus : un écouteur en bouillonnement sur window qui ignore un Échap déjà traité.
    const seenPrevented: boolean[] = [];
    const onWindowKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') seenPrevented.push(e.defaultPrevented);
    };
    window.addEventListener('keydown', onWindowKey);
    await userEvent.click(trigger);
    await userEvent.keyboard('{Escape}');
    window.removeEventListener('keydown', onWindowKey);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(seenPrevented).toEqual([true]);
  });

  it('Tab ferme le menu', async () => {
    const { trigger } = setup();
    await userEvent.click(trigger);
    await userEvent.keyboard('{Tab}');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('un pointerdown hors du menu le ferme', async () => {
    const { trigger } = setup();
    await userEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
