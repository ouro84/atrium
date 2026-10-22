// e2e/exposition-salle.spec.ts
// La salle d'Exposition (#190) : cartel et coche sans inspecteur, règle des 220 px à toutes les
// largeurs, carrousel mobile, états vides, budget d'idle (lampes hors des articles), mouvement réduit.
import { test, expect, type Page } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { waitForHydratedExposition } from './helpers/exposition';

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

async function seedHand(count: number): Promise<void> {
  for (let i = 1; i <= count; i++) {
    await seedCard(userId, { name_base: `Salle ${i}`, status: 'HAND' });
  }
}

function serverAction(page: Page) {
  return page.waitForResponse(
    resp => resp.request().method() === 'POST' && resp.url().includes('/exposition') && resp.status() === 200
  );
}

/** Couches d'idle : éléments distincts de `main`, hors des `article` (recto de carte), qui portent une animation infinie en cours. */
function infiniteLayersOutsideCards(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Set(
        document
          .getAnimations()
          .filter(a => {
            const target = (a.effect as KeyframeEffect | null)?.target;
            return (
              target instanceof Element &&
              target.closest('main') !== null &&
              target.closest('article') === null &&
              a.playState === 'running' &&
              a.effect?.getTiming().iterations === Infinity
            );
          })
          .map(a => (a.effect as KeyframeEffect).target),
      ).size,
  );
}

test.describe('bureau 1920x1080', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('(a) la case du cartel coche sans ouvrir l’inspecteur, « Annuler » rétablit la quête', async ({ page }) => {
    await seedHand(5);
    await page.goto('/exposition');
    await waitForHydratedExposition(page);

    const checks = page.getByRole('button', { name: /^Cocher « Étape 1 » — Salle \d$/ });
    await expect(checks).toHaveCount(5);
    await expect(page.getByText('Étape 1')).toHaveCount(5);

    await Promise.all([serverAction(page), page.getByRole('button', { name: 'Cocher « Étape 1 » — Salle 1' }).click()]);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('status', { name: 'Notifications' })).toContainText('Cochée : Étape 1');
    await expect(page.getByRole('button', { name: 'Cocher « Étape 2 » — Salle 1' })).toBeVisible();

    await Promise.all([serverAction(page), page.getByRole('button', { name: 'Annuler' }).click()]);
    await expect(page.getByRole('button', { name: 'Cocher « Étape 1 » — Salle 1' })).toBeVisible();
  });

  test('(e) budget d’idle : au plus 6 couches animées hors des articles, de jour comme de nuit', async ({ page }) => {
    await seedHand(5);
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto('/exposition');
      await waitForHydratedExposition(page);
      await page.waitForTimeout(800);
      const layers = await infiniteLayersOutsideCards(page);
      expect(layers, colorScheme).toBeGreaterThan(0);
      expect(layers, colorScheme).toBeLessThanOrEqual(6);
    }
  });

  test('(f) mouvement réduit : aucune animation infinie hors des articles', async ({ page }) => {
    await seedHand(5);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/exposition');
    await waitForHydratedExposition(page);
    await page.waitForTimeout(500);
    expect(await infiniteLayersOutsideCards(page)).toBe(0);
  });
});

test('(b) règle des 220 px : chaque carte fait au moins 220 px de large, sans défilement horizontal', async ({ page }) => {
  await seedHand(5);
  for (const width of [768, 1024, 1280, 1440, 1536, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/exposition');
    await waitForHydratedExposition(page);
    const cards = page.getByRole('button', { name: /^Salle \d — / });
    await expect(cards).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      const box = await cards.nth(i).boundingBox();
      expect(box?.width, `${width}px, carte ${i + 1}`).toBeGreaterThanOrEqual(220);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow, `${width}px : défilement horizontal`).toBe(false);
  }
});

test.describe('téléphone 390x844', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('(c) carrousel : la première carte tient au-dessus de la barre d’onglets, les flèches et pastilles défilent', async ({ page }) => {
    await seedHand(3);
    await page.goto('/exposition');
    await waitForHydratedExposition(page);

    const first = page.getByRole('button', { name: /^Salle 1 — / });
    const tabs = await page.getByRole('navigation', { name: 'Onglets' }).boundingBox();
    const box = await first.boundingBox();
    expect(box && tabs && box.y >= 0 && box.y + box.height <= tabs.y).toBe(true);

    await expect(page.getByRole('button', { name: 'Carte précédente' })).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByText('1 / 3')).toBeVisible();

    await page.getByRole('button', { name: 'Carte suivante' }).click();
    await expect(page.getByRole('button', { name: 'Carte 2 sur 3 : Salle 2' })).toHaveAttribute('aria-current', 'true');
    const second = page.getByRole('button', { name: /^Salle 2 — / });
    await expect
      .poll(async () => {
        const b = await second.boundingBox();
        return b ? b.x >= 0 && b.x + b.width <= 390 : false;
      })
      .toBe(true);
    await expect(page.getByText('2 / 3')).toBeVisible();
  });

  test('(e) budget d’idle : au plus 3 couches animées hors des articles, de jour comme de nuit', async ({ page }) => {
    await seedHand(5);
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto('/exposition');
      await waitForHydratedExposition(page);
      await page.waitForTimeout(800);
      const layers = await infiniteLayersOutsideCards(page);
      expect(layers, colorScheme).toBeGreaterThan(0);
      expect(layers, colorScheme).toBeLessThanOrEqual(3);
    }
  });
});

test.describe('états vides', () => {
  test('(d) vide, Réserve vide : le lien mène à l’Atelier', async ({ page }) => {
    await page.goto('/exposition');
    await expect(page.getByText('Ton exposition est vide.')).toBeVisible();
    await expect(page.getByText('La Réserve est vide elle aussi', { exact: false })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ouvrir l’Atelier' })).toHaveAttribute('href', '/atelier');
    await expect(page.getByRole('group', { name: 'Cinq emplacements libres' }).getByText('Emplacement libre')).toHaveCount(5);
  });

  test('(d) vide, une carte en Réserve : le lien mène à la Réserve', async ({ page }) => {
    await seedCard(userId, { name_base: 'En réserve', status: 'DECK' });
    await page.goto('/exposition');
    await expect(page.getByText('Ton exposition est vide.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Expose une carte depuis ta Réserve' })).toHaveAttribute('href', '/reserve');
    await expect(page.getByRole('link', { name: 'Ouvrir l’Atelier' })).toHaveCount(0);
  });
});
