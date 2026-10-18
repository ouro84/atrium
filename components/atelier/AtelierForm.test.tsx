// components/atelier/AtelierForm.test.tsx
// @vitest-environment jsdom
// Formulaire avancé (issue #20) + catégories dynamiques (issue #35) : section
// repliée par défaut, champs facultatifs, payload envoyé à /api/generate,
// select catégorie alimenté par les props (plus de CATEGORIES hardcodé).
// Depuis l'issue #110, le submit ne redirige/n'affiche plus l'erreur
// directement : il délègue à RevealOverlay via une promesse `request` et les
// callbacks onComplete/onError — RevealOverlay est mocké ici pour tester
// cette délégation sans dépendre de son timing interne (voir RevealOverlay.test.tsx).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import type { Category } from '@/types';
import type { GenerateResponse } from './RevealOverlay';

const CATEGORIES: Category[] = [
  { id: 'cat-1', user_id: 'user-1', name: 'Bricolage', element: 'EARTH', is_active: true },
  { id: 'cat-2', user_id: 'user-1', name: 'Tech', element: 'LIGHTNING', is_active: true },
];

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

let lastOverlayProps: {
  request: Promise<GenerateResponse>;
  onComplete: (status: 'HAND' | 'DECK') => void;
  onError: (message: string) => void;
  onSkip: (status: 'HAND' | 'DECK') => void;
} | null = null;

vi.mock('./RevealOverlay', () => ({
  RevealOverlay: (props: {
    request: Promise<GenerateResponse>;
    onComplete: (status: 'HAND' | 'DECK') => void;
    onError: (message: string) => void;
    onSkip: (status: 'HAND' | 'DECK') => void;
  }) => {
    lastOverlayProps = props;
    return <div data-testid="reveal-overlay" />;
  },
}));

import { AtelierForm } from './AtelierForm';

function mockFetchOk(status: 'HAND' | 'DECK' = 'DECK') {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ cardId: 'card-1', status }),
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function bodyOf(fetchMock: ReturnType<typeof vi.fn>) {
  return JSON.parse(fetchMock.mock.calls[0][1].body as string);
}

beforeEach(() => {
  vi.clearAllMocks();
  lastOverlayProps = null;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('AtelierForm — catégories dynamiques (issue #35)', () => {
  it('le select catégorie n’affiche que les catégories reçues en props', () => {
    render(<AtelierForm categories={CATEGORIES} />);
    const select = screen.getByLabelText('Catégorie') as HTMLSelectElement;
    const options = Array.from(select.options).map(o => o.value).filter(Boolean);
    expect(options).toEqual(['Bricolage', 'Tech']);
  });
});

describe('AtelierForm — formulaire avancé', () => {
  it('la section « Options avancées » est repliée par défaut', () => {
    const { container } = render(<AtelierForm categories={CATEGORIES} />);
    const details = container.querySelector('details');
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute('open');
  });

  it('parcours nominal : titre + catégorie seuls (aucun champ avancé) → construit le payload', async () => {
    const fetchMock = mockFetchOk();
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(bodyOf(fetchMock)).toEqual({ title: 'Etagère', category: 'Bricolage' });
  });

  it('champs avancés renseignés → envoyés dans le payload', async () => {
    const fetchMock = mockFetchOk();
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Cuisine IKEA');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.selectOptions(screen.getByLabelText('Rareté (forcée)'), 'UR');
    await userEvent.type(screen.getByLabelText('Durée estimée (heures)'), '5');
    await userEvent.type(screen.getByLabelText('Commentaire (contexte)'), 'cuisine 12m²');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    expect(bodyOf(fetchMock)).toEqual({
      title: 'Cuisine IKEA',
      category: 'Bricolage',
      rarity: 'UR',
      durationHours: 5,
      comment: 'cuisine 12m²',
    });
  });

  it("U-142-36 : les deux selects existent avec « laisser l'Atelier décider » par défaut", () => {
    render(<AtelierForm categories={CATEGORIES} />);
    const family = screen.getByLabelText(/famille de créature/i) as HTMLSelectElement;
    const register = screen.getByLabelText(/registre/i) as HTMLSelectElement;
    expect(family.value).toBe('');
    expect(register.value).toBe('');
    expect(family.querySelectorAll('option')).toHaveLength(5); // vide + 4 familles
    expect(register.querySelectorAll('option')).toHaveLength(4); // vide + 3 registres
  });

  it('U-142-37 : n’envoie pas les champs laissés vides', async () => {
    const fetchMock = mockFetchOk();
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    const payload = bodyOf(fetchMock);
    expect(payload).not.toHaveProperty('creatureFamily');
    expect(payload).not.toHaveProperty('creatureRegister');
  });

  it('U-142-38 : envoie les deux champs quand ils sont renseignés', async () => {
    const fetchMock = mockFetchOk();
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.selectOptions(screen.getByLabelText(/famille de créature/i), 'objet-mecanique');
    await userEvent.selectOptions(screen.getByLabelText(/registre/i), 'noble');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    const payload = bodyOf(fetchMock);
    expect(payload.creatureFamily).toBe('objet-mecanique');
    expect(payload.creatureRegister).toBe('noble');
  });
});

describe('AtelierForm — délégation à RevealOverlay (issue #110)', () => {
  it('monte RevealOverlay au submit, avec une request qui résout {cardId, status}', async () => {
    mockFetchOk('DECK');
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    expect(screen.getByTestId('reveal-overlay')).toBeInTheDocument();
    await expect(lastOverlayProps!.request).resolves.toEqual({ cardId: 'card-1', status: 'DECK' });
  });

  it('la request résout en {error} quand l’API répond en erreur', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: 'Rareté invalide' }) })
    );
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'X');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Tech');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    await expect(lastOverlayProps!.request).resolves.toEqual({ error: 'Rareté invalide' });
  });

  it('onComplete(HAND) redirige vers /exposition (issue #104)', async () => {
    mockFetchOk('HAND');
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    act(() => lastOverlayProps!.onComplete('HAND'));

    expect(push).toHaveBeenCalledWith('/exposition');
  });

  it('onComplete(DECK) redirige vers /reserve', async () => {
    mockFetchOk('DECK');
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    act(() => lastOverlayProps!.onComplete('DECK'));

    expect(push).toHaveBeenCalledWith('/reserve');
  });

  it('onSkip(HAND) redirige immédiatement vers /exposition (itération 2, issue #125)', async () => {
    mockFetchOk('HAND');
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    act(() => lastOverlayProps!.onSkip('HAND'));

    expect(push).toHaveBeenCalledWith('/exposition');
  });

  it('onSkip(DECK) redirige immédiatement vers /reserve', async () => {
    mockFetchOk('DECK');
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    act(() => lastOverlayProps!.onSkip('DECK'));

    expect(push).toHaveBeenCalledWith('/reserve');
  });

  it('onError démonte RevealOverlay et réaffiche le formulaire avec le message', async () => {
    mockFetchOk();
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    act(() => lastOverlayProps!.onError('Quota dépassé'));

    expect(screen.queryByTestId('reveal-overlay')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Quota dépassé');
    expect(screen.getByLabelText('Titre du projet')).toHaveValue('Etagère');
    expect(push).not.toHaveBeenCalled();
  });

  it('pendant la génération, le formulaire est masqué mais reste monté (#194)', async () => {
    mockFetchOk();
    const { container } = render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    expect(screen.getByTestId('reveal-overlay')).toBeInTheDocument();
    const form = container.querySelector('form')!;
    expect(form).toBeInTheDocument();
    expect(form.closest('[hidden]')).not.toBeNull();
  });

  it('échec de génération : toute la saisie revient, options avancées comprises (#194)', async () => {
    mockFetchOk();
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Monter une cuisine');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Tech');
    await userEvent.click(screen.getByText('Options avancées'));
    await userEvent.selectOptions(screen.getByLabelText('Rareté (forcée)'), 'LR');
    await userEvent.type(screen.getByLabelText('Durée estimée (heures)'), '3');
    await userEvent.type(screen.getByLabelText('Commentaire (contexte)'), 'Cuisine de 12 m²');
    await userEvent.selectOptions(screen.getByLabelText('Famille de créature'), 'objet-mecanique');
    await userEvent.selectOptions(screen.getByLabelText('Registre'), 'noble');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    act(() => lastOverlayProps!.onError('Quota épuisé'));

    expect(screen.getByRole('alert')).toHaveTextContent('Quota épuisé');
    expect(screen.getByLabelText('Titre du projet')).toHaveValue('Monter une cuisine');
    expect(screen.getByLabelText('Catégorie')).toHaveValue('Tech');
    expect(screen.getByLabelText('Rareté (forcée)')).toHaveValue('LR');
    expect(screen.getByLabelText('Durée estimée (heures)')).toHaveValue(3);
    expect(screen.getByLabelText('Commentaire (contexte)')).toHaveValue('Cuisine de 12 m²');
    expect(screen.getByLabelText('Famille de créature')).toHaveValue('objet-mecanique');
    expect(screen.getByLabelText('Registre')).toHaveValue('noble');
  });
});
