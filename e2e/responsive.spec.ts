// e2e/responsive.spec.ts
// Vérifications multi-viewport (issues #22, #189) : barre d'onglets mobile, colonnes desktop,
// aucun scroll horizontal. Session = compte A (storageState).
import { test, expect } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
  // Six cartes de la Réserve dans trois catégories, deux chacune : trois chemises de deux pochettes (#191).
  const categories = ['Jardinage', 'Maison', 'Tech'];
  for (let i = 1; i <= 6; i++) {
    await seedCard(userId, { name_base: `Grille ${i}`, status: 'DECK', category: categories[Math.floor((i - 1) / 2)] });
  }
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test.describe('mobile (375px)', () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test("barre d'onglets présente, barre du haut cachée, une rangée par chemise, pas de scroll horizontal", async ({ page }) => {
    await page.goto('/reserve');

    const tabs = page.getByRole('navigation', { name: 'Onglets' });
    await expect(tabs).toBeVisible();
    await expect(tabs.getByRole('link')).toHaveCount(5);
    await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeHidden();

    // Une rangée par chemise (#191) : les pochettes 0 et 1 (même chemise) partagent la même ligne, la
    // pochette 2 (chemise suivante) est plus bas, et la pochette 1 touche ou dépasse le bord droit de la
    // fenêtre (la carte suivante dépasse, on feuillette du doigt).
    // Scopé à <main> : AppNav a un <ul role="list"> (liens de nav) dans <header> et la barre
    // d'onglets en a un aussi, que le sélecteur global matcherait sinon (cachés ou non selon
    // le viewport → boundingBox() null, ou faussement comptés comme "même ligne").
    const items = page.locator('main [role="list"] > li');
    await expect(items).toHaveCount(6);
    const box0 = await items.nth(0).boundingBox();
    const box1 = await items.nth(1).boundingBox();
    const box2 = await items.nth(2).boundingBox();
    expect(box0 && box1 ? Math.abs(box0.y - box1.y) : 999).toBeLessThan(5);
    expect(box0 && box2 ? box2.y - box0.y : 0).toBeGreaterThan(10);
    expect(box1 ? box1.x + box1.width : 0).toBeGreaterThanOrEqual(375);

    // Carte jamais sous 190 px de large (la pochette de 230 px donne une carte de 220 px).
    const cardBox = await items.first().getByRole('article').boundingBox();
    expect(cardBox?.width).toBeGreaterThanOrEqual(190);

    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasHorizontalScroll).toBe(false);
  });

  test("la dernière chemise reste visible au-dessus de la barre d'onglets", async ({ page }) => {
    await page.goto('/reserve');
    await expect(page.locator('main [role="list"] > li').first()).toBeVisible();

    // Garde-fou : 3 chemises à 375px, la page doit défiler, sinon le test passerait à vide.
    const scrolls = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight);
    expect(scrolls).toBe(true);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const last = await page.locator('main [role="list"] > li').last().boundingBox();
    const bar = await page.getByRole('navigation', { name: 'Onglets' }).boundingBox();
    expect(last).not.toBeNull();
    expect(bar).not.toBeNull();
    expect(last!.y + last!.height).toBeLessThanOrEqual(bar!.y);
  });

  test("carte non compacte, seconde attaque entière (#190, #153)", async ({ page }) => {
    await seedCard(userId, {
      name_base: 'Compacte',
      status: 'HAND',
      rarity: 'SSR',
      attack_2_name: 'Seconde frappe',
      attack_2_dmg: 40,
    });
    await page.goto('/exposition');

    const card = page.getByRole('button', { name: /^Compacte — / });
    await expect(card).toBeVisible();
    // Règle des 220 px (#190) : le carrousel de l'Exposition garde la carte entière à 375 px, jamais en mode
    // compact (seuil 219,98 px) ; la seconde attaque reste dans la carte.
    const cardBox = await card.boundingBox();
    expect(cardBox).not.toBeNull();
    expect(cardBox!.width).toBeGreaterThanOrEqual(220);

    const second = card.getByText('Seconde frappe');
    await expect(second).toBeVisible();
    const attackBox = await second.boundingBox();
    expect(attackBox).not.toBeNull();
    expect(attackBox!.y).toBeGreaterThanOrEqual(cardBox!.y);
    expect(attackBox!.y + attackBox!.height).toBeLessThanOrEqual(cardBox!.y + cardBox!.height);
    expect(attackBox!.x).toBeGreaterThanOrEqual(cardBox!.x);
    expect(attackBox!.x + attackBox!.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width);
  });

  test.describe('sans session', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("/login : aucune barre d'onglets", async ({ page }) => {
      await page.goto('/login');
      await expect(page.getByLabel('Email')).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Onglets' })).toHaveCount(0);
    });
  });
});

test.describe('desktop large (1920px)', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test("barre d'onglets cachée, container borné, au moins 4 colonnes visibles", async ({ page }) => {
    await page.goto('/reserve');

    await expect(page.getByRole('navigation', { name: 'Onglets' })).toBeHidden();
    await expect(
      page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Réserve' })
    ).toBeVisible();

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
      // Conteneur de page (`max-w-page`) : le `h1` est dans l’en-tête de salle (`RoomHead`),
      // dont la largeur ne dirait rien du container.
      return document.querySelector('main .max-w-page')?.getBoundingClientRect().width ?? 0;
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

    for (const width of [320, 375, 480, 768, 1024, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const hasHorizontalScroll = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(hasHorizontalScroll).toBe(false);
    }
  });
});
