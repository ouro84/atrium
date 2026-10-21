// e2e/dormant-cards.spec.ts
// RG-22 (issue #160) : carte assoupie signalée, réveillée par une coche ; une
// carte exposée depuis la Réserve n'est pas assoupie.
import { test, expect, type Page } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
});

test.afterEach(async () => {
  await cleanupUserCards(userId);
});

function serverAction(page: Page, path: string) {
  return page.waitForResponse(
    resp => resp.request().method() === 'POST' && resp.url().includes(path) && resp.status() === 200
  );
}

// Viewport mobile : bandeau « Prochaines quêtes » déplié par défaut (RG-21).
test.use({ viewport: { width: 390, height: 844 } });

test('carte assoupie : badge, puis réveil par une coche du bandeau', async ({ page }) => {
  await seedCard(userId, { status: 'HAND', name_base: 'Projet endormi', last_activity_at: daysAgo(20) });
  await page.goto('/exposition');

  const grid = page.locator('main [role="list"]');
  await expect(grid.getByText('Assoupie · 20 j')).toBeVisible();

  // Cliquable seulement après hydratation (cf. e2e/next-quests.spec.ts).
  await expect(page.getByRole('button', { name: 'Prochaines quêtes' })).toHaveAttribute('aria-expanded', 'true');
  const panel = page.getByRole('region', { name: 'Prochaines quêtes' });
  await expect(panel.getByText('Assoupie · 20 j')).toBeVisible();

  await Promise.all([
    serverAction(page, '/exposition'),
    panel.getByRole('button', { name: /^Cocher « Étape 1 »/ }).click(),
  ]);
  await expect(page.getByText(/Assoupie/)).toHaveCount(0);
});

test('carte exposée depuis la Réserve après 60 j : pas assoupie', async ({ page }) => {
  await seedCard(userId, { status: 'DECK', name_base: 'Projet ressorti', last_activity_at: daysAgo(60) });
  await page.goto('/reserve');
  // #192 : « Exposer » vit dans la fiche en lecture seule de la Réserve.
  await page.getByRole('button', { name: 'Consulter Projet ressorti' }).click();
  await Promise.all([
    serverAction(page, '/reserve'),
    page.getByRole('dialog', { name: /Inspecteur/ }).getByRole('button', { name: 'Exposer Projet ressorti' }).click(),
  ]);

  await page.goto('/exposition');
  await expect(page.getByRole('button', { name: 'Remiser Projet ressorti' })).toBeVisible();
  await expect(page.getByText(/Assoupie/)).toHaveCount(0);
});
