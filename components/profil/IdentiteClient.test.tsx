// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach, type Mock } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/profile-actions', () => ({
  updateProfile: vi.fn(),
  updatePassword: vi.fn(),
}));

import { IdentiteClient } from './IdentiteClient';
import { updateProfile, updatePassword } from '@/lib/profile-actions';

const PROPS = {
  email: 'jean.dupont@test.local',
  createdAt: '2026-01-15T00:00:00.000Z',
  firstName: 'Jean',
  lastName: 'Dupont',
  archivedCount: 3,
  activeCategoriesCount: 10,
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => cleanup());

describe('IdentiteClient — affichage', () => {
  it('I-01 : affiche les initiales, l’email et les stats', () => {
    render(<IdentiteClient {...PROPS} />);
    expect(screen.getByText('JD')).toBeInTheDocument();
    expect(screen.getByText('jean.dupont@test.local')).toBeInTheDocument();
    expect(screen.getByText(/3/)).toBeInTheDocument();
    expect(screen.getByText(/10/)).toBeInTheDocument();
  });
});

describe('IdentiteClient — formulaire identité', () => {
  it('I-02 : soumet updateProfile avec prénom/nom modifiés', async () => {
    (updateProfile as unknown as Mock).mockResolvedValue({});
    render(<IdentiteClient {...PROPS} />);

    const prenom = screen.getByLabelText('Prénom');
    await userEvent.clear(prenom);
    await userEvent.type(prenom, 'Jeanne');
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(updateProfile).toHaveBeenCalledWith('Jeanne', 'Dupont');
  });

  it('I-03 : affiche l’erreur retournée par updateProfile', async () => {
    (updateProfile as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    render(<IdentiteClient {...PROPS} />);

    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
  });
});

describe('IdentiteClient — formulaire mot de passe', () => {
  it('I-04 : soumet updatePassword avec le mdp et sa confirmation', async () => {
    (updatePassword as unknown as Mock).mockResolvedValue({});
    render(<IdentiteClient {...PROPS} />);

    await userEvent.type(screen.getByLabelText('Nouveau mot de passe'), 'nouveaumdp123');
    await userEvent.type(screen.getByLabelText('Confirmer le mot de passe'), 'nouveaumdp123');
    await userEvent.click(screen.getByRole('button', { name: 'Changer le mot de passe' }));

    expect(updatePassword).toHaveBeenCalledWith('nouveaumdp123', 'nouveaumdp123');
  });

  it('I-05 : affiche l’erreur retournée par updatePassword', async () => {
    (updatePassword as unknown as Mock).mockResolvedValue({ error: 'La confirmation ne correspond pas' });
    render(<IdentiteClient {...PROPS} />);

    await userEvent.type(screen.getByLabelText('Nouveau mot de passe'), 'a');
    await userEvent.type(screen.getByLabelText('Confirmer le mot de passe'), 'b');
    await userEvent.click(screen.getByRole('button', { name: 'Changer le mot de passe' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('La confirmation ne correspond pas');
  });
});
