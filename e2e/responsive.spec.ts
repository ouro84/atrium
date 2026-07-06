// e2e/responsive.spec.ts
// Vérifications multi-viewport (issue #22) : hamburger mobile, colonnes desktop,
// aucun scroll horizontal. Session = compte A (storageState).
import { test, expect } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
  for (let i = 1; i <= 6; i++) {
    await seedCard(userId, { name_base: `Grille ${i}`, status: 'DECK' });
  }
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test.describe('mobile (375px)', () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test('hamburger présent, drawer ouvre/ferme, grille 2 colonnes, pas de scroll horizontal', async ({ page }) => {
    await page.goto('/reserve');

    const toggle = page.getByRole('button', { name: 'Ouvrir le menu' });
    await expect(toggle).toBeVisible();

    await toggle.click();
    await expect(page.getByRole('button', { name: 'Fermer le menu' })).toBeVisible();
    await page.getByRole('button', { name: 'Fermer le menu' }).click();
    await expect(page.getByRole('button', { name: 'Ouvrir le menu' })).toBeVisible();

    // 2 colonnes : les cartes 0 et 1 partagent la même ligne, la carte 2 est plus bas.
    // Scopé à <main> : AppNav a lui aussi un <ul role="list"> (liens de nav) dans <header>,
    // que le sélecteur global matcherait sinon (caché en mobile → boundingBox() null,
    // visible en desktop → faussement compté comme "même ligne").
    const items = page.locator('main [role="list"] > li');
    const box0 = await items.nth(0).boundingBox();
    const box1 = await items.nth(1).boundingBox();
    const box2 = await items.nth(2).boundingBox();
    expect(box0 && box1 ? Math.abs(box0.y - box1.y) : 999).toBeLessThan(5);
    expect(box0 && box2 ? box2.y - box0.y : 0).toBeGreaterThan(10);

    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasHorizontalScroll).toBe(false);
  });
});

test.describe('desktop large (1920px)', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('hamburger absent, container borné, au moins 4 colonnes visibles', async ({ page }) => {
    await page.goto('/reserve');

    await expect(page.getByRole('button', { name: 'Ouvrir le menu' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Réserve' }).first()).toBeVisible();

    // Scopé à <main> — voir commentaire équivalent dans le test mobile ci-dessus.
    const items = page.locator('main [role="list"] > li');
    const firstBox = await items.nth(0).boundingBox();
    let sameRowCount = 0;
    for (let i = 0; i < 6; i++) {
      const box = await items.nth(i).boundingBox();
      if (box && firstBox && Math.abs(box.y - firstBox.y) < 5) sameRowCount++;
    }
    expect(sameRowCount).toBeGreaterThanOrEqual(4);

    const containerWidth = await page.evaluate(() => {
      const h1 = document.querySelector('h1');
      return h1?.closest('div')?.getBoundingClientRect().width ?? 0;
    });
    expect(containerWidth).toBeLessThanOrEqual(1820);

    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasHorizontalScroll).toBe(false);
  });
});

test.describe('redimensionnement', () => {
  test('aucun scroll horizontal à plusieurs largeurs', async ({ page }) => {
    await page.goto('/reserve');

    for (const width of [375, 480, 768, 1024, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const hasHorizontalScroll = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(hasHorizontalScroll).toBe(false);
    }
  });
});
