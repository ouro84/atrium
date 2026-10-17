// e2e/profil-stats.spec.ts
import { test, expect } from '@playwright/test';
import { seedArchivedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
  await seedArchivedCard(userId, {
    name: 'Stats UR',
    questsTotal: 3,
    questsCompleted: 3,
    rarity: 'UR',
    category: 'Bricolage',
    hp: 50,
  });
  await seedArchivedCard(userId, {
    name: 'Stats SR',
    questsTotal: 2,
    questsCompleted: 2,
    rarity: 'SR',
    category: 'Bricolage',
    hp: 20,
  });
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('Profil : statistiques en vue unique, barres par rareté et par catégorie (#196)', async ({ page }) => {
  await page.goto('/profil');
  // Scopé à la section Statistiques : "Bricolage" existe aussi comme catégorie du
  // référentiel plus bas sur la page, texte ambigu sans ce scope.
  const stats = page.getByRole('region', { name: 'Statistiques' });

  await expect(stats.getByText('cartes archivées')).toBeVisible();
  await expect(stats.getByText('h investies')).toBeVisible();
  await expect(stats.getByRole('tab')).toHaveCount(0);

  const byRarity = stats.getByRole('list', { name: 'Cartes archivées par rareté' });
  await expect(byRarity).toContainText('UR');
  await expect(byRarity).toContainText('SR');

  const byCategory = stats.getByRole('list', { name: 'Cartes archivées par catégorie' });
  await expect(byCategory).toContainText('Bricolage');
});
