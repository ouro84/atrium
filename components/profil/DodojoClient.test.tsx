// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/dodojo-actions', () => ({
  connectDodojo: vi.fn(),
  disconnectDodojo: vi.fn(),
  syncDodojoNow: vi.fn(),
}));

import { DodojoClient } from './DodojoClient';
import { isPrimary } from './test-helpers';
import { connectDodojo, disconnectDodojo, syncDodojoNow } from '@/lib/dodojo-actions';

const URL_DODOJO = 'https://dodojo.vercel.app';

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('DodojoClient — état absent', () => {
  it('bouton Connecter, texte d’aide et lien vers Dodojo', () => {
    render(<DodojoClient status="absent" oauthError={false} dodojoUrl={URL_DODOJO} />);
    expect(screen.getByRole('button', { name: 'Connecter Dodojo' })).toBeInTheDocument();
    expect(screen.getByText(/Connecte-toi d'abord à Dodojo dans ce navigateur, puis reviens ici\./)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Ouvrir Dodojo' });
    expect(link).toHaveAttribute('href', URL_DODOJO);
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('button', { name: 'Déconnecter' })).not.toBeInTheDocument();
  });

  it('clic → navigue vers l’URL d’autorisation', async () => {
    vi.mocked(connectDodojo).mockResolvedValue({ url: 'https://dodojo.vercel.app/oauth/authorize?x=1' });
    const navigate = vi.fn();
    render(<DodojoClient status="absent" oauthError={false} dodojoUrl={URL_DODOJO} navigate={navigate} />);
    await userEvent.click(screen.getByRole('button', { name: 'Connecter Dodojo' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('https://dodojo.vercel.app/oauth/authorize?x=1'));
  });

  it('échec de connexion → alerte, pas de navigation', async () => {
    vi.mocked(connectDodojo).mockResolvedValue({ error: 'Connexion à Dodojo annulée ou impossible.' });
    const navigate = vi.fn();
    render(<DodojoClient status="absent" oauthError={false} dodojoUrl={URL_DODOJO} navigate={navigate} />);
    await userEvent.click(screen.getByRole('button', { name: 'Connecter Dodojo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Connexion à Dodojo annulée ou impossible.');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('retour OAuth en erreur → alerte affichée d’emblée', () => {
    render(<DodojoClient status="absent" oauthError dodojoUrl={URL_DODOJO} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Connexion à Dodojo annulée ou impossible.');
  });
});

describe('DodojoClient — état à reconnecter', () => {
  it('message d’expiration et bouton Reconnecter qui relance le flux', async () => {
    vi.mocked(connectDodojo).mockResolvedValue({ url: 'https://dodojo.vercel.app/oauth/authorize?y=2' });
    const navigate = vi.fn();
    render(<DodojoClient status="reconnect" oauthError={false} dodojoUrl={URL_DODOJO} navigate={navigate} />);
    expect(screen.getByText('Connexion Dodojo expirée.')).toBeInTheDocument();
    expect(screen.getByText(/Connecte-toi d'abord à Dodojo/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reconnecter' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('https://dodojo.vercel.app/oauth/authorize?y=2'));
  });
});

describe('DodojoClient — état connecté', () => {
  it('Déconnecter ouvre la confirmation ; Annuler ne déconnecte pas', async () => {
    render(<DodojoClient status="connected" oauthError={false} dodojoUrl={URL_DODOJO} />);
    expect(screen.getByText('Connecté à Dodojo.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Déconnecter' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Déconnecter Dodojo ?');
    expect(dialog).toHaveTextContent("Les tâches déjà envoyées restent dans Dodojo. La synchronisation s'arrête.");
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(disconnectDodojo).not.toHaveBeenCalled();
  });

  it('confirmation → disconnectDodojo', async () => {
    vi.mocked(disconnectDodojo).mockResolvedValue({});
    render(<DodojoClient status="connected" oauthError={false} dodojoUrl={URL_DODOJO} />);
    await userEvent.click(screen.getByRole('button', { name: 'Déconnecter' }));
    const confirm = screen.getAllByRole('button', { name: 'Déconnecter' }).at(-1);
    await userEvent.click(confirm!);
    await waitFor(() => expect(disconnectDodojo).toHaveBeenCalledTimes(1));
  });

  it('déconnexion en échec → alerte', async () => {
    vi.mocked(disconnectDodojo).mockResolvedValue({ error: 'Erreur base de données' });
    render(<DodojoClient status="connected" oauthError={false} dodojoUrl={URL_DODOJO} />);
    await userEvent.click(screen.getByRole('button', { name: 'Déconnecter' }));
    await userEvent.click(screen.getAllByRole('button', { name: 'Déconnecter' }).at(-1)!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
  });
});

describe('DodojoClient — Synchroniser maintenant', () => {
  it('connecté : bouton présent, message de résultat en role=status', async () => {
    vi.mocked(syncDodojoNow).mockResolvedValue({ ok: true, message: '2 élément(s) coché(s)' });
    render(<DodojoClient status="connected" oauthError={false} dodojoUrl={URL_DODOJO} />);
    await userEvent.click(screen.getByRole('button', { name: 'Synchroniser maintenant' }));
    expect(await screen.findByRole('status')).toHaveTextContent('2 élément(s) coché(s)');
  });

  it('échec → alerte', async () => {
    vi.mocked(syncDodojoNow).mockResolvedValue({ ok: false, message: 'Synchronisation impossible — réessaie plus tard.' });
    render(<DodojoClient status="connected" oauthError={false} dodojoUrl={URL_DODOJO} />);
    await userEvent.click(screen.getByRole('button', { name: 'Synchroniser maintenant' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Synchronisation impossible — réessaie plus tard.');
  });

  it('déconnexion confirmée : efface le message de synchro précédent', async () => {
    vi.mocked(syncDodojoNow).mockResolvedValue({ ok: true, message: '2 élément(s) coché(s)' });
    vi.mocked(disconnectDodojo).mockResolvedValue({});
    render(<DodojoClient status="connected" oauthError={false} dodojoUrl={URL_DODOJO} />);
    await userEvent.click(screen.getByRole('button', { name: 'Synchroniser maintenant' }));
    expect(await screen.findByRole('status')).toHaveTextContent('2 élément(s) coché(s)');
    await userEvent.click(screen.getByRole('button', { name: 'Déconnecter' }));
    await userEvent.click(screen.getAllByRole('button', { name: 'Déconnecter' }).at(-1)!);
    await waitFor(() => expect(disconnectDodojo).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });

  it('absent ou à reconnecter : pas de bouton', () => {
    render(<DodojoClient status="absent" oauthError={false} dodojoUrl={URL_DODOJO} />);
    expect(screen.queryByRole('button', { name: 'Synchroniser maintenant' })).not.toBeInTheDocument();
  });
});

describe('DodojoClient — feuillet (#196, PR 5)', () => {
  it('connecté : « Synchroniser maintenant » est le seul bouton primaire', () => {
    render(<DodojoClient status="connected" oauthError={false} dodojoUrl={URL_DODOJO} />);
    expect(screen.getByText('Connecté à Dodojo.')).toBeInTheDocument();
    expect(screen.getAllByRole('button').filter(isPrimary).map(b => b.textContent)).toEqual([
      'Synchroniser maintenant',
    ]);
  });

  it('absent : la phrase d’aide de l’intro n’est plus répétée, « Connecter Dodojo » reste le seul primaire', () => {
    render(<DodojoClient status="absent" oauthError={false} dodojoUrl={URL_DODOJO} />);
    expect(screen.queryByText(/Envoie tes quêtes dans Dodojo/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('button').filter(isPrimary).map(b => b.textContent)).toEqual(['Connecter Dodojo']);
  });

  it('une erreur à très long mot passe à la ligne sans élargir le feuillet', async () => {
    vi.mocked(connectDodojo).mockResolvedValue({ error: 'x'.repeat(80) });
    render(<DodojoClient status="absent" oauthError={false} dodojoUrl={URL_DODOJO} />);
    await userEvent.click(screen.getByRole('button', { name: 'Connecter Dodojo' }));
    expect((await screen.findByRole('alert')).className).toContain('[overflow-wrap:anywhere]');
  });
});
