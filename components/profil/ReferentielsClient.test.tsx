// components/profil/ReferentielsClient.test.tsx
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach, type Mock } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/referentiels-actions', () => ({
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  toggleCategoryActive: vi.fn(),
  deleteCategory: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { ReferentielsClient } from './ReferentielsClient';
import { createCategory, toggleCategoryActive, deleteCategory } from '@/lib/referentiels-actions';
import type { Category } from '@/types';

const CATEGORIES: Category[] = [
  { id: 'cat-1', user_id: 'user-1', name: 'Bricolage', element: 'EARTH', is_active: true },
  { id: 'cat-2', user_id: 'user-1', name: 'Menuiserie', element: 'EARTH', is_active: false },
];

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => cleanup());

describe('ReferentielsClient — liste', () => {
  it('affiche chaque catégorie avec son élément et son statut', () => {
    render(<ReferentielsClient initialCategories={CATEGORIES} />);
    expect(screen.getByText('Bricolage')).toBeInTheDocument();
    expect(screen.getByText('Menuiserie')).toBeInTheDocument();
    // TYPE_LABELS.EARTH apparaît aussi comme <option> du select d'ajout : scope au tableau.
    expect(screen.getAllByRole('cell', { name: 'Terre' }).length).toBe(2);
  });
});

describe('ReferentielsClient — ajout', () => {
  it('soumet createCategory avec le nom et l’élément saisis', async () => {
    (createCategory as unknown as Mock).mockResolvedValue({});
    render(<ReferentielsClient initialCategories={[]} />);

    await userEvent.type(screen.getByLabelText('Nom'), 'Couture');
    await userEvent.selectOptions(screen.getByLabelText('Élément'), 'PLANT');
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }));

    expect(createCategory).toHaveBeenCalledWith('Couture', 'PLANT');
  });

  it('affiche l’erreur retournée par createCategory', async () => {
    (createCategory as unknown as Mock).mockResolvedValue({ error: 'Ce nom existe déjà' });
    render(<ReferentielsClient initialCategories={[]} />);

    await userEvent.type(screen.getByLabelText('Nom'), 'Tech');
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ce nom existe déjà');
  });
});

describe('ReferentielsClient — actions par ligne', () => {
  it('active/désactive via toggleCategoryActive', async () => {
    (toggleCategoryActive as unknown as Mock).mockResolvedValue({});
    render(<ReferentielsClient initialCategories={CATEGORIES} />);

    await userEvent.click(screen.getByRole('button', { name: 'Désactiver Bricolage' }));

    expect(toggleCategoryActive).toHaveBeenCalledWith('cat-1', false);
  });

  it('D7 (#156) : Supprimer ouvre une confirmation, rien n’est supprimé avant validation', async () => {
    render(<ReferentielsClient initialCategories={CATEGORIES} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Bricolage' }));

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Supprimer la catégorie « Bricolage » ?');
    expect(dialog).toHaveTextContent(
      'Les cartes existantes gardent leur élément, mais ne pourront plus être régénérées.'
    );
    expect(deleteCategory).not.toHaveBeenCalled();
  });

  it('D7 (#156) : annuler la confirmation ne supprime rien', async () => {
    render(<ReferentielsClient initialCategories={CATEGORIES} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Bricolage' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(deleteCategory).not.toHaveBeenCalled();
  });

  it('confirmer → supprime via deleteCategory', async () => {
    (deleteCategory as unknown as Mock).mockResolvedValue({});
    render(<ReferentielsClient initialCategories={CATEGORIES} />);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Bricolage' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }));

    expect(deleteCategory).toHaveBeenCalledWith('cat-1');
  });
});
