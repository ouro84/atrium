import { test, expect } from '@playwright/test';
import { cleanupUserCards, getUserIdByEmail } from './helpers/admin';

// Contexte vierge : le smoke se connecte lui-même (pas de storageState réutilisé).
test.use({ storageState: { cookies: [], origins: [] } });
// Isolation quota (issue #58) : force /api/generate sur SMOKE_TEST_MODEL au lieu
// de la cascade normale. Header ignoré côté serveur si SMOKE_TEST_TOKEN absent.
test.use({ extraHTTPHeaders: { 'x-smoke-test-token': process.env.SMOKE_TEST_TOKEN ?? '' } });

let userId: string;

test.afterAll(async () => {
  if (userId) await cleanupUserCards(userId);
});

test('@smoke prod : login → création réelle → visible à la Réserve → cleanup', async ({ page }) => {
  test.setTimeout(180_000);
  const email = process.env.E2E_USER_EMAIL!;
  const password = process.env.E2E_USER_PASSWORD!;
  userId = await getUserIdByEmail(email);
  await cleanupUserCards(userId);

  // 1. Login
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL('**/exposition');

  // 2. Création réelle via l'Atelier (appel Gemini réel)
  await page.goto('/atelier');
  await page.getByLabel('Titre du projet').fill('Test smoke prod');
  await page.getByLabel('Catégorie').selectOption('Tech');
  await page.getByRole('button', { name: 'Invoquer la carte' }).click();

  // 3. Reveal gacha (issue #110) : vérifie que la séquence d'étapes cosmétiques
  // est bien affichée (pas juste un clic à l'aveugle sur Passer/Continuer plus bas).
  await expect(page.getByRole('status')).toBeVisible({ timeout: 10_000 });

  // "Passer" n'apparaît que si l'image met du temps à arriver — sinon le poll a
  // déjà résolu et on passe direct à "Continuer".
  await page.getByRole('button', { name: 'Passer' }).click({ timeout: 15_000 }).catch(() => {});
  await page.getByRole('button', { name: 'Continuer' }).click({ timeout: 90_000 });

  // 4. Redirection Exposition ou Réserve (RG-01a : HAND si une place est libre —
  // toujours le cas ici, compte nettoyé juste avant) + carte visible.
  await page.waitForURL(/\/(exposition|reserve)/, { timeout: 60_000 });
  await expect(page.locator('[role="list"] li').first()).toBeVisible({ timeout: 60_000 });
});

test('@smoke prod : formulaire avancé → rareté + HP forcés (issue #20)', async ({ page }) => {
  test.setTimeout(180_000);
  const email = process.env.E2E_USER_EMAIL!;
  const password = process.env.E2E_USER_PASSWORD!;
  userId = await getUserIdByEmail(email);
  await cleanupUserCards(userId);

  // 1. Login
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL('**/exposition');

  // 2. Création réelle avec forçage rareté=UR + durée=5h
  await page.goto('/atelier');
  await page.getByLabel('Titre du projet').fill('Test smoke avancé');
  await page.getByLabel('Catégorie').selectOption('Tech');
  await page.getByText('Options avancées').click();
  await page.getByLabel('Rareté (forcée)').selectOption('UR');
  await page.getByLabel('Durée estimée (heures)').fill('5');
  await page.getByRole('button', { name: 'Invoquer la carte' }).click();

  // 3. Reveal gacha (issue #110) : "Passer" si l'image met du temps, sinon direct "Continuer".
  await page.getByRole('button', { name: 'Passer' }).click({ timeout: 15_000 }).catch(() => {});
  await page.getByRole('button', { name: 'Continuer' }).click({ timeout: 90_000 });

  // 4. Exposition ou Réserve (RG-01a) : la carte porte rarity=UR et 50 HP quelle
  // que soit la sortie LLM.
  await page.waitForURL(/\/(exposition|reserve)/, { timeout: 60_000 });
  const card = page.locator('[role="list"] li [data-rarity="ur"]').first();
  await expect(card).toBeVisible({ timeout: 60_000 });
  await expect(card).toContainText('50 HP');
});
