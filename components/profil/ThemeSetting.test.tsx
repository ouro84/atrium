// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach, type Mock } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/theme-actions', () => ({ setTheme: vi.fn() }));

import { ThemeSetting } from './ThemeSetting';
import { setTheme } from '@/lib/theme-actions';

beforeEach(() => {
  vi.clearAllMocks();
  delete document.documentElement.dataset.theme;
});

afterEach(() => cleanup());

function pressed(name: string) {
  return screen.getByRole('button', { name }).getAttribute('aria-pressed');
}

describe('ThemeSetting', () => {
  it('T-01 : trois boutons, l’état initial vient du serveur', () => {
    render(<ThemeSetting initialTheme="dark" />);
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(pressed('Auto')).toBe('false');
    expect(pressed('Jour')).toBe('false');
    expect(pressed('Nuit')).toBe('true');
  });

  it('T-02 : cibles tactiles >= 44 px (min-h-11)', () => {
    render(<ThemeSetting initialTheme="auto" />);
    for (const b of screen.getAllByRole('button')) expect(b).toHaveClass('min-h-11');
  });

  it('T-03 : un clic applique le thème tout de suite puis enregistre le cookie', async () => {
    (setTheme as unknown as Mock).mockResolvedValue({});
    render(<ThemeSetting initialTheme="auto" />);

    await userEvent.click(screen.getByRole('button', { name: 'Nuit' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(setTheme).toHaveBeenCalledWith('dark');
    await waitFor(() => expect(pressed('Nuit')).toBe('true'));
    expect(pressed('Auto')).toBe('false');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('T-04 : Auto retire data-theme', async () => {
    (setTheme as unknown as Mock).mockResolvedValue({});
    document.documentElement.dataset.theme = 'dark';
    render(<ThemeSetting initialTheme="dark" />);

    await userEvent.click(screen.getByRole('button', { name: 'Auto' }));

    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(setTheme).toHaveBeenCalledWith('auto');
  });

  it('T-05 : le thème déjà actif ne rappelle pas le serveur', async () => {
    render(<ThemeSetting initialTheme="light" />);
    await userEvent.click(screen.getByRole('button', { name: 'Jour' }));
    expect(setTheme).not.toHaveBeenCalled();
  });

  it('T-06 : échec de l’action -> retour au thème précédent et alerte', async () => {
    (setTheme as unknown as Mock).mockResolvedValue({ error: 'Thème inconnu' });
    document.documentElement.dataset.theme = 'light';
    render(<ThemeSetting initialTheme="light" />);

    await userEvent.click(screen.getByRole('button', { name: 'Nuit' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Impossible d.enregistrer/);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(pressed('Jour')).toBe('true');
    expect(pressed('Nuit')).toBe('false');
  });

  it('T-07 : exception réseau -> même retour arrière, jamais silencieux', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    (setTheme as unknown as Mock).mockRejectedValue(new Error('Failed to fetch'));
    render(<ThemeSetting initialTheme="auto" />);

    await userEvent.click(screen.getByRole('button', { name: 'Jour' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(pressed('Auto')).toBe('true');
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('T-08 : l’état actif ne repose pas sur la couleur seule (coche)', () => {
    const { container } = render(<ThemeSetting initialTheme="dark" />);
    expect(screen.getByRole('button', { name: 'Nuit' }).querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Auto' }).querySelector('svg')).toBeNull();
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });

  it('T-09 : le bouton actif n’est pas un primaire (le thème n’est pas une action) et porte border-ink', () => {
    render(<ThemeSetting initialTheme="dark" />);
    const active = screen.getByRole('button', { name: 'Nuit' });
    expect(active.className).not.toMatch(/(?:^|\s)bg-primary(?:\s|$)/);
    expect(active).toHaveClass('border-ink');
    expect(screen.getByRole('button', { name: 'Auto' })).not.toHaveClass('border-ink');
  });
});
