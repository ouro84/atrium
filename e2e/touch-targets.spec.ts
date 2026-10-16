// e2e/touch-targets.spec.ts
// Cibles tactiles ≥44x44px sur mobile (issue #40) : onglets de nav (#189), fermeture
// Inspecteur, Remiser, Exposer, Supprimer. Viewport 390x844 = celui de
// l'audit UI/UX du 06/07/2026 qui a mesuré les tailles fautives.
import { test, expect } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

const MIN_SIZE = 44;

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
  await seedCard(userId, { name_base: 'Cible tactile HAND', status: 'HAND' });
  await seedCard(userId, { name_base: 'Cible tactile DECK', status: 'DECK' });
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test.describe('mobile (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('chaque onglet de la barre du bas ≥44x44px', async ({ page }) => {
    await page.goto('/reserve');
    const links = page.getByRole('navigation', { name: 'Onglets' }).getByRole('link');
    await expect(links).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      const box = await links.nth(i).boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(MIN_SIZE);
      expect(box?.height).toBeGreaterThanOrEqual(MIN_SIZE);
    }
  });

  test('bouton Remiser (Exposition) ≥44px de hauteur', async ({ page }) => {
    await page.goto('/exposition');
    const box = await page.getByRole('button', { name: 'Remiser Cible tactile HAND' }).boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(MIN_SIZE);
  });

  test('boutons Exposer et Supprimer (Réserve) ≥44px de hauteur', async ({ page }) => {
    await page.goto('/reserve');
    const exposer = await page.getByRole('button', { name: 'Exposer Cible tactile DECK' }).boundingBox();
    const supprimer = await page.getByRole('button', { name: 'Supprimer Cible tactile DECK' }).boundingBox();
    expect(exposer?.height).toBeGreaterThanOrEqual(MIN_SIZE);
    expect(supprimer?.height).toBeGreaterThanOrEqual(MIN_SIZE);
  });

  test("fermeture de l'Inspecteur ≥44x44px", async ({ page }) => {
    await page.goto('/exposition');
    await page.getByText('Cible tactile HAND').first().click();
    const box = await page.getByRole('button', { name: "Fermer l'inspecteur" }).boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(MIN_SIZE);
    expect(box?.height).toBeGreaterThanOrEqual(MIN_SIZE);
  });
});

test.describe('desktop (1280x800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('liens de la barre du haut, Atelier et avatar ≥44px de haut', async ({ page }) => {
    await page.goto('/reserve');
    const nav = page.getByRole('navigation', { name: 'Navigation principale' });
    for (const name of ['Exposition', 'Réserve', 'Panthéon', 'Atelier', 'Profil']) {
      const box = await nav.getByRole('link', { name, exact: true }).boundingBox();
      expect(box?.height, name).toBeGreaterThanOrEqual(MIN_SIZE);
    }
  });
});
