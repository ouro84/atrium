// @vitest-environment jsdom
// RG-24 (issue #162) : prévisualisation éditable du découpage IA —
// chargement, erreur, édition (renommer, supprimer, ajouter), Valider,
// Relancer, Annuler, Échap, interruption au démontage, double clic.
import { StrictMode } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/quest-split-client', () => ({ requestQuestSplit: vi.fn() }));
vi.mock('@/lib/quest-edit-actions', () => ({ splitQuest: vi.fn() }));

import { QuestSplitPanel } from './QuestSplitPanel';
import { requestQuestSplit } from '@/lib/quest-split-client';
import { splitQuest } from '@/lib/quest-edit-actions';
import { SPLIT_MESSAGES } from '@/lib/quest-split';
import { EDIT_MESSAGES } from '@/lib/quest-edit';

const request = requestQuestSplit as unknown as Mock;
const save = splitQuest as unknown as Mock;

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>(r => { resolve = r; });
  return { promise, resolve };
}

function renderPanel(props: Partial<React.ComponentProps<typeof QuestSplitPanel>> = {}) {
  const onCancel = vi.fn();
  const onSaved = vi.fn();
  const utils = render(
    <QuestSplitPanel
      cardId="card-1"
      questId="q1"
      questTitle="Poser le carrelage"
      inDodojo={false}
      onCancel={onCancel}
      onSaved={onSaved}
      {...props}
    />
  );
  return { ...utils, onCancel, onSaved };
}

const inputs = () => screen.getAllByRole('textbox') as HTMLInputElement[];

beforeEach(() => {
  vi.clearAllMocks();
  request.mockResolvedValue({ steps: ['Poncer le mur', 'Poser la colle'] });
  save.mockResolvedValue({});
});
afterEach(() => cleanup());

describe('QuestSplitPanel', () => {
  it('chargement : titre, « Découpage en cours… », focus sur « Annuler » ; requête lancée une seule fois avec un signal', async () => {
    const pending = deferred<{ steps: string[] }>();
    request.mockReturnValue(pending.promise);
    renderPanel();
    expect(screen.getByRole('region', { name: 'Découpage de « Poser le carrelage »' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(SPLIT_MESSAGES.loading);
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Valider' })).not.toBeInTheDocument();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(request).toHaveBeenCalledWith('q1', 'card-1', expect.any(AbortSignal));
  });

  it('StrictMode (dev) : effet monté, démonté puis remonté → une seule requête', async () => {
    render(
      <StrictMode>
        <QuestSplitPanel cardId="card-1" questId="q1" questTitle="Poser le carrelage" inDodojo={false} onCancel={vi.fn()} onSaved={vi.fn()} />
      </StrictMode>
    );
    await waitFor(() => expect(inputs()).toHaveLength(2));
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('démontage avant le départ de la requête → aucun appel', async () => {
    const { unmount } = renderPanel();
    unmount();
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(request).not.toHaveBeenCalled();
  });

  it('proposition reçue : un champ par sous-étape, focus sur le titre de la prévisualisation', async () => {
    renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    expect(inputs().map(i => i.value)).toEqual(['Poncer le mur', 'Poser la colle']);
    expect(screen.getByRole('heading', { name: 'Découpage de « Poser le carrelage »' })).toHaveFocus();
  });

  it('renommer, supprimer, ajouter puis Valider → splitQuest avec la liste éditée, puis onSaved', async () => {
    const { onSaved } = renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Sous-étape 1' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Sous-étape 1' }), 'Poncer les murs');
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer la sous-étape 2' }));
    await userEvent.click(screen.getByRole('button', { name: '+ Ajouter une sous-étape' }));
    expect(screen.getByRole('textbox', { name: 'Sous-étape 2' })).toHaveFocus();
    await userEvent.type(screen.getByRole('textbox', { name: 'Sous-étape 2' }), 'Poser les carreaux');
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenCalledWith('q1', 'card-1', ['Poncer les murs', 'Poser les carreaux']);
  });

  it('au moins une sous-étape : la suppression de la dernière est désactivée', async () => {
    request.mockResolvedValue({ steps: ['Poncer', 'Coller'] });
    renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer la sous-étape 2' }));
    expect(screen.getByRole('button', { name: 'Supprimer la sous-étape 1' })).toBeDisabled();
  });

  it('15 sous-étapes : l’ajout est désactivé', async () => {
    request.mockResolvedValue({ steps: Array.from({ length: 5 }, (_, i) => `É${i}`) });
    renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(5));
    const add = screen.getByRole('button', { name: '+ Ajouter une sous-étape' });
    for (let i = 0; i < 10; i++) await userEvent.click(add);
    expect(inputs()).toHaveLength(15);
    expect(add).toBeDisabled();
  });

  it('ligne vide au moment de Valider → « Le libellé est obligatoire. », aucun appel serveur', async () => {
    renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Sous-étape 2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(screen.getByRole('alert')).toHaveTextContent(EDIT_MESSAGES.labelRequired);
    expect(save).not.toHaveBeenCalled();
  });

  it('double clic sur Valider → un seul enregistrement ; boutons inertes pendant l’enregistrement', async () => {
    const pending = deferred<{ error?: string }>();
    save.mockReturnValue(pending.promise);
    const { onSaved } = renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    const valider = screen.getByRole('button', { name: 'Valider' });
    await userEvent.click(valider);
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrement…' }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Enregistrement…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Relancer' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled();
    pending.resolve({});
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  });

  it('refus serveur (quête cochée entre-temps) → message en alerte, prévisualisation conservée', async () => {
    save.mockResolvedValue({ error: SPLIT_MESSAGES.ineligible });
    const { onSaved } = renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(SPLIT_MESSAGES.ineligible);
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Valider' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Valider' })).toHaveFocus();
  });

  it('Server Action qui rejette → « Modification non enregistrée — réessaie. », loggé', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    save.mockRejectedValue(new Error('réseau'));
    renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(EDIT_MESSAGES.saveFailed);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('échec de proposition → message, aucune relance automatique ; Relancer redemande', async () => {
    request.mockResolvedValueOnce({ error: SPLIT_MESSAGES.failed });
    renderPanel();
    expect(await screen.findByRole('alert')).toHaveTextContent(SPLIT_MESSAGES.failed);
    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Relancer' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Relancer' }));
    await waitFor(() => expect(inputs()).toHaveLength(2));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('Relancer depuis une proposition éditée → modifications jetées, nouvelle proposition', async () => {
    request
      .mockResolvedValueOnce({ steps: ['Poncer', 'Coller'] })
      .mockResolvedValueOnce({ steps: ['Mesurer', 'Découper', 'Poser'] });
    renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.type(screen.getByRole('textbox', { name: 'Sous-étape 1' }), ' modifié');
    await userEvent.click(screen.getByRole('button', { name: 'Relancer' }));
    await waitFor(() => expect(inputs()).toHaveLength(3));
    expect(inputs().map(i => i.value)).toEqual(['Mesurer', 'Découper', 'Poser']);
  });

  it('Annuler et Échap → onCancel, rien n’est écrit', async () => {
    const { onCancel } = renderPanel();
    await waitFor(() => expect(inputs()).toHaveLength(2));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('textbox', { name: 'Sous-étape 1' }));
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(save).not.toHaveBeenCalled();
  });

  it('démontage pendant le chargement → requête interrompue, réponse tardive ignorée', async () => {
    const pending = deferred<{ steps: string[] }>();
    request.mockReturnValue(pending.promise);
    const { unmount } = renderPanel();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    const signal = request.mock.calls[0][2] as AbortSignal;
    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
    pending.resolve({ steps: ['Poncer', 'Coller'] });
    await Promise.resolve();
  });

  it('requête qui rejette sans interruption → message d’échec, loggé', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    request.mockRejectedValueOnce(new Error('inattendu'));
    renderPanel();
    expect(await screen.findByRole('alert')).toHaveTextContent(SPLIT_MESSAGES.failed);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('quête dans Dodojo → avertissement affiché ; sinon absent', async () => {
    renderPanel({ inDodojo: true });
    expect(screen.getByText(SPLIT_MESSAGES.dodojoWarning)).toBeInTheDocument();
    cleanup();
    renderPanel({ inDodojo: false });
    expect(screen.queryByText(SPLIT_MESSAGES.dodojoWarning)).not.toBeInTheDocument();
  });
});
