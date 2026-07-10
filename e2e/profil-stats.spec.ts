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

test('Profil : section stats affiche les totaux et bascule vers le graphique (issue #112)', async ({ page }) => {
  await page.goto('/profil');
  const stats = page.getByRole('region', { name: 'Statistiques' });

  // Onglet "Chiffres" par défaut : totaux cohérents avec les 2 cartes archivées seedées.
  // Scopé à la section Statistiques : "Bricolage" existe aussi comme catégorie du
  // référentiel plus bas sur la page (table Catégories), texte ambigu sans ce scope.
  await expect(stats.getByRole('tab', { name: 'Chiffres' })).toHaveAttribute('aria-selected', 'true');
  await expect(stats.getByText('cartes archivées')).toBeVisible();
  await expect(stats.getByText('h investies')).toBeVisible();
  await expect(stats.getByText('Bricolage')).toBeVisible();

  // Bascule vers "Graphique" : le SVG apparaît, les chiffres disparaissent.
  await stats.getByRole('tab', { name: 'Graphique' }).click();
  await expect(stats.getByRole('tab', { name: 'Graphique' })).toHaveAttribute('aria-selected', 'true');
  await expect(stats.getByRole('img', { name: /répartition/i })).toBeVisible();
  await expect(stats.getByText('Bricolage')).toHaveCount(0);

  // Retour à "Chiffres" : les totaux réapparaissent.
  await stats.getByRole('tab', { name: 'Chiffres' }).click();
  await expect(stats.getByText('Bricolage')).toBeVisible();
});
