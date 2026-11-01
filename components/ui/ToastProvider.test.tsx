// @vitest-environment jsdom
// components/ui/ToastProvider.test.tsx
// Toast de confirmation (issue #102) : affichage sur showToast(), auto-dismiss.
// Zone permanente (#187) : live region toujours dans le DOM, minuteur suspendu
// au survol et au focus, zone exemptée d'`inert` et portée hors de l'app.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { memo, useEffect } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import { ToastProvider, useToast } from './ToastProvider';
import { blockBody, stripComments } from '@/lib/__tests__/css-blocks';

function Trigger({ message }: { message: string }) {
  const { showToast } = useToast();
  return (
    <button type="button" onClick={() => showToast(message)}>
      Déclencher
    </button>
  );
}

function ActionTrigger({ onUndo }: { onUndo: () => void }) {
  const { showToast } = useToast();
  return (
    <button type="button" onClick={() => showToast('Coché', { durationMs: 5000, action: { label: 'Annuler', onClick: onUndo } })}>
      Cocher
    </button>
  );
}

const region = () => screen.getByRole('status', { name: 'Notifications' });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('ToastProvider', () => {
  it('la live region existe avant tout toast, vide', () => {
    render(
      <ToastProvider>
        <Trigger message="Carte exposée" />
      </ToastProvider>
    );
    expect(region()).toBeEmptyDOMElement();
  });

  it('affiche le message dans la live region après showToast', () => {
    render(
      <ToastProvider>
        <Trigger message="Carte exposée en Exposition" />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Déclencher' }).click());

    expect(region()).toHaveTextContent('Carte exposée en Exposition');
  });

  it('auto-dismiss après le délai', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Trigger message="Carte remisée en Réserve" />
      </ToastProvider>
    );

    act(() => {
      screen.getByRole('button', { name: 'Déclencher' }).click();
    });
    expect(region()).toHaveTextContent('Carte remisée en Réserve');

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(region()).toBeEmptyDOMElement();
  });

  it('un nouveau showToast remplace le message affiché', () => {
    render(
      <ToastProvider>
        <Trigger message="Premier message" />
      </ToastProvider>
    );
    const button = screen.getByRole('button', { name: 'Déclencher' });
    act(() => button.click());
    act(() => button.click());

    expect(screen.getAllByRole('status').length).toBe(1);
    expect(screen.getAllByText('Premier message')).toHaveLength(1);
  });

  it('toast avec action : bouton rendu, clic → callback puis fermeture', () => {
    const onUndo = vi.fn();
    render(
      <ToastProvider>
        <ActionTrigger onUndo={onUndo} />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Cocher' }).click());
    expect(region()).toHaveTextContent('Coché');

    act(() => screen.getByRole('button', { name: 'Annuler' }).click());
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(region()).toBeEmptyDOMElement();
  });

  it('durationMs remplace la durée par défaut', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <ActionTrigger onUndo={vi.fn()} />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Cocher' }).click());

    act(() => vi.advanceTimersByTime(3000));
    expect(region()).toHaveTextContent('Coché');
    act(() => vi.advanceTimersByTime(2000));
    expect(region()).toBeEmptyDOMElement();
  });

  it('toast sans action : aucun bouton', () => {
    render(
      <ToastProvider>
        <Trigger message="Carte remisée en Réserve" />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Déclencher' }).click());
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
  });

  it('le survol suspend le minuteur, la sortie le relance avec le temps restant', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Trigger message="Survol" />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Déclencher' }).click());
    const card = screen.getByText('Survol').parentElement as HTMLElement;

    act(() => vi.advanceTimersByTime(2500));
    fireEvent.mouseEnter(card);
    act(() => vi.advanceTimersByTime(10_000));
    expect(region()).toHaveTextContent('Survol');

    fireEvent.mouseLeave(card);
    act(() => vi.advanceTimersByTime(600));
    expect(region()).toBeEmptyDOMElement();
  });

  it('le focus sur « Annuler » suspend le minuteur, le blur le relance', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <ActionTrigger onUndo={vi.fn()} />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Cocher' }).click());
    const undo = screen.getByRole('button', { name: 'Annuler' });

    act(() => vi.advanceTimersByTime(4000));
    act(() => undo.focus());
    act(() => vi.advanceTimersByTime(20_000));
    expect(region()).toHaveTextContent('Coché');

    act(() => undo.blur());
    act(() => vi.advanceTimersByTime(1100));
    expect(region()).toBeEmptyDOMElement();
  });

  it('la sortie du survol ne relance pas le minuteur tant que le focus est dans le toast', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <ActionTrigger onUndo={vi.fn()} />
      </ToastProvider>
    );
    act(() => screen.getByRole('button', { name: 'Cocher' }).click());
    const undo = screen.getByRole('button', { name: 'Annuler' });
    const card = undo.parentElement as HTMLElement;

    act(() => undo.focus());
    fireEvent.mouseEnter(card);
    fireEvent.mouseLeave(card);
    act(() => vi.advanceTimersByTime(20_000));
    expect(region()).toHaveTextContent('Coché');
  });

  it('la zone est exemptée d’inert et portée hors du conteneur de l’app', () => {
    const { container } = render(
      <ToastProvider>
        <Trigger message="x" />
      </ToastProvider>
    );
    const zone = region().closest('[data-dialog-exempt]');
    expect(zone).not.toBeNull();
    expect(container.contains(zone)).toBe(false);
    expect(zone?.parentElement).toBe(document.body);
  });

  it('`persistent` est rendu dans la zone, hors de la live region', () => {
    render(
      <ToastProvider persistent={<p>Nouvelle version</p>}>
        <Trigger message="x" />
      </ToastProvider>
    );
    const persistent = screen.getByText('Nouvelle version');
    expect(region().contains(persistent)).toBe(false);
    expect(persistent.closest('[data-dialog-exempt]')).toBe(region().closest('[data-dialog-exempt]'));
  });

  it('la zone est posée sur --app-bottom-inset avec repli à 0', () => {
    render(
      <ToastProvider>
        <Trigger message="x" />
      </ToastProvider>
    );
    const zone = region().closest('[data-dialog-exempt]') as HTMLElement;
    expect(zone.style.bottom).toContain('var(--app-bottom-inset, 0px)');
  });

  it('annonce le contenu persistant dans une région permanente « Mise à jour »', () => {
    render(<ToastProvider persistent={<p>Nouvelle version disponible</p>}><div /></ToastProvider>);
    expect(screen.getByRole('status', { name: 'Mise à jour' })).toHaveTextContent('Nouvelle version disponible');
  });

  it('valeur de contexte stable : un nouveau rendu du fournisseur ne re-rend pas ses consommateurs (#155)', () => {
    // Un objet neuf à chaque rendu est un changement de contexte : React abandonnerait la frontière
    // Suspense encore déshydratée du loading.tsx de la salle et rendrait la page côté client, la copie
    // serveur restant cachée dans le DOM jusqu'à la révélation (textes en double, e2e en mode strict).
    const commits: ReturnType<typeof useToast>[] = [];
    const Consumer = memo(function Consumer() {
      const value = useToast();
      // Sans tableau de dépendances : une entrée par rendu validé du consommateur.
      useEffect(() => {
        commits.push(value);
      });
      return null;
    });
    const child = <Consumer />;
    const { rerender } = render(<ToastProvider>{child}</ToastProvider>);
    rerender(<ToastProvider>{child}</ToastProvider>);
    expect(commits).toHaveLength(1);
  });
});

describe('ToastProvider — tuile d’encre (salles 0b)', () => {
  it('tuile inversée : encre et void, texte à gauche', () => {
    render(
      <ToastProvider>
        <Trigger message="Coché" />
      </ToastProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Déclencher' }));
    const message = within(region()).getByText('Coché');
    const tile = message.parentElement!;
    expect(tile).toHaveClass('bg-ink', 'text-void');
    expect(tile.className).toMatch(/_toast_/);
    expect(message).toHaveClass('text-left');
  });

  it('l’action reste un Button souligné en void, 44 px', () => {
    render(
      <ToastProvider>
        <ActionTrigger onUndo={() => {}} />
      </ToastProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cocher' }));
    const action = within(region()).getByRole('button', { name: 'Annuler' });
    expect(action.className).toContain('text-void!');
    expect(action.className).toContain('underline');
    expect(action.className).toContain('min-h-11');
    expect(within(region()).queryByText('·')).toBeNull();
  });
});

describe('ToastProvider.module.css', () => {
  const css = stripComments(readFileSync(join(process.cwd(), 'components', 'ui', 'ToastProvider.module.css'), 'utf8'));

  it('entrée en opacité et translation, coupée sous mouvement réduit', () => {
    expect(css).toMatch(/@keyframes toast-in[^}]*\{[\s\S]*opacity[\s\S]*translate/);
    expect(blockBody(css, '@media (prefers-reduced-motion: reduce)')).toMatch(/animation:\s*none/);
    expect(css).not.toMatch(/filter|mix-blend-mode/);
  });
});
