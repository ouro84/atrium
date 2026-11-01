// @vitest-environment jsdom
// components/ui/Dialog.test.tsx
// Dialogue modal maison : rôle, focus initial, piège de Tab (y compris vers la
// zone de toasts exemptée), Échap (haut de pile, jamais si déjà consommé),
// retour du focus, voile.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { useRef, useState } from 'react';

import { Dialog } from './Dialog';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});

describe('Dialog', () => {
  it('rend un role=dialog nommé avec aria-modal', () => {
    render(
      <Dialog open onClose={vi.fn()} label="Test">
        <button type="button">Un</button>
      </Dialog>
    );
    const dialog = screen.getByRole('dialog', { name: 'Test' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
  });

  it('open=false → rien', () => {
    render(
      <Dialog open={false} onClose={vi.fn()} label="Test">
        <button type="button">Un</button>
      </Dialog>
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('rôle alertdialog, labelledby et describedby', () => {
    render(
      <Dialog open onClose={vi.fn()} role="alertdialog" labelledBy="t" describedBy="d">
        <h2 id="t">Titre</h2>
        <p id="d">Desc</p>
        <button type="button">Ok</button>
      </Dialog>
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Titre' });
    expect(dialog).toHaveAccessibleDescription('Desc');
  });

  it('place le focus sur le premier bouton', () => {
    render(
      <Dialog open onClose={vi.fn()} label="Test">
        <button type="button">Un</button>
        <button type="button">Deux</button>
      </Dialog>
    );
    expect(screen.getByRole('button', { name: 'Un' })).toHaveFocus();
  });

  it('focus initial via initialFocusRef', () => {
    function Harness() {
      const ref = useRef<HTMLButtonElement>(null);
      return (
        <Dialog open onClose={vi.fn()} label="Test" initialFocusRef={ref}>
          <button type="button">Un</button>
          <button type="button" ref={ref}>
            Deux
          </button>
        </Dialog>
      );
    }
    render(<Harness />);
    expect(screen.getByRole('button', { name: 'Deux' })).toHaveFocus();
  });

  it('sans focusable, le focus va sur le panneau', () => {
    render(
      <Dialog open onClose={vi.fn()} label="Test">
        <p>Rien à cliquer</p>
      </Dialog>
    );
    expect(screen.getByRole('dialog')).toHaveFocus();
  });

  it('Tab depuis le dernier bouton revient au premier, Maj+Tab inverse', async () => {
    render(
      <Dialog open onClose={vi.fn()} label="Test">
        <button type="button">Un</button>
        <button type="button">Deux</button>
      </Dialog>
    );
    const user = userEvent.setup();
    screen.getByRole('button', { name: 'Deux' }).focus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Un' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Deux' })).toHaveFocus();
  });

  it('Tab passe par un bouton de la zone exemptée (toasts) puis revient au premier', async () => {
    const zone = document.createElement('div');
    zone.setAttribute('data-dialog-exempt', '');
    const toastBtn = document.createElement('button');
    toastBtn.textContent = 'Annuler le toast';
    zone.appendChild(toastBtn);
    document.body.appendChild(zone);

    render(
      <Dialog open onClose={vi.fn()} label="Test">
        <button type="button">Un</button>
        <button type="button">Deux</button>
      </Dialog>
    );
    const user = userEvent.setup();
    screen.getByRole('button', { name: 'Deux' }).focus();
    await user.tab();
    expect(toastBtn).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Un' })).toHaveFocus();
  });

  it('Échap appelle onClose', () => {
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} label="Test">
        <button type="button">Un</button>
      </Dialog>
    );
    fireEvent.keyDown(screen.getByRole('button', { name: 'Un' }), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('un Échap dont un écouteur interne a fait preventDefault n’appelle pas onClose', () => {
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} label="Test">
        <button
          type="button"
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.preventDefault();
          }}
        >
          Un
        </button>
      </Dialog>
    );
    fireEvent.keyDown(screen.getByRole('button', { name: 'Un' }), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('avec deux dialogues empilés, Échap n’appelle que le onClose du dessus', () => {
    const onCloseBottom = vi.fn();
    const onCloseTop = vi.fn();
    render(
      <>
        <Dialog open onClose={onCloseBottom} label="Bas">
          <button type="button">Bas</button>
        </Dialog>
        <Dialog open onClose={onCloseTop} label="Haut" layer="confirm">
          <button type="button">Haut</button>
        </Dialog>
      </>
    );
    fireEvent.keyDown(screen.getByRole('button', { name: 'Haut' }), { key: 'Escape' });
    expect(onCloseTop).toHaveBeenCalledTimes(1);
    expect(onCloseBottom).not.toHaveBeenCalled();
  });

  it('le dialogue du dessous est inerte tant que celui du dessus est ouvert (pose différée d’une image)', async () => {
    render(
      <>
        <Dialog open onClose={vi.fn()} label="Bas">
          <button type="button">Bas</button>
        </Dialog>
        <Dialog open onClose={vi.fn()} label="Haut">
          <button type="button">Haut</button>
        </Dialog>
      </>
    );
    const roots = Array.from(document.body.querySelectorAll('[data-dialog-root]'));
    expect(roots).toHaveLength(2);
    await waitFor(() => expect(roots[0]).toHaveAttribute('inert'));
    expect(roots[1]).not.toHaveAttribute('inert');
  });

  it('à la fermeture, le focus revient sur le déclencheur', async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Ouvrir
          </button>
          <Dialog open={open} onClose={() => setOpen(false)} label="Test">
            <button type="button">Un</button>
          </Dialog>
        </>
      );
    }
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Ouvrir' });
    await userEvent.click(trigger);
    expect(screen.getByRole('button', { name: 'Un' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Un' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('ouvert puis fermé avant la première image : focus rendu au déclencheur, aucun inert résiduel', () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'],
    });
    try {
      function Harness() {
        const [open, setOpen] = useState(false);
        return (
          <>
            <button type="button" onClick={() => setOpen(true)}>
              Ouvrir
            </button>
            <Dialog open={open} onClose={() => setOpen(false)} label="Test">
              <button type="button">Un</button>
            </Dialog>
          </>
        );
      }
      render(<Harness />);
      const trigger = screen.getByRole('button', { name: 'Ouvrir' });
      trigger.focus();
      fireEvent.click(trigger);
      expect(screen.getByRole('dialog', { name: 'Test' })).toBeInTheDocument();
      // Échap immédiat, avant que la pose d'inert (différée d'une image, #154) ait eu lieu.
      fireEvent.keyDown(screen.getByRole('button', { name: 'Un' }), { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
      act(() => {
        vi.advanceTimersByTime(100);
      });
      for (const child of Array.from(document.body.children)) {
        expect(child).not.toHaveAttribute('inert');
      }
      expect(document.documentElement).not.toHaveAttribute('data-modal-open');
    } finally {
      vi.useRealTimers();
    }
  });

  it('si le déclencheur a été retiré du DOM, aucune erreur et le focus n’est pas forcé', () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      const [showTrigger, setShowTrigger] = useState(true);
      return (
        <>
          {showTrigger && (
            <button
              type="button"
              onClick={() => {
                setOpen(true);
                setShowTrigger(false);
              }}
            >
              Ouvrir
            </button>
          )}
          <Dialog open={open} onClose={() => setOpen(false)} label="Test">
            <button type="button">Un</button>
          </Dialog>
        </>
      );
    }
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Ouvrir' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Un' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).not.toHaveFocus();
  });

  it('clic sur le voile → onClose, sauf closeOnBackdrop={false}', async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Dialog open onClose={onClose} label="Test">
        <button type="button">Un</button>
      </Dialog>
    );
    await userEvent.click(document.body.querySelector('[data-dialog-backdrop]') as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <Dialog open onClose={onClose} label="Test" closeOnBackdrop={false}>
        <button type="button">Un</button>
      </Dialog>
    );
    await userEvent.click(document.body.querySelector('[data-dialog-backdrop]') as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('verrouille le scroll tant que le dialogue est ouvert', () => {
    const { unmount } = render(
      <Dialog open onClose={vi.fn()} label="Test">
        <button type="button">Un</button>
      </Dialog>
    );
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('');
  });
});
