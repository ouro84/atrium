// e2e/pantheon-rarity-sections.spec.ts
import { test, expect } from '@playwright/test';
import { seedArchivedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { gotoRoom, waitForHydratedGrid } from './helpers/page';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
  await seedArchivedCard(userId, {
    name: 'Section LR',
    questsTotal: 2,
    questsCompleted: 2,
    rarity: 'LR',
    category: 'Tech',
  });
  await seedArchivedCard(userId, {
    name: 'Section SR',
    questsTotal: 2,
    questsCompleted: 2,
    rarity: 'SR',
    category: 'Bricolage',
  });
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('Panthéon : tri "Rareté" regroupe en sections LR → SR, sections vides masquées (issue #113)', async ({ page }) => {
  await gotoRoom(page, '/pantheon');
  // Un choix de tri avant l'hydratation serait perdu (select contrôlé par React).
  await waitForHydratedGrid(page);

  // Tri par défaut (archivage) : pas de section, grille plate.
  await expect(page.getByText('Légendaires (LR)')).toHaveCount(0);

  // Tri "Rareté" : sections dans l'ordre de prestige décroissant, une seule
  // rareté possédée par section (LR/SR), les autres (UR/SSR) sans carte → masquées.
  await page.getByRole('main').getByLabel('Trier par').selectOption('rarity');

  const sectionHeaders = page.getByText(/^(Légendaires|Ultra Rares|Super Rares)/);
  await expect(sectionHeaders).toHaveText(['Légendaires (LR)', 'Super Rares (SR)']);

  // Filtre catégorie appliqué avant le sectionnement : ne garder que "Tech" (LR)
  // fait disparaître la section SR (catégorie Bricolage).
  await page.getByRole('main').getByLabel('Filtrer').selectOption('Tech');
  await expect(page.getByText('Légendaires (LR)')).toBeVisible();
  await expect(page.getByText('Super Rares (SR)')).toHaveCount(0);
});
