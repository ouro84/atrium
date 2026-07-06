// e2e/isolation.spec.ts
import { test, expect } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userBId: string;
const B_CARD = 'Carte secrète de B';

test.beforeAll(async () => {
  userBId = await getUserIdByEmail(process.env.E2E_USER_B_EMAIL!);
  await cleanupUserCards(userBId);
  await seedCard(userBId, { name_base: B_CARD });
});

test.afterAll(async () => {
  await cleanupUserCards(userBId);
});

test("A ne voit jamais les cartes de B (RLS)", async ({ page }) => {
  // Session = compte A (storageState). B a une carte seedée côté serveur.
  await page.goto('/reserve');
  await expect(page.getByRole('heading', { name: 'Réserve' })).toBeVisible();
  await expect(page.getByText(B_CARD)).toHaveCount(0);
  await page.goto('/exposition');
  await expect(page.getByRole('heading', { name: 'Exposition' })).toBeVisible();
  await expect(page.getByText(B_CARD)).toHaveCount(0);
});
