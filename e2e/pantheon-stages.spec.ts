// e2e/pantheon-stages.spec.ts
import { test, expect } from '@playwright/test';
import { seedArchivedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { gotoRoom, waitForHydratedGrid } from './helpers/page';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('Panthéon : switcher entre les stades Base et Nv.1 dans l’inspecteur (issue #84)', async ({ page }) => {
  await seedArchivedCard(userId, { name: 'Carte évoluée', questsTotal: 5, questsCompleted: 5 });

  await gotoRoom(page, '/pantheon');
  await waitForHydratedGrid(page);
  await page.getByText('Carte évoluée').click();

  const inspector = page.getByRole('dialog', { name: /Inspecteur/ });
  await expect(inspector.getByRole('tab', { name: 'Nv. 1' })).toHaveAttribute('aria-selected', 'true');
  await expect(inspector.getByRole('tab', { name: 'Nv. 2' })).toHaveCount(0);

  await inspector.getByRole('tab', { name: 'Base' }).click();
  await expect(inspector.getByRole('tab', { name: 'Base' })).toHaveAttribute('aria-selected', 'true');
  await expect(inspector.getByRole('tab', { name: 'Nv. 1' })).toHaveAttribute('aria-selected', 'false');
});
