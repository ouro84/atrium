// e2e/atelier-etabli.spec.ts
// L'établi du graveur (issue #194, PR c) : la page /atelier. Sans LLM : aucune soumission valide
// (la seule soumission est vide et s'arrête à la validation, aucun fetch ni dialogue). Mobile
// 390 × 844 (plaque en vignette dès qu'on touche au bon) et bureau 1440 × 900. Session = compte A.
import { test, expect, type Page } from '@playwright/test';
import { gotoRoom, waitForReact } from './helpers/page';

const MIN_SIZE = 44;
const VIEWPORTS = [
  { label: 'mobile (390x844)', width: 390, height: 844 },
  { label: 'bureau (1440x900)', width: 1440, height: 900 },
];

// Scopée à `main` : la copie serveur cachée d'une page streamée n'y est jamais (#155).
const plate = (page: Page) => page.locator('main [data-etabli-plate]');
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

test.describe('bureau (1440x900) : barre du haut', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  // Le cabinet est un calque fixe dans la racine positionnée et isolée de l'établi ; l'en-tête
  // d'AppNav n'est plus positionné (salles 0b). Plein écran, le cabinet le recouvrait : liens
  // invisibles mais cliquables. Chaque lien doit être l'élément du dessus en son centre.
  test('la barre du haut reste visible au-dessus du cabinet, qui commence sous elle', async ({ page }) => {
    await gotoRoom(page, '/atelier');
    await expect(page.getByRole('heading', { level: 1, name: 'Atelier' })).toBeVisible();
    const nav = page.getByRole('navigation', { name: 'Navigation principale' });
    await expect(nav).toBeVisible();

    const report = await page.evaluate(() => {
      // Le cabinet est en pointer-events: none, que le test de hit ignore (c'est pourquoi les liens
      // restaient cliquables sous lui) : on le rend « touchable » le temps de la mesure, pour que
      // elementsFromPoint suive l'ordre de peinture réel.
      const probe = document.createElement('style');
      probe.textContent = '[data-etabli-cabinet], [data-etabli-cabinet] * { pointer-events: auto !important; }';
      document.head.appendChild(probe);
      const navEl = document.querySelector('nav[aria-label="Navigation principale"]')!;
      const header = navEl.closest('header') ?? navEl;
      const links = [...navEl.querySelectorAll<HTMLAnchorElement>('a[href]')];
      const covered = links
        .filter(link => {
          const r = link.getBoundingClientRect();
          const top = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2)[0];
          return !(top && link.contains(top));
        })
        .map(link => link.getAttribute('href'));
      probe.remove();
      const cabinet = document.querySelector('[data-etabli-cabinet]')!.getBoundingClientRect();
      return {
        links: links.length,
        covered,
        cabinetTop: cabinet.top,
        navBottom: header.getBoundingClientRect().bottom,
        scrolls: document.documentElement.scrollHeight > document.documentElement.clientHeight,
      };
    });

    expect(report.links).toBeGreaterThanOrEqual(5);
    expect(report.covered).toEqual([]);
    expect(report.cabinetTop).toBeGreaterThanOrEqual(report.navBottom - 0.5);
    expect(report.scrolls).toBe(false);
  });
});

for (const viewport of VIEWPORTS) {
  test.describe(viewport.label, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test.beforeEach(async ({ page }) => {
      await gotoRoom(page, '/atelier');
      await expect(page.getByRole('heading', { level: 1, name: 'Atelier' })).toBeVisible();
      // L'établi n'a pas de signal data-hydrated : un clic avant l'hydratation part dans le vide.
      await waitForReact(page.getByRole('button', { name: 'Graver la carte' }));
    });

    test('titre de salle, plaque et bon présents', async ({ page }) => {
      await expect(page.getByRole('heading', { level: 1, name: 'Atelier' })).toHaveCount(1);
      await expect(plate(page)).toBeVisible();
      await expect(page.getByLabel('Titre du projet')).toBeVisible();
      await expect(categories(page).locator('label').first()).toBeVisible();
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
      const rarity = page.getByRole('group', { name: 'Rareté' });
      await rarity.getByText('LR', { exact: true }).click();
      await expect(rarity.getByRole('radio', { name: 'LR', exact: true })).toBeChecked();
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
