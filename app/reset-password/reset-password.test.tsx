// @vitest-environment jsdom
// app/reset-password/reset-password.test.tsx
// Garde de soumission (#187) : le bouton « Définir le mot de passe » soumet le
// formulaire (type="submit" explicite, requis par la primitive Button).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import ResetPasswordPage from './page';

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

describe('ResetPasswordPage', () => {
  it('le clic sur « Définir le mot de passe » soumet, puis redirige vers /exposition', async () => {
    updateUser.mockResolvedValue({ error: null });
    render(<ResetPasswordPage />);
    await userEvent.type(screen.getByLabelText('Mot de passe'), 'motdepasse1');
    await userEvent.click(screen.getByRole('button', { name: 'Définir le mot de passe' }));
    expect(updateUser).toHaveBeenCalledWith({ password: 'motdepasse1' });
    expect(push).toHaveBeenCalledWith('/exposition');
  });

  it('erreur Supabase : message affiché, pas de redirection', async () => {
    updateUser.mockResolvedValue({ error: { message: 'expired' } });
    render(<ResetPasswordPage />);
    await userEvent.type(screen.getByLabelText('Mot de passe'), 'motdepasse1');
    await userEvent.click(screen.getByRole('button', { name: 'Définir le mot de passe' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de mettre à jour le mot de passe');
    expect(push).not.toHaveBeenCalled();
  });
});
