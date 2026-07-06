// e2e/quest-steps.spec.ts
import { test, expect } from '@playwright/test';
import { seedCardWithSteps, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('cocher toutes les sous-étapes complète la quête et archive la carte (RG-07)', async ({ page }) => {
  await seedCardWithSteps(userId);

  await page.goto('/exposition');
  await expect(page.getByText('Carte à sous-étapes')).toBeVisible();
  await page.getByText('Carte à sous-étapes').click();

  const parent = page.getByRole('checkbox', { name: 'Étape composée' });
  const step1 = page.getByRole('checkbox', { name: 'Sous-étape 1' });
  const step2 = page.getByRole('checkbox', { name: 'Sous-étape 2' });

  await expect(parent).toBeDisabled();
  await expect(parent).not.toBeChecked();

  // Une seule sous-étape cochée → la quête reste incomplète.
  await step1.click();
  await expect(step1).toBeChecked();
  await expect(parent).not.toBeChecked();

  // Dernière sous-étape cochée → auto-complétion de la quête → archivage de la carte.
  await step2.click();

  // toggleQuestStep est async (useTransition) + revalide /exposition et /pantheon : on attend
  // que la carte quitte l'Exposition avant de naviguer (même précaution que core-loop.spec.ts).
  await expect(page.getByText('Carte à sous-étapes')).toHaveCount(0);

  await page.goto('/pantheon');
  await expect(page.getByRole('listitem', { name: 'Carte à sous-étapes' })).toBeVisible();
});
