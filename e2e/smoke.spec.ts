import { test, expect } from '@playwright/test';
import { cleanupUserCards, getUserIdByEmail } from './helpers/admin';

// Contexte vierge : le smoke se connecte lui-même (pas de storageState réutilisé).
test.use({ storageState: { cookies: [], origins: [] } });

let userId: string;

test.afterAll(async () => {
  if (userId) await cleanupUserCards(userId);
});

test('@smoke prod : login → création réelle → visible au Deck → cleanup', async ({ page }) => {
  test.setTimeout(120_000);
  const email = process.env.E2E_USER_EMAIL!;
  const password = process.env.E2E_USER_PASSWORD!;
  userId = await getUserIdByEmail(email);
  await cleanupUserCards(userId);

  // 1. Login
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL('**/hand');

  // 2. Création réelle via le Laboratoire (appel Gemini réel)
  await page.goto('/lab');
  await page.getByLabel('Titre du projet').fill('Test smoke prod');
  await page.getByLabel('Catégorie').selectOption('Tech');
  await page.getByRole('button', { name: 'Invoquer la carte' }).click();

  // 3. Redirection Deck + carte visible (timeout large : génération LLM + retry éventuel)
  await page.waitForURL('**/deck', { timeout: 60_000 });
  await expect(page.locator('[role="list"] li').first()).toBeVisible({ timeout: 60_000 });
});
