// @vitest-environment jsdom
// app/login/login.a11y.test.tsx
// Accessibilité formulaire login (N-03) + soumission réelle du reset (C-05).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import LoginPage from './page';

const signInWithPassword = vi.fn();
const resetPasswordForEmail = vi.fn();
const push = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { signInWithPassword, resetPasswordForEmail },
  }),
}));

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('LoginPage — a11y (N-03)', () => {
  it('champ email : type email, requis, autocomplete', () => {
    render(<LoginPage />);
    const email = screen.getByLabelText('Email');
    expect(email).toHaveAttribute('type', 'email');
    expect(email).toBeRequired();
    expect(email).toHaveAttribute('autocomplete', 'email');
  });

  it('champ mot de passe : type password, requis', () => {
    render(<LoginPage />);
    const pwd = screen.getByLabelText('Mot de passe');
    expect(pwd).toHaveAttribute('type', 'password');
    expect(pwd).toBeRequired();
  });

  it('boutons accessibles : submit « Se connecter » + bascule « Mot de passe oublié ? »', () => {
    render(<LoginPage />);
    expect(screen.getByRole('button', { name: 'Se connecter' })).toHaveAttribute('type', 'submit');
    expect(screen.getByRole('button', { name: 'Mot de passe oublié ?' })).toHaveAttribute('type', 'button');
  });

  it('l’erreur d’identifiants est annoncée via role=alert', async () => {
    signInWithPassword.mockResolvedValue({ error: { message: 'bad' } });
    render(<LoginPage />);
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Mot de passe'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('LoginPage — soumission reset (C-05)', () => {
  it('mode oublié : envoie le lien via resetPasswordForEmail + notice role=status', async () => {
    resetPasswordForEmail.mockResolvedValue({ error: null });
    render(<LoginPage />);

    await userEvent.click(screen.getByRole('button', { name: 'Mot de passe oublié ?' }));
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer le lien' }));

    expect(resetPasswordForEmail).toHaveBeenCalledWith(
      'a@b.co',
      expect.objectContaining({ redirectTo: expect.stringContaining('/auth/confirm?next=/reset-password') })
    );
    expect(await screen.findByRole('status')).toBeInTheDocument();
  });

  it('erreur d’envoi → role=alert', async () => {
    resetPasswordForEmail.mockResolvedValue({ error: { message: 'smtp' } });
    render(<LoginPage />);
    await userEvent.click(screen.getByRole('button', { name: 'Mot de passe oublié ?' }));
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer le lien' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
