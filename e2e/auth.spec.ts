// e2e/auth.spec.ts
import { test, expect } from '@playwright/test';

test('login invalide affiche une erreur, pas de session', async ({ browser }) => {
  // Contexte vierge (sans storageState) pour tester un accès non authentifié.
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('Email').fill('invalid@example.com');
  await page.getByLabel('Mot de passe').fill('wrongpass');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  // `getByText` cible le message précis — `getByRole('alert')` matcherait aussi
  // le route-announcer vide de Next (`#__next-route-announcer__`, role="alert").
  await expect(page.getByText('Identifiants invalides.')).toBeVisible();
  await context.close();
});

test('route protégée inaccessible sans session → redirige vers /login', async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto('/exposition');
  await page.waitForURL('**/login');
  await expect(page).toHaveURL(/\/login/);
  await context.close();
});

test('utilisateur connecté peut se déconnecter', async ({ browser }) => {
  // Contexte + compte DÉDIÉ (userB) : `signOut()` Supabase est global (révoque
  // toutes les sessions du compte). Utiliser le storageState partagé (userA)
  // invaliderait la session réutilisée par core-loop/isolation → /login.
  // userB n'est jamais *connecté* ailleurs (isolation le seed via clé service),
  // donc le déconnecter ici n'impacte aucun autre test.
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('Email').fill(process.env.E2E_USER_B_EMAIL!);
  await page.getByLabel('Mot de passe').fill(process.env.E2E_USER_B_PASSWORD!);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL('**/exposition');

  // La déconnexion vit en fin de /profil (issue #189), plus dans la nav.
  await page.goto('/profil');
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await page.waitForURL('**/login');
  await expect(page).toHaveURL(/\/login/);
  await context.close();
});
