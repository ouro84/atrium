// e2e/pantheon-plaque.spec.ts
// Le catalogue du Panthéon (#193) : plaque (durée, date, rareté), planche hors-texte, première vue au
// téléphone, ouverture de la fiche par la plaque, dernière suppression par l'inspecteur (menu ⋯ de la
// PR 0c), titre sans espace à 320 px. Session = compte A (storageState). « Supprimer » ne vit QUE dans
// l'inspecteur : la plaque n'a ni menu ni bouton de suppression.
import { test, expect } from '@playwright/test';
import { seedArchivedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { waitForHydratedExposition as waitForHydratedGrid } from './helpers/exposition';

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

test('plaque : durée, date d’achèvement et rareté ; la LR est tirée hors-texte', async ({ page }) => {
  await seedArchivedCard(userId, {
    name: 'Fourneau',
    questsTotal: 5,
    questsCompleted: 5,
    rarity: 'LR',
    originTitle: 'Entretenir le poêle à bois',
    createdAt: '2026-08-03T10:00:00Z',
    archivedAt: '2026-09-14T10:00:00Z',
  });
  await page.goto('/pantheon');

  const planche = page.getByRole('listitem', { name: 'Fourneau' });
  await expect(planche).toHaveAttribute('data-hors-texte', 'true');
  const plaque = planche.locator('[data-plaque]');
  await expect(plaque.getByText('42 jours')).toBeVisible();
  await expect(plaque.getByText(/14 sept/)).toBeVisible();
  await expect(plaque.getByText(/Légendaire/)).toBeVisible();
  await expect(plaque.getByRole('heading', { level: 3, name: 'Entretenir le poêle à bois' })).toBeVisible();
});

test('une SR sans dates : aucune durée, rien d’invalide à l’écran', async ({ page }) => {
  await seedArchivedCard(userId, { name: 'Sans date', questsTotal: 2, questsCompleted: 2, rarity: 'SR' });
  await page.goto('/pantheon');

  const planche = page.getByRole('listitem', { name: 'Sans date' });
  await expect(planche).toBeVisible();
  await expect(planche).not.toHaveAttribute('data-hors-texte');
  await expect(planche.getByText('Durée')).toHaveCount(0);
  await expect(planche).not.toContainText(/Invalid|NaN/);
});

test.describe('téléphone 390 × 844', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('première vue : la carte est lisible (≥ 250 px) et sa plaque est au-dessus de la barre d’onglets', async ({ page }) => {
    await seedArchivedCard(userId, {
      name: 'Première vue',
      questsTotal: 5,
      questsCompleted: 5,
      rarity: 'SR',
      createdAt: '2026-08-03T10:00:00Z',
      archivedAt: '2026-09-14T10:00:00Z',
    });
    await page.goto('/pantheon');

    const card = page.getByRole('button', { name: /^Première vue — / });
    await expect(card).toBeVisible();
    const cardBox = (await card.boundingBox())!;
    expect(cardBox.width).toBeGreaterThanOrEqual(250);

    // La barre d'onglets fait 64 px (h-16) : la date et la durée restent dans la première vue.
    const facts = page.locator('[data-plaque] dl').first();
    await expect(facts).toBeVisible();
    const factsBox = (await facts.boundingBox())!;
    expect(factsBox.y + factsBox.height).toBeLessThanOrEqual(844 - 64);
  });
});

test('« Ouvrir la fiche » ouvre l’inspecteur ; la planche n’a ni menu ni « Supprimer »', async ({ page }) => {
  await seedArchivedCard(userId, { name: 'Ouverture', questsTotal: 2, questsCompleted: 2 });
  await page.goto('/pantheon');

  // Un clic avant l'hydratation part dans le vide : la grille pose data-hydrated une fois React monté.
  await waitForHydratedGrid(page);
  const planche = page.getByRole('listitem', { name: 'Ouverture' });
  await expect(planche.getByRole('button', { name: /^Actions/ })).toHaveCount(0);
  await expect(planche.getByText('Supprimer')).toHaveCount(0);

  const open = planche.getByRole('button', { name: 'Ouvrir la fiche' });
  const box = (await open.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  await open.click();
  await expect(page.getByRole('dialog', { name: /Inspecteur/ })).toBeVisible();
});

test('dernière suppression, par l’inspecteur : la planche part et l’état vide s’affiche', async ({ page }) => {
  await seedArchivedCard(userId, { name: 'Dernière planche', questsTotal: 2, questsCompleted: 2 });
  await page.goto('/pantheon');

  await waitForHydratedGrid(page);
  await page.getByRole('listitem', { name: 'Dernière planche' }).getByRole('button', { name: 'Ouvrir la fiche' }).click();
  const inspector = page.getByRole('dialog', { name: /Inspecteur/ });
  await inspector.getByRole('button', { name: 'Actions de la carte' }).click();
  await page.getByRole('menuitem', { name: 'Supprimer…' }).click();
  await page.getByRole('button', { name: 'Supprimer définitivement' }).click();

  await expect(page.getByRole('listitem', { name: 'Dernière planche' })).toHaveCount(0);
  await expect(page.getByText('Aucune carte au Panthéon pour l’instant.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Panthéon' })).toHaveCount(1);
});

test.describe('320 px', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('un titre de projet de 150 caractères sans espace ne fait pas défiler la page', async ({ page }) => {
    await seedArchivedCard(userId, {
      name: 'Titre long',
      questsTotal: 2,
      questsCompleted: 2,
      originTitle: 'X'.repeat(150),
    });
    await page.goto('/pantheon');
    await expect(page.getByRole('listitem', { name: 'Titre long' })).toBeVisible();

    const overflows = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflows).toBe(false);

    // Le titre ne passe pas sous le bouton « Ouvrir la fiche » ni sous le cachet.
    const plaque = page.locator('[data-plaque]').first();
    const title = (await plaque.getByRole('heading', { level: 3 }).boundingBox())!;
    const plaqueBox = (await plaque.boundingBox())!;
    expect(title.x + title.width).toBeLessThanOrEqual(plaqueBox.x + plaqueBox.width - 80);
  });
});
