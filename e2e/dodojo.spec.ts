// e2e/dodojo.spec.ts
// RG-25 (issue #151) : le vrai parcours OAuth exige une session Dodojo dans le
// navigateur, impossible en CI ; il est recetté à la main sur la preview. Ici :
// l'état « absent » et le retour en erreur du callback.
import { test, expect } from '@playwright/test';
import { cleanupDodojoConnection, getUserIdByEmail } from './helpers/admin';

test.beforeAll(async () => {
  await cleanupDodojoConnection(await getUserIdByEmail(process.env.E2E_USER_EMAIL!));
});

test('profil : section Dodojo à l’état absent', async ({ page }) => {
  await page.goto('/profil');
  const section = page.getByRole('region', { name: 'Dodojo' });
  await expect(section.getByRole('button', { name: 'Connecter Dodojo' })).toBeVisible();
  await expect(section.getByRole('link', { name: 'Ouvrir Dodojo' })).toHaveAttribute('href', 'https://dodojo.vercel.app');
});

test('callback sans cookie OAuth → retour profil avec message', async ({ page }) => {
  await page.goto('/api/dodojo/callback?code=x&state=y');
  await expect(page).toHaveURL(/\/profil\?dodojo=error$/);
  await expect(page.getByRole('region', { name: 'Dodojo' }).getByRole('alert')).toHaveText(
    'Connexion à Dodojo annulée ou impossible.'
  );
});
