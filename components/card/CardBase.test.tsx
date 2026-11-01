// @vitest-environment jsdom
// components/card/CardBase.test.tsx
// Rendu carte : mapping stade→contenu (fallbacks), clickabilité par statut,
// clavier, bloc attaque 2 conditionnel, skeleton (état loading), attrs data-*.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import fs from 'node:fs';
import path from 'node:path';
import '@testing-library/jest-dom/vitest';
import { CardBase, CardBaseSkeleton, TYPE_COLOR_VAR, TYPE_INK_VAR, TYPE_LABELS, TYPE_ICONS } from './CardBase';
import { texturePlacement } from '@/lib/texture-placement';
import { VALID_RARITIES } from '@/lib/rarity';
import {
  NICHE_ARCH,
  NICHE_EDGE_IN,
  NICHE_EDGE_OUT,
  NICHE_EXTRADOS_LR,
  NICHE_EXTRADOS_UR,
  NICHE_FILLET,
  NICHE_KEY,
  NICHE_KEY_GEM,
  NICHE_MASK_URL_LR,
  NICHE_MASK_URL_UR,
  NICHE_VIEW_BOX,
  KEY_MASK_URL,
} from './niche-geometry';
import type { Card } from '@/types';
import { CARD_IMAGE_SIZES, LR_RAW_ART_FACTOR, UR_RAW_ART_FACTOR, scaleSizes } from '@/lib/card-image-sizes';
import { imgSrc, optimizedSrc } from './test-utils/optimized-src';

// Les illustrations et détourages passent par l'optimiseur de next/image (issue #154, PR 2) : `opt(url)` est le
// `src` attendu avec les `sizes` par défaut de la carte ; les décors restent bruts.
const opt = (url: string, sizes: string = CARD_IMAGE_SIZES.default) => optimizedSrc(url, sizes);
// Une image optimisée qui échoue se replie d'abord sur l'URL brute (sans prévenir CardBase) : il faut un second
// `error` pour que CardBase retombe sur l'illustration brute. Un décor (jamais optimisé) échoue au premier.
function failImage(container: HTMLElement, selector: string) {
  for (let i = 0; i < 2; i++) {
    const el = container.querySelector(selector);
    if (el) fireEvent.error(el);
  }
}

function makeCard(overrides: Partial<Card> = {}): Card {
  return {
    id: 'c1',
    status: 'HAND',
    type: 'FIRE',
    rarity: 'SSR',
    hp: 40,
    image_prompt_base: 'a base monster',
    name_base: 'Base',
    lore_base: 'Lore base',
    name_nv1: null,
    lore_nv1: null,
    name_nv2: null,
    lore_nv2: null,
    attack_1_name: 'Frappe',
    attack_1_dmg: 20,
    attack_2_name: null,
    attack_2_dmg: null,
    ...overrides,
  };
}

afterEach(() => cleanup());

describe('CardBase — contenu par stade (fallbacks)', () => {
  it('C-10a : stade nv1 sans name_nv1 → fallback name_base', () => {
    render(<CardBase card={makeCard()} questsCompleted={4} questsTotal={9} stage="nv1" />);
    expect(screen.getByRole('heading')).toHaveTextContent('Base');
  });

  it('C-10b : stade nv2 → name_nv2 si présent', () => {
    render(
      <CardBase
        card={makeCard({ name_nv1: 'Nv1', name_nv2: 'Nv2' })}
        questsCompleted={10}
        questsTotal={12}
        stage="nv2"
      />
    );
    expect(screen.getByRole('heading')).toHaveTextContent('Nv2');
  });

  it('C-10c : stade nv2 sans nv2 → fallback en cascade vers nv1', () => {
    render(
      <CardBase card={makeCard({ name_nv1: 'Nv1' })} questsCompleted={10} questsTotal={12} stage="nv2" />
    );
    expect(screen.getByRole('heading')).toHaveTextContent('Nv1');
  });
});

describe('CardBase — clickabilité par statut', () => {
  it('C-11a : HAND avec onClick → role=button et data-status', () => {
    render(<CardBase card={makeCard({ status: 'HAND' })} questsCompleted={0} questsTotal={3} stage="base" onClick={vi.fn()} />);
    const el = screen.getByRole('button');
    expect(el).toHaveAttribute('data-status', 'hand');
  });

  it('C-11b : DECK → non cliquable (pas de role button)', () => {
    const onClick = vi.fn();
    render(<CardBase card={makeCard({ status: 'DECK' })} questsCompleted={0} questsTotal={3} stage="base" onClick={onClick} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('C-11c : ARCHIVED → cliquable', () => {
    render(<CardBase card={makeCard({ status: 'ARCHIVED' })} questsCompleted={3} questsTotal={3} stage="base" onClick={vi.fn()} />);
    expect(screen.getByRole('button')).toBeInTheDocument();
  });

  it('C-12 : clavier Enter et Space déclenchent onClick si cliquable', async () => {
    const onClick = vi.fn();
    render(<CardBase card={makeCard({ status: 'HAND' })} questsCompleted={0} questsTotal={3} stage="base" onClick={onClick} />);
    const el = screen.getByRole('button');
    el.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onClick).toHaveBeenCalledTimes(2);
  });
});

describe('CardBase — couleur de type = jeton, jamais une valeur brute (issue #185)', () => {
  afterEach(cleanup);

  it.each(Object.keys(TYPE_COLOR_VAR) as (keyof typeof TYPE_COLOR_VAR)[])(
    '%s : --card-type-color et --card-type-ink référencent les jetons --color-type-*',
    type => {
      const { container } = render(<CardBase card={makeCard({ type })} questsCompleted={0} questsTotal={3} stage="base" />);
      const article = container.querySelector('article') as HTMLElement;
      const color = article.style.getPropertyValue('--card-type-color');
      const ink = article.style.getPropertyValue('--card-type-ink');
      expect(color).toBe(TYPE_COLOR_VAR[type]);
      expect(color).toMatch(/^var\(--color-type-[a-z]+\)$/);
      expect(ink).toBe(TYPE_INK_VAR[type]);
      expect(ink).toMatch(/^var\(--color-type-[a-z]+-ink\)$/);
    },
  );
});

describe('CardBase — attaque 2 conditionnelle', () => {
  it('C-13a : attaque 2 absente si name/dmg null', () => {
    render(<CardBase card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(screen.queryByText('Coup double')).not.toBeInTheDocument();
  });

  it('C-13b : attaque 2 affichée si name ET dmg présents', () => {
    render(
      <CardBase
        card={makeCard({ attack_2_name: 'Coup double', attack_2_dmg: 50 })}
        questsCompleted={0}
        questsTotal={3}
        stage="base"
      />
    );
    expect(screen.getByText('Coup double')).toBeInTheDocument();
    expect(screen.getByText('50')).toBeInTheDocument();
  });
});

describe('CardBase — data-attrs & progress', () => {
  it('C-15 : data-rarity / data-stage reflètent la carte ; progressbar aria', () => {
    render(<CardBase card={makeCard({ rarity: 'LR' })} questsCompleted={2} questsTotal={4} stage="nv1" />);
    const article = screen.getByRole('progressbar');
    expect(article).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByLabelText(/Progression : 2\/4/)).toBeInTheDocument();
  });
});

describe('CardBase — illustration par stade (issue #25)', () => {
  // alt="" (décoratif, RG : nom/type/rareté déjà exposés via aria-label sur
  // l'article) retire le rôle "img" du DOM accessible — cibler <img> via le
  // container plutôt que getByRole.

  it('image_url_base renseignée → <img> rendue avec le bon src', () => {
    const { container } = render(
      <CardBase
        card={makeCard({ image_url_base: 'https://cdn.test/base.png' })}
        questsCompleted={0}
        questsTotal={3}
        stage="base"
      />
    );
    expect(imgSrc(container.querySelector('img'))).toBe(opt('https://cdn.test/base.png'));
  });

  it('toutes les URLs null → pas de <img>, gradient placeholder inchangé', () => {
    const { container } = render(<CardBase card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });

  it('stade nv2 sans image_url_nv2 → repli en cascade vers nv1', () => {
    const { container } = render(
      <CardBase
        card={makeCard({ image_url_nv1: 'https://cdn.test/nv1.png' })}
        questsCompleted={10}
        questsTotal={12}
        stage="nv2"
      />
    );
    expect(imgSrc(container.querySelector('img'))).toBe(opt('https://cdn.test/nv1.png'));
  });

  it('stade nv2 sans image_url_nv1/nv2 → repli en cascade jusqu’à base', () => {
    const { container } = render(
      <CardBase
        card={makeCard({ image_url_base: 'https://cdn.test/base.png' })}
        questsCompleted={10}
        questsTotal={12}
        stage="nv2"
      />
    );
    expect(imgSrc(container.querySelector('img'))).toBe(opt('https://cdn.test/base.png'));
  });
});

describe('CardBase — décor de type + créature détourée (issue #188)', () => {
  const ART = {
    image_url_base: 'https://cdn.test/base.webp',
    cutout_url_base: 'https://cdn.test/base-cutout.webp',
  };

  it('image + détourage → deux images : décor de type puis créature détourée', () => {
    const { container } = render(
      <CardBase card={makeCard(ART)} questsCompleted={0} questsTotal={3} stage="base" />
    );
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(2);
    expect(imgSrc(imgs[0])).toMatch(/^\/decors\/fire-[1-5]\.webp$/);
    expect(imgs[0]).toHaveAttribute('aria-hidden', 'true');
    expect(imgSrc(imgs[1])).toBe(opt('https://cdn.test/base-cutout.webp'));
  });

  it('même décor aux trois stades (tiré par card.id)', () => {
    const card = makeCard({
      ...ART,
      image_url_nv1: 'https://cdn.test/nv1.webp',
      cutout_url_nv1: 'https://cdn.test/nv1-cutout.webp',
    });
    const base = render(<CardBase card={card} questsCompleted={0} questsTotal={5} stage="base" />);
    const baseDecor = imgSrc(base.container.querySelector('img'));
    cleanup();
    const nv1 = render(<CardBase card={card} questsCompleted={4} questsTotal={5} stage="nv1" />);
    expect(imgSrc(nv1.container.querySelector('img'))).toBe(baseDecor);
  });

  it('sans détourage → une seule image : l’illustration brute', () => {
    const { container } = render(
      <CardBase
        card={makeCard({ image_url_base: ART.image_url_base })}
        questsCompleted={0}
        questsTotal={3}
        stage="base"
      />
    );
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(1);
    expect(imgSrc(imgs[0])).toBe(opt(ART.image_url_base));
  });

  it('nv2 sans image nv2, avec image nv1 brute et seulement le détourage de base → illustration nv1 brute, jamais le détourage de base', () => {
    const { container } = render(
      <CardBase
        card={makeCard({ image_url_nv1: 'https://cdn.test/nv1.webp', cutout_url_base: ART.cutout_url_base })}
        questsCompleted={10}
        questsTotal={12}
        stage="nv2"
      />
    );
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(1);
    expect(imgSrc(imgs[0])).toBe(opt('https://cdn.test/nv1.webp'));
  });

  it('nv2 sans image nv2 → le détourage est celui du stade dont vient l’illustration (nv1)', () => {
    const { container } = render(
      <CardBase
        card={makeCard({
          image_url_nv1: 'https://cdn.test/nv1.webp',
          cutout_url_nv1: 'https://cdn.test/nv1-cutout.webp',
          cutout_url_base: ART.cutout_url_base,
        })}
        questsCompleted={10}
        questsTotal={12}
        stage="nv2"
      />
    );
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(2);
    expect(imgSrc(imgs[1])).toBe(opt('https://cdn.test/nv1-cutout.webp'));
  });

  it('décor en erreur (fichier absent) → repli sur l’illustration brute', () => {
    const { container } = render(
      <CardBase card={makeCard(ART)} questsCompleted={0} questsTotal={3} stage="base" />
    );
    fireEvent.error(container.querySelector('img[class*="_artDecor_"]')!);
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(1);
    expect(imgSrc(imgs[0])).toBe(opt(ART.image_url_base));
  });

  it('détourage en erreur → même repli sur l’illustration brute', () => {
    const { container } = render(
      <CardBase card={makeCard(ART)} questsCompleted={0} questsTotal={3} stage="base" />
    );
    failImage(container, 'img[class*="_artCutout_"]');
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(1);
    expect(imgSrc(imgs[0])).toBe(opt(ART.image_url_base));
  });

  it('le repli est remis à zéro quand l’URL du détourage change (nouvelle illustration)', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    const { container, rerender } = render(
      <CardBase card={makeCard(ART)} questsCompleted={0} questsTotal={3} stage="base" />
    );
    failImage(container, 'img[class*="_artCutout_"]');
    expect(container.querySelectorAll('img')).toHaveLength(1);

    rerender(
      <CardBase
        card={makeCard({ ...ART, cutout_url_base: 'https://cdn.test/base-cutout.webp?v=2' })}
        questsCompleted={0}
        questsTotal={3}
        stage="base"
      />
    );
    expect(container.querySelectorAll('img')).toHaveLength(2);
    vi.unstubAllGlobals();
  });

  it('aucune illustration → rendu inchangé (pas d’image, PendingCardArt intact)', () => {
    const { container } = render(
      <CardBase card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" artPending />
    );
    expect(container.querySelector('img')).not.toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Illustration en cours…' })).toBeInTheDocument();
  });

  it('le décor ne lit pas le thème : aucune image ne dépend de data-theme ni de prefers-color-scheme', () => {
    const { container } = render(
      <CardBase card={makeCard(ART)} questsCompleted={0} questsTotal={3} stage="base" />
    );
    expect(container.querySelector('[data-theme]')).toBeNull();
  });
});

describe('CardBase — data-shine par rareté (indépendant du stade)', () => {
  it('SR au stade Base → aucun habillage', () => {
    render(<CardBase card={makeCard({ rarity: 'SR' })} questsCompleted={0} questsTotal={5} stage="base" />);
    expect(screen.getByRole('article', { hidden: true })).toHaveAttribute('data-shine', 'none');
  });

  it('SSR → aucun habillage', () => {
    render(<CardBase card={makeCard({ rarity: 'SSR' })} questsCompleted={0} questsTotal={5} stage="base" />);
    expect(screen.getByRole('article', { hidden: true })).toHaveAttribute('data-shine', 'none');
  });

  it('UR dès le stade Base → habillage holo', () => {
    render(<CardBase card={makeCard({ rarity: 'UR' })} questsCompleted={0} questsTotal={5} stage="base" />);
    expect(screen.getByRole('article', { hidden: true })).toHaveAttribute('data-shine', 'holo');
  });

  it('LR dès le stade Base → habillage holo-suprême', () => {
    render(<CardBase card={makeCard({ rarity: 'LR' })} questsCompleted={0} questsTotal={5} stage="base" />);
    expect(screen.getByRole('article', { hidden: true })).toHaveAttribute('data-shine', 'holo-supreme');
  });

  it('carte SR archivée à 100% → stade réel affiché, aucun habillage', () => {
    render(
      <CardBase
        card={makeCard({ rarity: 'SR', status: 'ARCHIVED' })}
        questsCompleted={3}
        questsTotal={3}
        stage="base"
        onClick={vi.fn()}
      />
    );
    const article = screen.getByRole('button');
    expect(article).toHaveAttribute('data-stage', 'base');
    expect(article).toHaveAttribute('data-shine', 'none');
  });

  it('plus de pulse au clic : aucune classe temporaire après un clic', () => {
    render(<CardBase card={makeCard({ rarity: 'UR' })} questsCompleted={0} questsTotal={5} stage="base" holo="demo-repeat" />);
    const article = screen.getByRole('article', { hidden: true });
    const before = article.className;
    fireEvent.click(article);
    expect(article.className).toBe(before);
    expect(article.className).not.toMatch(/pulse/);
  });
});

describe('CardBase — flash d\'évolution au changement de stade (issue #109)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('changement d\'image entre deux rendus → calque de transition monté puis retiré après le délai', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
    vi.useFakeTimers();
    const card = makeCard({ image_url_base: '/a.png', image_url_nv1: '/b.png' });
    const { container, rerender } = render(
      <CardBase card={card} questsCompleted={0} questsTotal={5} stage="base" />
    );
    rerender(<CardBase card={card} questsCompleted={4} questsTotal={5} stage="nv1" />);

    expect(container.querySelectorAll('img').length).toBe(2);

    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(container.querySelectorAll('img').length).toBe(1);
  });

  it('sous prefers-reduced-motion → aucun calque de transition, swap direct', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    const card = makeCard({ image_url_base: '/a.png', image_url_nv1: '/b.png' });
    const { container, rerender } = render(
      <CardBase card={card} questsCompleted={0} questsTotal={5} stage="base" />
    );
    rerender(<CardBase card={card} questsCompleted={4} questsTotal={5} stage="nv1" />);

    expect(container.querySelectorAll('img').length).toBe(1);
  });

  it('pas de changement d\'image (même URL résolue) → aucun calque de transition', () => {
    const card = makeCard({ image_url_base: '/a.png' });
    const { container, rerender } = render(
      <CardBase card={card} questsCompleted={0} questsTotal={5} stage="base" />
    );
    rerender(<CardBase card={card} questsCompleted={1} questsTotal={5} stage="base" />);

    expect(container.querySelectorAll('img').length).toBe(1);
  });
});

describe('CardBase — titre du projet (origin_title, issue #133)', () => {
  it('affiche origin_title sous le nom quand présent', () => {
    const { container } = render(
      <CardBase card={makeCard({ origin_title: 'Monter une cuisine IKEA' })} questsCompleted={0} questsTotal={3} stage="base" />
    );
    expect(container.querySelector('[class*="_origin_"]')).toHaveTextContent('Monter une cuisine IKEA');
  });

  it('n\'affiche rien quand origin_title est null (carte pré-migration)', () => {
    const { container } = render(
      <CardBase card={makeCard({ origin_title: null })} questsCompleted={0} questsTotal={3} stage="base" />
    );
    expect(container.querySelector('[class*="_origin_"]')).not.toBeInTheDocument();
  });

  it('n\'affiche rien quand origin_title est absent (undefined)', () => {
    const { container } = render(
      <CardBase card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" />
    );
    expect(container.querySelector('[class*="_origin_"]')).not.toBeInTheDocument();
  });
});

describe('CardBase — troncature du lore selon le contexte (issue #133)', () => {
  it('grille (holo statique par défaut) → lore clampé à 3 lignes, comme avant', () => {
    render(<CardBase card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" />);
    const article = screen.getByRole('article', { hidden: true });
    expect(article.style.getPropertyValue('--lore-lines')).toBe('3');
  });

  it('holo vivant (inspecteur, plein écran) → lore clampé à 2 lignes', () => {
    render(<CardBase card={makeCard()} questsCompleted={0} questsTotal={3} stage="base" holo="demo-repeat" />);
    const article = screen.getByRole('article', { hidden: true });
    expect(article.style.getPropertyValue('--lore-lines')).toBe('2');
  });
});

describe('CardBase — mode holo (#153, PR b)', () => {
  type Holo = 'static' | 'demo' | 'demo-repeat' | 'interactive';
  const renderUr = (holo?: Holo, holoPaused?: boolean) => {
    render(
      <CardBase
        card={makeCard({ rarity: 'UR' })}
        questsCompleted={0}
        questsTotal={5}
        stage="base"
        holo={holo}
        holoPaused={holoPaused}
      />
    );
    return screen.getByRole('article', { hidden: true });
  };

  it('défaut → holoStatic, ni holoLive ni holoInteractive', () => {
    const article = renderUr();
    expect(article.className).toMatch(/holoStatic/);
    expect(article.className).not.toMatch(/holoLive|holoInteractive/);
  });

  it.each(['demo', 'demo-repeat'] as const)('%s → holoLive seulement', holo => {
    const article = renderUr(holo);
    expect(article.className).toMatch(/holoLive/);
    expect(article.className).not.toMatch(/holoStatic|holoInteractive/);
  });

  it('interactive → holoLive + holoInteractive', () => {
    const article = renderUr('interactive');
    expect(article.className).toMatch(/holoLive/);
    expect(article.className).toMatch(/holoInteractive/);
  });

  it('holoPaused → data-holo-paused="true" ; absent sinon', () => {
    expect(renderUr('demo-repeat', true)).toHaveAttribute('data-holo-paused', 'true');
    cleanup();
    expect(renderUr('demo-repeat')).not.toHaveAttribute('data-holo-paused');
  });

  it('interactive : le pointeur pose --rx sur l’article ; static : aucune variable', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    try {
      const article = renderUr('interactive');
      vi.spyOn(article, 'getBoundingClientRect').mockReturnValue({
        left: 0, top: 0, width: 200, height: 280, right: 200, bottom: 280, x: 0, y: 0, toJSON: () => ({}),
      });
      fireEvent.pointerMove(article, { clientX: 200, clientY: 0 });
      act(() => { vi.advanceTimersByTime(3000); });
      expect(parseFloat(article.style.getPropertyValue('--rx'))).toBeGreaterThan(10);
      cleanup();

      const grid = renderUr('static');
      act(() => { vi.advanceTimersByTime(20000); });
      expect(grid.style.getPropertyValue('--op')).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('SR : le hook ne tourne qu’en plein écran (interactive), pas en démonstration', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    try {
      render(<CardBase card={makeCard({ rarity: 'SR' })} questsCompleted={0} questsTotal={5} stage="base" holo="demo-repeat" />);
      const article = screen.getByRole('article', { hidden: true });
      act(() => { vi.advanceTimersByTime(5000); });
      expect(article.style.getPropertyValue('--op')).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('CardBase — gabarit TCG (#153)', () => {
  it('SR et SSR → gabarit standard, UR et LR → full art', () => {
    for (const [rarity, layout] of [['SR', 'layoutStd'], ['SSR', 'layoutStd'], ['UR', 'layoutFull'], ['LR', 'layoutFull']] as const) {
      const { container, unmount } = render(<CardBase card={makeCard({ rarity })} questsCompleted={0} questsTotal={3} stage="base" />);
      expect(container.querySelector('article')!.className).toContain(layout);
      unmount();
    }
  });

  it('classe de matière par rareté (rarSR…rarLR) et classe de statut', () => {
    for (const [rarity, mat] of [['SR', 'rarSR'], ['SSR', 'rarSSR'], ['UR', 'rarUR'], ['LR', 'rarLR']] as const) {
      const { container, unmount } = render(<CardBase card={makeCard({ rarity })} questsCompleted={0} questsTotal={3} stage="base" />);
      expect(container.querySelector('article')!.className).toContain(mat);
      unmount();
    }
    for (const [status, cls] of [['HAND', 'statusHand'], ['DECK', 'statusDeck'], ['ARCHIVED', 'statusArchived']] as const) {
      const { container, unmount } = render(<CardBase card={makeCard({ status })} questsCompleted={0} questsTotal={3} stage="base" />);
      expect(container.querySelector('article')!.className).toContain(cls);
      unmount();
    }
  });

  it('PV en exergue : « PV » puis la valeur, jamais « HP »', () => {
    render(<CardBase card={makeCard({ hp: 400 })} questsCompleted={0} questsTotal={3} stage="base" />);
    const pv = document.querySelector('[class*="_pv_"]')!;
    expect(pv.textContent).toBe('PV400');
    expect(document.body.textContent).not.toMatch(/\bHP\b/);
  });

  it('trois losanges de stade, autant d’allumés que le stade (base=1, nv1=2, nv2=3), décoratifs', () => {
    render(<CardBase card={makeCard({})} questsCompleted={5} questsTotal={10} stage="nv1" />);
    const stages = document.querySelector('[class*="_stages_"]')!;
    expect(stages).toHaveAttribute('aria-hidden', 'true');
    expect(stages.children).toHaveLength(3);
    expect(stages.querySelectorAll('[data-on="true"]')).toHaveLength(2);
  });

  it('plus de badge de rareté ni de badge de stade visibles', () => {
    render(<CardBase card={makeCard({ rarity: 'UR', name_base: 'Ronceval' })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(screen.queryByText('UR')).not.toBeInTheDocument();
    expect(screen.queryByText('Base')).not.toBeInTheDocument();
  });

  it('l’aria-label garde le format exact (e2e)', () => {
    render(<CardBase card={makeCard({ name_base: 'Ronceval', rarity: 'UR', hp: 160 })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(screen.getByRole('article', { hidden: true })).toHaveAttribute('aria-label', 'Ronceval — Feu, UR, 160 PV');
  });

  it('le nom porte un title (ellipse sur les petites cartes)', () => {
    render(<CardBase card={makeCard({ name_base: 'Chromarque Suprême du Garage' })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(screen.getByRole('heading', { name: 'Chromarque Suprême du Garage' })).toHaveAttribute('title', 'Chromarque Suprême du Garage');
  });

  it('veinage propre à la carte : variables de placement de texture sur l’article', () => {
    const { container } = render(<CardBase card={makeCard({ id: 'abc' })} questsCompleted={0} questsTotal={3} stage="base" />);
    const style = container.querySelector('article')!.getAttribute('style')!;
    expect(style).toContain(`--tex-x: ${texturePlacement('abc').x}%`);
  });

  it('#215 : plus d’emblème de coin, de frameGlint ni de voile haut, à aucune rareté', () => {
    for (const rarity of VALID_RARITIES) {
      const { container, unmount } = render(<CardBase card={makeCard({ rarity })} questsCompleted={0} questsTotal={3} stage="base" />);
      expect(container.querySelector('[class*="_emblem"], [class*="_frameGlint_"], [class*="_plaqueTop_"], mask')).toBeNull();
      unmount();
    }
  });


  it('sans illustration, en full art : aucun <img>, plaque présente', () => {
    const { container } = render(<CardBase card={makeCard({ rarity: 'UR', image_url_base: null })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[class*="_plaque_"]')).not.toBeNull();
  });

  it('UR : aucun calque .shine (gravure arc-en-ciel retirée) ; SR, SSR, LR le gardent', () => {
    for (const [rarity, expected] of [['SR', true], ['SSR', true], ['UR', false], ['LR', true]] as const) {
      const { container, unmount } = render(<CardBase card={makeCard({ rarity })} questsCompleted={0} questsTotal={3} stage="base" />);
      expect((container.querySelector('[class*="_shine_"]') !== null)).toBe(expected);
      unmount();
    }
  });


  it('SR et SSR : une alcôve .niche décorative juste après la fenêtre ; jamais en UR ni LR', () => {
    for (const [rarity, expected] of [['SR', true], ['SSR', true], ['UR', false], ['LR', false]] as const) {
      const { container, unmount } = render(<CardBase card={makeCard({ rarity })} questsCompleted={0} questsTotal={3} stage="base" />);
      const niche = container.querySelector('span[class*="_niche_"]');
      expect(niche !== null).toBe(expected);
      if (niche) {
        expect(niche).toHaveAttribute('aria-hidden', 'true');
        expect(niche.previousElementSibling?.getAttribute('class')).toMatch(/_win_/);
      }
      unmount();
    }
  });

  it('plaque seulement en full art', () => {
    const { container } = render(<CardBase card={makeCard({ rarity: 'SR' })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(container.querySelector('[class*="_plaque_"]')).toBeNull();
  });

  it('structure : face > mat, win, shine, title, origin, foot (strip, attacks, lore, progressbar), glare ; glass seulement en DECK', () => {
    const { container, rerender } = render(<CardBase card={makeCard({ origin_title: 'Projet' })} questsCompleted={1} questsTotal={3} stage="base" />);
    const face = container.querySelector('article > div[class*="_face_"]')!;
    expect(container.querySelector('article')!.children).toHaveLength(1);
    expect([...face.children].map(c => c.getAttribute('class')?.match(/_([a-zA-Z]+)_/)?.[1])).toEqual(
      ['mat', 'win', 'niche', 'shine', 'title', 'origin', 'foot', 'glare'],
    );
    const foot = face.querySelector('[class*="_foot_"]')!;
    expect(foot.querySelector('[class*="_strip_"]')).not.toBeNull();
    expect(foot.querySelector('[aria-label="Attaques"]')).not.toBeNull();
    expect(foot.querySelector('[class*="_lore_"]')).not.toBeNull();
    expect(foot.querySelector('[role="progressbar"]')).not.toBeNull();
    expect(container.querySelector('[class*="_glass_"]')).toBeNull();
    rerender(<CardBase card={makeCard({ status: 'DECK' })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(container.querySelector('[class*="_glass_"]')).not.toBeNull();
  });

  it('ARCHIVED : sceau « Achevée » visible, barre de progression conservée pour l’accessibilité', () => {
    const { container } = render(<CardBase card={makeCard({ status: 'ARCHIVED' })} questsCompleted={3} questsTotal={3} stage="base" onClick={vi.fn()} />);
    expect(container.querySelector('[class*="_seal_"]')).toHaveTextContent('Achevée');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByRole('progressbar').className).toContain('srOnlyTrack');
  });

  it('pas de sceau hors ARCHIVED', () => {
    const { container } = render(<CardBase card={makeCard({ status: 'HAND' })} questsCompleted={3} questsTotal={3} stage="base" />);
    expect(container.querySelector('[class*="_seal_"]')).toBeNull();
  });

  it('exports conservés pour les consommateurs (#196, reveal, inspecteur)', () => {
    expect(TYPE_LABELS.EARTH).toBe('Terre');
    expect(Object.keys(TYPE_ICONS)).toHaveLength(6);
    expect(TYPE_COLOR_VAR.FIRE).toBe('var(--color-type-fire)');
  });
});

// Nom de classe « logique » d'un élément (CSS Modules rend `_<nom>_<hash>` ; sur un SVG, `className`
// est un SVGAnimatedString : lire l'attribut).
const classOf = (el: Element) => el.getAttribute('class')?.match(/_([a-zA-Z0-9]+)_/)?.[1];
const faceOrder = (container: HTMLElement) => [...container.querySelector('article > div')!.children].map(classOf);

describe('CardBase — UR, porte d’argent (#215)', () => {
  const renderUr = (extra: Partial<Card> = {}) =>
    render(<CardBase card={makeCard({ rarity: 'UR', origin_title: 'Projet', ...extra })} questsCompleted={0} questsTotal={3} stage="base" />);

  it('.mat contient la barre du soleillé puis les rayons, décoratifs', () => {
    const { container } = renderUr();
    const mat = container.querySelector('[class*="_mat_"]')!;
    expect([...mat.children].map(classOf)).toEqual(['urSun', 'urRays']);
    for (const child of mat.children) expect(child).toHaveAttribute('aria-hidden', 'true');
  });

  it('ordre des calques de la face UR', () => {
    const { container } = renderUr();
    expect(faceOrder(container)).toEqual(['mat', 'win', 'urNiche', 'nicheLit', 'plaque', 'title', 'origin', 'foot', 'glare']);
  });

  it('svg de la porte : viewBox 100 × 140, chemins dans l’ordre, moulure et filet en dégradé', () => {
    const { container } = renderUr();
    const svg = container.querySelector('svg[class*="_urNiche_"]')!;
    expect(svg).toHaveAttribute('viewBox', NICHE_VIEW_BOX);
    expect(svg).toHaveAttribute('preserveAspectRatio', 'none');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    const paths = [...svg.querySelectorAll('path')];
    expect(paths.map(classOf)).toEqual(['urExtrados', 'urFillet', 'urBead', 'urEdge', 'urEdge']);
    expect(paths.map(p => p.getAttribute('d'))).toEqual([
      NICHE_EXTRADOS_UR, NICHE_FILLET, NICHE_ARCH, NICHE_EDGE_OUT, NICHE_EDGE_IN,
    ]);
    const gradient = svg.querySelector('linearGradient')!;
    expect(paths[1].getAttribute('stroke')).toBe(`url(#${gradient.id})`);
    expect(paths[2].getAttribute('stroke')).toBe(`url(#${gradient.id})`);
    const stops = [...gradient.querySelectorAll('stop')];
    expect(stops.map(s => s.getAttribute('offset'))).toEqual(['0', '0.28', '0.6', '0.82', '1']);
    expect(stops.map(classOf)).toEqual(['urStop0', 'urStop1', 'urStop2', 'urStop1', 'urStop2']);
  });

  it('--niche-mask posé sur l’article (masque de forme UR), pas de --lr-key-mask', () => {
    const { container } = renderUr();
    const article = container.querySelector('article')!;
    expect(article.style.getPropertyValue('--niche-mask')).toBe(NICHE_MASK_URL_UR);
    expect(article.style.getPropertyValue('--lr-key-mask')).toBe('');
  });

  it('ni .shine ni .niche (SR/SSR) en UR', () => {
    const { container } = renderUr();
    expect(container.querySelector('[class*="_shine_"]')).toBeNull();
    expect(container.querySelector('span[class*="_niche_"]')).toBeNull();
  });
});

describe('CardBase — LR, laque et or (#215)', () => {
  const renderLr = (extra: Partial<Card> = {}) =>
    render(<CardBase card={makeCard({ rarity: 'LR', ...extra })} questsCompleted={0} questsTotal={3} stage="base" />);

  it('svg de l’architecture : extrados, filet, bourrelet, clef et losange, moulure et clef en dégradé', () => {
    const { container } = renderLr();
    const svg = container.querySelector('svg[class*="_lrNiche_"]')!;
    expect(svg).toHaveAttribute('viewBox', NICHE_VIEW_BOX);
    expect(svg).toHaveAttribute('preserveAspectRatio', 'none');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    const paths = [...svg.querySelectorAll('path')];
    expect(paths.map(classOf)).toEqual(['lrExtrados', 'lrFillet', 'lrBead', 'lrKey', 'lrKeyGem']);
    expect(paths.map(p => p.getAttribute('d'))).toEqual([
      NICHE_EXTRADOS_LR, NICHE_FILLET, NICHE_ARCH, NICHE_KEY, NICHE_KEY_GEM,
    ]);
    const gradient = svg.querySelector('linearGradient')!;
    const url = `url(#${gradient.id})`;
    expect(paths[1].getAttribute('stroke')).toBe(url);
    expect(paths[2].getAttribute('stroke')).toBe(url);
    expect(paths[3].getAttribute('stroke')).toBe(url);
    expect(paths[4].getAttribute('fill')).toBe(url);
    expect([...gradient.querySelectorAll('stop')].map(classOf)).toEqual(['lrStop0', 'lrStop1', 'lrStop2', 'lrStop1', 'lrStop2']);
  });

  it('éclat de moulure puis clef allumée, juste après l’architecture, décoratifs', () => {
    const { container } = renderLr();
    const svg = container.querySelector('svg[class*="_lrNiche_"]')!;
    const lit = svg.nextElementSibling!;
    const key = lit.nextElementSibling!;
    expect(classOf(lit)).toBe('nicheLit');
    expect(classOf(key)).toBe('lrKeyLit');
    expect(lit).toHaveAttribute('aria-hidden', 'true');
    expect(key).toHaveAttribute('aria-hidden', 'true');
  });

  it('--niche-mask et --lr-key-mask posés sur l’article', () => {
    const { container } = renderLr();
    const article = container.querySelector('article')!;
    expect(article.style.getPropertyValue('--niche-mask')).toBe(NICHE_MASK_URL_LR);
    expect(article.style.getPropertyValue('--lr-key-mask')).toBe(KEY_MASK_URL);
  });

  it('ids de dégradé uniques : deux LR et une UR sur la même page', () => {
    const { container } = render(
      <>
        <CardBase card={makeCard({ id: 'a', rarity: 'LR' })} questsCompleted={0} questsTotal={3} stage="base" />
        <CardBase card={makeCard({ id: 'b', rarity: 'LR' })} questsCompleted={0} questsTotal={3} stage="base" />
        <CardBase card={makeCard({ id: 'c', rarity: 'UR' })} questsCompleted={0} questsTotal={3} stage="base" />
      </>,
    );
    const ids = [...container.querySelectorAll('[id]')].map(e => e.id);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    for (const article of container.querySelectorAll('article')) {
      const own = article.querySelector('linearGradient')!.id;
      for (const el of article.querySelectorAll('[stroke^="url("], [fill^="url("]')) {
        expect(el.getAttribute('stroke') ?? el.getAttribute('fill')).toBe(`url(#${own})`);
      }
    }
  });
});

describe('CardBase — LR, statue et rai (#215)', () => {
  const ART = {
    image_url_base: 'https://cdn.test/base.webp',
    cutout_url_base: 'https://cdn.test/base-cutout.webp',
  };
  const renderLr = (extra: Partial<Card> = {}, holo?: 'static' | 'interactive') =>
    render(
      <CardBase
        card={makeCard({ rarity: 'LR', origin_title: 'Projet', ...extra })}
        questsCompleted={0}
        questsTotal={3}
        stage="base"
        holo={holo}
      />,
    );

  it('avec détourage : ordre des calques, lrHasStatue, statue hors de la fenêtre (une seule image détourée)', () => {
    const { container } = renderLr(ART);
    expect(faceOrder(container)).toEqual([
      'mat', 'win', 'lrBeam', 'lrNiche', 'nicheLit', 'lrKeyLit', 'lrStatueFrame', 'shine', 'plaque', 'title', 'origin', 'foot', 'glare',
    ]);
    expect(container.querySelector('article')!.className).toMatch(/lrHasStatue/);
    const frame = container.querySelector('[class*="_lrStatueFrame_"]')!;
    expect(frame).toHaveAttribute('aria-hidden', 'true');
    const wrap = frame.firstElementChild!;
    expect(classOf(wrap)).toBe('lrStatueWrap');
    const statue = wrap.firstElementChild as HTMLImageElement;
    expect(classOf(statue)).toBe('lrStatue');
    expect(imgSrc(statue)).toBe(opt(ART.cutout_url_base));
    expect(statue.getAttribute('alt')).toBe('');
    expect([...container.querySelectorAll('img')].filter(i => imgSrc(i) === opt(ART.cutout_url_base))).toHaveLength(1);
    const win = container.querySelector('[class*="_win_"]')!;
    expect([...win.querySelectorAll('img')].map(classOf)).toEqual(['artDecor']);
    expect(win.querySelector('[class*="_artCutout_"]')).toBeNull();
  });

  it('le rai : lrBeam et .shine portent chacun un seul .lrRay', () => {
    const { container } = renderLr(ART);
    const beam = container.querySelector('[class*="_lrBeam_"]')!;
    expect([...beam.children].map(classOf)).toEqual(['lrRay']);
    const shine = container.querySelector('[class*="_shine_"]')!;
    expect([...shine.children].map(classOf)).toEqual(['lrRay']);
  });

  it('statue en erreur → illustration brute, sans statue ni lrHasStatue', () => {
    const { container } = renderLr(ART);
    failImage(container, 'img[class*="_lrStatue_"]');
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(1);
    expect(imgSrc(imgs[0])).toBe(opt(ART.image_url_base));
    expect(classOf(imgs[0])).toBe('artImage');
    expect(container.querySelector('[class*="_lrStatueFrame_"]')).toBeNull();
    expect(container.querySelector('article')!.className).not.toMatch(/lrHasStatue/);
  });

  it('décor en erreur → même repli : illustration brute, sans statue ni lrHasStatue', () => {
    const { container } = renderLr(ART);
    fireEvent.error(container.querySelector('img[class*="_artDecor_"]')!);
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(1);
    expect(imgSrc(imgs[0])).toBe(opt(ART.image_url_base));
    expect(container.querySelector('[class*="_lrStatueFrame_"]')).toBeNull();
    expect(container.querySelector('article')!.className).not.toMatch(/lrHasStatue/);
  });

  it('LR sans détourage (brute) ou sans illustration : pas de statue, rai et clef présents, plaque présente', () => {
    for (const extra of [{ image_url_base: ART.image_url_base }, {}]) {
      const { container, unmount } = renderLr(extra);
      expect(container.querySelector('[class*="_lrStatueFrame_"]')).toBeNull();
      expect(container.querySelector('article')!.className).not.toMatch(/lrHasStatue/);
      expect(container.querySelector('[class*="_lrBeam_"]')).not.toBeNull();
      expect(container.querySelector('[class*="_lrKeyLit_"]')).not.toBeNull();
      expect(container.querySelector('[class*="_plaque_"]')).not.toBeNull();
      unmount();
    }
  });
});

describe('CardBase — prise en main LR (#215, PR b)', () => {
  const CUT = '/cut.webp';
  const card = (extra: Partial<Card> = {}) =>
    makeCard({ rarity: 'LR', image_url_base: '/raw.webp', cutout_url_base: CUT, ...extra });
  const renderLr = (holo?: 'static' | 'demo' | 'demo-repeat' | 'interactive', extra: Partial<Card> = {}, holoPaused?: boolean) =>
    render(<CardBase card={card(extra)} questsCompleted={0} questsTotal={3} stage="base" holo={holo} holoPaused={holoPaused} />);
  const q = (c: ParentNode, name: string) => c.querySelector(`[class*="_${name}_"]`);
  const qa = (c: ParentNode, name: string) => c.querySelectorAll(`[class*="_${name}_"]`);

  it('grille (static) : une seule image de statue ; ni ombre, ni copie éclairée, ni voile, ni halo', () => {
    const { container } = renderLr('static');
    expect(qa(container, 'lrStatue')).toHaveLength(1);
    for (const name of ['lrStatueShade', 'lrLitMover', 'lrStatueLit', 'lrHaze', 'lrBloom']) {
      expect(qa(container, name)).toHaveLength(0);
    }
  });

  it.each(['demo', 'demo-repeat', 'interactive'] as const)(
    '%s : trois images de la même statue, posée, ombre puis éclairée dans son pivot',
    holo => {
      const { container } = renderLr(holo);
      const wrap = q(container, 'lrStatueWrap')!;
      expect([...wrap.children].map(classOf)).toEqual(['lrStatue', 'lrStatueShade', 'lrLitMover']);
      const mover = q(container, 'lrLitMover')!;
      expect([...mover.children].map(classOf)).toEqual(['lrLitPivot']);
      expect([...mover.firstElementChild!.children].map(classOf)).toEqual(['lrStatueLit']);
      for (const img of container.querySelectorAll('[class*="_lrStatueFrame_"] img')) {
        expect(imgSrc(img)).toBe(opt(CUT));
        expect(img.getAttribute('alt')).toBe('');
      }
      expect(container.querySelectorAll('[class*="_lrStatueFrame_"] img')).toHaveLength(3);
    },
  );

  it('holo vivant : voile (avec son rai) juste avant la statue, halo entre l’éclat et la clef, tous décoratifs', () => {
    const { container } = renderLr('demo-repeat');
    const haze = q(container, 'lrHaze')!;
    const bloom = q(container, 'lrBloom')!;
    expect(haze.nextElementSibling).toBe(q(container, 'lrStatueFrame'));
    expect(haze.querySelectorAll('[class*="_lrRay_"]')).toHaveLength(1);
    expect(bloom.previousElementSibling).toBe(q(container, 'nicheLit'));
    expect(bloom.nextElementSibling).toBe(q(container, 'lrKeyLit'));
    expect(haze).toHaveAttribute('aria-hidden', 'true');
    expect(bloom).toHaveAttribute('aria-hidden', 'true');
  });

  it('repli RG-10 en main (illustration brute) : halo présent ; ni statue, ni copies, ni voile', () => {
    const { container } = renderLr('demo-repeat', { cutout_url_base: null });
    expect(qa(container, 'lrBloom')).toHaveLength(1);
    for (const name of ['lrStatue', 'lrStatueShade', 'lrStatueLit', 'lrHaze']) {
      expect(qa(container, name)).toHaveLength(0);
    }
  });

  it('détourage en erreur en main : la statue, ses copies et le voile disparaissent ensemble', () => {
    for (const target of ['img[class*="_lrStatue_"]', 'img[class*="_artDecor_"]']) {
      const { container, unmount } = renderLr('demo-repeat');
      failImage(container, target);
      for (const name of ['lrStatue', 'lrStatueShade', 'lrStatueLit', 'lrHaze']) {
        expect(qa(container, name)).toHaveLength(0);
      }
      expect(qa(container, 'lrBloom')).toHaveLength(1);
      unmount();
    }
  });

  describe('changement d’illustration', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });

    it('nouvelle illustration en main : les trois images suivent le même détourage', () => {
      vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
      const c = card({ image_url_nv1: '/raw1.webp', cutout_url_nv1: '/cut1.webp' });
      const { container, rerender } = render(
        <CardBase card={c} questsCompleted={0} questsTotal={5} stage="base" holo="demo-repeat" />,
      );
      rerender(<CardBase card={c} questsCompleted={4} questsTotal={5} stage="nv1" holo="demo-repeat" />);
      act(() => {
        vi.advanceTimersByTime(800);
      });
      const imgs = [...container.querySelectorAll('[class*="_lrStatueFrame_"] img')];
      expect(imgs).toHaveLength(3);
      for (const img of imgs) expect(imgSrc(img)).toBe(opt('/cut1.webp'));
    });
  });

  it('carte suspendue (holoPaused) : les copies restent montées', () => {
    const { container } = renderLr('demo-repeat', {}, true);
    expect(qa(container, 'lrStatueShade')).toHaveLength(1);
    expect(qa(container, 'lrStatueLit')).toHaveLength(1);
  });

  it.each(['SR', 'SSR', 'UR'] as const)('%s en holo vivant : aucun calque de prise en main LR', rarity => {
    const { container } = render(
      <CardBase card={makeCard({ rarity })} questsCompleted={0} questsTotal={3} stage="base" holo="interactive" />,
    );
    for (const name of ['lrBloom', 'lrHaze', 'lrStatueShade', 'lrLitMover']) {
      expect(qa(container, name)).toHaveLength(0);
    }
  });
});

describe('CardBase — LR, fondu de la statue à l’évolution (#215, PR b)', () => {
  const FAKE = ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] as const;
  const base = { rarity: 'LR' as const, image_url_base: '/raw.webp', cutout_url_base: '/cut.webp', image_url_nv1: '/raw1.webp' };
  const wrapOf = (img: Element) => img.parentElement!;
  const statues = (container: HTMLElement) => [...container.querySelectorAll('img[class*="_lrStatue_"]')];

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const renderEvolution = (reduced: boolean, nv1: Partial<Card>) => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: reduced })));
    vi.useFakeTimers({ toFake: [...FAKE] });
    const c = makeCard({ ...base, ...nv1 });
    const utils = render(<CardBase card={c} questsCompleted={0} questsTotal={5} stage="base" />);
    utils.rerender(<CardBase card={c} questsCompleted={4} questsTotal={5} stage="nv1" />);
    return utils;
  };

  it('évolution : pendant le flash, l’ancienne et la nouvelle statue coexistent', () => {
    const { container } = renderEvolution(false, { cutout_url_nv1: '/cut1.webp' });
    const [prev, next] = statues(container);
    expect(statues(container)).toHaveLength(2);
    expect(imgSrc(prev)).toBe(opt('/cut.webp'));
    expect(wrapOf(prev).className).toMatch(/_artImagePrev_/);
    expect(imgSrc(next)).toBe(opt('/cut1.webp'));
    expect(wrapOf(next).className).toMatch(/_artImageEntering_/);

    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(statues(container)).toHaveLength(1);
    expect(imgSrc(statues(container)[0])).toBe(opt('/cut1.webp'));
    expect(container.querySelector('[class*="_artImagePrev_"]')).toBeNull();
    expect(container.querySelector('[class*="_artImageEntering_"]')).toBeNull();
  });

  it('évolution en mouvement réduit : pas de fondu, la statue change d’un coup', () => {
    const { container } = renderEvolution(true, { cutout_url_nv1: '/cut1.webp' });
    expect(statues(container)).toHaveLength(1);
    expect(imgSrc(statues(container)[0])).toBe(opt('/cut1.webp'));
    expect(container.querySelector('[class*="_artImagePrev_"]')).toBeNull();
  });

  it('évolution vers un stade sans détourage : l’ancienne statue fond, puis plus de statue', () => {
    const { container } = renderEvolution(false, {});
    expect(statues(container)).toHaveLength(1);
    expect(imgSrc(statues(container)[0])).toBe(opt('/cut.webp'));
    expect(wrapOf(statues(container)[0]).className).toMatch(/_artImagePrev_/);

    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(container.querySelector('[class*="_lrStatueFrame_"]')).toBeNull();
    expect(container.querySelector('article')!.className).not.toMatch(/lrHasStatue/);
  });
});

describe('CardBaseSkeleton — état loading', () => {
  it('C-14 : role=status + libellé de chargement', () => {
    render(<CardBaseSkeleton />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-label', 'Chargement de la carte…');
  });
});

describe('CardBase — images en next/image (issue #154, PR 2)', () => {
  const ART = {
    image_url_base: 'https://cdn.test/base.webp?v=1',
    cutout_url_base: 'https://cdn.test/base-cutout.webp?v=1',
  };
  const SIZES = CARD_IMAGE_SIZES.pantheon;

  it('imageSizes est transmis au sizes de chaque image optimisée ; le décor, brut, n’en a pas', () => {
    const { container } = render(
      <CardBase card={makeCard(ART)} questsCompleted={0} questsTotal={3} stage="base" imageSizes={SIZES} />,
    );
    const imgs = [...container.querySelectorAll('img')];
    expect(imgs).toHaveLength(2);
    const [decor, cutout] = imgs;
    expect(decor.getAttribute('srcset')).toBeNull();
    expect(imgSrc(decor)).toMatch(/^\/decors\//);
    expect(cutout.getAttribute('sizes')).toBe(SIZES);
    expect(imgSrc(cutout)).toBe(opt(ART.cutout_url_base, SIZES));
  });

  it('sans imageSizes, le preset par défaut est utilisé', () => {
    const { container } = render(
      <CardBase card={makeCard({ image_url_base: ART.image_url_base })} questsCompleted={0} questsTotal={3} stage="base" />,
    );
    expect(container.querySelector('img')!.getAttribute('sizes')).toBe(CARD_IMAGE_SIZES.default);
  });

  describe('illustration brute en full art : sizes agrandi (revue finale #154)', () => {
    // En UR et LR l'image brute est calée sur la hauteur de la fenêtre (object-fit: cover) : elle est plus large
    // que la carte, `sizes` doit le dire (le navigateur ignore object-fit).
    const RAW = { image_url_base: 'https://cdn.test/raw.webp?v=1' };
    const rawImg = (rarity: Card['rarity']) => {
      const { container } = render(
        <CardBase card={makeCard({ rarity, ...RAW })} questsCompleted={0} questsTotal={3} stage="base" imageSizes={SIZES} />,
      );
      const imgs = container.querySelectorAll('img');
      expect(imgs).toHaveLength(1);
      return imgs[0];
    };

    it('SR et SSR : sizes inchangé', () => {
      expect(rawImg('SR').getAttribute('sizes')).toBe(SIZES);
      cleanup();
      expect(rawImg('SSR').getAttribute('sizes')).toBe(SIZES);
    });

    it('UR : sizes x 1,65, et l’URL demandée suit', () => {
      const el = rawImg('UR');
      const expected = scaleSizes(SIZES, UR_RAW_ART_FACTOR);
      expect(expected).not.toBe(SIZES);
      expect(el.getAttribute('sizes')).toBe(expected);
      expect(imgSrc(el)).toBe(opt(RAW.image_url_base, expected));
    });

    it('LR : sizes x 1,88, plus grand que celui de l’UR', () => {
      const el = rawImg('LR');
      expect(el.getAttribute('sizes')).toBe(scaleSizes(SIZES, LR_RAW_ART_FACTOR));
      expect(scaleSizes(SIZES, LR_RAW_ART_FACTOR)).not.toBe(scaleSizes(SIZES, UR_RAW_ART_FACTOR));
    });

    it('UR avec détourage : le détourage garde le sizes de la carte (il est dans la fenêtre à 96 %)', () => {
      const { container } = render(
        <CardBase card={makeCard({ rarity: 'UR', ...ART })} questsCompleted={0} questsTotal={3} stage="base" imageSizes={SIZES} />,
      );
      const cutout = container.querySelector('img[class*="_artCutout_"]')!;
      expect(cutout.getAttribute('sizes')).toBe(SIZES);
    });

    it('pendant le fondu d’évolution, la couche précédente (illustration brute) a le même sizes agrandi', () => {
      vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
      vi.useFakeTimers();
      try {
        const card = makeCard({ rarity: 'UR', image_url_base: '/a.png', image_url_nv1: '/b.png' });
        const { container, rerender } = render(
          <CardBase card={card} questsCompleted={0} questsTotal={5} stage="base" imageSizes={SIZES} />,
        );
        rerender(<CardBase card={card} questsCompleted={4} questsTotal={5} stage="nv1" imageSizes={SIZES} />);
        const imgs = container.querySelectorAll('img');
        expect(imgs).toHaveLength(2);
        const expected = scaleSizes(SIZES, UR_RAW_ART_FACTOR);
        for (const img of imgs) expect(img.getAttribute('sizes')).toBe(expected);
      } finally {
        vi.unstubAllGlobals();
        vi.useRealTimers();
      }
    });
  });

  it('imageUnoptimized : l’illustration est rendue en URL brute, sans srcset ; le décor reste brut', () => {
    const { container } = render(
      <CardBase card={makeCard(ART)} questsCompleted={0} questsTotal={3} stage="base" imageUnoptimized />,
    );
    const [decor, cutout] = [...container.querySelectorAll('img')];
    expect(imgSrc(decor)).toMatch(/^\/decors\//);
    expect(imgSrc(cutout)).toBe(ART.cutout_url_base);
    expect(cutout.getAttribute('srcset')).toBeNull();
  });

  it('par défaut, toutes les images sont lazy', () => {
    const { container } = render(<CardBase card={makeCard(ART)} questsCompleted={0} questsTotal={3} stage="base" />);
    for (const img of container.querySelectorAll('img')) {
      expect(img.getAttribute('loading')).toBe('lazy');
      expect(img.hasAttribute('fetchpriority')).toBe(false);
    }
  });

  it('imagePriority retire le lazy du détourage et du décor', () => {
    const { container } = render(
      <CardBase card={makeCard(ART)} questsCompleted={0} questsTotal={3} stage="base" imagePriority />,
    );
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(2);
    // Le détourage est optimisé, le décor non : les deux reçoivent eager + fetchpriority high.
    for (const img of imgs) {
      expect(img.getAttribute('loading')).toBe('eager');
      expect(img.getAttribute('fetchpriority')).toBe('high');
    }
  });

  it('imagePriority retire aussi le lazy de l’illustration brute', () => {
    const { container } = render(
      <CardBase card={makeCard({ image_url_base: ART.image_url_base })} questsCompleted={0} questsTotal={3} stage="base" imagePriority />,
    );
    const el = container.querySelector('img')!;
    expect(el.getAttribute('loading')).toBe('eager');
    expect(el.getAttribute('fetchpriority')).toBe('high');
  });

  it('deux versions de la même illustration (`?v=`) donnent deux src différents', () => {
    const a = render(<CardBase card={makeCard({ image_url_base: 'https://cdn.test/x.webp?v=1' })} questsCompleted={0} questsTotal={3} stage="base" />);
    const srcA = imgSrc(a.container.querySelector('img'));
    cleanup();
    const b = render(<CardBase card={makeCard({ image_url_base: 'https://cdn.test/x.webp?v=2' })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(imgSrc(b.container.querySelector('img'))).not.toBe(srcA);
  });

  it('LR en main : trois images de statue au même src optimisé, même sizes', () => {
    const { container } = render(
      <CardBase
        card={makeCard({ rarity: 'LR', ...ART })}
        questsCompleted={0}
        questsTotal={3}
        stage="base"
        holo="demo-repeat"
        imageSizes={SIZES}
      />,
    );
    const statues = [...container.querySelectorAll('[class*="_lrStatueFrame_"] img')];
    expect(statues.map(classOf)).toEqual(['lrStatue', 'lrStatueShade', 'lrStatueLit']);
    const expected = opt(ART.cutout_url_base, SIZES);
    for (const img of statues) {
      expect(imgSrc(img)).toBe(expected);
      expect(img.getAttribute('sizes')).toBe(SIZES);
    }
  });

  it('LR : le premier error de la statue ne retire rien (repli brut), le second la retire avec ses copies', () => {
    const { container } = render(
      <CardBase card={makeCard({ rarity: 'LR', ...ART })} questsCompleted={0} questsTotal={3} stage="base" holo="demo-repeat" />,
    );
    fireEvent.error(container.querySelector('img[class*="_lrStatue_"]')!);
    expect(container.querySelector('[class*="_lrStatueFrame_"]')).not.toBeNull();
    expect(imgSrc(container.querySelector('img[class*="_lrStatue_"]'))).toBe(ART.cutout_url_base);
    fireEvent.error(container.querySelector('img[class*="_lrStatue_"]')!);
    expect(container.querySelector('[class*="_lrStatueFrame_"]')).toBeNull();
  });

  it('garde : aucune <img> d’illustration de carte hors de CardImage dans components/', () => {
    const root = path.resolve(__dirname, '..');
    const exempt = new Set(['CardJournal.tsx', 'PhotoViewer.tsx', 'CardImage.tsx']);
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name) && !exempt.has(entry.name)) {
          if (/<img\b/.test(fs.readFileSync(full, 'utf8'))) offenders.push(path.relative(root, full));
        }
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });
});
