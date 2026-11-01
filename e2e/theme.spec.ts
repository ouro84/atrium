// e2e/theme.spec.ts
// Thème jour/nuit (issue #185, PR D). Sans seed ni écriture en base : le réglage
// vit dans un cookie `atrium-theme`, lu par app/layout.tsx. La session vient du
// storageState du projet Playwright ; chaque test a son propre contexte, donc le
// cookie posé ici ne fuit pas vers les autres specs.
import { test, expect, type Page } from '@playwright/test';
import { gotoRoom, waitForReact } from './helpers/page';

const COOKIE = 'atrium-theme';

/** Fond calculé de `<body>` et fond de référence lu depuis `--color-void` (même sérialisation). */
async function backgrounds(page: Page): Promise<{ body: string; void: string }> {
  return page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.backgroundColor = 'var(--color-void)';
    document.documentElement.appendChild(probe);
    const voidColor = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { body: getComputedStyle(document.body).backgroundColor, void: voidColor };
  });
}

test.describe('thème jour/nuit', () => {
  test('cookie « dark » : data-theme, fond nuit, bouton Nuit pressé, puis bascule sur Jour sans rechargement', async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([{ name: COOKIE, value: 'dark', url: baseURL! }]);
    await gotoRoom(page, '/profil');

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const night = await backgrounds(page);
    expect(night.body).toBe(night.void);

    const group = page.getByRole('region', { name: 'Apparence' });
    await expect(group.getByRole('button', { name: 'Nuit' })).toHaveAttribute('aria-pressed', 'true');
    await expect(group.getByRole('button', { name: 'Jour' })).toHaveAttribute('aria-pressed', 'false');

    // Marqueur : disparaît si la page est rechargée.
    await page.evaluate(() => {
      (window as unknown as { __noReload: boolean }).__noReload = true;
    });

    // Un clic avant l'hydratation part dans le vide (#155).
    await waitForReact(group.getByRole('button', { name: 'Jour' }));
    await group.getByRole('button', { name: 'Jour' }).click();

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(group.getByRole('button', { name: 'Jour' })).toHaveAttribute('aria-pressed', 'true');
    const day = await backgrounds(page);
    expect(day.body).toBe(day.void);
    expect(day.body).not.toBe(night.body);

    await expect
      .poll(async () => (await context.cookies()).find((c) => c.name === COOKIE)?.value)
      .toBe('light');
    expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
  });

  test('cookie absent + prefers-color-scheme: dark : pas de data-theme, fond nuit', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await gotoRoom(page, '/profil');

    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
    await expect(page.getByRole('region', { name: 'Apparence' }).getByRole('button', { name: 'Auto' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const night = await backgrounds(page);
    expect(night.body).toBe(night.void);

    // La media query est vivante : repasser l'appareil en clair change le fond sans rechargement.
    await page.emulateMedia({ colorScheme: 'light' });
    await expect.poll(async () => (await backgrounds(page)).body).not.toBe(night.body);
    const day = await backgrounds(page);
    expect(day.body).toBe(day.void);
  });
});

// Salles 0b : le mur est posé pour tous les visiteurs, la navigation et la réserve d'espace de
// la barre d'onglets (`data-nav`) seulement si connecté.
test.describe('sans session', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('/login : le mur est là, ni barre d’onglets ni data-nav, fond void', async ({ page }) => {
    await page.goto('/login');

    await expect(page.getByTestId('salle-wall')).toBeAttached();
    await expect(page.getByRole('navigation', { name: 'Onglets' })).toHaveCount(0);
    await expect(page.locator('body')).not.toHaveAttribute('data-nav', /.*/);

    const { body, void: voidColor } = await backgrounds(page);
    expect(body).toBe(voidColor);
  });
});
