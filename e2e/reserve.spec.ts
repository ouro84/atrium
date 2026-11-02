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

// #242 : sur bureau, une chemise prenait la largeur intrinsèque de ses pochettes, calculée sur leur TEXTE (la
// carte est `container-type: inline-size`, donc de largeur intrinsèque nulle) : avec des projets courts, la
// chemise « Autre » (une carte) était plus étroite que sa pochette et la carte débordait du papier, et la
// chemise à trois cartes, comprimée, passait ses pochettes à la ligne alors que la rangée avait la place.
// Le Chromium de Playwright (149) n'a pas ce défaut (Chrome 131 l'a) : ce test garde la géométrie attendue, la
// garde du correctif lui-même est `reserve-css.test.ts` (`width` de `.sleeve`).
for (const width of [1100, 1440]) {
  test.describe(`bureau (${width}px)`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('chaque chemise contient ses pochettes, aucune carte ne déborde du papier', async ({ page }) => {
      await seedCard(userId, { name_base: 'Fondation', status: 'DECK', category: 'Bricolage', origin_title: 'Extension maison' });
      await seedCard(userId, { name_base: 'Mortier', status: 'DECK', category: 'Bricolage', origin_title: 'Recoller plinthes' });
      await seedCard(userId, { name_base: 'Truelle', status: 'DECK', category: 'Bricolage', origin_title: 'Mur' });
      await seedCard(userId, { name_base: 'Gnome', status: 'DECK', category: 'Autre', origin_title: 'AppTV' });
      await page.goto('/reserve');
      await waitForHydratedReserve(page);

      const folders = page.locator('main section');
      await expect(folders).toHaveCount(2);
      for (const folder of await folders.all()) {
        const body = await folder.locator(':scope > div:nth-child(2)').boundingBox();
        expect(body).not.toBeNull();
        for (const sleeve of await folder.locator('[role="list"] > li').all()) {
          const box = await sleeve.boundingBox();
          expect(box).not.toBeNull();
          expect(box!.x).toBeGreaterThanOrEqual(body!.x);
          expect(box!.x + box!.width).toBeLessThanOrEqual(body!.x + body!.width + 0.5);
        }
      }

      // Trois pochettes de 230 px tiennent sur une ligne à ces largeurs : la chemise ne les passe pas à la ligne.
      const tops = await page
        .locator('main section', { has: page.getByRole('heading', { name: 'Bricolage', exact: true }) })
        .locator('[role="list"] > li')
        .evaluateAll(els => els.map(el => Math.round(el.getBoundingClientRect().top)));
      expect(new Set(tops).size).toBe(1);
    });
  });
}
