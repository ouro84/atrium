// @vitest-environment jsdom
// components/card/CardBack.test.tsx
// Dos de carte gravé (#153, PR c) : lore des stades (logique #89 reprise de l'inspecteur
// et du plein écran) et invariants CSS (jetons fixes, clamp du lore, aucun thème).

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { CardBack } from './CardBack';
import { VALID_RARITIES } from '@/lib/rarity';

afterEach(cleanup);

const card = { id: 'card-1', rarity: 'SR' as const, lore_base: 'Lore base', lore_nv1: 'Lore un', lore_nv2: 'Lore deux' };

describe('CardBack — lore des stades', () => {
  it('3 quêtes au total : seul le lore de base', () => {
    render(<CardBack card={card} questsCompleted={3} questsTotal={3} />);
    expect(screen.getByText('Lore base')).toBeInTheDocument();
    expect(screen.queryByText('Nv. 1')).not.toBeInTheDocument();
    expect(screen.queryByText(/Verrouillé/)).not.toBeInTheDocument();
  });

  it('6 quêtes, 0 cochée : Nv. 1 verrouillé, pas de Nv. 2', () => {
    render(<CardBack card={card} questsCompleted={0} questsTotal={6} />);
    expect(screen.getByText('Verrouillé — atteins le niveau 1.')).toBeInTheDocument();
    expect(screen.queryByText('Verrouillé — atteins le niveau 2.')).not.toBeInTheDocument();
  });

  it('12 quêtes, 4 cochées : vrai lore nv1, nv2 verrouillé', () => {
    render(<CardBack card={card} questsCompleted={4} questsTotal={12} />);
    expect(screen.getByText('Lore un')).toBeInTheDocument();
    expect(screen.getByText('Verrouillé — atteins le niveau 2.')).toBeInTheDocument();
  });

  it('chaque paragraphe est précédé du libellé de son stade', () => {
    render(<CardBack card={card} questsCompleted={4} questsTotal={12} />);
    expect(screen.getByText('Base')).toBeInTheDocument();
    expect(screen.getByText('Nv. 1')).toBeInTheDocument();
    expect(screen.getByText('Nv. 2')).toBeInTheDocument();
  });

  it('nv1 débloqué sans lore_nv1 : repli sur lore_base (comme aujourd’hui)', () => {
    render(<CardBack card={{ ...card, lore_nv1: null }} questsCompleted={4} questsTotal={6} />);
    expect(screen.getAllByText('Lore base')).toHaveLength(2);
  });

  it('nv2 débloqué sans lore_nv2 : repli sur lore_nv1', () => {
    render(<CardBack card={{ ...card, lore_nv2: null }} questsCompleted={10} questsTotal={12} />);
    expect(screen.getAllByText('Lore un')).toHaveLength(2);
  });

  it('logo décoratif', () => {
    const { container } = render(<CardBack card={card} questsCompleted={0} questsTotal={3} />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('mot « ATRIUM » gravé, décoratif', () => {
    render(<CardBack card={card} questsCompleted={0} questsTotal={3} />);
    expect(screen.getByText('ATRIUM')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('CardBack — matière selon la rareté', () => {
  const plateOf = (container: HTMLElement) => container.querySelector('[class*="_plate_"]') as HTMLElement;

  it.each(VALID_RARITIES)('%s : une classe de matière sur .plate, et elle seule', rarity => {
    const { container } = render(<CardBack card={{ ...card, rarity }} questsCompleted={0} questsTotal={3} />);
    const cls = plateOf(container).className;
    expect(cls).toMatch(new RegExp(`_rar${rarity}_`));
    for (const other of VALID_RARITIES.filter(r => r !== rarity)) {
      expect(cls).not.toMatch(new RegExp(`_rar${other}_`));
    }
  });

  it('logo gravé en or seulement en LR (classe dédiée)', () => {
    for (const rarity of VALID_RARITIES) {
      const { container, unmount } = render(<CardBack card={{ ...card, rarity }} questsCompleted={0} questsTotal={3} />);
      const svg = container.querySelector('svg')!;
      if (rarity === 'LR') {
        expect(svg.getAttribute('class')).toMatch(/_logoGold_/);
        expect(container.querySelector('linearGradient')).not.toBeNull();
      } else {
        expect(svg.getAttribute('class')).not.toMatch(/_logoGold_/);
      }
      unmount();
    }
  });

  it('chaque rareté a sa règle de matière dans le CSS', () => {
    const css = readFileSync(path.resolve(__dirname, './CardBack.module.css'), 'utf-8');
    for (const r of ['rarSR', 'rarSSR', 'rarUR', 'rarLR']) expect(css).toContain(`.${r}`);
  });
});

describe('CardBack.module.css — dos fixe, jetons uniquement (#153)', () => {
  const raw = readFileSync(path.resolve(__dirname, './CardBack.module.css'), 'utf-8');
  // Commentaires retirés : « #89 » ou « data-theme » cités en commentaire ne doivent pas faire échouer les regex.
  const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');

  it('aucune couleur littérale : jetons uniquement', () => {
    // `(?!-)` : `white-space` n'est pas la couleur « white ».
    expect(css).not.toMatch(/oklch\(|#[0-9a-f]{3,8}\b|rgba?\(|\bwhite\b(?!-)|\bblack\b(?!-)/i);
  });

  it('aucun jeton de thème (ink, muted, surface, void, primary)', () => {
    expect(css).not.toMatch(/var\(--color-(ink|muted|surface|void|primary)\b/);
  });

  it('dos fixe : aucune règle de thème', () => {
    expect(css).not.toMatch(/data-theme|prefers-color-scheme/);
  });

  it('lore clampé sous @container (le texte complet reste dans le DOM)', () => {
    const blocks = [...css.matchAll(/@container[^{]*\{([\s\S]*?\n\})/g)].map(m => m[1]);
    expect(blocks.some(b => /-webkit-line-clamp/.test(b))).toBe(true);
  });

  // Corps de toutes les règles dont le sélecteur contient la classe donnée (même regex que CardBase.module.css.test.ts).
  const rulesOf = (cls: string) =>
    [...css.matchAll(new RegExp(`\\.${cls}[^{,]*\\{([^}]*)\\}`, 'g'))].map(m => m[1]);

  it('plus aucun pourpre : le dos ne lit plus --color-card-back-accent', () => {
    expect(css).not.toMatch(/card-back-accent/);
  });

  it('chaque matière fixe ses variables de niche', () => {
    for (const cls of ['plate', 'rarSSR', 'rarUR', 'rarLR']) {
      const bodies = rulesOf(cls);
      for (const v of ['--back-floor:', '--back-recess:', '--back-sill-hi:', '--back-sill:', '--back-sill-lo:']) {
        expect(
          bodies.some(b => b.includes(v)),
          `${cls} ${v}`,
        ).toBe(true);
      }
    }
  });

  it('UR : mot ATRIUM à l’encre pleine sur un fond de niche d’argent poli', () => {
    const bodies = rulesOf('rarUR');
    expect(bodies.some(b => b.includes('--back-word: var(--color-card-steel-ink)'))).toBe(true);
    expect(
      bodies.some(b =>
        b.includes('--back-floor: color-mix(in oklch, var(--color-card-silver-hi) 30%, transparent)'),
      ),
    ).toBe(true);
  });

  it('valeurs de composition en variables CSS', () => {
    for (const v of ['--back-logo-size', '--back-logo-top', '--back-cartouche-top', '--back-rule']) {
      expect(css).toContain(v);
    }
  });
});
