// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { LoginBillet } from './LoginBillet';

const signInWithPassword = vi.fn();
const resetPasswordForEmail = vi.fn();
const push = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { signInWithPassword, resetPasswordForEmail } }),
}));

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

async function fillAndSubmit(password = 'secret') {
  await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
  await userEvent.type(screen.getByLabelText('Mot de passe'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
}

describe('LoginBillet', () => {
  it('(a) pendant la connexion : bouton désactivé et occupé, talon détaché et composté', async () => {
    signInWithPassword.mockReturnValue(new Promise(() => {}));
    const { container } = render(<LoginBillet />);
    await fillAndSubmit();
    const button = await screen.findByRole('button', { name: 'Patiente…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelector('div[class*="_ticket_"]')!.className).toMatch(/_torn_/);
    expect(screen.getByText('COMPOSTÉ')).toBeInTheDocument();
  });

  it('(b) succès : push puis refresh, le bouton reste désactivé (pas de retour en arrière visuel)', async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    render(<LoginBillet />);
    await fillAndSubmit();
    await waitFor(() => expect(push).toHaveBeenCalledWith('/exposition'));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Patiente…' })).toBeDisabled();
  });

  it('(c) erreur : un seul role=alert, champs invalides décrits par l’alerte, talon recollé', async () => {
    signInWithPassword.mockResolvedValue({ error: { message: 'bad' } });
    const { container } = render(<LoginBillet />);
    await fillAndSubmit('wrong');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Identifiants invalides.');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    for (const label of ['Email', 'Mot de passe']) {
      const field = screen.getByLabelText(label);
      expect(field).toHaveAttribute('aria-invalid', 'true');
      expect(field).toHaveAttribute('aria-describedby', alert.id);
    }
    expect(container.querySelector('div[class*="_ticket_"]')!.className).not.toMatch(/_torn_/);
    expect(push).not.toHaveBeenCalled();
  });

  it('(d) « Mot de passe oublié ? » : le focus va sur le titre « Retrouver l’accès »', async () => {
    render(<LoginBillet />);
    await userEvent.click(screen.getByRole('button', { name: 'Mot de passe oublié ?' }));
    const heading = screen.getByRole('heading', { name: 'Retrouver l’accès' });
    expect(document.activeElement).toBe(heading);
    expect(screen.queryByLabelText('Mot de passe')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Envoyer le lien' })).toHaveAttribute('type', 'submit');
  });

  it('(e) lien envoyé : vue « sent » avec role=status, tampon ENVOYÉ, retour à la connexion', async () => {
    resetPasswordForEmail.mockResolvedValue({ error: null });
    render(<LoginBillet />);
    await userEvent.click(screen.getByRole('button', { name: 'Mot de passe oublié ?' }));
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer le lien' }));
    expect(resetPasswordForEmail).toHaveBeenCalledWith(
      'a@b.co',
      expect.objectContaining({ redirectTo: expect.stringContaining('/auth/confirm?next=/reset-password') }),
    );
    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('Si un compte existe, un email de réinitialisation a été envoyé.');
    expect(screen.getByText('ENVOYÉ')).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Lien envoyé' }));

    await userEvent.click(screen.getByRole('button', { name: 'Retour à la connexion' }));
    expect(screen.getByRole('heading', { name: 'Se connecter' })).toBeInTheDocument();
  });

  it('(f) envoi en erreur : un seul role=alert', async () => {
    resetPasswordForEmail.mockResolvedValue({ error: { message: 'smtp' } });
    render(<LoginBillet />);
    await userEvent.click(screen.getByRole('button', { name: 'Mot de passe oublié ?' }));
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer le lien' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible d\'envoyer l\'email de réinitialisation.');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('(g) « Se connecter » est un bouton de soumission explicite', () => {
    render(<LoginBillet />);
    expect(screen.getByRole('button', { name: 'Se connecter' })).toHaveAttribute('type', 'submit');
    expect(screen.getByRole('button', { name: 'Mot de passe oublié ?' })).toHaveAttribute('type', 'button');
  });

  it('un seul titre de niveau 1 : « Se connecter »', () => {
    render(<LoginBillet />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Se connecter' })).toBeInTheDocument();
  });
});
