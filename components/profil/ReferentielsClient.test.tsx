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
import { isPrimary } from './test-helpers';
import { createCategory, toggleCategoryActive, deleteCategory } from '@/lib/referentiels-actions';
import type { Category } from '@/types';

const CATEGORIES: Category[] = [
  { id: 'cat-1', user_id: 'user-1', name: 'Bricolage', element: 'EARTH', is_active: true },
  { id: 'cat-2', user_id: 'user-1', name: 'Peinture', element: 'WATER', is_active: false },
];

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => cleanup());

describe('ReferentielsClient — liste (#196)', () => {
  it('liste, pas de tableau', () => {
    render(<ReferentielsClient initialCategories={CATEGORIES} />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Catégories' })).toBeInTheDocument();
  });

  it('affiche chaque catégorie dans son propre élément', () => {
    render(<ReferentielsClient initialCategories={CATEGORIES} />);
    const items = within(screen.getByRole('list', { name: 'Catégories' })).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText('Bricolage')).toBeInTheDocument();
    expect(within(items[1]).getByText('Peinture')).toBeInTheDocument();
  });

  it('chaque catégorie a un interrupteur « active » qui reflète is_active', () => {
    render(<ReferentielsClient initialCategories={CATEGORIES} />);
    expect(screen.getByRole('switch', { name: 'Bricolage active' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: 'Peinture active' })).toHaveAttribute('aria-checked', 'false');
  });

  it('cliquer l’interrupteur appelle toggleCategoryActive avec la valeur inverse', async () => {
    (toggleCategoryActive as unknown as Mock).mockResolvedValue({});
    render(<ReferentielsClient initialCategories={CATEGORIES} />);
    await userEvent.click(screen.getByRole('switch', { name: 'Bricolage active' }));
    expect(toggleCategoryActive).toHaveBeenCalledWith('cat-1', false);
  });

  it('l’interrupteur se commande au clavier (Espace et Entrée)', async () => {
    (toggleCategoryActive as unknown as Mock).mockResolvedValue({});
    render(<ReferentielsClient initialCategories={CATEGORIES} />);
    const sw = screen.getByRole('switch', { name: 'Peinture active' });
    sw.focus();
    await userEvent.keyboard(' ');
    await userEvent.keyboard('{Enter}');
    expect(toggleCategoryActive).toHaveBeenCalledTimes(2);
    expect(toggleCategoryActive).toHaveBeenCalledWith('cat-2', true);
  });

  it('pastille de type : libellé lisible, aplat + -ink', () => {
    render(<ReferentielsClient initialCategories={CATEGORIES} />);
    const list = screen.getByRole('list', { name: 'Catégories' });
    const chip = within(list).getByText('Terre').closest('[data-type-chip]');
    expect(chip?.className).toContain('bg-type-earth');
    expect(chip?.className).toContain('text-type-earth-ink');
  });

  it('catégorie inactive : nom en texte atténué', () => {
    render(<ReferentielsClient initialCategories={CATEGORIES} />);
    expect(screen.getByText('Peinture').className).toContain('text-muted');
    expect(screen.getByText('Bricolage').className).not.toContain('text-muted');
  });

  it('« Ajouter » est le seul bouton primaire de la section', () => {
    render(<ReferentielsClient initialCategories={CATEGORIES} />);
    const primaries = screen.getAllByRole('button').filter(isPrimary);
    expect(primaries.map(b => b.textContent)).toEqual(['Ajouter']);
  });

  it('intro « N actives sur M »', () => {
    render(<ReferentielsClient initialCategories={CATEGORIES} />);
    expect(screen.getByText('1 active sur 2')).toBeInTheDocument();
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

describe('ReferentielsClient — cas limites (#196, PR 5)', () => {
  it('compte sans catégorie : phrase d’état vide, pas de liste, formulaire d’ajout utilisable', () => {
    render(<ReferentielsClient initialCategories={[]} />);
    expect(screen.getByText('Aucune catégorie pour l’instant.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Catégories' })).not.toBeInTheDocument();
    expect(screen.queryByText(/actives? sur/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Nom')).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeEnabled();
  });

  it('un nom de 60 caractères sans espace passe à la ligne (min-w-0 break-words)', () => {
    const name = 'B'.repeat(60);
    render(<ReferentielsClient initialCategories={[{ ...CATEGORIES[0], name }]} />);
    const node = screen.getByText(name);
    expect(node).toHaveClass('min-w-0', 'break-words');
  });

  it('suppression : nom accessible « Supprimer <nom> », icône masquée, cible 44 x 44', () => {
    render(<ReferentielsClient initialCategories={CATEGORIES} />);
    const button = screen.getByRole('button', { name: 'Supprimer Bricolage' });
    expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(button.textContent).toBe('');
    expect(button).toHaveClass('min-h-11', 'min-w-11');
  });
});
