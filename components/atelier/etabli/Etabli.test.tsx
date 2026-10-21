// @vitest-environment jsdom
// components/atelier/etabli/Etabli.test.tsx
// Le conteneur de l'établi (issue #194, PR c) : état contrôlé du bon, champs requis et focus,
// corps de POST /api/generate (contrat d'AtelierForm, à l'identique), garde de double soumission,
// délégation à RevealOverlay (indice de cartel, entrée continue), retour à l'établi sur échec,
// redirections, vignette mobile. RevealOverlay est doublé (son timing est testé dans
// RevealOverlay.test.tsx). jsdom n'évalue pas les media queries : le mobile est piloté par un
// `matchMedia` simulé, que le composant lit ; on vérifie la structure et l'état, jamais le CSS.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import type { CardType, Category } from '@/types';
import type { RevealHint } from '@/lib/reveal';
import type { GenerateResponse } from '../RevealOverlay';

const cat = (name: string, element: CardType): Category => ({
  id: `cat-${name}`, user_id: 'user-1', name, element, is_active: true,
});

const CATEGORIES: Category[] = [cat('Bricolage', 'METAL'), cat('Cuisine', 'FIRE'), cat('Tech', 'LIGHTNING')];

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

type OverlayProps = {
  request: Promise<GenerateResponse>;
  onComplete: (status: 'HAND' | 'DECK') => void;
  onError: (message: string) => void;
  onSkip: (status: 'HAND' | 'DECK') => void;
  hint?: RevealHint;
  entrance?: 'fade' | 'continuous';
};

let lastOverlayProps: OverlayProps | null = null;

vi.mock('../RevealOverlay', () => ({
  RevealOverlay: (props: OverlayProps) => {
    lastOverlayProps = props;
    return <div data-testid="reveal-overlay" />;
  },
}));

import { Etabli } from './Etabli';

const MIRROR = 'Agrandir la plaque pour modifier le titre';
const NETWORK = 'Impossible de contacter le serveur. Vérifie ta connexion.';

function mockFetchOk(status: 'HAND' | 'DECK' = 'DECK') {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ cardId: 'card-1', status }),
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function bodyOf(fetchMock: ReturnType<typeof vi.fn>, call = 0) {
  return JSON.parse(fetchMock.mock.calls[call][1].body as string);
}

/** `desktop` : ce que répond `(min-width: 768px)`. */
function stubViewport(desktop: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('min-width: 768px') ? desktop : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  );
}

const titleField = () => screen.getByLabelText('Titre du projet');
const categoryGroup = () => screen.getByRole('group', { name: 'Catégorie' });
const submitButton = () => screen.getByRole('button', { name: 'Graver la carte' });

async function fillMinimal(title = 'Etagère', category = 'Bricolage') {
  await userEvent.type(titleField(), title);
  await userEvent.click(within(categoryGroup()).getByRole('radio', { name: category }));
}

beforeEach(() => {
  vi.clearAllMocks();
  lastOverlayProps = null;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Etabli — la salle', () => {
  it('titre de salle en texte mural, bon de gravure, plaque et cabinet décoratif', () => {
    const { container } = render(<Etabli categories={CATEGORIES} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Atelier' })).toBeInTheDocument();
    expect(screen.getByText('Décris ton projet : le graveur en tirera ta carte.')).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Bon de gravure' })).toBeInTheDocument();
    expect(titleField().tagName).toBe('TEXTAREA');
    expect(container.querySelector('[data-etabli-plate]')).not.toBeNull();
    expect(container.querySelector('[data-etabli-cabinet]')).toHaveAttribute('aria-hidden', 'true');
    // Ligne « requis » au repos.
    expect(screen.getByText('Requis : le titre, la catégorie')).toBeInTheDocument();
  });

  it('un radio par catégorie reçue en props', () => {
    render(<Etabli categories={CATEGORIES} />);
    const radios = within(categoryGroup()).getAllByRole('radio');
    expect(radios.map(r => (r as HTMLInputElement).value)).toEqual(['Bricolage', 'Cuisine', 'Tech']);
  });

  it('choisir une catégorie annonce le type (aria-live) et le frappe sur la plaque', async () => {
    const { container } = render(<Etabli categories={CATEGORIES} />);
    await userEvent.click(within(categoryGroup()).getByRole('radio', { name: 'Cuisine' }));
    const live = container.querySelector('[data-part="type-out"]');
    expect(live).toHaveAttribute('aria-live', 'polite');
    expect(live).toHaveTextContent('Feu');
    expect(container.querySelector('[data-etabli-plate] [data-part="type"]')).toHaveTextContent('Feu');
  });

  it('les consignes ouvertes gravent la rareté au biseau de la plaque', async () => {
    const { container } = render(<Etabli categories={CATEGORIES} />);
    await userEvent.click(screen.getByRole('button', { name: /Consignes au graveur/ }));
    await userEvent.click(within(screen.getByRole('group', { name: 'Rareté' })).getByRole('radio', { name: 'LR' }));
    expect(container.querySelector('[data-etabli-plate]')).toHaveAttribute('data-rar', 'LR');
  });
});

describe('Etabli — champs requis', () => {
  it('soumission vide : aucun fetch, « Il manque », messages et focus sur le titre', async () => {
    const fetchMock = mockFetchOk();
    render(<Etabli categories={CATEGORIES} />);

    await userEvent.click(submitButton());

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText('Il manque : le titre, la catégorie')).toBeInTheDocument();
    const alerts = screen.getAllByRole('alert').map(a => a.textContent);
    expect(alerts).toContain('Donne un titre au projet.');
    expect(alerts.some(t => t?.includes('Choisis une catégorie : elle donne son type à la carte.'))).toBe(true);
    // Chaque message n'est annoncé qu'une fois.
    expect(new Set(alerts).size).toBe(alerts.length);
    expect(titleField()).toHaveFocus();
    expect(screen.queryByTestId('reveal-overlay')).not.toBeInTheDocument();
  });

  it('titre seul : focus sur le premier radio de catégorie', async () => {
    const fetchMock = mockFetchOk();
    render(<Etabli categories={CATEGORIES} />);

    await userEvent.type(titleField(), 'Etagère');
    await userEvent.click(submitButton());

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText('Il manque : la catégorie')).toBeInTheDocument();
    expect(within(categoryGroup()).getAllByRole('radio')[0]).toHaveFocus();
  });

  it('les messages tombent quand le champ est rempli', async () => {
    mockFetchOk();
    render(<Etabli categories={CATEGORIES} />);
    await userEvent.click(submitButton());

    await userEvent.type(titleField(), 'Etagère');
    expect(screen.queryByText('Donne un titre au projet.')).not.toBeInTheDocument();
    expect(screen.getByText('Il manque : la catégorie')).toBeInTheDocument();

    await userEvent.click(within(categoryGroup()).getByRole('radio', { name: 'Tech' }));
    expect(screen.queryByText(/Choisis une catégorie/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Il manque/)).not.toBeInTheDocument();
  });

  it('aucune catégorie active : message, lien Profil, et la soumission lève l’erreur de catégorie', async () => {
    const fetchMock = mockFetchOk();
    render(<Etabli categories={[]} />);
    expect(screen.getByText(/Aucune catégorie active/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Profil' })).toHaveAttribute('href', '/profil');

    await userEvent.type(titleField(), 'Etagère');
    await userEvent.click(submitButton());

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText(/Choisis une catégorie/)).toBeInTheDocument();
    // Aucun radio : le focus va au lien vers le Profil, seul moyen de corriger.
    expect(screen.getByRole('link', { name: 'Profil' })).toHaveFocus();
  });
});

describe('Etabli — POST /api/generate', { timeout: 15000 }, () => {
  it('soumission minimale : corps { title, category } exact', async () => {
    const fetchMock = mockFetchOk();
    render(<Etabli categories={CATEGORIES} />);

    await fillMinimal('  Etagère  ');
    await userEvent.click(submitButton());

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/generate');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(bodyOf(fetchMock)).toEqual({ title: 'Etagère', category: 'Bricolage' });
  });

  it('consignes renseignées : LR, 6 h, Chimère, Impassible et le mot au graveur', async () => {
    const fetchMock = mockFetchOk();
    render(<Etabli categories={CATEGORIES} />);

    await fillMinimal('Monter une cuisine IKEA', 'Cuisine');
    await userEvent.click(screen.getByRole('button', { name: /Consignes au graveur/ }));
    await userEvent.click(within(screen.getByRole('group', { name: 'Rareté' })).getByRole('radio', { name: 'LR' }));
    await userEvent.type(screen.getByLabelText('Durée exacte, en heures'), '6');
    await userEvent.click(screen.getByRole('radio', { name: 'Chimère : Animal fantastique' }));
    await userEvent.click(within(screen.getByRole('group', { name: 'Registre' })).getByRole('radio', { name: 'Impassible' }));
    await userEvent.type(screen.getByLabelText('Un mot au graveur'), '  cuisine 12 m²  ');
    await userEvent.click(submitButton());

    expect(bodyOf(fetchMock)).toEqual({
      title: 'Monter une cuisine IKEA',
      category: 'Cuisine',
      rarity: 'LR',
      durationHours: 6,
      comment: 'cuisine 12 m²',
      creatureFamily: 'animal-fantastique',
      creatureRegister: 'noble',
    });
  });

  it('double soumission (Entrée dans le titre puis clic) : un seul fetch', async () => {
    const fetchMock = mockFetchOk();
    render(<Etabli categories={CATEGORIES} />);

    await userEvent.click(within(categoryGroup()).getByRole('radio', { name: 'Tech' }));
    await userEvent.type(titleField(), 'Etagère{Enter}');
    // Entrée dans le titre soumet à elle seule.
    expect(fetchMock).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Graver la carte', hidden: true }));
    fireEvent.submit(screen.getByRole('form', { name: 'Bon de gravure', hidden: true }));

    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('RevealOverlay reçoit l’indice du cartel et l’entrée continue', async () => {
    mockFetchOk();
    render(<Etabli categories={CATEGORIES} />);

    await fillMinimal('Cuisine IKEA', 'Cuisine');
    await userEvent.click(screen.getByRole('button', { name: /Consignes au graveur/ }));
    await userEvent.click(within(screen.getByRole('group', { name: 'Rareté' })).getByRole('radio', { name: 'LR' }));
    await userEvent.click(submitButton());

    expect(lastOverlayProps!.hint).toEqual({ typeLabel: 'Feu', rarity: 'LR' });
    expect(lastOverlayProps!.entrance).toBe('continuous');
  });

  it('rareté libre : l’indice ne porte que le type', async () => {
    mockFetchOk();
    render(<Etabli categories={CATEGORIES} />);
    await fillMinimal('Etagère', 'Cuisine');
    await userEvent.click(submitButton());
    expect(lastOverlayProps!.hint).toEqual({ typeLabel: 'Feu' });
  });

  it('pendant la génération, le bon est masqué mais reste monté', async () => {
    mockFetchOk('DECK');
    const { container } = render(<Etabli categories={CATEGORIES} />);
    await fillMinimal();
    await userEvent.click(submitButton());

    expect(screen.getByTestId('reveal-overlay')).toBeInTheDocument();
    await expect(lastOverlayProps!.request).resolves.toEqual({ cardId: 'card-1', status: 'DECK' });
    const form = container.querySelector('form')!;
    expect(form).toBeInTheDocument();
    expect(form.closest('[hidden]')).not.toBeNull();
    expect(container.querySelector('[data-etabli-plate]')!.closest('[hidden]')).not.toBeNull();
  });
});

describe('Etabli — échec de génération', { timeout: 15000 }, () => {
  it('réponse { error } : overlay démonté, bon visible, saisie intacte, message en alerte', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: 'Quota épuisé' }) })
    );
    render(<Etabli categories={CATEGORIES} />);

    await fillMinimal('Monter une cuisine', 'Tech');
    await userEvent.click(screen.getByRole('button', { name: /Consignes au graveur/ }));
    await userEvent.click(within(screen.getByRole('group', { name: 'Rareté' })).getByRole('radio', { name: 'LR' }));
    await userEvent.type(screen.getByLabelText('Durée exacte, en heures'), '3');
    await userEvent.click(within(screen.getByRole('group', { name: 'Registre' })).getByRole('radio', { name: 'Impassible' }));
    await userEvent.type(screen.getByLabelText('Un mot au graveur'), 'Cuisine de 12 m²');
    await userEvent.click(submitButton());

    const response = await lastOverlayProps!.request;
    expect(response).toEqual({ error: 'Quota épuisé' });
    // Le dialogue du reveal a pris le focus : au démontage, il ne le rend pas (bouton masqué à l'ouverture).
    act(() => (document.activeElement as HTMLElement | null)?.blur());
    act(() => lastOverlayProps!.onError('Quota épuisé'));

    expect(screen.queryByTestId('reveal-overlay')).not.toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Bon de gravure' }).closest('[hidden]')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('Quota épuisé');
    expect(titleField()).toHaveValue('Monter une cuisine');
    expect(within(categoryGroup()).getByRole('radio', { name: 'Tech' })).toBeChecked();
    expect(within(screen.getByRole('group', { name: 'Rareté' })).getByRole('radio', { name: 'LR' })).toBeChecked();
    expect(screen.getByLabelText('Durée exacte, en heures')).toHaveValue(3);
    expect(within(screen.getByRole('group', { name: 'Registre' })).getByRole('radio', { name: 'Impassible' })).toBeChecked();
    expect(screen.getByLabelText('Un mot au graveur')).toHaveValue('Cuisine de 12 m²');
    expect(push).not.toHaveBeenCalled();
    // Le focus revient au bouton (il était masqué à l'ouverture du dialogue : rien d'autre ne le rend).
    expect(submitButton()).toHaveFocus();
  });

  it('réponse en erreur sans message : « Erreur inconnue »', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }));
    render(<Etabli categories={CATEGORIES} />);
    await fillMinimal();
    await userEvent.click(submitButton());
    await expect(lastOverlayProps!.request).resolves.toEqual({ error: 'Erreur inconnue' });
  });

  it('rejet réseau : message de connexion en alerte, puis une nouvelle soumission repart', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);
    render(<Etabli categories={CATEGORIES} />);

    await fillMinimal();
    await userEvent.click(submitButton());
    const response = await lastOverlayProps!.request;
    expect(response).toEqual({ error: NETWORK });
    act(() => lastOverlayProps!.onError(NETWORK));

    expect(screen.queryByTestId('reveal-overlay')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(NETWORK);
    expect(titleField()).toHaveValue('Etagère');

    await userEvent.click(submitButton());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('reveal-overlay')).toBeInTheDocument();
    // L'ancien message ne reste pas sous l'overlay.
    expect(screen.queryByText(NETWORK)).not.toBeInTheDocument();
  });
});

describe('Etabli — fin du reveal', () => {
  it.each([
    ['onComplete', 'HAND', '/exposition'],
    ['onComplete', 'DECK', '/reserve'],
    ['onSkip', 'HAND', '/exposition'],
    ['onSkip', 'DECK', '/reserve'],
  ] as const)('%s(%s) mène à %s', async (callback, status, path) => {
    mockFetchOk(status);
    render(<Etabli categories={CATEGORIES} />);
    await fillMinimal();
    await userEvent.click(submitButton());

    act(() => lastOverlayProps![callback](status));

    expect(push).toHaveBeenCalledWith(path);
  });
});

describe('Etabli — vignette mobile', () => {
  it('focus dans le bon (clavier) : la plaque passe en vignette', () => {
    stubViewport(false);
    render(<Etabli categories={CATEGORIES} />);
    expect(screen.queryByRole('button', { name: MIRROR })).not.toBeInTheDocument();

    act(() => within(categoryGroup()).getAllByRole('radio')[0].focus());

    expect(screen.getByRole('button', { name: MIRROR })).toBeInTheDocument();
  });

  it('une tape dans le bon : le choix n’est pas perdu, puis la vignette', async () => {
    stubViewport(false);
    render(<Etabli categories={CATEGORIES} />);

    await userEvent.click(within(categoryGroup()).getByRole('radio', { name: 'Cuisine' }));

    expect(within(categoryGroup()).getByRole('radio', { name: 'Cuisine' })).toBeChecked();
    await waitFor(() => expect(screen.getByRole('button', { name: MIRROR })).toBeInTheDocument());
  });

  it('au pointeur, la vignette attend la fin du geste (le bon ne bouge pas sous le doigt)', async () => {
    stubViewport(false);
    render(<Etabli categories={CATEGORIES} />);
    const radio = within(categoryGroup()).getByRole('radio', { name: 'Tech' });

    fireEvent.pointerDown(radio);
    act(() => radio.focus());
    expect(screen.queryByRole('button', { name: MIRROR })).not.toBeInTheDocument();

    // Au tactile, le clic arrive dans une tâche après pointerup : la vignette attend le clic.
    fireEvent.pointerUp(window);
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    expect(screen.queryByRole('button', { name: MIRROR })).not.toBeInTheDocument();

    fireEvent.click(radio);
    await waitFor(() => expect(screen.getByRole('button', { name: MIRROR })).toBeInTheDocument());
    expect(radio).toBeChecked();
  });

  it('un pointerup sans clic finit quand même par la vignette (filet)', async () => {
    stubViewport(false);
    render(<Etabli categories={CATEGORIES} />);
    const radio = within(categoryGroup()).getByRole('radio', { name: 'Tech' });
    fireEvent.pointerDown(radio);
    act(() => radio.focus());
    fireEvent.pointerUp(window);
    await waitFor(() => expect(screen.getByRole('button', { name: MIRROR })).toBeInTheDocument());
  });

  it('« Agrandir la plaque… » : plaque grande et focus sur le titre', async () => {
    stubViewport(false);
    render(<Etabli categories={CATEGORIES} />);
    act(() => within(categoryGroup()).getAllByRole('radio')[0].focus());

    await userEvent.click(screen.getByRole('button', { name: MIRROR }));

    expect(screen.queryByRole('button', { name: MIRROR })).not.toBeInTheDocument();
    expect(titleField()).toHaveFocus();
  });

  it('le repère « Titre : sur la plaque » l’emporte sur la tape dans le bon', async () => {
    stubViewport(false);
    render(<Etabli categories={CATEGORIES} />);

    await userEvent.click(screen.getByRole('button', { name: /Titre : sur la plaque/ }));
    // Laisser passer la fin du geste (pointerup + tick).
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 10));
    });

    expect(screen.queryByRole('button', { name: MIRROR })).not.toBeInTheDocument();
    expect(titleField()).toHaveFocus();
  });

  it('titre manquant pendant la vignette : la plaque redevient grande avant le focus', async () => {
    stubViewport(false);
    const fetchMock = mockFetchOk();
    render(<Etabli categories={CATEGORIES} />);
    await userEvent.click(within(categoryGroup()).getByRole('radio', { name: 'Cuisine' }));
    await waitFor(() => expect(screen.getByRole('button', { name: MIRROR })).toBeInTheDocument());

    await userEvent.click(submitButton());
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 10));
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: MIRROR })).not.toBeInTheDocument();
    expect(titleField()).toHaveFocus();
  });

  it('bureau : jamais de vignette, le titre a le focus à l’arrivée', () => {
    stubViewport(true);
    render(<Etabli categories={CATEGORIES} />);
    expect(titleField()).toHaveFocus();

    act(() => within(categoryGroup()).getAllByRole('radio')[0].focus());

    expect(screen.queryByRole('button', { name: MIRROR })).not.toBeInTheDocument();
  });
});

describe('Etabli — passation (Web Animations simulées)', { timeout: 15000 }, () => {
  type Fake = { target: Element; keyframes: Keyframe[]; onfinish: (() => void) | null; cancel: () => void };
  let anims: Fake[] = [];

  beforeEach(() => {
    anims = [];
    Object.defineProperty(Element.prototype, 'animate', {
      configurable: true,
      writable: true,
      value: vi.fn(function (this: Element, keyframes: Keyframe[]) {
        const anim: Fake = { target: this, keyframes, onfinish: null, cancel: vi.fn() };
        anims.push(anim);
        return anim;
      }),
    });
  });

  afterEach(() => {
    delete (Element.prototype as { animate?: unknown }).animate;
  });

  const layer = () => document.body.querySelector('[data-etabli-handoff]');
  const plateTravel = () => anims.find(a => a.target.matches('[data-handoff-part="plate"]'))!;

  it('la plaque témoin part vers le graveur ; le reveal attend son arrivée, puis le calque se retire', async () => {
    const fetchMock = mockFetchOk();
    const { container } = render(<Etabli categories={CATEGORIES} />);
    await fillMinimal('Cuisine IKEA', 'Cuisine');
    await userEvent.click(submitButton());

    // La requête part dès la soumission ; la passation est posée, le reveal pas encore.
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(layer()).not.toBeNull();
    expect(layer()!.querySelector('[data-part="still-title"]')).toHaveTextContent('Cuisine IKEA');
    expect(screen.queryByTestId('reveal-overlay')).not.toBeInTheDocument();
    // La salle reste peinte sous le mur qui la recouvre, mais inerte ; sa plaque est partie.
    expect(container.querySelector('form')!.closest('[inert]')).not.toBeNull();
    expect(container.querySelector('[data-handoff-from]')).not.toBeNull();
    expect(container.querySelector('form')!.closest('[hidden]')).toBeNull();

    // Une nouvelle soumission pendant le trajet ne relance rien.
    fireEvent.submit(screen.getByRole('form', { name: 'Bon de gravure', hidden: true }));
    expect(fetchMock).toHaveBeenCalledOnce();

    act(() => plateTravel().onfinish!());
    expect(screen.getByTestId('reveal-overlay')).toBeInTheDocument();
    expect(lastOverlayProps!.hint).toEqual({ typeLabel: 'Feu' });
    expect(lastOverlayProps!.entrance).toBe('continuous');
    // Le calque reste au-dessus de la scène le temps de s'effacer.
    expect(layer()).not.toBeNull();
    await act(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const leave = anims.filter(a => a.target.matches('[data-handoff-part="plate"]')).at(-1)!;
    expect(leave.keyframes.map(k => k.opacity)).toEqual([1, 0]);
    act(() => leave.onfinish!());
    expect(layer()).toBeNull();
    expect(container.querySelector('form')!.closest('[hidden]')).not.toBeNull();
  });

  it('échec de la génération pendant le reveal : le calque est retiré, l’établi revient', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: 'Quota épuisé' }) }));
    render(<Etabli categories={CATEGORIES} />);
    await fillMinimal();
    await userEvent.click(submitButton());
    act(() => plateTravel().onfinish!());
    act(() => lastOverlayProps!.onError('Quota épuisé'));

    expect(layer()).toBeNull();
    expect(screen.getByRole('form', { name: 'Bon de gravure' }).closest('[inert]')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('Quota épuisé');
  });
});
