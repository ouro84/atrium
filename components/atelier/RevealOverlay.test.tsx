// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import {
  RevealOverlay,
  MESSAGE_STEP_MAX_MS,
  SKELETON_AT_MS,
  BANNER_AT_MS,
  FLIP_MS,
  neonTypeColor,
} from './RevealOverlay';
import { TYPE_COLOR_VAR } from '@/components/card/CardBase';

const pollState: { ready: boolean; card: unknown; skip: ReturnType<typeof vi.fn> } = {
  ready: false,
  card: null,
  skip: vi.fn(),
};

vi.mock('@/components/card/useCardImagePoll', () => ({
  useCardImagePoll: () => ({ ...pollState }),
}));

afterEach(() => cleanup());

// L'overlay est un Dialog rendu dans un portal sur `body` (#187) : on cible son
// panneau (le voile du Dialog est lui aussi aria-hidden, hors du panneau).
const overlayEl = () => screen.getByRole('dialog', { name: 'Révélation de ta carte' });

function pending<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
}

function makeCard(rarity: 'SR' | 'SSR' | 'UR' | 'LR') {
  return {
    id: 'card-1', status: 'HAND', type: 'FIRE', rarity, hp: 40,
    image_prompt_base: 'x', name_base: 'Test', lore_base: 'Lore',
    attack_1_name: 'Coup', attack_1_dmg: 10,
  };
}

describe('RevealOverlay — messages en boucle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pollState.ready = false;
    pollState.card = null;
  });
  afterEach(() => vi.useRealTimers());

  it('affiche un premier message au montage', () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent(/\.\.\.$/);
  });

  it('change de message après MESSAGE_STEP_MAX_MS, sans jamais afficher deux fois le même de suite', () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);
    const first = screen.getByRole('status').textContent;

    act(() => {
      vi.advanceTimersByTime(MESSAGE_STEP_MAX_MS);
    });

    expect(screen.getByRole('status').textContent).not.toBe(first);
  });

  it("termine l'étape en cours puis remonte l'erreur (ne coupe pas en plein milieu)", async () => {
    const { promise, resolve } = pending<{ error: string }>();
    const onError = vi.fn();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={onError} onSkip={vi.fn()} />);

    act(() => {
      vi.advanceTimersByTime(500); // en plein milieu du 1er message
    });
    resolve({ error: 'Quota dépassé' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(onError).not.toHaveBeenCalled(); // pas encore, le message n'est pas fini

    await act(async () => {
      await vi.advanceTimersByTimeAsync(MESSAGE_STEP_MAX_MS);
    });

    expect(onError).toHaveBeenCalledWith('Quota dépassé');
  });
});

describe('RevealOverlay — paliers skeleton/aura/bandeau', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pollState.ready = false;
    pollState.card = null;
  });
  afterEach(() => vi.useRealTimers());

  it('skeleton absent avant SKELETON_AT_MS, présent après (aria-hidden, décoratif)', async () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(
      <RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />
    );
    expect(overlayEl().querySelector('[aria-hidden="true"]')).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SKELETON_AT_MS);
    });
    expect(overlayEl().querySelector('[aria-hidden="true"]')).toBeInTheDocument();
  });

  it("le bandeau attend la rareté si le fetch n'a pas encore résolu, même après BANNER_AT_MS", async () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS);
    });
    expect(screen.queryByText(/RARE|LÉGENDAIRE/)).not.toBeInTheDocument();
  });

  it('bandeau affiche le bon libellé une fois la rareté connue et BANNER_AT_MS écoulé', async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);

    resolve({ cardId: 'card-1', status: 'HAND' });
    pollState.card = makeCard('UR');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS);
    });

    expect(screen.getByText('ULTRA RARE !')).toBeInTheDocument();
  });

  it('le glow derrière le skeleton apparaît dès showSkeleton, sans attendre de palier séparé', async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(
      <RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />
    );

    resolve({ cardId: 'card-1', status: 'HAND' });
    pollState.card = makeCard('SR');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SKELETON_AT_MS);
    });

    expect(overlayEl().querySelector('[class*="cardSlotAura"]')).toBeInTheDocument();
  });

  it('le bandeau de rareté reste affiché après le flip (pas juste pendant le zoom)', async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);

    resolve({ cardId: 'card-1', status: 'HAND' });
    pollState.card = makeCard('LR');
    pollState.ready = true;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(FLIP_MS);
    });

    expect(screen.getByRole('button', { name: 'Continuer' })).toBeInTheDocument();
    expect(screen.getByText('LÉGENDAIRE !')).toBeInTheDocument();
  });

  it('bouton Passer absent avant que cardId soit connu', () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Passer' })).not.toBeInTheDocument();
  });

  it('bouton Passer présent dès que cardId connu, appelle onSkip avec le bon status', async () => {
    const onSkip = vi.fn();
    const { promise, resolve } = pending<{ cardId: string; status: 'DECK' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={onSkip} />);

    resolve({ cardId: 'card-1', status: 'DECK' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    const button = screen.getByRole('button', { name: 'Passer' });
    act(() => button.click());
    expect(onSkip).toHaveBeenCalledWith('DECK');
  });
});

describe('RevealOverlay — flip et reveal final', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pollState.ready = false;
    pollState.card = null;
  });
  afterEach(() => vi.useRealTimers());

  it("ne bascule pas en reveal tant que le bandeau n'a pas eu son palier, même si l'image est prête", async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);

    resolve({ cardId: 'card-1', status: 'HAND' });
    pollState.card = makeCard('SR');
    pollState.ready = true;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS - 1000);
    });

    expect(screen.queryByRole('button', { name: 'Continuer' })).not.toBeInTheDocument();
  });

  it('bascule en reveal (bouton Continuer) une fois image prête ET bandeau affiché, après FLIP_MS', async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);

    resolve({ cardId: 'card-1', status: 'HAND' });
    pollState.card = makeCard('LR');
    pollState.ready = true;

    // Deux avances distinctes : la 1ère laisse React flusher le palier
    // bandeau (et donc programmer le timer de flip qui en dépend) avant
    // que la 2nde n'avance jusqu'à son échéance.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS);
    });
    expect(screen.getByText('LÉGENDAIRE !')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(FLIP_MS);
    });

    expect(screen.getByRole('button', { name: 'Continuer' })).toBeInTheDocument();
  });

  it('le flip 3D (skeleton → carte) : même conteneur skeleton/carte, classe "retournée" posée au reveal, aria-hidden retiré (issue #125, feedback utilisateur)', async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(
      <RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />
    );

    resolve({ cardId: 'card-1', status: 'HAND' });
    pollState.card = makeCard('UR');
    pollState.ready = true;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SKELETON_AT_MS);
    });
    const cardSlot = overlayEl().querySelector('[aria-hidden="true"]');
    expect(cardSlot).toBeInTheDocument(); // skeleton décoratif avant reveal

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS - SKELETON_AT_MS);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(FLIP_MS);
    });

    // Une fois révélée : le wrapper externe n'est plus aria-hidden, donc
    // l'article CardBase (aria-label) redevient accessible — le skeleton,
    // lui, reste aria-hidden en permanence (seconde face du flip, jamais
    // retirée du DOM, juste masquée visuellement par backface-visibility).
    // toBeVisible() tient compte des aria-hidden posés sur les ancêtres.
    const article = overlayEl().querySelector('article');
    expect(article).toBeVisible();

    // Le conteneur de flip a basculé vers sa classe "retournée" (module CSS
    // → suffixe de hash, on matche le préfixe plutôt que l'égalité stricte).
    const flipCard = overlayEl().querySelector('[class*="flipCard"]');
    expect(flipCard?.className).toMatch(/flipCardRevealed/);
  });

  it('la carte révélée est en holo vivant (démonstration unique), sans classe revealHolo, suspendue avant le flip (#153)', async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);

    resolve({ cardId: 'card-1', status: 'HAND' });
    pollState.card = makeCard('UR');
    pollState.ready = true;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SKELETON_AT_MS);
    });
    // Avant le flip, la carte est montée mais la démonstration attend qu'elle soit visible.
    expect(overlayEl().querySelector('article')).toHaveAttribute('data-holo-paused', 'true');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS - SKELETON_AT_MS);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(FLIP_MS);
    });

    const article = overlayEl().querySelector('article');
    expect(article?.className).toMatch(/holoLive/);
    expect(article?.className).not.toMatch(/holoInteractive|revealHolo/);
    expect(article).not.toHaveAttribute('data-holo-paused');
  });

  it('le clic sur Continuer appelle onComplete avec le bon status', async () => {
    const onComplete = vi.fn();
    const { promise, resolve } = pending<{ cardId: string; status: 'DECK' }>();
    render(<RevealOverlay request={promise} onComplete={onComplete} onError={vi.fn()} onSkip={vi.fn()} />);

    resolve({ cardId: 'card-1', status: 'DECK' });
    pollState.card = makeCard('SR');
    pollState.ready = true;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(FLIP_MS);
    });

    screen.getByRole('button', { name: 'Continuer' }).click();
    expect(onComplete).toHaveBeenCalledWith('DECK');
  });
});

describe('RevealOverlay — couleur néon (aura + bandeau) déduite du jeton de type (feedback : glow trop sombre lisait comme un cadre noir)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pollState.ready = false;
    pollState.card = null;
  });
  afterEach(() => vi.useRealTimers());

  // Le jeton de type (CardBase) est calibré pour un aplat/une bordure sur la
  // carte CLAIRE — trop sombre pour lire comme un glow sur le fond quasi-noir de
  // l'overlay (feedback : "la respiration fait un cadre noir entre la carte et le
  // glow"). L'aura prend donc une variante éclaircie DÉDUITE du même jeton
  // (color-mix vers le blanc) : jamais le jeton brut, jamais une valeur oklch()
  // recopiée en dur — la carte et l'overlay partagent ainsi la même source.
  it("l'aura du skeleton dérive du jeton de type (éclairci), jamais du jeton brut ni d'une valeur en dur", async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(
      <RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />
    );

    resolve({ cardId: 'card-1', status: 'HAND' });
    pollState.card = makeCard('SR');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SKELETON_AT_MS);
    });

    const aura = overlayEl().querySelector('[class*="cardSlotAura"]') as HTMLElement;
    const value = aura.style.getPropertyValue('--card-type-color');
    expect(value).toBe(neonTypeColor('FIRE'));
    expect(value).toContain(TYPE_COLOR_VAR.FIRE);
    expect(value).not.toBe(TYPE_COLOR_VAR.FIRE);
    expect(value).not.toMatch(/oklch\(/);
  });

  it('le bandeau de rareté porte lui aussi la couleur néon du type (glow statique, feedback demandé)', async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(
      <RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />
    );

    resolve({ cardId: 'card-1', status: 'HAND' });
    pollState.card = makeCard('LR');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS);
    });

    const banner = overlayEl().querySelector('[class*="rarityBanner"]') as HTMLElement;
    const value = banner.style.getPropertyValue('--card-type-color');
    expect(value).toBe(neonTypeColor('FIRE'));
    expect(value).toContain(TYPE_COLOR_VAR.FIRE);
    expect(value).not.toMatch(/oklch\(/);
  });
});

describe('RevealOverlay — dialogue modal accessible (#187)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pollState.ready = false;
    pollState.card = null;
  });
  afterEach(() => vi.useRealTimers());

  it('expose un dialogue nommé « Révélation de ta carte », aria-modal', () => {
    const { promise } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Révélation de ta carte' })).toHaveAttribute('aria-modal', 'true');
  });

  it('focus initial sur « Passer » dès qu’il apparaît', async () => {
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={vi.fn()} onError={vi.fn()} onSkip={vi.fn()} />);
    resolve({ cardId: 'card-1', status: 'HAND' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole('button', { name: 'Passer' })).toHaveFocus();
  });

  it('Échap pendant la séquence → même effet que « Passer »', async () => {
    const onSkip = vi.fn();
    const onComplete = vi.fn();
    const { promise, resolve } = pending<{ cardId: string; status: 'DECK' }>();
    render(<RevealOverlay request={promise} onComplete={onComplete} onError={vi.fn()} onSkip={onSkip} />);
    resolve({ cardId: 'card-1', status: 'DECK' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    act(() => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    });
    expect(onSkip).toHaveBeenCalledWith('DECK');
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('à la fin, le focus passe sur « Continuer » et Échap → même effet que « Continuer »', async () => {
    const onSkip = vi.fn();
    const onComplete = vi.fn();
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={onComplete} onError={vi.fn()} onSkip={onSkip} />);
    resolve({ cardId: 'card-1', status: 'HAND' });
    pollState.card = makeCard('SR');
    pollState.ready = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(BANNER_AT_MS);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(FLIP_MS);
    });
    expect(screen.getByRole('button', { name: 'Continuer' })).toHaveFocus();
    act(() => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    });
    expect(onComplete).toHaveBeenCalledWith('HAND');
    expect(onSkip).not.toHaveBeenCalled();
  });

  it('un clic hors du panneau (voile) ne fait rien', async () => {
    const onSkip = vi.fn();
    const onComplete = vi.fn();
    const { promise, resolve } = pending<{ cardId: string; status: 'HAND' }>();
    render(<RevealOverlay request={promise} onComplete={onComplete} onError={vi.fn()} onSkip={onSkip} />);
    resolve({ cardId: 'card-1', status: 'HAND' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    const backdrop = document.body.querySelector('[data-dialog-backdrop]') as HTMLElement;
    act(() => {
      fireEvent.click(backdrop);
    });
    expect(onSkip).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
  });
});
