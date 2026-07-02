// e2e/core-loop.spec.ts
import { test, expect } from '@playwright/test';
import { seedCompletableCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId); // état de départ propre
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('pioche une carte, coche la quête, la carte rejoint le Panthéon', async ({ page }) => {
  await seedCompletableCard(userId);

  // 1. Deck → pioche
  await page.goto('/deck');
  await expect(page.getByText('Carte à finir')).toBeVisible();
  await page.getByRole('button', { name: 'Piocher Carte à finir' }).click();

  // 2. Main → ouvrir l'inspecteur
  await page.goto('/hand');
  await expect(page.getByText('Carte à finir')).toBeVisible();
  await page.getByText('Carte à finir').click();

  // 3. Cocher l'unique quête → archivage automatique (toggleQuest, useTransition côté client)
  const questCheckbox = page.getByRole('checkbox', { name: 'Unique étape' });
  await questCheckbox.check();

  // La Server Action toggleQuest est asynchrone (useTransition) et revalide /hand + /pantheon.
  // On attend que la carte quitte la Main (revalidatePath('/hand')) avant de naviguer,
  // pour éviter une course où /pantheon serait consulté avant la fin de l'archivage.
  await expect(page.getByText('Carte à finir')).toHaveCount(0);

  // 4. La carte apparaît au Panthéon
  await page.goto('/pantheon');
  await expect(page.getByText(/carte.*terminée/i)).toBeVisible();
});
