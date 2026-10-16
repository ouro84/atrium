// e2e/next-quests.spec.ts
// RG-21 (issue #159) : bandeau « Prochaines quêtes » sur /exposition.
import { test, expect, type Page } from '@playwright/test';
import { seedCard, seedCardWithSteps, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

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

// La liste est rendue dès le HTML serveur (défaut CSS) mais n'est cliquable
// qu'après hydratation : aria-expanded n'apparaît qu'à ce moment-là.
async function waitForHydratedPanel(page: Page, expanded: 'true' | 'false') {
  await expect(page.getByRole('button', { name: 'Prochaines quêtes' })).toHaveAttribute('aria-expanded', expanded);
}

test.describe('mobile (390x844) — bandeau déplié par défaut', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('cocher la prochaine quête, puis annuler (RG-21)', async ({ page }) => {
    await seedCard(userId, { status: 'HAND', name_base: 'Projet bandeau' });
    await page.goto('/exposition');
    const panel = page.getByRole('region', { name: 'Prochaines quêtes' });
    await waitForHydratedPanel(page, 'true');
    await expect(panel.getByText('Étape 1')).toBeVisible();

    await Promise.all([
      serverAction(page),
      panel.getByRole('button', { name: 'Cocher « Étape 1 » — Projet bandeau' }).click(),
    ]);
    await expect(panel.getByText('Étape 2')).toBeVisible();
    await expect(page.getByRole('status', { name: 'Notifications' })).toContainText('Coché');

    await Promise.all([serverAction(page), page.getByRole('button', { name: 'Annuler' }).click()]);
    await expect(panel.getByText('Étape 1')).toBeVisible();

    await page.reload();
    await expect(page.getByRole('region', { name: 'Prochaines quêtes' }).getByText('Étape 1')).toBeVisible();
  });

  test('sous-étape : la ligne passe à la sous-étape suivante, persistée', async ({ page }) => {
    await seedCardWithSteps(userId);
    await page.goto('/exposition');
    const panel = page.getByRole('region', { name: 'Prochaines quêtes' });
    await waitForHydratedPanel(page, 'true');

    await Promise.all([
      serverAction(page),
      panel.getByRole('button', { name: 'Cocher « Sous-étape 1 » — Carte à sous-étapes' }).click(),
    ]);
    await expect(panel.getByText('Sous-étape 2')).toBeVisible();

    await page.reload();
    await expect(page.getByRole('region', { name: 'Prochaines quêtes' }).getByText('Sous-étape 2')).toBeVisible();
  });
});

test('desktop : replié par défaut, état mémorisé après rechargement', async ({ page }) => {
  await seedCard(userId, { status: 'HAND', name_base: 'Projet desktop' });
  await page.goto('/exposition');
  const toggle = page.getByRole('button', { name: 'Prochaines quêtes' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Prochaines quêtes' })).toHaveAttribute('aria-expanded', 'true');
});
