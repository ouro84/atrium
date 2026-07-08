// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import LoginPage from './page';

const signInWithPassword = vi.fn();
const push = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      signInWithPassword,
      resetPasswordForEmail: vi.fn(),
    },
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('LoginPage', () => {
  it('affiche les champs email et mot de passe', () => {
    render(<LoginPage />);
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Mot de passe')).toBeInTheDocument();
  });

  it('affiche une erreur sur identifiants invalides', async () => {
    signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    render(<LoginPage />);
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Mot de passe'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Identifiants invalides.');
    expect(push).not.toHaveBeenCalled();
  });

  it('redirige vers /exposition sur succès', async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    render(<LoginPage />);
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Mot de passe'), 'good');
    await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(push).toHaveBeenCalledWith('/exposition');
  });

  it('bascule vers le mode mot de passe oublié', async () => {
    render(<LoginPage />);
    await userEvent.click(screen.getByRole('button', { name: 'Mot de passe oublié ?' }));
    expect(screen.queryByLabelText('Mot de passe')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Envoyer le lien' })).toBeInTheDocument();
  });

  it('affiche le logo au-dessus du titre', () => {
    render(<LoginPage />);
    expect(screen.getByTestId('logo')).toBeInTheDocument();
  });
});
