// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/dodojo-send-actions', () => ({ sendToDodojo: vi.fn() }));

import { DodojoSendMenu } from './DodojoSendMenu';
import { isQuestSendingToDodojo } from './useDodojoSend';
import { sendToDodojo } from '@/lib/dodojo-send-actions';
import { ToastProvider } from '@/components/ui/ToastProvider';

const sendMock = vi.mocked(sendToDodojo);
const BASE = {
  cardId: 'card-1',
  target: { kind: 'quest' as const, questId: 'q1' },
  label: 'Poser le carrelage',
  status: 'connected' as const,
  sent: false,
  sentAt: null,
  dodojoUrl: 'https://dodojo.vercel.app',
};

function renderMenu(props: Partial<React.ComponentProps<typeof DodojoSendMenu>> = {}) {
  const navigate = vi.fn();
  const openExternal = vi.fn();
  render(
    <ToastProvider>
      <DodojoSendMenu {...BASE} navigate={navigate} openExternal={openExternal} {...props} />
    </ToastProvider>
  );
  return { navigate, openExternal };
}

async function openMenu() {
  await userEvent.click(screen.getByRole('button', { name: 'Actions : Poser le carrelage' }));
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('DodojoSendMenu', () => {
  it('ouvre un menu avec « Envoyer vers Dodojo », focus sur l’entrée', async () => {
    renderMenu();
    const trigger = screen.getByRole('button', { name: 'Actions : Poser le carrelage' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await openMenu();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' })).toHaveFocus();
  });

  it('Échap ferme le menu et rend le focus au bouton', async () => {
    renderMenu();
    await openMenu();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toHaveFocus();
  });

  it('succès → toast « Envoyé dans Dodojo » avec « Ouvrir Dodojo »', async () => {
    sendMock.mockResolvedValue({ ok: true, sent: 1 });
    const { openExternal } = renderMenu();
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(sendMock).toHaveBeenCalledWith('card-1', { kind: 'quest', questId: 'q1' }, 'send');
    expect(await screen.findByRole('status')).toHaveTextContent('Envoyé dans Dodojo');
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir Dodojo' }));
    expect(openExternal).toHaveBeenCalledWith('https://dodojo.vercel.app');
  });

  it('envoi partiel → message et « Réessayer » qui relance en mode send', async () => {
    sendMock
      .mockResolvedValueOnce({ ok: false, sent: 1, total: 3, error: 'Envoi partiel (1/3) — réessayer' })
      .mockResolvedValueOnce({ ok: true, sent: 2 });
    renderMenu();
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Envoi partiel (1/3) — réessayer');
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(sendMock).toHaveBeenCalledTimes(2));
    expect(sendMock.mock.calls[1][2]).toBe('send');
  });

  it('échec sans tâche créée → message seul, sans action', async () => {
    sendMock.mockResolvedValue({ ok: false, sent: 0, total: 1, error: 'Envoi vers Dodojo impossible — réessaie plus tard.' });
    renderMenu();
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    const toast = await screen.findByRole('status');
    expect(toast).toHaveTextContent('Envoi vers Dodojo impossible — réessaie plus tard.');
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument();
  });

  it('action qui rejette (réseau) → message d’échec', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    sendMock.mockRejectedValue(new Error('network'));
    renderMenu();
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Envoi vers Dodojo impossible — réessaie plus tard.');
  });

  it('bouton ⋯ désactivé pendant l’envoi (pas de double envoi)', async () => {
    let resolve: (value: { ok: true; sent: number }) => void = () => {};
    sendMock.mockReturnValue(new Promise(r => { resolve = r; }));
    renderMenu();
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toBeDisabled();
    resolve({ ok: true, sent: 1 });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toBeEnabled());
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('« Réessayer » ignoré tant qu’un envoi est en cours (pas de doublon)', async () => {
    let resolve: (value: { ok: true; sent: number }) => void = () => {};
    sendMock
      .mockResolvedValueOnce({ ok: false, sent: 1, total: 3, error: 'Envoi partiel (1/3) — réessayer' })
      .mockReturnValueOnce(new Promise(r => { resolve = r; }));
    renderMenu();
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    const retry = await screen.findByRole('button', { name: 'Réessayer' });
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(sendMock).toHaveBeenCalledTimes(2);
    await userEvent.click(retry);
    expect(sendMock).toHaveBeenCalledTimes(2);
    expect(await screen.findByText('Un envoi vers Dodojo est déjà en cours pour cette quête.')).toBeInTheDocument();
    resolve({ ok: true, sent: 1 });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toBeEnabled());
  });

  it('envoi de quête en cours → l’envoi de sa sous-étape est refusé (pas de doublon)', async () => {
    let resolve: (value: { ok: true; sent: number }) => void = () => {};
    sendMock.mockReturnValue(new Promise(r => { resolve = r; }));
    render(
      <ToastProvider>
        <DodojoSendMenu {...BASE} target={{ kind: 'quest', questId: 'q-cross' }} label="Quête" />
        <DodojoSendMenu {...BASE} target={{ kind: 'step', questId: 'q-cross', stepId: 's1' }} label="Étape" />
      </ToastProvider>
    );
    await userEvent.click(screen.getByRole('button', { name: 'Actions : Quête' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Actions : Étape' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('status')).toHaveTextContent('Un envoi vers Dodojo est déjà en cours pour cette quête.');
    resolve({ ok: true, sent: 1 });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions : Quête' })).toBeEnabled());
  });

  it('déjà envoyé → « Renvoyer vers Dodojo » avec confirmation datée', async () => {
    sendMock.mockResolvedValue({ ok: true, sent: 1 });
    renderMenu({ sent: true, sentAt: '2026-10-15T08:00:00.000Z' });
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Renvoyer vers Dodojo' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Renvoyer vers Dodojo ?');
    expect(dialog).toHaveTextContent(
      'Déjà envoyé le 15 octobre 2026. Un nouvel envoi crée un doublon, que Dodojo ne permet pas de supprimer.'
    );
    expect(sendMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Renvoyer' }));
    await waitFor(() => expect(sendMock).toHaveBeenCalledWith('card-1', { kind: 'quest', questId: 'q1' }, 'resend'));
  });

  it('renvoi annulé → aucun envoi', async () => {
    renderMenu({ sent: true, sentAt: '2026-10-15T08:00:00.000Z' });
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Renvoyer vers Dodojo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('renvoi annulé → le focus revient au bouton « Actions »', async () => {
    renderMenu({ sent: true, sentAt: '2026-10-15T08:00:00.000Z' });
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Renvoyer vers Dodojo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toHaveFocus();
  });

  it('connexion à reconnecter → toast d’expiration et lien profil, sans appel serveur', async () => {
    const { navigate } = renderMenu({ status: 'reconnect' });
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Connexion Dodojo expirée — reconnecte-la dans ton profil.');
    expect(sendMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le profil' }));
    expect(navigate).toHaveBeenCalledWith('/profil');
  });
  it('isQuestSendingToDodojo : vrai pendant l’envoi de la quête, faux ensuite (verrou partagé #162)', async () => {
    let resolve: (value: { ok: true; sent: number }) => void = () => {};
    sendMock.mockReturnValue(new Promise(r => { resolve = r; }));
    renderMenu({ target: { kind: 'quest', questId: 'q-lock' } });
    expect(isQuestSendingToDodojo('q-lock')).toBe(false);
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Envoyer vers Dodojo' }));
    expect(isQuestSendingToDodojo('q-lock')).toBe(true);
    resolve({ ok: true, sent: 1 });
    await waitFor(() => expect(isQuestSendingToDodojo('q-lock')).toBe(false));
  });

  it('extraItems : entrées placées avant celle de Dodojo, sélection transmise', async () => {
    const onSelect = vi.fn();
    renderMenu({ extraItems: [{ id: 'split', label: "Découper avec l'IA", onSelect }] });
    await openMenu();
    expect(screen.getAllByRole('menuitem').map(el => el.textContent)).toEqual(["Découper avec l'IA", 'Envoyer vers Dodojo']);
    await userEvent.click(screen.getByRole('menuitem', { name: "Découper avec l'IA" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('disabled → bouton « ⋯ » désactivé même sans envoi en cours', () => {
    renderMenu({ disabled: true });
    expect(screen.getByRole('button', { name: 'Actions : Poser le carrelage' })).toBeDisabled();
  });
});
