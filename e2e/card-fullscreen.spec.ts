// e2e/card-fullscreen.spec.ts
// Non-régression : le tilt réel ne vit que dans CardFullscreen (jamais dans
// l'aperçu du tiroir CardInspector, malaisé au pouce) — ouvert par un clic sur
// la carte, fermé par le bouton "Retour". Le flip du plein écran est
// indépendant de celui du tiroir (deux états séparés).
import { test, expect } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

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

test('clic sur la carte du tiroir ouvre le plein écran, "Retour" le ferme', async ({ page }) => {
  await seedCard(userId, { name_base: 'Carte Fullscreen', status: 'HAND', rarity: 'LR' });
  await page.goto('/exposition');
  await page.getByText('Carte Fullscreen').click();

  await expect(page.getByRole('dialog', { name: /Vue plein écran/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^Agrandir/ }).click();

  const dialog = page.getByRole('dialog', { name: /Vue plein écran/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('article')).toContainText('Carte Fullscreen');

  await page.getByRole('button', { name: 'Fermer la vue plein écran' }).click();
  await expect(page.getByRole('dialog', { name: /Vue plein écran/ })).toHaveCount(0);

  // Le tiroir reste ouvert derrière (superposition, pas remplacement).
  await expect(page.getByRole('dialog', { name: /Inspecteur/ })).toBeVisible();
});

test('le flip du tiroir et celui du plein écran sont indépendants', async ({ page }) => {
  await seedCard(userId, { name_base: 'Carte Flip Indep', status: 'HAND', rarity: 'SR' });
  await page.goto('/exposition');
  await page.getByText('Carte Flip Indep').click();

  // Flip le tiroir en premier.
  await page.getByRole('button', { name: 'Retourner la carte' }).click();

  await page.getByRole('button', { name: /^Agrandir/ }).click();
  const dialog = page.getByRole('dialog', { name: /Vue plein écran/ });
  await expect(dialog).toBeVisible();

  // Le plein écran s'ouvre toujours sur le recto, indépendamment de l'état du tiroir.
  await expect(dialog.locator('article')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Retourner la carte' })).toHaveAttribute('aria-pressed', 'false');
});
