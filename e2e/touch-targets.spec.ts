// e2e/touch-targets.spec.ts
// Cibles tactiles ≥44x44px sur mobile (issue #40) : onglets de nav (#189), fermeture
// Inspecteur, cartel de l’Exposition (⋯, Remiser, case, flèches, pastille, #190), actions de la fiche de la Réserve (Exposer, menu « Actions de
// la carte » et son entrée « Supprimer… », #192) ; puis (issue #187) onglets de stade,
// filtres de la Réserve et libellés de sous-étape. Viewport 390x844 = celui de
// l'audit UI/UX du 06/07/2026 qui a mesuré les tailles fautives.
import { test, expect } from '@playwright/test';
import { seedCard, seedArchivedCard, seedCardWithSteps, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { waitForHydratedExposition } from './helpers/exposition';
import { INSPECTOR_NAMES, openReserveCard } from './helpers/reserve';
import { gotoRoom, waitForHydratedGrid } from './helpers/page';

const MIN_SIZE = 44;

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
  await seedCard(userId, { name_base: 'Cible tactile HAND', status: 'HAND' });
  await seedCard(userId, { name_base: 'Cible tactile DECK', status: 'DECK' });
  // 5 quêtes toutes cochées : le Panthéon affiche les onglets de stade Base / Nv. 1.
  await seedArchivedCard(userId, { name: 'Cible tactile ARCHIVED', questsTotal: 5, questsCompleted: 5 });
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test.describe('mobile (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('chaque onglet de la barre du bas ≥44x44px', async ({ page }) => {
    await gotoRoom(page, '/reserve');
    const links = page.getByRole('navigation', { name: 'Onglets' }).getByRole('link');
    await expect(links).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      const box = await links.nth(i).boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(MIN_SIZE);
      expect(box?.height).toBeGreaterThanOrEqual(MIN_SIZE);
    }
  });

  test('cartel de l’Exposition (⋯, Remiser, case, flèches, pastille) ≥44x44px (#190)', async ({ page }) => {
    await gotoRoom(page, '/exposition');
    await waitForHydratedExposition(page);
    const size = async (locator: ReturnType<typeof page.getByRole>) => {
      const box = await locator.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(MIN_SIZE);
      expect(box?.height).toBeGreaterThanOrEqual(MIN_SIZE);
    };
    const menu = page.getByRole('button', { name: 'Actions : Cible tactile HAND' });
    await size(menu);
    await size(page.getByRole('button', { name: /^Cocher « Étape 1 » — Cible tactile HAND/ }));
    await size(page.getByRole('button', { name: 'Carte précédente' }));
    await size(page.getByRole('button', { name: 'Carte suivante' }));
    await size(page.getByRole('button', { name: /^Carte 1 sur 1 : / }));
    await menu.click();
    const remiser = await page.getByRole('menuitem', { name: 'Remiser Cible tactile HAND' }).boundingBox();
    expect(remiser?.height).toBeGreaterThanOrEqual(MIN_SIZE);
  });

  test('actions de la fiche (Réserve) ≥44px', async ({ page }) => {
    await gotoRoom(page, '/reserve');
    const inspector = await openReserveCard(page, 'Cible tactile DECK');
    const exposer = await inspector.getByRole('button', { name: INSPECTOR_NAMES.expose('Cible tactile DECK') }).boundingBox();
    expect(exposer?.height).toBeGreaterThanOrEqual(MIN_SIZE);

    const menu = inspector.getByRole('button', { name: INSPECTOR_NAMES.menu });
    const menuBox = await menu.boundingBox();
    expect(menuBox?.width).toBeGreaterThanOrEqual(MIN_SIZE);
    expect(menuBox?.height).toBeGreaterThanOrEqual(MIN_SIZE);

    await menu.click();
    const supprimer = await page.getByRole('menuitem', { name: INSPECTOR_NAMES.deleteEntry }).boundingBox();
    expect(supprimer?.height).toBeGreaterThanOrEqual(MIN_SIZE);
  });

  test("onglets de stade de l'inspecteur ≥44px de haut", async ({ page }) => {
    await gotoRoom(page, '/pantheon');
    await waitForHydratedGrid(page);
    await page.getByText('Cible tactile ARCHIVED').first().click();
    const tabs = page.getByRole('dialog', { name: /Inspecteur/ }).getByRole('tablist', { name: 'Stade affiché' }).getByRole('tab');
    await expect(tabs.first()).toBeVisible();
    const count = await tabs.count();
    expect(count).toBeGreaterThan(1);
    for (let i = 0; i < count; i++) {
      const box = await tabs.nth(i).boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(MIN_SIZE);
      expect(box?.width).toBeGreaterThanOrEqual(MIN_SIZE);
    }
  });

  test('filtres de la Réserve ≥44px de haut (#191)', async ({ page }) => {
    await gotoRoom(page, '/reserve');
    for (const name of ['Trier par', 'Filtrer']) {
      // Scopé à `main` : la copie serveur cachée d'une page streamée n'y est jamais (#155).
      const box = await page.getByRole('main').getByLabel(name).boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(MIN_SIZE);
    }
    // Chaque onglet de catégorie et chaque pochette (« Consulter … ») est une cible ≥ 44 px.
    const radios = page.getByRole('radio');
    await expect(radios.first()).toBeVisible();
    const radioCount = await radios.count();
    expect(radioCount).toBeGreaterThan(1);
    for (let i = 0; i < radioCount; i++) {
      const box = await radios.nth(i).boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(MIN_SIZE);
    }
    const open = await page.getByRole('button', { name: 'Consulter Cible tactile DECK' }).boundingBox();
    expect(open?.width).toBeGreaterThanOrEqual(MIN_SIZE);
    expect(open?.height).toBeGreaterThanOrEqual(MIN_SIZE);
  });

  test('libellé de sous-étape ≥44px de haut', async ({ page }) => {
    await seedCardWithSteps(userId);
    await gotoRoom(page, '/exposition');
    await waitForHydratedGrid(page);
    await page.getByText('Carte à sous-étapes').first().click();
    const label = page.getByRole('checkbox', { name: 'Sous-étape 1' }).locator('xpath=ancestor::label');
    await expect(label).toBeVisible();
    const box = await label.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(MIN_SIZE);
  });

  test("fermeture de l'Inspecteur ≥44x44px", async ({ page }) => {
    await gotoRoom(page, '/exposition');
    await waitForHydratedGrid(page);
    await page.getByText('Cible tactile HAND').first().click();
    const box = await page.getByRole('button', { name: "Fermer l'inspecteur" }).boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(MIN_SIZE);
    expect(box?.height).toBeGreaterThanOrEqual(MIN_SIZE);
  });
});

test.describe('desktop (1280x800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('liens de la barre du haut, Atelier et avatar ≥44px de haut', async ({ page }) => {
    await gotoRoom(page, '/reserve');
    const nav = page.getByRole('navigation', { name: 'Navigation principale' });
    for (const name of ['Exposition', 'Réserve', 'Panthéon', 'Atelier', 'Profil']) {
      const box = await nav.getByRole('link', { name, exact: true }).boundingBox();
      expect(box?.height, name).toBeGreaterThanOrEqual(MIN_SIZE);
    }
  });
});
