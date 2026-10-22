// e2e/next-quests.spec.ts
// RG-21 (issues #159, #190) : la prochaine quête se coche depuis le cartel sans ouvrir l'inspecteur, ou depuis
// le tiroir « Prochaines quêtes » (téléphone, fermé par défaut, plus de mémorisation).
import { test, expect, type Page } from '@playwright/test';
import { seedCard, seedCardWithSteps, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { openNextQuestsSheet, waitForHydratedExposition } from './helpers/exposition';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
});

test.afterEach(async () => {
  await cleanupUserCards(userId);
});

// Les Server Actions postent vers la page courante (/exposition).
// À créer AVANT le geste qui déclenche l'action (Promise.all).
function serverAction(page: Page) {
  return page.waitForResponse(
    resp => resp.request().method() === 'POST' && resp.url().includes('/exposition') && resp.status() === 200
  );
}

test.describe('mobile (390x844) — tiroir fermé par défaut', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('cocher la prochaine quête depuis le tiroir, puis annuler (RG-21)', async ({ page }) => {
    await seedCard(userId, { status: 'HAND', name_base: 'Projet bandeau' });
    await page.goto('/exposition');
    await waitForHydratedExposition(page);
    await expect(page.getByRole('dialog', { name: 'Prochaines quêtes' })).toHaveCount(0);

    const panel = await openNextQuestsSheet(page);
    await expect(panel.getByText('Étape 1')).toBeVisible();

    await Promise.all([
      serverAction(page),
      panel.getByRole('button', { name: 'Cocher « Étape 1 » — Projet bandeau' }).click(),
    ]);
    await expect(panel.getByText('Étape 2')).toBeVisible();
    await expect(page.getByRole('status', { name: 'Notifications' })).toContainText('Cochée : Étape 1');
    // Le tiroir reste ouvert après une coche.
    await expect(panel).toBeVisible();

    await Promise.all([serverAction(page), page.getByRole('button', { name: 'Annuler' }).click()]);
    await expect(panel.getByText('Étape 1')).toBeVisible();

    await page.reload();
    await waitForHydratedExposition(page);
    const reopened = await openNextQuestsSheet(page);
    await expect(reopened.getByText('Étape 1')).toBeVisible();
  });

  test('sous-étape : la ligne passe à la sous-étape suivante, persistée', async ({ page }) => {
    await seedCardWithSteps(userId);
    await page.goto('/exposition');
    await waitForHydratedExposition(page);
    const panel = await openNextQuestsSheet(page);

    await Promise.all([
      serverAction(page),
      panel.getByRole('button', { name: 'Cocher « Sous-étape 1 » — Carte à sous-étapes' }).click(),
    ]);
    await expect(panel.getByText('Sous-étape 2')).toBeVisible();

    await page.reload();
    await waitForHydratedExposition(page);
    const reopened = await openNextQuestsSheet(page);
    await expect(reopened.getByText('Sous-étape 2')).toBeVisible();
  });
});

test('desktop : la case du cartel coche sans ouvrir l’inspecteur, le bouton du tiroir est masqué', async ({ page }) => {
  await seedCard(userId, { status: 'HAND', name_base: 'Projet desktop' });
  await page.goto('/exposition');
  await waitForHydratedExposition(page);
  await expect(page.getByRole('button', { name: 'Prochaines quêtes' })).toBeHidden();

  await Promise.all([
    serverAction(page),
    page.getByRole('button', { name: 'Cocher « Étape 1 » — Projet desktop' }).click(),
  ]);
  await expect(page.getByRole('dialog', { name: /Inspecteur/ })).toHaveCount(0);
  await expect(page.getByRole('status', { name: 'Notifications' })).toContainText('Cochée : Étape 1');
  await expect(page.getByRole('button', { name: 'Cocher « Étape 2 » — Projet desktop' })).toBeVisible();
});
