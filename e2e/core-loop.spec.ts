// e2e/core-loop.spec.ts
import { test, expect } from '@playwright/test';
import { seedCompletableCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId); // état de départ propre
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('expose une carte, coche la quête, la carte rejoint le Panthéon', async ({ page }) => {
  await seedCompletableCard(userId);

  // 1. Réserve → exposition
  await page.goto('/reserve');
  await expect(page.getByText('Carte à finir')).toBeVisible();
  // #192 : « Exposer » vit dans la fiche en lecture seule de la Réserve.
  await page.getByRole('button', { name: 'Consulter Carte à finir' }).click();
  await page
    .getByRole('dialog', { name: 'Inspecteur : Carte à finir' })
    .getByRole('button', { name: 'Exposer Carte à finir' })
    .click();

  // La Server Action pickCard est asynchrone (DB write + revalidate). On attend que
  // la carte quitte la Réserve avant de naviguer, pour éviter que le goto() n'interrompe
  // la requête en vol (même classe de course que l'étape quête→Panthéon plus bas).
  await expect(page.getByText('Carte à finir')).toHaveCount(0);

  // 2. Exposition → ouvrir l'inspecteur
  await page.goto('/exposition');
  await expect(page.getByText('Carte à finir')).toBeVisible();
  await page.getByText('Carte à finir').click();

  // 3. Cocher l'unique quête → archivage automatique (toggleQuest, useTransition côté client)
  // `.click()` et non `.check()` : la checkbox est *contrôlée* (`checked={is_completed}`)
  // et pilotée par une Server Action async — le clic déclenche onChange (toggleQuest).
  const questCheckbox = page.getByRole('checkbox', { name: 'Unique étape' });

  // toggleQuest est optimiste côté client (issue #97, coche instantanée) et l'inspecteur
  // reste ouvert sur la carte archivée (issue #98) — le texte "Carte à finir" ne disparaît
  // plus de la page (il reste visible dans l'inspecteur), donc on ne peut plus s'appuyer
  // dessus pour détecter la fin de la mutation. On attend directement la réponse de la
  // Server Action (POST vers /exposition) avant de naviguer vers /pantheon.
  await Promise.all([
    page.waitForResponse(
      resp => resp.request().method() === 'POST' && resp.url().includes('/exposition') && resp.status() === 200
    ),
    questCheckbox.click(),
  ]);

  // La grille (hors inspecteur) ne montre plus la carte archivée.
  await expect(page.locator('main [role="list"]').getByText('Carte à finir')).toHaveCount(0);

  // 4. La carte apparaît au Panthéon
  // Assertion discriminante : le texte "Aucune carte terminée..." de l'état vide
  // matche aussi /carte.*terminée/i, donc on vérifie la carte précise + le compteur singulier.
  await page.goto('/pantheon');
  await expect(page.getByRole('listitem', { name: 'Carte à finir' })).toBeVisible();
  await expect(page.getByText('1 carte terminée')).toBeVisible();
});
