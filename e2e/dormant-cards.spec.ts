// e2e/dormant-cards.spec.ts
// RG-22 (issues #160, #190) : carte assoupie signalée (fiche, lampe éteinte), réveillée par une coche ; une
// carte exposée depuis la Réserve n'est pas assoupie.
import { test, expect, type Page } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { openNextQuestsSheet, waitForHydratedExposition } from './helpers/exposition';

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

// Viewport mobile : le tiroir « Prochaines quêtes » est fermé par défaut (RG-21, #190).
test.use({ viewport: { width: 390, height: 844 } });

test('carte assoupie : fiche, puis réveil par une coche du tiroir', async ({ page }) => {
  await seedCard(userId, { status: 'HAND', name_base: 'Projet endormi', last_activity_at: daysAgo(20) });
  await page.goto('/exposition');
  await waitForHydratedExposition(page);

  // La fiche « Assoupie · N j » est écrite une seule fois dans la grille ; le cartel dit « Lampe éteinte ».
  const grid = page.locator('main [role="list"]');
  await expect(grid.getByText('Assoupie · 20 j')).toBeVisible();
  await expect(grid.getByText('Lampe éteinte · une quête la rallume')).toBeVisible();

  const panel = await openNextQuestsSheet(page);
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
  // « Remiser » vit dans le menu ⋯ du cartel (#190) : le déclencheur est visible, pas la fiche.
  await expect(page.getByRole('button', { name: 'Actions : Projet ressorti' })).toBeVisible();
  await expect(page.getByText(/Assoupie/)).toHaveCount(0);
});
