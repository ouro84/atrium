// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { ResetBillet } from './ResetBillet';
import ResetPasswordPage from '@/app/reset-password/page';

const updateUser = vi.fn();
const push = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { updateUser } }),
}));

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('ResetBillet', () => {
  it('(a) la page porte un seul logo (celui du vestibule)', () => {
    render(<ResetPasswordPage />);
    expect(screen.getAllByTestId('logo')).toHaveLength(1);
  });

  it('(b) lien de retour vers /login', () => {
    render(<ResetBillet />);
    expect(screen.getByRole('link', { name: 'Retour à la connexion' })).toHaveAttribute('href', '/login');
  });

  it('(c) champ : 8 caractères minimum, nouveau mot de passe, décrit par son aide', () => {
    render(<ResetBillet />);
    const field = screen.getByLabelText('Mot de passe');
    expect(field).toHaveAttribute('minlength', '8');
    expect(field).toHaveAttribute('type', 'password');
    expect(field).toHaveAttribute('autocomplete', 'new-password');
    expect(field).toBeRequired();
    const hint = screen.getByText('8 caractères minimum.');
    expect(field.getAttribute('aria-describedby')!.split(' ')).toContain(hint.id);
  });

  it('(d) le bouton est un bouton de soumission explicite', () => {
    render(<ResetBillet />);
    expect(screen.getByRole('button', { name: 'Définir le mot de passe' })).toHaveAttribute('type', 'submit');
  });

  it('(e) erreur Supabase : une seule alerte, champ invalide, pas de redirection, tampon DUPLICATA gardé', async () => {
    updateUser.mockResolvedValue({ error: { message: 'expired' } });
    render(<ResetBillet />);
    await userEvent.type(screen.getByLabelText('Mot de passe'), 'motdepasse1');
    await userEvent.click(screen.getByRole('button', { name: 'Définir le mot de passe' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Impossible de mettre à jour le mot de passe. Le lien a peut-être expiré.');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    const field = screen.getByLabelText('Mot de passe');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field.getAttribute('aria-describedby')!.split(' ')).toContain(alert.id);
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByText('DUPLICATA')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Définir le mot de passe' })).toBeEnabled();
  });

  it('succès : redirection vers /exposition et le bouton reste désactivé', async () => {
    updateUser.mockResolvedValue({ error: null });
    render(<ResetBillet />);
    await userEvent.type(screen.getByLabelText('Mot de passe'), 'motdepasse1');
    await userEvent.click(screen.getByRole('button', { name: 'Définir le mot de passe' }));
    expect(updateUser).toHaveBeenCalledWith({ password: 'motdepasse1' });
    expect(push).toHaveBeenCalledWith('/exposition');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Enregistrement…' })).toBeDisabled();
  });

  it('(f) titre « Nouveau mot de passe » et tampon DUPLICATA', () => {
    render(<ResetBillet />);
    expect(screen.getByRole('heading', { level: 1, name: 'Nouveau mot de passe' })).toBeInTheDocument();
    expect(screen.getByText('DUPLICATA')).toBeInTheDocument();
  });
});
