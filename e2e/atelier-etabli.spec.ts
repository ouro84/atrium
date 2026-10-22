// e2e/atelier-etabli.spec.ts
// L'établi du graveur (issue #194, PR c) : la page /atelier. Sans LLM : aucune soumission valide
// (la seule soumission est vide et s'arrête à la validation, aucun fetch ni dialogue). Mobile
// 390 × 844 (plaque en vignette dès qu'on touche au bon) et bureau 1440 × 900. Session = compte A.
import { test, expect, type Page } from '@playwright/test';

const MIN_SIZE = 44;
const VIEWPORTS = [
  { label: 'mobile (390x844)', width: 390, height: 844 },
  { label: 'bureau (1440x900)', width: 1440, height: 900 },
];

const plate = (page: Page) => page.locator('[data-etabli-plate]');
const categories = (page: Page) => page.getByRole('group', { name: 'Catégorie' });

/**
 * Cibles interactives de l'établi plus petites que 44 px dans une des deux dimensions. Même seuil que
 * touch-targets.spec.ts ; un radio natif est masqué : sa cible est son libellé (`label`). Les éléments
 * non rendus (`hidden`, `display: none`) et les textes `sr-only` (1 px) ne sont pas des cibles.
 */
async function undersizedTargets(page: Page): Promise<string[]> {
  return page.evaluate((min) => {
    const found: string[] = [];
    const nodes = document.querySelectorAll<HTMLElement>(
      'main button, main a[href], main textarea, main input:not([type="radio"]), main label:has(input[type="radio"])'
    );
    for (const el of nodes) {
      if (el.closest('[hidden], [inert]')) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 1 || rect.height <= 1) continue;
      if (rect.width < min || rect.height < min) {
        const name = (el.getAttribute('aria-label') ?? el.textContent ?? el.getAttribute('name') ?? '').trim().slice(0, 40);
        found.push(`${el.tagName.toLowerCase()} « ${name} » ${Math.round(rect.width)}x${Math.round(rect.height)}`);
      }
    }
    return found;
  }, MIN_SIZE);
}

for (const viewport of VIEWPORTS) {
  test.describe(viewport.label, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test.beforeEach(async ({ page }) => {
      await page.goto('/atelier');
      await expect(page.getByRole('heading', { level: 1, name: 'Atelier' })).toBeVisible();
    });

    test('titre de salle, plaque et bon présents', async ({ page }) => {
      await expect(page.getByRole('heading', { level: 1, name: 'Atelier' })).toHaveCount(1);
      await expect(plate(page)).toBeVisible();
      await expect(page.getByLabel('Titre du projet')).toBeVisible();
      await expect(categories(page).getByRole('radio').first()).toBeAttached();
      await expect(page.getByRole('button', { name: 'Graver la carte' })).toBeVisible();
    });

    test('soumission vide : « Il manque » et aucun dialogue', async ({ page }) => {
      await page.getByRole('button', { name: 'Graver la carte' }).click();
      await expect(page.getByText('Il manque : le titre, la catégorie')).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 1, name: 'Atelier' })).toBeVisible();
    });

    test('choisir une catégorie grave la pastille du type sur la plaque', async ({ page }) => {
      const pill = plate(page).locator('[data-part="type"]');
      await expect(pill).toHaveCount(0);
      await categories(page).getByRole('radio').first().check();
      await expect(pill).toBeVisible();
    });

    test('consignes ouvertes avec LR : data-rar="LR" sur la plaque', async ({ page }) => {
      await expect(plate(page)).not.toHaveAttribute('data-rar', /.+/);
      await page.getByRole('button', { name: /Consignes au graveur/ }).click();
      // `force` : radio de 1 px masqué sous son libellé (le texte du libellé « intercepte » le clic).
      await page.getByRole('group', { name: 'Rareté' }).getByRole('radio', { name: 'LR', exact: true }).check({ force: true });
      await expect(plate(page)).toHaveAttribute('data-rar', 'LR');
    });

    test('cibles interactives ≥44px (consignes fermées puis ouvertes)', async ({ page }) => {
      expect(await undersizedTargets(page)).toEqual([]);
      await page.getByRole('button', { name: /Consignes au graveur/ }).click();
      await expect(page.getByRole('group', { name: 'Rareté' })).toBeVisible();
      expect(await undersizedTargets(page)).toEqual([]);
    });

    test('aucun défilement horizontal', async ({ page }) => {
      const noScroll = () =>
        page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      expect(await noScroll()).toBe(true);
      await page.getByRole('button', { name: /Consignes au graveur/ }).click();
      await categories(page).getByRole('radio').first().check();
      expect(await noScroll()).toBe(true);
    });
  });
}
