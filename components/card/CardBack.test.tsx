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
import { BACK_INTERIOR, BACK_KEY } from './back-geometry';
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
    expect(container.querySelector('svg[class*="_logo_"]')).toHaveAttribute('aria-hidden', 'true');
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
      const svg = container.querySelector('svg[class*="_logo_"]')!;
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

describe('CardBack — arche gravée (#215)', () => {
  const plateOf = (container: HTMLElement) => container.querySelector('[class*="_plate_"]') as HTMLElement;
  const archOf = (container: HTMLElement) => container.querySelector('svg[class*="_arch_"]') as SVGElement;
  // Nom court de la classe CSS Module (`_nom_hash` -> `nom`).
  const kindOf = (el: Element) => el.getAttribute('class')!.match(/_([A-Za-z0-9]+)_/)![1];
  const count = (root: Element, cls: string) => root.querySelectorAll(`[class*="_${cls}_"]`).length;
  const renderRarity = (rarity: (typeof VALID_RARITIES)[number], questsTotal = 12) =>
    render(<CardBack card={{ ...card, rarity }} questsCompleted={0} questsTotal={questsTotal} />);

  it('l’arche remplace le double filet : premier enfant de .plate', () => {
    const { container } = renderRarity('SR');
    const plate = plateOf(container);
    const arch = archOf(container);
    expect(plate.firstElementChild).toBe(arch);
    expect(arch).toHaveAttribute('viewBox', '0 0 100 140');
    expect(arch).toHaveAttribute('preserveAspectRatio', 'none');
    expect(arch).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('[class*="_rules_"]')).toBeNull();
  });

  it.each([
    ['SR', ['arch', 'crest', 'cartouche']],
    ['SSR', ['arch', 'crest', 'cartouche']],
    ['UR', ['arch', 'rays', 'crest', 'cartouche']],
    ['LR', ['arch', 'crest', 'cartouche', 'keyGlow']],
  ] as const)('%s : enfants de .plate dans l’ordre', (rarity, order) => {
    const { container } = renderRarity(rarity);
    expect([...plateOf(container).children].map(kindOf)).toEqual(order);
  });

  it.each([
    // rareté, bead, fillet, jamb, jambBand, beadW, filletW, goldLine, key, gem, keyLit
    ['SR', 2, 2, 0, 0, 0, 0, 0, 0, 0, 0],
    ['SSR', 2, 0, 4, 1, 0, 0, 0, 0, 0, 0],
    ['UR', 2, 2, 0, 0, 0, 0, 0, 0, 0, 0],
    ['LR', 0, 0, 0, 0, 2, 2, 2, 1, 1, 1],
  ] as const)(
    '%s : signe de la rareté dans l’arche',
    (rarity, bead, fillet, jamb, jambBand, beadW, filletW, goldLine, key, gem, keyLit) => {
      const { container } = renderRarity(rarity);
      const arch = archOf(container);
      expect({
        bead: count(arch, 'bead'),
        fillet: count(arch, 'fillet'),
        jamb: count(arch, 'jamb'),
        jambBand: count(arch, 'jambBand'),
        beadW: count(arch, 'beadW'),
        filletW: count(arch, 'filletW'),
        goldLine: count(arch, 'goldLine'),
        key: count(arch, 'key'),
        gem: count(arch, 'gem'),
        keyLit: count(arch, 'keyLit'),
      }).toEqual({ bead, fillet, jamb, jambBand, beadW, filletW, goldLine, key, gem, keyLit });
    },
  );

  it('chaque sillon a sa lèvre claire décalée vers le bas-droite', () => {
    const { container } = renderRarity('SR');
    const lips = archOf(container).querySelectorAll('[class*="_grooveHi_"]');
    expect(lips.length).toBe(2);
    for (const lip of lips) {
      expect(lip).toHaveAttribute('transform', 'translate(0.3 0.35)');
      const groove = lip.nextElementSibling!;
      expect(kindOf(groove)).toBe('groove');
      expect(groove.getAttribute('d')).toBe(lip.getAttribute('d'));
    }
  });

  it('niche : fond, ombre et lumière découpés par le clipPath', () => {
    const { container } = renderRarity('SR');
    const arch = archOf(container);
    const group = arch.querySelector('g[clip-path]')!;
    const clipId = group.getAttribute('clip-path')!.match(/^url\(#(.+)\)$/)![1];
    expect(arch.querySelector('clipPath')!.id).toBe(clipId);
    const floor = group.querySelector('[class*="_floor_"]')!;
    const shade = group.querySelector('[class*="_shade_"]')!;
    const lit = group.querySelector('[class*="_lit_"]')!;
    expect(floor.getAttribute('d')).toBe(BACK_INTERIOR);
    expect(shade).toHaveAttribute('fill-rule', 'evenodd');
    expect(shade).toHaveAttribute('transform', 'translate(1.1 1.4)');
    const blurId = shade.getAttribute('filter')!.match(/^url\(#(.+)\)$/)![1];
    expect(arch.querySelector('filter')!.id).toBe(blurId);
    expect(lit).toHaveAttribute('transform', 'translate(-0.5 -0.6)');
  });

  it('LR : moulures d’or coupées par la clef', () => {
    const { container } = renderRarity('LR');
    const arch = archOf(container);
    const maskId = arch.querySelector('g[mask]')!.getAttribute('mask')!.match(/^url\(#(.+)\)$/)![1];
    const mask = arch.querySelector('mask')!;
    expect(mask.id).toBe(maskId);
    expect(mask).toHaveAttribute('maskUnits', 'userSpaceOnUse');
    expect(mask.children.length).toBe(2);
    expect(kindOf(mask.children[0])).toBe('keyMaskKeep');
    expect(kindOf(mask.children[1])).toBe('keyMaskCut');
    expect(mask.children[1].getAttribute('d')).toBe(BACK_KEY);

    const gradient = arch.querySelector('linearGradient[gradientUnits="userSpaceOnUse"]')!;
    expect(gradient).toHaveAttribute('x1', '10');
    expect(gradient).toHaveAttribute('y1', '4');
    expect(gradient).toHaveAttribute('x2', '90');
    expect(gradient).toHaveAttribute('y2', '134');
    const stops = [...gradient.querySelectorAll('stop')];
    expect(stops.map(s => s.getAttribute('offset'))).toEqual(['0', '0.3', '0.62', '1']);
    expect(stops.map(kindOf)).toEqual(['archGold0', 'archGold1', 'archGold2', 'archGold1']);
    const paint = `url(#${gradient.id})`;
    for (const line of arch.querySelectorAll('[class*="_goldLine_"]')) expect(line).toHaveAttribute('stroke', paint);
    expect(arch.querySelector('[class*="_key_"]')).toHaveAttribute('stroke', paint);
    expect(arch.querySelector('[class*="_gem_"]')).toHaveAttribute('fill', paint);
  });

  it('ids uniques et références résolues dans le même dos', () => {
    const { container } = render(
      <>
        <CardBack card={{ ...card, rarity: 'SR' }} questsCompleted={0} questsTotal={12} />
        <CardBack card={{ ...card, rarity: 'LR' }} questsCompleted={0} questsTotal={12} />
        <CardBack card={{ ...card, rarity: 'LR' }} questsCompleted={0} questsTotal={12} />
        <CardBack card={{ ...card, rarity: 'UR' }} questsCompleted={0} questsTotal={12} />
      </>,
    );
    const ids = [...container.querySelectorAll('[id]')].map(el => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    let checked = 0;
    for (const el of container.querySelectorAll('*')) {
      for (const attr of ['clip-path', 'filter', 'mask', 'stroke', 'fill']) {
        const m = el.getAttribute(attr)?.match(/^url\(#(.+)\)$/);
        if (!m) continue;
        const target = document.getElementById(m[1]);
        expect(target, `${attr}=${el.getAttribute(attr)}`).not.toBeNull();
        expect(target!.closest('[data-testid="card-back"]')).toBe(el.closest('[data-testid="card-back"]'));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('UR : rais guillochés en masque inline, décoratifs', () => {
    const { container } = renderRarity('UR');
    const rays = container.querySelector('[class*="_rays_"]')!;
    expect(rays).toHaveAttribute('aria-hidden', 'true');
    expect(rays.getAttribute('style')).toMatch(/mask-image/i);
    for (const rarity of ['SR', 'SSR', 'LR'] as const) {
      const { container: other, unmount } = renderRarity(rarity);
      expect(other.querySelector('[class*="_rays_"]')).toBeNull();
      unmount();
    }
  });

  it('LR : éclat statique de la clef, décoratif', () => {
    const { container } = renderRarity('LR');
    const glow = container.querySelector('[class*="_keyGlow_"]')!;
    expect(plateOf(container).lastElementChild).toBe(glow);
    expect(glow).toHaveAttribute('aria-hidden', 'true');
    for (const rarity of ['SR', 'SSR', 'UR'] as const) {
      const { container: other, unmount } = renderRarity(rarity);
      expect(other.querySelector('[class*="_keyGlow_"]')).toBeNull();
      unmount();
    }
  });

  it('carte à un seul stade : une seule inscription', () => {
    const { container } = renderRarity('SR', 3);
    expect(container.querySelector('[class*="_cartouche_"]')!.querySelectorAll('section').length).toBe(1);
  });

  it('expose ses points de mesure par data-part (moteur du reveal, #194)', () => {
    for (const rarity of VALID_RARITIES) {
      const { container, unmount } = renderRarity(rarity);
      const part = (name: string) => container.querySelector(`[data-part="${name}"]`);
      expect(part('plate')?.getAttribute('data-rarity')).toBe(rarity);
      for (const name of ['logo', 'wordmark', 'cartouche', 'label', 'lore', 'arch']) {
        expect(part(name), `${rarity} : ${name}`).not.toBeNull();
      }
      expect(part('arch')?.tagName.toLowerCase()).toBe('svg');
      expect(part('logo')?.tagName.toLowerCase()).toBe('svg');
      expect(part('keyGlow') !== null).toBe(rarity === 'LR');
      unmount();
    }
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

  it('chaque classe de l’arche a sa règle', () => {
    for (const c of [
      'arch', 'floor', 'shade', 'lit', 'groove', 'grooveHi', 'bead', 'fillet', 'jambBand', 'jamb', 'rays',
      'bed', 'beadW', 'filletW', 'goldLine', 'archGold0', 'archGold1', 'archGold2', 'key', 'gem', 'keyLit',
      'keyGlow', 'keyMask', 'keyMaskKeep', 'keyMaskCut',
    ]) {
      // `\b` sépare `.bead` de `.beadW`.
      expect(css, `.${c}`).toMatch(new RegExp(`\\.${c}\\b`));
    }
  });

  it('le masque de la clef est alpha, sans couleur littérale', () => {
    expect(rulesOf('keyMask').some(b => b.includes('mask-type: alpha'))).toBe(true);
    expect(rulesOf('keyMaskCut').some(b => b.includes('fill: transparent'))).toBe(true);
  });

  it('plus de double filet', () => {
    expect(css).not.toMatch(/\.rules\b/);
  });

  it('dégradés radiaux en % de l’élément, jamais en cqi', () => {
    // Argument complet de chaque `radial-gradient(` (parenthèses équilibrées).
    const args: string[] = [];
    for (let i = css.indexOf('radial-gradient('); i !== -1; i = css.indexOf('radial-gradient(', i + 1)) {
      let depth = 0;
      for (let j = i + 'radial-gradient'.length; j < css.length; j++) {
        if (css[j] === '(') depth++;
        else if (css[j] === ')' && --depth === 0) {
          args.push(css.slice(i, j + 1));
          break;
        }
      }
    }
    expect(args.length).toBeGreaterThanOrEqual(2); // .rarLR et .keyGlow
    for (const a of args) expect(a).not.toMatch(/cqi/);
  });

  it('dos statique : aucune animation ni transition', () => {
    expect(css).not.toMatch(/animation|transition|@keyframes/);
  });

  it('valeurs de composition en variables CSS', () => {
    for (const v of [
      '--back-logo-size',
      '--back-cartouche-side',
      '--back-cartouche-bottom',
      '--back-sill-h',
      '--back-tablet-min',
    ]) {
      expect(css).toContain(v);
    }
    expect(css).not.toContain('--back-logo-top');
    expect(css).not.toContain('--back-cartouche-top');
    // `--back-rule-color:` reste permis (encre de la gravure).
    expect(css).not.toMatch(/--back-rule(-inset|-gap)?\s*:/);
  });

  it('la plaque empile la statue et la tablette contre le bas', () => {
    expect(
      rulesOf('plate').some(
        b =>
          b.includes('display: flex') &&
          b.includes('flex-direction: column') &&
          b.includes('justify-content: flex-end') &&
          b.includes('padding: 0 var(--back-cartouche-side) var(--back-cartouche-bottom)'),
      ),
    ).toBe(true);
  });

  it('statue et tablette quittent la position absolue', () => {
    for (const cls of ['crest', 'cartouche']) {
      const bodies = rulesOf(cls);
      expect(bodies.some(b => b.includes('position: relative')), cls).toBe(true);
      expect(bodies.some(b => b.includes('position: absolute')), cls).toBe(false);
    }
  });

  it('l’appui est l’arête haute de la tablette, avec un plancher et sans plafond', () => {
    const bodies = rulesOf('cartouche');
    expect(
      bodies.some(
        b =>
          b.includes('border-top: var(--back-sill-h) solid transparent') &&
          b.includes('min-height: var(--back-tablet-min)') &&
          b.includes('overflow: hidden'),
      ),
    ).toBe(true);
    expect(bodies.some(b => b.includes('max-height'))).toBe(false);
  });

  it('une inscription jamais tranchée', () => {
    expect(
      rulesOf('stage').some(b => b.includes('flex-shrink: 0') && b.includes('text-align: center')),
    ).toBe(true);
    expect(css).toContain('.stage + .stage::before');
  });

  // Bloc `@container (max-width: 219.98px)` (accolades équilibrées) et le CSS sans lui.
  const COMPACT = '@container (max-width: 219.98px)';
  const compactStart = css.indexOf(COMPACT);
  let compactEnd = compactStart;
  for (let depth = 0, j = css.indexOf('{', compactStart); j < css.length; j++) {
    if (css[j] === '{') depth++;
    else if (css[j] === '}' && --depth === 0) {
      compactEnd = j + 1;
      break;
    }
  }
  const compact = css.slice(compactStart, compactEnd);
  const withoutCompact = css.slice(0, compactStart) + css.slice(compactEnd);

  it('lore : 3 lignes, 2 en compact', () => {
    expect(compactStart).toBeGreaterThan(-1);
    const loreBodies = [...withoutCompact.matchAll(/\.lore[^{,]*\{([^}]*)\}/g)].map(m => m[1]);
    expect(loreBodies.some(b => b.includes('--back-lore-lines: 3'))).toBe(true);
    expect(css).not.toContain('259.98px');
    expect(compact).toContain('--back-lore-lines: 2');
    expect(compact).toContain('-webkit-line-clamp: 2');
  });

  it('logo de 32cqi en SR et SSR, 18cqi en compact, compact après les matières', () => {
    for (const cls of ['rarSR', 'rarSSR']) {
      expect(rulesOf(cls).some(b => b.includes('--back-logo-size: 32cqi')), cls).toBe(true);
    }
    expect(compact).toMatch(/\.plate\s*\{[^}]*--back-logo-size: 18cqi/);
    expect(compactStart).toBeGreaterThan(css.lastIndexOf('.rarSSR'));
  });

  it('LR : appui plus fin', () => {
    expect(rulesOf('rarLR').some(b => b.includes('--back-sill-h: 1.8cqi'))).toBe(true);
  });
});
