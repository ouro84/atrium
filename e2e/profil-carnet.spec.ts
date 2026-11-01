// e2e/profil-carnet.spec.ts
// Le carnet du membre (#196, PR 5 du Cabinet des feuilles). Session du storageState.
// Effets de bord : la catégorie de 60 caractères du test de débordement (semée par la clé service)
// et celle ajoutée par le formulaire, toutes deux supprimées par la clé service dans un try/finally. Tout sélecteur de liste est scopé à `main` (la nav porte des ul role="list").
import { test, expect, type Page } from '@playwright/test';
import { deleteCategoryByName, getUserIdByEmail, seedCategory } from './helpers/admin';
import { gotoRoom, waitForReact } from './helpers/page';

const TITLES = ['Identité', 'Statistiques', 'Apparence', 'Catégories', 'Dodojo', 'Session'];
const MIN_SIZE = 44;

async function hasNoHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
}

test.describe('bureau (1280x800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('sommaire : six liens, un clic amène le feuillet Catégories dans la fenêtre', async ({ page }) => {
    await gotoRoom(page, '/profil');
    const toc = page.getByRole('navigation', { name: 'Sommaire du carnet' });
    await expect(toc).toBeVisible();
    await expect(toc.getByRole('link')).toHaveCount(6);

    await toc.getByRole('link', { name: 'Catégories' }).click();
    await expect(page.getByRole('region', { name: 'Catégories' })).toBeInViewport();
  });

  test('le sommaire reste visible (collant) quand on descend en bas de page', async ({ page }) => {
    await gotoRoom(page, '/profil');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.getByRole('navigation', { name: 'Sommaire du carnet' })).toBeInViewport();
  });

  test('ajouter une catégorie par le formulaire : la ligne apparaît, sans erreur', async ({ page }) => {
    // Régression : createCategory n'envoyait pas user_id (colonne NOT NULL sans default),
    // le `with check` RLS refusait l'insert (42501) et le formulaire affichait « Erreur base de données ».
    const name = `Ze2e-${Date.now().toString(36)}`;
    const userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
    try {
      await gotoRoom(page, '/profil');
      const region = page.getByRole('region', { name: 'Catégories' });
      const nameInput = region.getByLabel('Nom', { exact: true });
      // Un submit avant l'hydratation part en GET natif (rechargement) : attendre que React
      // ait attaché ses props au champ avant de remplir et de cliquer.
      await waitForReact(nameInput);
      await nameInput.fill(name);
      // createCategory est une Server Action (POST vers /profil) suivie d'un router.refresh() : la ligne
      // n'apparaît qu'après les deux. On attend la réponse de l'action avant d'asserter (#155).
      await Promise.all([
        page.waitForResponse(
          resp => resp.request().method() === 'POST' && resp.url().includes('/profil') && resp.status() === 200
        ),
        region.getByRole('button', { name: 'Ajouter', exact: true }).click(),
      ]);
      // router.refresh() recharge toute la page /profil (plusieurs lectures Supabase) : champs encore désactivés à 5 s
      // sur un échec (#155) -> délai propre à cette étape, jamais un timeout global.
      await expect(region.getByRole('list', { name: 'Catégories' }).getByText(name, { exact: true })).toBeVisible({
        timeout: 20_000,
      });
      await expect(nameInput).toHaveValue('');
      await expect(region.getByRole('alert')).toHaveCount(0);
    } finally {
      await deleteCategoryByName(userId, name);
    }
  });

  test('le mot de passe est ouvert d’emblée', async ({ page }) => {
    await gotoRoom(page, '/profil');
    const details = page.locator('main details').filter({ hasText: 'Changer le mot de passe' });
    await expect(details).toHaveAttribute('open', '');
  });
});

test.describe('téléphone (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('sommaire caché, mot de passe fermé, six feuillets dans l’ordre', async ({ page }) => {
    await gotoRoom(page, '/profil');
    await expect(page.getByRole('navigation', { name: 'Sommaire du carnet' })).toBeHidden();
    const details = page.locator('main details').filter({ hasText: 'Changer le mot de passe' });
    await expect(details).not.toHaveAttribute('open', '');
    await expect(page.locator('main h2')).toHaveText(TITLES);
  });

  test('cibles tactiles ≥ 44 px dans la section Catégories', async ({ page }) => {
    await gotoRoom(page, '/profil');
    const buttons = page.getByRole('region', { name: 'Catégories' }).getByRole('button');
    const count = await buttons.count();
    for (let i = 0; i < count; i++) {
      const box = await buttons.nth(i).boundingBox();
      if (!box) continue; // bouton non rendu (display: none)
      expect(box.height, `bouton ${i}`).toBeGreaterThanOrEqual(MIN_SIZE);
    }
  });
});

test.describe('aucun défilement horizontal', () => {
  for (const width of [320, 390, 768, 1280]) {
    test(`${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await gotoRoom(page, '/profil');
      await expect(page.getByRole('heading', { level: 1, name: 'Profil' })).toBeVisible();
      expect(await hasNoHorizontalScroll(page)).toBe(true);
    });
  }

  test('un nom de catégorie de 60 caractères sans espace ne fait pas déborder le carnet à 320 px', async ({ page }) => {
    // Catégorie semée par la clé service (comme les autres specs) : le test porte sur la mise en page,
    // pas sur l'ajout par le formulaire.
    const name = `Z${Date.now().toString(36)}`.padEnd(60, 'x');
    const userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
    await seedCategory(userId, name);
    try {
      await page.setViewportSize({ width: 320, height: 800 });
      await gotoRoom(page, '/profil');
      const row = page.getByRole('region', { name: 'Catégories' }).getByText(name);
      await expect(row).toBeVisible();
      expect(await hasNoHorizontalScroll(page)).toBe(true);
      // Le nom reste dans le feuillet : sa boîte ne dépasse pas la largeur de la fenêtre.
      const box = await row.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x + box!.width).toBeLessThanOrEqual(320);
    } finally {
      await deleteCategoryByName(userId, name);
    }
  });
});
