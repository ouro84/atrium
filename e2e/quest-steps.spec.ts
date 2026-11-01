// e2e/quest-steps.spec.ts
import { test, expect } from '@playwright/test';
import { seedCardWithSteps, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { gotoRoom, waitForHydratedGrid } from './helpers/page';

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

  await gotoRoom(page, '/exposition');
  await waitForHydratedGrid(page);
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
  // toggleQuestStep est optimiste côté client (issue #97) et l'inspecteur reste ouvert sur
  // la carte archivée (issue #98, texte plus retiré de la page) : on attend directement la
  // réponse de la Server Action (POST vers /exposition) avant de naviguer (même principe que
  // core-loop.spec.ts).
  await Promise.all([
    page.waitForResponse(
      resp => resp.request().method() === 'POST' && resp.url().includes('/exposition') && resp.status() === 200
    ),
    step2.click(),
  ]);

  // La grille (hors inspecteur) ne montre plus la carte archivée.
  await expect(page.locator('main [role="list"]').getByText('Carte à sous-étapes')).toHaveCount(0);

  await gotoRoom(page, '/pantheon');
  await expect(page.getByRole('listitem', { name: 'Carte à sous-étapes' })).toBeVisible();
});
