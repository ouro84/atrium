import { test, expect, type Page } from '@playwright/test';
import { cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { gotoRoom, waitForReact } from './helpers/page';

// Contexte vierge : le smoke se connecte lui-même (pas de storageState réutilisé).
test.use({ storageState: { cookies: [], origins: [] } });
// Isolation quota (issue #58) : force /api/generate sur SMOKE_TEST_CASCADE au lieu
// de la cascade normale. Header ignoré côté serveur si SMOKE_TEST_TOKEN absent.
test.use({ extraHTTPHeaders: { 'x-smoke-test-token': process.env.SMOKE_TEST_TOKEN ?? '' } });

let userId: string;

// Attente du reveal : SMOKE_TEST_CASCADE a 2 modèles, chacun jusqu'à 45 s plus
// un retry de 2 s + 45 s sur erreur transitoire (lib/llm.ts), d'où 200 s. Si la génération
// échoue, l'établi réaffiche le bon avec un role=alert : on échoue
// tout de suite avec son message au lieu d'attendre le timeout.
async function skipReveal(page: Page) {
  const skip = page.getByRole('button', { name: 'Passer' });
  const error = page.locator('form [role="alert"]');
  await expect(skip.or(error)).toBeVisible({ timeout: 200_000 });
  if (await error.isVisible()) throw new Error(`Génération échouée : ${await error.innerText()}`);
  await skip.click();
}

test.afterAll(async () => {
  if (userId) await cleanupUserCards(userId);
});

test('@smoke prod : login → création réelle → visible à la Réserve → cleanup', async ({ page }) => {
  test.setTimeout(300_000);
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
  await gotoRoom(page, '/atelier');
  // Saisie avant l'hydratation perdue (#155) : attendre que React tienne le champ.
  await waitForReact(page.getByLabel('Titre du projet'));
  await page.getByLabel('Titre du projet').fill('Test smoke prod');
  await page.getByRole('group', { name: 'Catégorie' }).getByRole('radio', { name: 'Tech', exact: true }).check();
  await page.getByRole('button', { name: 'Graver la carte' }).click();

  // 3. Reveal gacha v2 (issue #125) : vérifie que la séquence d'étapes cosmétiques
  // est bien affichée, puis utilise "Passer" — visible dès que /api/generate a
  // résolu et toujours actif jusqu'au bout — pour sortir immédiatement sans
  // attendre les paliers timeline (skeleton/aura/bandeau) ni l'image.
  await expect(page.getByRole('dialog', { name: 'Révélation de ta carte' }).getByRole('status')).toBeVisible({ timeout: 10_000 });
  await skipReveal(page);

  // 4. Redirection Exposition ou Réserve (RG-01a : HAND si une place est libre —
  // toujours le cas ici, compte nettoyé juste avant) + carte visible.
  await page.waitForURL(/\/(exposition|reserve)/, { timeout: 60_000 });
  await expect(page.locator('[role="list"] li').first()).toBeVisible({ timeout: 60_000 });
});

test('@smoke prod : formulaire avancé → rareté + PV forcés (issue #20)', async ({ page }) => {
  test.setTimeout(300_000);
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
  await gotoRoom(page, '/atelier');
  // Saisie avant l'hydratation perdue (#155) : attendre que React tienne le champ.
  await waitForReact(page.getByLabel('Titre du projet'));
  await page.getByLabel('Titre du projet').fill('Test smoke avancé');
  await page.getByRole('group', { name: 'Catégorie' }).getByRole('radio', { name: 'Tech', exact: true }).check();
  await page.getByRole('button', { name: /Consignes au graveur/ }).click();
  const rarity = page.getByRole('group', { name: 'Rareté' });
  await rarity.getByText('UR', { exact: true }).click();
  await expect(rarity.getByRole('radio', { name: 'UR', exact: true })).toBeChecked();
  await page.getByLabel('Durée exacte, en heures').fill('5');
  await page.getByRole('button', { name: 'Graver la carte' }).click();

  // 3. Reveal gacha v2 (issue #125) : "Passer" redirige immédiatement.
  await skipReveal(page);

  // 4. Exposition ou Réserve (RG-01a) : la carte porte rarity=UR et 50 PV quelle
  // que soit la sortie LLM.
  await page.waitForURL(/\/(exposition|reserve)/, { timeout: 60_000 });
  const card = page.locator('[role="list"] li [data-rarity="ur"]').first();
  await expect(card).toBeVisible({ timeout: 60_000 });
  await expect(card).toHaveAttribute('aria-label', /, ur, 50 PV$/i);
});
