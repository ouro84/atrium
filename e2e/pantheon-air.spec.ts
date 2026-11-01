// e2e/pantheon-air.spec.ts
// L'air du Panthéon (#193) : la lumière vit dans les marges du mur, jamais sur une planche, un texte ni
// la barre de navigation ; au plus 6 couches sur bureau, aucune sur téléphone. Mouvement réduit émulé :
// la lumière est figée à un bel instant (85 % de la crête), les mesures sont déterministes. Aucun
// assouplissement du test pour faire passer une zone : si une zone touche une planche ou un texte, on
// corrige les valeurs de components/salle/pantheon/air.ts. Session = compte A (storageState).
import { test, expect, type Locator, type Page } from '@playwright/test';
import { seedArchivedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { gotoRoom } from './helpers/page';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
  for (const rarity of ['SR', 'SSR', 'UR', 'LR'] as const) {
    await seedArchivedCard(userId, { name: `Air ${rarity}`, questsTotal: 2, questsCompleted: 2, rarity });
  }
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const intersects = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

/** Part visible d'une zone : l'air est coupé aux bords de son conteneur (overflow: hidden). */
function clip(rect: Rect, frame: Rect): Rect | null {
  const x = Math.max(rect.x, frame.x);
  const y = Math.max(rect.y, frame.y);
  const right = Math.min(rect.x + rect.width, frame.x + frame.width);
  const bottom = Math.min(rect.y + rect.height, frame.y + frame.height);
  return right > x && bottom > y ? { x, y, width: right - x, height: bottom - y } : null;
}

async function boxesOf(locator: Locator): Promise<Rect[]> {
  const boxes: Rect[] = [];
  for (const item of await locator.all()) {
    if (!(await item.isVisible())) continue;
    const box = await item.boundingBox();
    if (box) boxes.push(box);
  }
  return boxes;
}

/** Zones d'air visibles (display non nul), coupées au conteneur. Scopées à `main` : l'air de la salle. */
async function visibleAir(page: Page): Promise<Rect[]> {
  const frame = await page.locator('main').getByTestId('salle-air').boundingBox();
  if (!frame) return [];
  const out: Rect[] = [];
  for (const box of await boxesOf(page.locator('main [data-air]'))) {
    const visible = clip(box, frame);
    if (visible) out.push(visible);
  }
  return out;
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`bureau, ${colorScheme === 'light' ? 'jour' : 'nuit'}`, () => {
    for (const viewport of [
      { width: 1024, height: 800 },
      { width: 1440, height: 900 },
      { width: 1800, height: 1000 },
    ]) {
      test(`${viewport.width} × ${viewport.height} : l'air reste dans les marges du mur`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ reducedMotion: 'reduce', colorScheme });
        await gotoRoom(page, '/pantheon');
        await expect(page.getByRole('listitem', { name: 'Air SR' })).toBeVisible();

        const layers = await visibleAir(page);
        expect(layers.length).toBeGreaterThan(0);
        expect(layers.length).toBeLessThanOrEqual(6);

        // Ce que la lumière ne doit jamais toucher : planches, titre, texte, puces de rareté et sélecteurs de l'en-tête,
        // barre de navigation (du haut : le `header` qui contient la nav ; la barre d'onglets est cachée).
        const forbidden: Rect[] = [
          ...(await boxesOf(page.locator('h1'))),
          ...(await boxesOf(page.locator('main [role="list"] > li'))),
          ...(await boxesOf(page.locator('main header p'))),
          ...(await boxesOf(page.locator('main header span'))),
          ...(await boxesOf(page.locator('main select'))),
          ...(await boxesOf(page.locator('header:has(nav), nav'))),
        ];
        expect(forbidden.length).toBeGreaterThan(0);

        for (const layer of layers) {
          for (const other of forbidden) {
            expect(intersects(layer, other), `air ${JSON.stringify(layer)} touche ${JSON.stringify(other)}`).toBe(false);
          }
        }
      });
    }
  });
}

test('téléphone 390 × 844 : aucune couche d’air visible, jour comme nuit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme });
    await gotoRoom(page, '/pantheon');
    await expect(page.getByRole('listitem', { name: 'Air SR' })).toBeVisible();
    expect(await boxesOf(page.locator('main [data-air]'))).toHaveLength(0);
  }
});
