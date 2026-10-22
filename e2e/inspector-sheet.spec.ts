// e2e/inspector-sheet.spec.ts
// Fiche de conservation (#195) : au téléphone (390 × 844), un nom long passe à la ligne sans
// pousser « ⋯ » ni « × » hors de l'écran, la carte fait au moins 200 px, la première quête reste
// visible au-dessus de la barre collante « Cocher la prochaine quête », rien ne déborde en largeur ;
// au bureau (1440 × 900), le plein écran porte la carte à hauteur d'écran. Session = compte A
// (storageState) ; données seedées par la clé service, nettoyées avant et après.
import { test, expect, type Locator } from '@playwright/test';
import { seedArchivedCard, seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { waitForHydratedExposition } from './helpers/exposition';

const LONG_NAME = 'Carte au nom vraiment très long pour la fiche';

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

async function expectInside(target: Locator, width: number): Promise<void> {
  const box = (await target.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
}

test.describe('téléphone 390 × 844', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('Exposition : nom long, carte ≥ 200 px, première quête au-dessus de la barre collante', async ({ page }) => {
    await seedCard(userId, { name_base: LONG_NAME, status: 'HAND' });
    await page.goto('/exposition');
    await waitForHydratedExposition(page);
    await page.getByText(LONG_NAME).first().click();

    const dialog = page.getByRole('dialog', { name: /Inspecteur/ });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { level: 1, name: LONG_NAME })).toBeVisible();

    const first = (await dialog.getByRole('checkbox', { name: 'Étape 1', exact: true }).boundingBox())!;
    const bar = (await dialog.getByRole('button', { name: /^Cocher la prochaine quête/ }).boundingBox())!;
    expect(first.y + first.height).toBeLessThanOrEqual(bar.y);

    const card = (await dialog.locator('article').first().boundingBox())!;
    expect(card.width).toBeGreaterThanOrEqual(200);

    await expectInside(dialog.getByRole('button', { name: "Fermer l'inspecteur" }), 390);
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  });

  test('Panthéon : nom long, « Actions de la carte » et « × » à 44 px dans les 390 px', async ({ page }) => {
    await seedArchivedCard(userId, { name: LONG_NAME, questsTotal: 2, questsCompleted: 2 });
    await page.goto('/pantheon');
    await waitForHydratedExposition(page);
    await page.getByRole('listitem', { name: LONG_NAME }).getByRole('button', { name: 'Ouvrir la fiche' }).click();

    const dialog = page.getByRole('dialog', { name: /Inspecteur/ });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { level: 1, name: LONG_NAME })).toBeVisible();

    const card = (await dialog.locator('article').first().boundingBox())!;
    expect(card.width).toBeGreaterThanOrEqual(200);

    await expectInside(dialog.getByRole('button', { name: 'Actions de la carte' }), 390);
    await expectInside(dialog.getByRole('button', { name: "Fermer l'inspecteur" }), 390);
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
});

test.describe('bureau 1440 × 900', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('« Agrandir » : la carte du plein écran fait au moins 700 px de haut', async ({ page }) => {
    await seedCard(userId, { name_base: 'Carte à hauteur d’écran', status: 'HAND' });
    await page.goto('/exposition');
    await waitForHydratedExposition(page);
    await page.getByText('Carte à hauteur d’écran').first().click();

    await page.getByRole('dialog', { name: /Inspecteur/ }).getByRole('button', { name: /^Agrandir/ }).click();
    const fullscreen = page.getByRole('dialog', { name: /Vue plein écran/ });
    await expect(fullscreen).toBeVisible();
    const card = (await fullscreen.locator('article').boundingBox())!;
    expect(card.height).toBeGreaterThanOrEqual(700);
  });
});
