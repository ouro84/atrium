import { describe, it, expect, vi, beforeEach } from 'vitest';

const set = vi.fn();
vi.mock('next/headers', () => ({
  cookies: async () => ({ set }),
}));

import { setTheme } from './theme-actions';
import { THEME_COOKIE, THEME_COOKIE_MAX_AGE } from './theme';

beforeEach(() => {
  set.mockClear();
});

describe('setTheme', () => {
  it.each(['auto', 'light', 'dark'])('pose le cookie pour %s', async (value) => {
    await expect(setTheme(value)).resolves.toEqual({});
    expect(set).toHaveBeenCalledWith(
      THEME_COOKIE,
      value,
      expect.objectContaining({ maxAge: THEME_COOKIE_MAX_AGE, path: '/', sameSite: 'lax' }),
    );
  });

  it.each(['sepia', '', 'DARK', 'dark; Path=/x'])('refuse la valeur %j sans poser de cookie', async (value) => {
    await expect(setTheme(value)).resolves.toEqual({ error: 'Thème inconnu' });
    expect(set).not.toHaveBeenCalled();
  });

  it('le cookie dure un an', () => {
    expect(THEME_COOKIE_MAX_AGE).toBe(31_536_000);
  });
});
