// components/atelier/AtelierForm.test.tsx
// @vitest-environment jsdom
// Formulaire avancé (issue #20) + catégories dynamiques (issue #35) : section
// repliée par défaut, champs facultatifs, payload envoyé à /api/generate,
// select catégorie alimenté par les props (plus de CATEGORIES hardcodé).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { AtelierForm } from './AtelierForm';
import type { Category } from '@/types';

const CATEGORIES: Category[] = [
  { id: 'cat-1', user_id: 'user-1', name: 'Bricolage', element: 'EARTH', is_active: true },
  { id: 'cat-2', user_id: 'user-1', name: 'Tech', element: 'LIGHTNING', is_active: true },
];

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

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

  it('parcours nominal : titre + catégorie seuls (aucun champ avancé)', async () => {
    const fetchMock = mockFetchOk();
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(bodyOf(fetchMock)).toEqual({ title: 'Etagère', category: 'Bricolage' });
    expect(push).toHaveBeenCalledWith('/reserve');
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

  it('affiche l’erreur retournée par l’API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'Rareté invalide' }),
    }));
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'X');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Tech');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Rareté invalide');
    expect(push).not.toHaveBeenCalled();
  });

  it('Exposition non pleine (status HAND retourné) → redirige vers /exposition (issue #104)', async () => {
    mockFetchOk('HAND');
    render(<AtelierForm categories={CATEGORIES} />);

    await userEvent.type(screen.getByLabelText('Titre du projet'), 'Etagère');
    await userEvent.selectOptions(screen.getByLabelText('Catégorie'), 'Bricolage');
    await userEvent.click(screen.getByRole('button', { name: 'Invoquer la carte' }));

    expect(push).toHaveBeenCalledWith('/exposition');
  });
});
