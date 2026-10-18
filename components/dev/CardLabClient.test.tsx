// @vitest-environment jsdom
// components/dev/CardLabClient.test.tsx
// Card-lab (#153) : matrice type × rareté, petites cartes, éclairage jour/nuit sans cookie.

import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { BACK_STRESS_LORES, CardLabClient } from './CardLabClient';
import { VALID_RARITIES } from '@/lib/rarity';

beforeEach(() => {
  // jsdom n'a pas matchMedia ; sous « reduced motion », CardBase n'anime pas le changement d'illustration.
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
  document.documentElement.removeAttribute('data-theme');
});

describe('CardLabClient — matrice (#153)', () => {
  it('rend 24 cartes (6 types × 4 raretés) et 6 petites cartes', () => {
    const { container } = render(<CardLabClient />);
    expect(container.querySelectorAll('article')).toHaveLength(30);
    expect(container.querySelectorAll('[data-testid="lab-matrix"] article')).toHaveLength(24);
    expect(container.querySelectorAll('[data-testid="lab-small"] article')).toHaveLength(6);
  });

  it('chaque type est présent dans chaque rareté', () => {
    const { container } = render(<CardLabClient />);
    const matrix = container.querySelector('[data-testid="lab-matrix"]')!;
    for (const rarity of ['sr', 'ssr', 'ur', 'lr']) {
      expect(matrix.querySelectorAll(`article[data-rarity="${rarity}"]`)).toHaveLength(6);
    }
  });

  it('choisir « Nuit » pose data-theme="dark" sur <html>, le démontage le retire', () => {
    const { unmount } = render(<CardLabClient />);
    expect(document.documentElement).not.toHaveAttribute('data-theme');
    fireEvent.change(screen.getByLabelText('Éclairage'), { target: { value: 'dark' } });
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    fireEvent.change(screen.getByLabelText('Éclairage'), { target: { value: 'light' } });
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    fireEvent.change(screen.getByLabelText('Éclairage'), { target: { value: 'auto' } });
    expect(document.documentElement).not.toHaveAttribute('data-theme');
    fireEvent.change(screen.getByLabelText('Éclairage'), { target: { value: 'dark' } });
    unmount();
    expect(document.documentElement).not.toHaveAttribute('data-theme');
  });

  it('restaure la valeur initiale de data-theme au démontage et n’écrit aucun cookie', () => {
    document.documentElement.setAttribute('data-theme', 'light');
    const { unmount } = render(<CardLabClient />);
    fireEvent.change(screen.getByLabelText('Éclairage'), { target: { value: 'dark' } });
    expect(document.cookie).not.toMatch(/atrium-theme/);
    unmount();
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(document.cookie).not.toMatch(/atrium-theme/);
  });

  it('« Aucune » illustration → aucun <img> dans la matrice', () => {
    const { container } = render(<CardLabClient />);
    expect(container.querySelectorAll('[data-testid="lab-matrix"] img').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('Illustration'), { target: { value: 'none' } });
    expect(container.querySelectorAll('[data-testid="lab-matrix"] img')).toHaveLength(0);
  });

  it('« Brute » → une seule image par carte', () => {
    const { container } = render(<CardLabClient />);
    fireEvent.change(screen.getByLabelText('Illustration'), { target: { value: 'raw' } });
    for (const card of container.querySelectorAll('[data-testid="lab-matrix"] article')) {
      expect(card.querySelectorAll('img')).toHaveLength(1);
    }
  });

  it('« ARCHIVED » → chaque carte a data-status="archived"', () => {
    const { container } = render(<CardLabClient />);
    fireEvent.change(screen.getByLabelText('Statut'), { target: { value: 'ARCHIVED' } });
    const cards = container.querySelectorAll('article');
    expect(cards).toHaveLength(30);
    for (const card of cards) expect(card).toHaveAttribute('data-status', 'archived');
  });

  it('le stade choisi est passé à toutes les cartes', () => {
    const { container } = render(<CardLabClient />);
    fireEvent.change(screen.getByLabelText('Stade'), { target: { value: 'nv2' } });
    for (const card of container.querySelectorAll('article')) expect(card).toHaveAttribute('data-stage', 'nv2');
  });

  it('le sélecteur « Holo » (Statique par défaut) change la classe des 30 cartes', () => {
    const { container } = render(<CardLabClient />);
    const articles = () => [...container.querySelectorAll('article')];
    const select = screen.getByLabelText('Holo');
    expect([...select.querySelectorAll('option')].map(o => o.textContent)).toEqual([
      'Statique', 'Démo', 'Démo répétée', 'Interactif',
    ]);
    expect(articles().every(a => /holoStatic/.test(a.className))).toBe(true);

    fireEvent.change(select, { target: { value: 'demo' } });
    expect(articles().every(a => /holoLive/.test(a.className) && !/holoInteractive/.test(a.className))).toBe(true);

    fireEvent.change(select, { target: { value: 'demo-repeat' } });
    expect(articles().every(a => /holoLive/.test(a.className))).toBe(true);

    fireEvent.change(select, { target: { value: 'interactive' } });
    expect(articles().every(a => /holoInteractive/.test(a.className))).toBe(true);

    fireEvent.change(select, { target: { value: 'static' } });
    expect(articles().every(a => /holoStatic/.test(a.className))).toBe(true);
  });

  it('un bouton « Plein écran » par carte ouvre CardFullscreen (dialogue « Vue plein écran »)', () => {
    render(<CardLabClient />);
    const buttons = screen.getAllByRole('button', { name: /^Plein écran/ });
    expect(buttons).toHaveLength(30);
    expect(screen.queryByRole('dialog', { name: /^Vue plein écran/ })).not.toBeInTheDocument();

    fireEvent.click(buttons[0]);
    const dialog = screen.getByRole('dialog', { name: /^Vue plein écran/ });
    expect(dialog).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Fermer la vue plein écran' }));
    expect(screen.queryByRole('dialog', { name: /^Vue plein écran/ })).not.toBeInTheDocument();
  });

  it('« Montrer le dos » → 24 dos dans la matrice et 6 petits dos, plus aucun recto (#153)', () => {
    const { container } = render(<CardLabClient />);
    expect(container.querySelectorAll('[data-testid="card-back"]')).toHaveLength(0);
    fireEvent.click(screen.getByLabelText('Montrer le dos'));
    expect(container.querySelectorAll('[data-testid="lab-matrix"] [data-testid="card-back"]')).toHaveLength(24);
    expect(container.querySelectorAll('[data-testid="lab-small"] [data-testid="card-back"]')).toHaveLength(6);
    expect(container.querySelectorAll('article')).toHaveLength(0);
    expect(screen.getAllByText('ATRIUM')).toHaveLength(30);
  });

  it('les dos suivent la rareté : une matière par colonne, 6 dos de chaque (#153)', () => {
    const { container } = render(<CardLabClient />);
    fireEvent.click(screen.getByLabelText('Montrer le dos'));
    const matrix = container.querySelector('[data-testid="lab-matrix"]')!;
    for (const rarity of VALID_RARITIES) {
      expect(matrix.querySelectorAll(`[class*="_rar${rarity}_"]`)).toHaveLength(6);
    }
  });

  it('les dos montrent un projet de 12 quêtes dont 4 cochées : lore nv1 réel, nv2 verrouillé', () => {
    render(<CardLabClient />);
    fireEvent.click(screen.getByLabelText('Montrer le dos'));
    expect(screen.getAllByText('Verrouillé — atteins le niveau 2.')).toHaveLength(30);
    expect(screen.queryByText('Verrouillé — atteins le niveau 1.')).not.toBeInTheDocument();
  });

  it('« Dos : pire cas » : trois stades déverrouillés et lores de trois lignes sur les 30 dos', () => {
    const { container } = render(<CardLabClient />);
    fireEvent.click(screen.getByLabelText('Montrer le dos'));
    fireEvent.click(screen.getByLabelText('Dos : pire cas'));
    expect(container.querySelectorAll('[data-testid="card-back"]')).toHaveLength(30);
    expect(screen.queryByText(/Verrouillé/)).not.toBeInTheDocument();
    expect(screen.getAllByText(BACK_STRESS_LORES[2])).toHaveLength(30);
  });

  it('les lores du pire cas dépassent 140 caractères', () => {
    for (const lore of BACK_STRESS_LORES) expect(lore.length).toBeGreaterThanOrEqual(140);
  });

  it('une carte a un nom long et une autre 400 PV (cas limites visibles dans le lab)', () => {
    const { container } = render(<CardLabClient />);
    const names = [...container.querySelectorAll('h2')].map(h => h.textContent);
    expect(names).toContain('Chromarque Suprême du Garage');
    expect([...container.querySelectorAll('article')].some(a => a.getAttribute('aria-label')?.includes('400 PV'))).toBe(true);
  });
});

describe('CardLabClient — planche de prise en main (#215, PR b)', () => {
  it('planche de prise en main : absente par défaut', () => {
    const { container } = render(<CardLabClient />);
    expect(container.querySelector('[data-testid="lab-sweep"]')).toBeNull();
    const select = screen.getByLabelText('Planche');
    expect([...select.querySelectorAll('option')].map(o => o.textContent)).toEqual([
      'Aucune', '306 px', '200 px (aperçu de l’inspecteur)',
    ]);
  });

  it('planche de prise en main : LR puis UR, six vignettes figées aux positions de la planche validée', () => {
    const { container } = render(<CardLabClient />);
    fireEvent.change(screen.getByLabelText('Planche'), { target: { value: '306' } });
    const sweep = container.querySelector('[data-testid="lab-sweep"]')!;
    const rows = sweep.querySelectorAll('[data-testid="lab-sweep-row"]');
    expect(rows).toHaveLength(2);
    expect(sweep.querySelectorAll('article')).toHaveLength(12);
    const lrRow = [...rows[0].querySelectorAll('article')];
    const urRow = [...rows[1].querySelectorAll('article')];
    expect(lrRow.every(a => a.getAttribute('data-rarity') === 'lr')).toBe(true);
    expect(urRow.every(a => a.getAttribute('data-rarity') === 'ur')).toBe(true);
    const second = lrRow[1];
    expect(second.className).toMatch(/holoLive/);
    expect(second.getAttribute('data-holo-paused')).toBe('true');
    expect(second.style.getPropertyValue('--px')).toBe('18%');
    expect(second.style.getPropertyValue('--py')).toBe('14%');
    expect(second.style.getPropertyValue('--op')).toBe('1.000');
    expect(lrRow[0].style.getPropertyValue('--op')).toBe('0.280');
  });

  it('planche à 200 px : vignettes de la largeur de l’aperçu de l’inspecteur', () => {
    const { container } = render(<CardLabClient />);
    fireEvent.change(screen.getByLabelText('Planche'), { target: { value: '200' } });
    const thumbs = container.querySelectorAll('[data-testid="lab-sweep"] [data-sweep-index]');
    expect(thumbs).toHaveLength(12);
    for (const thumb of thumbs) expect((thumb as HTMLElement).style.width).toBe('200px');
  });

  it('planche : un changement de réglage réécrit les positions (la carte remontée repart du repos)', () => {
    const { container } = render(<CardLabClient />);
    fireEvent.change(screen.getByLabelText('Planche'), { target: { value: '306' } });
    fireEvent.change(screen.getByLabelText('Illustration'), { target: { value: 'raw' } });
    const second = container.querySelectorAll('[data-testid="lab-sweep-row"]')[0].querySelectorAll('article')[1];
    expect(second.style.getPropertyValue('--px')).toBe('18%');
    expect(second.style.getPropertyValue('--op')).toBe('1.000');
  });
});
