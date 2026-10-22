// e2e/entree.spec.ts
// L'Entrée du Cabinet des feuilles (issue #197) : /login, /reset-password et /offline, vus SANS
// session (contexte vierge, comme e2e/auth.spec.ts). Aucune écriture en base, aucun seed. Le
// comportement hors ligne réel (service worker, précache) est couvert par e2e/pwa.spec.ts.
import { test, expect, type Browser, type Page } from '@playwright/test';

const EMPTY = { cookies: [], origins: [] };

async function openAnonymous(browser: Browser, viewport: { width: number; height: number }) {
  const context = await browser.newContext({ storageState: EMPTY, viewport });
  const page = await context.newPage();
  return { context, page };
}

/** Erreurs de console et exceptions de page (les échecs réseau « Failed to load resource » ne comptent pas). */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
      errors.push(`console: ${message.text()}`);
    }
  });
  return errors;
}

test.describe('Entrée sans session', () => {
  test('téléphone 390×844 : le bouton « Se connecter » est à portée du pouce, le champ Email est visible', async ({ browser }) => {
    const { context, page } = await openAnonymous(browser, { width: 390, height: 844 });
    await page.goto('/login');
    await expect(page.getByLabel('Email')).toBeVisible();
    const button = page.getByRole('button', { name: 'Se connecter' });
    await expect(button).toBeVisible();
    const box = (await button.boundingBox())!;
    expect(box.y + box.height / 2).toBeGreaterThan(844 * 0.6);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    await context.close();
  });

  test('bureau 1440×900 : le billet est à droite du vestibule', async ({ browser }) => {
    const { context, page } = await openAnonymous(browser, { width: 1440, height: 900 });
    await page.goto('/login');
    const word = page.locator('p', { hasText: /^ATRIUM$/ }).first();
    const title = page.getByRole('heading', { name: 'Se connecter' });
    await expect(word).toBeVisible();
    await expect(title).toBeVisible();
    const wordBox = (await word.boundingBox())!;
    const titleBox = (await title.boundingBox())!;
    expect(titleBox.x).toBeGreaterThan(wordBox.x + wordBox.width);
    await context.close();
  });

  test('/reset-password : « Retour à la connexion » mène à /login', async ({ browser }) => {
    const { context, page } = await openAnonymous(browser, { width: 390, height: 844 });
    await page.goto('/reset-password');
    await expect(page.getByRole('heading', { name: 'Nouveau mot de passe' })).toBeVisible();
    await page.getByRole('link', { name: 'Retour à la connexion' }).click();
    await page.waitForURL('**/login');
    await expect(page.getByRole('heading', { name: 'Se connecter' })).toBeVisible();
    await context.close();
  });

  test('/offline : « Le musée est fermé » et « Réessayer », sans barre d’onglets', async ({ browser }) => {
    const { context, page } = await openAnonymous(browser, { width: 390, height: 844 });
    await page.goto('/offline');
    await expect(page.getByRole('heading', { name: 'Le musée est fermé' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Onglets' })).toHaveCount(0);
    await context.close();
  });

  test('aucune erreur de console sur /login, /reset-password et /offline', async ({ browser }) => {
    const { context, page } = await openAnonymous(browser, { width: 1440, height: 900 });
    const errors = watchErrors(page);
    for (const route of ['/login', '/reset-password', '/offline']) {
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }
    expect(errors).toEqual([]);
    await context.close();
  });
});
