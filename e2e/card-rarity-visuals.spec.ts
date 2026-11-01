// e2e/card-rarity-visuals.spec.ts
// Non-régression du gabarit TCG (#153) : data-rarity/data-shine, gabarit standard (SR, SSR)
// ou full art (UR, LR), famille de niches (#215), aucune animation infinie décorative
// en grille, sceau des cartes archivées — vérifié dans un vrai navigateur, pas seulement
// en jsdom (CardBase.test.tsx).
import { test, expect } from '@playwright/test';
import { seedCard, seedArchivedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { gotoRoom, waitForHydratedGrid } from './helpers/page';

// Classes CSS Modules hachées (`CardBase_niche__x1y2` en build, `…__niche` en dev). Sensible à la
// casse : `niche` ne capte pas `lrNiche`/`urNiche` ; on exclut `nicheLit` (éclat UR/LR).
const NICHE = 'span[class*="niche"]:not([class*="nicheLit"])';
const UR_DOOR = 'svg[class*="urNiche"]';
const LR_NICHE = 'svg[class*="lrNiche"]';
const EMBLEM = '[class*="emblem"]'; // l'ancien emblème de coin n'existe plus
const SEAL = '[class*="seal"]:not([class*="sealText"])';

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

test('Exposition : data-rarity/data-shine, gabarit et niche cohérents par palier', async ({ page }) => {
  await seedCard(userId, { name_base: 'Carte SR', status: 'HAND', rarity: 'SR' });
  await seedCard(userId, { name_base: 'Carte SSR', status: 'HAND', rarity: 'SSR' });
  await seedCard(userId, { name_base: 'Carte UR', status: 'HAND', rarity: 'UR' });
  await seedCard(userId, { name_base: 'Carte LR', status: 'HAND', rarity: 'LR' });

  await page.goto('/exposition');

  const sr = page.getByRole('button', { name: /^Carte SR — / });
  await expect(sr).toHaveAttribute('data-rarity', 'sr');
  await expect(sr).toHaveAttribute('data-shine', 'none');
  await expect(sr).toHaveClass(/layoutStd/);
  await expect(sr.locator(NICHE)).toHaveCount(1);
  await expect(sr.locator(UR_DOOR)).toHaveCount(0);
  await expect(sr.locator(LR_NICHE)).toHaveCount(0);
  await expect(sr.locator(EMBLEM)).toHaveCount(0);

  const ssr = page.getByRole('button', { name: /^Carte SSR — / });
  await expect(ssr).toHaveAttribute('data-rarity', 'ssr');
  await expect(ssr).toHaveAttribute('data-shine', 'none');
  await expect(ssr).toHaveClass(/layoutStd/);
  await expect(ssr.locator(NICHE)).toHaveCount(1);
  await expect(ssr.locator(UR_DOOR)).toHaveCount(0);
  await expect(ssr.locator(LR_NICHE)).toHaveCount(0);
  await expect(ssr.locator(EMBLEM)).toHaveCount(0);

  const ur = page.getByRole('button', { name: /^Carte UR — / });
  await expect(ur).toHaveAttribute('data-rarity', 'ur');
  await expect(ur).toHaveAttribute('data-shine', 'holo');
  await expect(ur).toHaveClass(/layoutFull/);
  await expect(ur).toHaveClass(/holoStatic/); // grille : reflet figé, aucun mode vivant
  await expect(ur).not.toHaveClass(/holoLive|holoInteractive/);
  await expect(ur.locator(UR_DOOR)).toHaveCount(1);
  await expect(ur.locator(NICHE)).toHaveCount(0);
  await expect(ur.locator(EMBLEM)).toHaveCount(0);

  const lr = page.getByRole('button', { name: /^Carte LR — / });
  await expect(lr).toHaveAttribute('data-rarity', 'lr');
  await expect(lr).toHaveAttribute('data-shine', 'holo-supreme');
  await expect(lr).toHaveClass(/layoutFull/);
  await expect(lr.locator(LR_NICHE)).toHaveCount(1);
  await expect(lr.locator(NICHE)).toHaveCount(0);
  await expect(lr.locator(EMBLEM)).toHaveCount(0);
});

test('Exposition : aucune animation infinie en grille', async ({ page }) => {
  await seedCard(userId, { name_base: 'Carte SR', status: 'HAND', rarity: 'SR' });
  await seedCard(userId, { name_base: 'Carte SSR', status: 'HAND', rarity: 'SSR' });
  await seedCard(userId, { name_base: 'Carte UR', status: 'HAND', rarity: 'UR' });
  await seedCard(userId, { name_base: 'Carte LR', status: 'HAND', rarity: 'LR' });

  await page.goto('/exposition');
  await expect(page.getByRole('button', { name: /^Carte LR — / })).toBeVisible();

  // Seuls les indicateurs de chargement (.artPending, .skeleton) ont le droit de pulser en
  // boucle ; leur animation s'appelle skeletonPulse (le nom des classes est haché par CSS
  // Modules, pas celui des @keyframes). L'ancien holo (balayages, étoiles) tournait en
  // boucle sur UR et LR.
  const infinite = await page.evaluate(
    () =>
      document.getAnimations().filter(a => {
        const target = (a.effect as KeyframeEffect | null)?.target;
        const name = (a as CSSAnimation).animationName ?? '';
        return (
          target instanceof Element &&
          target.closest('main article') !== null &&
          a.effect?.getTiming().iterations === Infinity &&
          !/skeletonPulse/.test(name)
        );
      }).length,
  );
  expect(infinite).toBe(0);
});

test('Panthéon : cartes archivées lisibles (sceau « Achevée »), niche d’or sur la LR seulement', async ({ page }) => {
  await seedArchivedCard(userId, { name: 'Archivée SR', questsTotal: 2, questsCompleted: 2, rarity: 'SR' });
  await seedArchivedCard(userId, { name: 'Archivée LR', questsTotal: 2, questsCompleted: 2, rarity: 'LR' });

  await page.goto('/pantheon');

  const archivedSR = page.getByRole('button', { name: /^Archivée SR — / });
  await expect(archivedSR).toHaveClass(/statusArchived/);
  await expect(archivedSR.locator(SEAL)).toContainText('Achevée');
  await expect(archivedSR.locator(NICHE)).toHaveCount(1);
  await expect(archivedSR.locator(EMBLEM)).toHaveCount(0);
  // La barre de progression reste dans le DOM pour l'accessibilité.
  await expect(archivedSR.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');

  const archivedLR = page.getByRole('button', { name: /^Archivée LR — / });
  await expect(archivedLR).toHaveClass(/statusArchived/);
  await expect(archivedLR).toHaveClass(/layoutFull/);
  await expect(archivedLR.locator(SEAL)).toContainText('Achevée');
  await expect(archivedLR.locator(LR_NICHE)).toHaveCount(1);
});

// Prise en main de la LR (#215, PR b) : la grille ne monte qu'une image de statue ; les copies
// (ombre, éclairée) n'existent que carte en main (aperçu de l'inspecteur).
test('LR détourée : une seule image de statue en grille, trois en main', async ({ page }) => {
  await seedCard(userId, {
    name_base: 'Carte LR détourée',
    status: 'HAND',
    rarity: 'LR',
    image_url_base: '/dev/card-lab/lamette.webp',
    cutout_url_base: '/dev/card-lab/lamette.webp',
  });
  await gotoRoom(page, '/exposition');
  await waitForHydratedGrid(page);

  const lr = page.getByRole('button', { name: /^Carte LR détourée — / });
  await expect(lr.locator('img[class*="lrStatue"]:not([class*="lrStatueShade"]):not([class*="lrStatueLit"])')).toHaveCount(1);
  await expect(lr.locator('[class*="lrStatueShade"]')).toHaveCount(0);
  await expect(lr.locator('[class*="lrStatueLit"]')).toHaveCount(0);

  await lr.click();
  const inspector = page.getByRole('dialog', { name: /Inspecteur/ });
  await expect(inspector.locator('[class*="lrStatueShade"]')).toHaveCount(1);
  await expect(inspector.locator('[class*="lrStatueLit"]')).toHaveCount(1);
});
