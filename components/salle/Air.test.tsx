// @vitest-environment jsdom
// components/salle/Air.test.tsx
// Couches d'air des salles (Cabinet des feuilles, PR 0b) : spans décoratifs posés sous le contenu,
// animés en opacité et transformations séparées seulement ; thème, pause hors onglet et mouvement
// réduit passent par le CSS (jsdom ne l'applique pas : lecture textuelle du module).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import { Air, type AirZone } from './Air';
import { blockBody, nightBlocks, stripComments } from '@/lib/__tests__/css-blocks';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const leaves: AirZone = {
  layer: 'leaves', x: 'calc(100% - 640px)', y: '70px', w: '600px', h: '432px', lo: 0.05, hi: 0.34, period: 7.1, delay: 1.8,
  mobile: { x: 'calc(100% - 330px)', y: '60px', w: '340px', h: '245px' },
};
const lamp: AirZone = { ...leaves, layer: 'lamp' };

const spansOf = () => [...screen.getByTestId('salle-air').querySelectorAll<HTMLElement>('span[data-air]')];

describe('Air', () => {
  it('ne rend rien sans zone', () => {
    const { container } = render(<Air zones={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('une span aria-hidden par zone, avec sa couche et ses variables', () => {
    render(<Air zones={[leaves, lamp]} />);
    const root = screen.getByTestId('salle-air');
    expect(root).toHaveAttribute('aria-hidden', 'true');
    const spans = spansOf();
    expect(spans.map(s => s.getAttribute('data-air'))).toEqual(['leaves', 'lamp']);
    expect(spans[0].style.getPropertyValue('--air-period')).toBe('7.1s');
    expect(spans[0].style.getPropertyValue('--air-x-m')).toBe('calc(100% - 330px)');
  });

  it('mobile: null pose data-mobile="off"', () => {
    render(<Air zones={[{ ...leaves, mobile: null }, leaves]} />);
    expect(spansOf().map(s => s.getAttribute('data-mobile'))).toEqual(['off', null]);
  });

  it('desktop: null pose data-desktop="off" (et pas data-mobile)', () => {
    render(<Air zones={[{ ...leaves, desktop: null }]} />);
    const [span] = spansOf();
    expect(span).toHaveAttribute('data-desktop', 'off');
    expect(span).not.toHaveAttribute('data-mobile');
  });

  it('trois zones sun → data-variant 1, 2, 1 (seulement sur les zones sun)', () => {
    const sun: AirZone = { ...leaves, layer: 'sun' };
    render(<Air zones={[sun, leaves, sun, sun]} />);
    expect(spansOf().map(s => s.getAttribute('data-variant'))).toEqual(['1', null, '2', '1']);
  });

  it('avertit en dev au-delà du budget', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<Air zones={[leaves, leaves, leaves, leaves]} />);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/téléphone/));
  });

  it('avertit une seule fois par jeu de zones, pas à chaque rendu', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const zones = Array.from({ length: 4 }, () => ({ ...leaves, period: 11.3 }));
    const { rerender } = render(<Air zones={zones} />);
    rerender(<Air zones={[...zones]} />);
    cleanup();
    render(<Air zones={zones.map(z => ({ ...z }))} />);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('n’avertit pas dans le budget', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<Air zones={[leaves, lamp]} />);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('Air.module.css', () => {
  const css = stripComments(readFileSync(join(process.cwd(), 'components', 'salle', 'Air.module.css'), 'utf8'));

  it('pause hors onglet', () => {
    expect(css).toMatch(/:global\(html\[data-idle=['"]paused['"]\]\)[^{]*\{[^}]*animation-play-state:\s*paused/);
  });

  it('mouvement réduit : figé à 85 % de la crête, sans animation', () => {
    const reduced = blockBody(css, '@media (prefers-reduced-motion: reduce)');
    expect(reduced).toMatch(/animation:\s*none/);
    expect(reduced).toContain('calc(var(--lo) + (var(--hi) - var(--lo)) * 0.85)');
  });

  it('le bloc mouvement réduit vient après les règles qu’il surcharge', () => {
    const opener = '@media (prefers-reduced-motion: reduce)';
    const start = css.indexOf(opener);
    const end = css.indexOf('{', start) + blockBody(css, opener).length + 2;
    expect(css.slice(end)).not.toMatch(/animation|opacity/);
  });

  it('le thème arrive par --air-day / --air-night, jamais par data-theme', () => {
    expect(css).toMatch(/display:\s*var\(--air-day/);
    expect(css).toMatch(/display:\s*var\(--air-night/);
    expect(css).not.toMatch(/data-theme|prefers-color-scheme/);
  });

  it('sous le contenu : z-index de l’échelle', () => {
    expect(css).toContain('z-index: var(--z-air)');
  });

  it('aucun filter, backdrop-filter ni mix-blend-mode', () => {
    expect(css).not.toMatch(/filter|mix-blend-mode/);
  });

  it('téléphone : data-mobile="off" masque la zone', () => {
    expect(css).toMatch(/@media \(width < 48rem\)[^{]*\{[^}]*\[data-mobile=['"]off['"]\][^{]*\{[^}]*display:\s*none/);
  });

  it('bureau : data-desktop="off" masque la zone', () => {
    expect(css).toMatch(/@media \(width >= 48rem\)[^{]*\{[^}]*\[data-desktop=['"]off['"]\][^{]*\{[^}]*display:\s*none/);
  });

  it('jetons seulement : aucune couleur littérale', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|oklch\(|rgb\(|\bwhite\b|\bblack\b/i);
  });
});

describe('globals.css : thème de l’air et couronne', () => {
  const globals = readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8');
  const { day, nightExplicit, nightAuto } = nightBlocks(globals);
  const decl = (body: string, name: string) =>
    new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(stripComments(body))?.[1].trim();

  it('--air-day et --air-night basculent dans les deux blocs nuit', () => {
    expect([decl(day, '--air-day'), decl(day, '--air-night')]).toEqual(['block', 'none']);
    for (const night of [nightExplicit, nightAuto]) {
      expect([decl(night, '--air-day'), decl(night, '--air-night')]).toEqual(['none', 'block']);
    }
  });

  it('--z-air est dans l’échelle z, sous le contenu', () => {
    expect(globals).toMatch(/--z-air:\s*-1;/);
  });
});
