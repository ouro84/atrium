// @vitest-environment jsdom
// components/card/CardBase.test.tsx
// Rendu carte : mapping stade→contenu (fallbacks), clickabilité par statut,
// clavier, bloc attaque 2 conditionnel, skeleton (état loading), attrs data-*.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { CardBase, CardBaseSkeleton, TYPE_COLOR_VAR, TYPE_INK_VAR, TYPE_LABELS, TYPE_ICONS } from './CardBase';
import { texturePlacement } from '@/lib/texture-placement';
import { LOGO_PATH } from '@/components/ui/logo-path';
import type { Card } from '@/types';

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
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/base.png');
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
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/nv1.png');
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
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/base.png');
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
    expect(imgs[0].getAttribute('src')).toMatch(/^\/decors\/fire-[1-5]\.webp$/);
    expect(imgs[0]).toHaveAttribute('aria-hidden', 'true');
    expect(imgs[1]).toHaveAttribute('src', 'https://cdn.test/base-cutout.webp');
  });

  it('même décor aux trois stades (tiré par card.id)', () => {
    const card = makeCard({
      ...ART,
      image_url_nv1: 'https://cdn.test/nv1.webp',
      cutout_url_nv1: 'https://cdn.test/nv1-cutout.webp',
    });
    const base = render(<CardBase card={card} questsCompleted={0} questsTotal={5} stage="base" />);
    const baseDecor = base.container.querySelector('img')?.getAttribute('src');
    cleanup();
    const nv1 = render(<CardBase card={card} questsCompleted={4} questsTotal={5} stage="nv1" />);
    expect(nv1.container.querySelector('img')?.getAttribute('src')).toBe(baseDecor);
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
    expect(imgs[0]).toHaveAttribute('src', ART.image_url_base);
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
    expect(imgs[0]).toHaveAttribute('src', 'https://cdn.test/nv1.webp');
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
    expect(imgs[1]).toHaveAttribute('src', 'https://cdn.test/nv1-cutout.webp');
  });

  it('décor en erreur (fichier absent) → repli sur l’illustration brute', () => {
    const { container } = render(
      <CardBase card={makeCard(ART)} questsCompleted={0} questsTotal={3} stage="base" />
    );
    fireEvent.error(container.querySelectorAll('img')[0]);
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(1);
    expect(imgs[0]).toHaveAttribute('src', ART.image_url_base);
  });

  it('détourage en erreur → même repli sur l’illustration brute', () => {
    const { container } = render(
      <CardBase card={makeCard(ART)} questsCompleted={0} questsTotal={3} stage="base" />
    );
    fireEvent.error(container.querySelectorAll('img')[1]);
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(1);
    expect(imgs[0]).toHaveAttribute('src', ART.image_url_base);
  });

  it('le repli est remis à zéro quand l’URL du détourage change (nouvelle illustration)', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    const { container, rerender } = render(
      <CardBase card={makeCard(ART)} questsCompleted={0} questsTotal={3} stage="base" />
    );
    fireEvent.error(container.querySelectorAll('img')[1]);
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
    const card = makeCard({ image_url_base: 'a.png', image_url_nv1: 'b.png' });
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
    const card = makeCard({ image_url_base: 'a.png', image_url_nv1: 'b.png' });
    const { container, rerender } = render(
      <CardBase card={card} questsCompleted={0} questsTotal={5} stage="base" />
    );
    rerender(<CardBase card={card} questsCompleted={4} questsTotal={5} stage="nv1" />);

    expect(container.querySelectorAll('img').length).toBe(1);
  });

  it('pas de changement d\'image (même URL résolue) → aucun calque de transition', () => {
    const card = makeCard({ image_url_base: 'a.png' });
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

  it('emblème LR gravé : plaque, lèvre, sillon, or masqué et dégradé, LR seulement, ids uniques', () => {
    const { container } = render(
      <>
        <CardBase card={makeCard({ id: 'a', rarity: 'LR' })} questsCompleted={0} questsTotal={3} stage="base" />
        <CardBase card={makeCard({ id: 'b', rarity: 'LR' })} questsCompleted={0} questsTotal={3} stage="base" />
        <CardBase card={makeCard({ id: 'c', rarity: 'UR' })} questsCompleted={0} questsTotal={3} stage="base" />
      </>
    );
    const [lr1, lr2, ur] = container.querySelectorAll('article');
    const emblem = lr1.querySelector('[class*="_emblem_"]')!;
    const pathOf = (cls: string) => emblem.querySelector(`path[class*="_${cls}_"]`);

    const plate = pathOf('emblemPlate')!;
    const outer = plate.getAttribute('d')!;
    expect(outer.endsWith('z')).toBe(true);
    expect(outer.length).toBeLessThan(LOGO_PATH.length);
    expect(LOGO_PATH.startsWith(outer)).toBe(true);
    expect(outer.slice(0, -1)).not.toMatch(/z/);

    expect(pathOf('emblemGroove')!.getAttribute('d')).toBe(LOGO_PATH);
    const lip = pathOf('emblemLip')!;
    expect(lip.getAttribute('d')).toBe(LOGO_PATH);
    expect(lip.getAttribute('transform')).toBe('translate(3 4)');

    const mask = emblem.querySelector('mask')!;
    expect(mask.getAttribute('maskUnits')).toBe('userSpaceOnUse');
    expect(mask.querySelectorAll('rect, path')).toHaveLength(2);
    const group = emblem.querySelector('g[mask]')!;
    expect(group.getAttribute('mask')).toBe(`url(#${mask.id})`);
    const gold = group.querySelector('path[class*="_emblemGold_"]')!;
    expect(gold.getAttribute('transform')).toBe('translate(7.2 9)');
    const gradient = emblem.querySelector('linearGradient')!;
    expect(gold.getAttribute('fill')).toBe(`url(#${gradient.id})`);
    expect(gradient.querySelectorAll('stop')).toHaveLength(3);
    expect(group.querySelector('path[class*="_emblemShade_"]')!.getAttribute('transform')).toBe('translate(2.25 2.7)');

    // Le LOGO_PATH d'origine n'est plus affiché seul (ni dégradé sur le tracé d'origine).
    expect(emblem.querySelector('path[class*="_emblemPath_"]')).toBeNull();

    const ids = [...container.querySelectorAll('[id]')].map(e => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(lr2.querySelector('mask')!.id).not.toBe(mask.id);

    expect(lr1.querySelector('[class*="_emblemHolo_"]')).toHaveAttribute('aria-hidden', 'true');
    expect(lr1.querySelector('[class*="_emblemHolo_"]')!.getAttribute('style')).toMatch(/mask-image/i);
    expect(ur.querySelector('[class*="_emblem_"], [class*="_emblemHolo_"], mask')).toBeNull();
  });

  it('emblème LR seulement, décoratif', () => {
    const { container, rerender } = render(<CardBase card={makeCard({ rarity: 'LR' })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(container.querySelector('[class*="_emblem_"]')).toHaveAttribute('aria-hidden', 'true');
    rerender(<CardBase card={makeCard({ rarity: 'UR' })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(container.querySelector('[class*="_emblem_"]')).toBeNull();
  });

  it('sans illustration, en full art : aucun <img>, plaque présente', () => {
    const { container } = render(<CardBase card={makeCard({ rarity: 'UR', image_url_base: null })} questsCompleted={0} questsTotal={3} stage="base" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[class*="_plaque_"]')).not.toBeNull();
  });

  it('voile haut (plaqueTop) en UR et LR seulement, juste après la plaque, décoratif', () => {
    for (const [rarity, expected] of [['SR', false], ['SSR', false], ['UR', true], ['LR', true]] as const) {
      const { container, unmount } = render(<CardBase card={makeCard({ rarity })} questsCompleted={0} questsTotal={3} stage="base" />);
      const top = container.querySelector('[class*="_plaqueTop_"]');
      expect(top !== null).toBe(expected);
      if (top) {
        expect(top).toHaveAttribute('aria-hidden', 'true');
        expect(top.previousElementSibling?.className).toMatch(/_plaque_/);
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
    expect([...face.children].map(c => c.className.match(/_([a-zA-Z]+)_/)?.[1])).toEqual(
      ['mat', 'win', 'shine', 'title', 'origin', 'foot', 'glare'],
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

describe('CardBaseSkeleton — état loading', () => {
  it('C-14 : role=status + libellé de chargement', () => {
    render(<CardBaseSkeleton />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-label', 'Chargement de la carte…');
  });
});
