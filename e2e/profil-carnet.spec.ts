// e2e/profil-carnet.spec.ts
// Le carnet du membre (#196, PR 5 du Cabinet des feuilles). Sans seed : session du storageState.
// Le seul effet de bord est la catégorie de 60 caractères du test de débordement, supprimée dans
// un try/finally. Tout sélecteur de liste est scopé à `main` (la nav porte des ul role="list").
import { test, expect, type Page } from '@playwright/test';

const TITLES = ['Identité', 'Statistiques', 'Apparence', 'Catégories', 'Dodojo', 'Session'];
const MIN_SIZE = 44;

async function hasNoHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
}

test.describe('bureau (1280x800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('sommaire : six liens, un clic amène le feuillet Catégories dans la fenêtre', async ({ page }) => {
    await page.goto('/profil');
    const toc = page.getByRole('navigation', { name: 'Sommaire du carnet' });
    await expect(toc).toBeVisible();
    await expect(toc.getByRole('link')).toHaveCount(6);

    await toc.getByRole('link', { name: 'Catégories' }).click();
    await expect(page.getByRole('region', { name: 'Catégories' })).toBeInViewport();
  });

  test('le sommaire reste visible (collant) quand on descend en bas de page', async ({ page }) => {
    await page.goto('/profil');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.getByRole('navigation', { name: 'Sommaire du carnet' })).toBeInViewport();
  });

  test('le mot de passe est ouvert d’emblée', async ({ page }) => {
    await page.goto('/profil');
    const details = page.locator('main details').filter({ hasText: 'Changer le mot de passe' });
    await expect(details).toHaveAttribute('open', '');
  });
});

test.describe('téléphone (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('sommaire caché, mot de passe fermé, six feuillets dans l’ordre', async ({ page }) => {
    await page.goto('/profil');
    await expect(page.getByRole('navigation', { name: 'Sommaire du carnet' })).toBeHidden();
    const details = page.locator('main details').filter({ hasText: 'Changer le mot de passe' });
    await expect(details).not.toHaveAttribute('open', '');
    await expect(page.locator('main h2')).toHaveText(TITLES);
  });

  test('cibles tactiles ≥ 44 px dans la section Catégories', async ({ page }) => {
    await page.goto('/profil');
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
      await page.goto('/profil');
      await expect(page.getByRole('heading', { level: 1, name: 'Profil' })).toBeVisible();
      expect(await hasNoHorizontalScroll(page)).toBe(true);
    });
  }

  test('un nom de catégorie de 60 caractères sans espace ne fait pas déborder le carnet à 320 px', async ({ page }) => {
    const name = `Z${Date.now().toString(36)}`.padEnd(60, 'x');
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/profil');
    const section = page.getByRole('region', { name: 'Catégories' });
    try {
      // Le formulaire n'est contrôlé qu'après hydratation : rempli et soumis trop tôt, le champ est
      // vidé par React (« Nom requis ») ou le formulaire est soumis nativement, et rien n'est ajouté.
      // On rejoue donc remplir + valider jusqu'à ce que la ligne apparaisse ; rejouer est sans danger
      // (si la première passe a créé la catégorie, la suivante reçoit « Ce nom existe déjà »).
      const input = section.getByLabel('Nom', { exact: true });
      await expect(async () => {
        await input.fill(name);
        await expect(input).toHaveValue(name);
        await section.getByRole('button', { name: 'Ajouter' }).click();
        await expect(section.getByText(name)).toBeVisible({ timeout: 3_000 });
      }).toPass({ timeout: 20_000 });
      expect(await hasNoHorizontalScroll(page)).toBe(true);
    } finally {
      const remove = section.getByRole('button', { name: `Supprimer ${name}` });
      if (await remove.count()) {
        await remove.click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click();
        await expect(section.getByText(name)).toHaveCount(0);
      }
    }
  });
});
