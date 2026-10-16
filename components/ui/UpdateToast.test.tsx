// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

const addEventListener = vi.fn<(event: string, handler: () => void) => void>();
const register = vi.fn().mockResolvedValue(undefined);
const messageSkipWaiting = vi.fn();

vi.mock('@serwist/window', () => ({
  Serwist: vi.fn().mockImplementation(function () {
    return { addEventListener, register, messageSkipWaiting };
  }),
}));

import { UpdateToast } from './UpdateToast';

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
});

afterEach(() => cleanup());

describe('UpdateToast', () => {
  it('ne montre rien tant qu’aucune mise à jour n’est détectée', async () => {
    render(<UpdateToast />);
    await waitFor(() => expect(register).toHaveBeenCalled());
    expect(screen.queryByText('Nouvelle version disponible')).not.toBeInTheDocument();
  });

  it('affiche le toast quand l’event "waiting" se déclenche, et rafraîchit au clic', async () => {
    render(<UpdateToast />);
    await waitFor(() =>
      expect(addEventListener).toHaveBeenCalledWith('waiting', expect.any(Function))
    );

    const waitingCall = addEventListener.mock.calls.find(([event]) => event === 'waiting');
    if (!waitingCall) throw new Error('listener "waiting" non enregistré');
    waitingCall[1]();

    // Plus de role=status propre : la zone de ToastProvider porte la live region (#187).
    expect(await screen.findByText('Nouvelle version disponible')).toBeInTheDocument();

    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });

    await userEvent.click(screen.getByRole('button', { name: 'Rafraîchir' }));
    expect(messageSkipWaiting).toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();

    vi.unstubAllGlobals();
  });
});
