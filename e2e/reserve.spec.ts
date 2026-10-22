// e2e/reserve.spec.ts
// Réserve en chemises par catégorie (#191) : une chemise par catégorie (la plus garnie d'abord), projet et
// avancement lisibles sans ouvrir la fiche, aucun bouton Exposer / Supprimer dans la grille, filtre par
// onglet, une seule rangée de filtres sur téléphone, un seul message d'Exposition pleine, aucun scroll
// horizontal à 320 px avec un projet très long. Session = compte A (storageState).
import { test, expect } from '@playwright/test';
import { seedCard, setQuestsCompleted, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { INSPECTOR_NAMES, waitForHydratedReserve } from './helpers/reserve';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
});

test.beforeEach(async () => {
  await cleanupUserCards(userId);
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

/** Titres d'onglet de chaque chemise (le premier `h2` de la section, pas ceux des cartes). */
const FOLDER_TITLES = 'main section > div:first-child > h2';

async function seedThreeCategories(): Promise<void> {
  await seedCard(userId, { name_base: 'Jardin A', status: 'DECK', category: 'Jardinage' });
  await seedCard(userId, { name_base: 'Jardin B', status: 'DECK', category: 'Jardinage' });
  await seedCard(userId, { name_base: 'Maison A', status: 'DECK', category: 'Maison' });
  await seedCard(userId, { name_base: 'Tech A', status: 'DECK', category: 'Tech' });
}

test('une chemise par catégorie, la plus garnie en premier', async ({ page }) => {
  await seedThreeCategories();
  await page.goto('/reserve');
  await waitForHydratedReserve(page);
  await expect(page.locator(FOLDER_TITLES)).toHaveText(['Jardinage', 'Maison', 'Tech']);
});

test('projet et avancement lisibles dans la chemise, sans ouvrir la fiche', async ({ page }) => {
  const cardId = await seedCard(userId, {
    name_base: 'Alpha',
    status: 'DECK',
    category: 'Jardinage',
    origin_title: 'Paver l’allée du cabanon',
  });
  await setQuestsCompleted(cardId, 1);
  await page.goto('/reserve');
  await waitForHydratedReserve(page);

  await expect(page.getByText('1 quête sur 2')).toBeVisible();
  await expect(page.getByLabel('Stades')).toBeVisible();
  await expect(page.getByRole('button', { name: INSPECTOR_NAMES.open('Alpha') })).toHaveAccessibleDescription(
    /Paver l’allée du cabanon.*1 quête sur 2/,
  );
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('aucun bouton Exposer ni Supprimer dans la salle, fiche fermée', async ({ page }) => {
  await seedThreeCategories();
  await page.goto('/reserve');
  await waitForHydratedReserve(page);
  await expect(page.getByRole('button', { name: INSPECTOR_NAMES.open('Jardin A') })).toBeVisible();
  await expect(page.locator('main').getByRole('button', { name: /^(Exposer|Supprimer)/ })).toHaveCount(0);
});

test('l’onglet d’une catégorie masque les autres chemises, « Toutes » les rend', async ({ page }) => {
  await seedThreeCategories();
  await page.goto('/reserve');
  await waitForHydratedReserve(page);
  await expect(page.locator(FOLDER_TITLES)).toHaveCount(3);

  await page.getByRole('radio', { name: 'Maison' }).click();
  await expect(page.locator(FOLDER_TITLES)).toHaveText(['Maison']);

  await page.getByRole('radio', { name: 'Toutes' }).click();
  await expect(page.locator(FOLDER_TITLES)).toHaveCount(3);
});

test.describe('Exposition pleine', () => {
  test('un seul message, quel que soit le filtre', async ({ page }) => {
    for (let i = 1; i <= 5; i++) {
      await seedCard(userId, { name_base: `Active ${i}`, status: 'HAND' });
    }
    await seedThreeCategories();
    await page.goto('/reserve');
    await waitForHydratedReserve(page);
  await waitForHydratedReserve(page);

    const notice = page.getByText('Exposition pleine — libère une place.');
    await expect(notice).toHaveCount(1);
    await page.getByRole('radio', { name: 'Tech' }).click();
    await expect(page.locator(FOLDER_TITLES)).toHaveText(['Tech']);
    await expect(notice).toHaveCount(1);
  });
});

test.describe('mobile (375px)', () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test('une seule rangée de filtres avant la première carte', async ({ page }) => {
    await seedThreeCategories();
    await page.goto('/reserve');
    await waitForHydratedReserve(page);
  await waitForHydratedReserve(page);

    const sort = page.getByRole('button', { name: /^Trier par/ });
    const firstTab = page.getByRole('radio').first();
    const row = page.getByRole('group', { name: 'Filtres' });
    await expect(sort).toBeVisible();
    const sortBox = await sort.boundingBox();
    const tabBox = await firstTab.boundingBox();
    expect(sortBox && tabBox ? Math.abs(sortBox.y - tabBox.y) : 999).toBeLessThan(5);

    const rowBox = await row.boundingBox();
    const cardBox = await page.locator('main [role="list"] > li').first().boundingBox();
    expect(rowBox && cardBox ? cardBox.y - (rowBox.y + rowBox.height) : 999).toBeLessThan(150);
  });
});

test.describe('très petit écran (320px)', () => {
  test.use({ viewport: { width: 320, height: 800 } });

  test('aucun scroll horizontal de la page avec un projet de 200 caractères', async ({ page }) => {
    await seedCard(userId, {
      name_base: 'Long projet',
      status: 'DECK',
      category: 'Jardinage',
      origin_title: `${'Restaurer le four à pain du jardin '.repeat(4)}${'x'.repeat(60)}`.slice(0, 200),
    });
    await seedCard(userId, { name_base: 'Autre', status: 'DECK', category: 'Maison', origin_title: 'x'.repeat(200) });
    // Un nom de catégorie très long : l'onglet de la chemise s'abrège, il ne fait pas défiler la page.
    await seedCard(userId, { name_base: 'Longue catégorie', status: 'DECK', category: `Catégorie ${'très longue '.repeat(8)}`.trim() });
    await page.goto('/reserve');
    await waitForHydratedReserve(page);
  await waitForHydratedReserve(page);
    await expect(page.getByRole('button', { name: INSPECTOR_NAMES.open('Long projet') })).toBeVisible();

    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalScroll).toBe(false);
  });
});
