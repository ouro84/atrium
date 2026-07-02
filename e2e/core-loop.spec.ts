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

test('pioche une carte, coche la quête, la carte rejoint le Panthéon', async ({ page }) => {
  await seedCompletableCard(userId);

  // 1. Deck → pioche
  await page.goto('/deck');
  await expect(page.getByText('Carte à finir')).toBeVisible();
  await page.getByRole('button', { name: 'Piocher Carte à finir' }).click();

  // La Server Action pickCard est asynchrone (DB write + revalidate). On attend que
  // la carte quitte le Deck avant de naviguer, pour éviter que le goto() n'interrompe
  // la requête en vol (même classe de course que l'étape quête→Panthéon plus bas).
  await expect(page.getByText('Carte à finir')).toHaveCount(0);

  // 2. Main → ouvrir l'inspecteur
  await page.goto('/hand');
  await expect(page.getByText('Carte à finir')).toBeVisible();
  await page.getByText('Carte à finir').click();

  // 3. Cocher l'unique quête → archivage automatique (toggleQuest, useTransition côté client)
  // `.click()` et non `.check()` : la checkbox est *contrôlée* (`checked={is_completed}`)
  // et pilotée par une Server Action async — le clic déclenche onChange (toggleQuest) mais
  // l'état `checked` ne bascule qu'après revalidation. `.check()` échouerait
  // ("clicking did not change its state") ; on s'appuie sur le départ de la carte (l.41).
  const questCheckbox = page.getByRole('checkbox', { name: 'Unique étape' });
  await questCheckbox.click();

  // La Server Action toggleQuest est asynchrone (useTransition) et revalide /hand + /pantheon.
  // On attend que la carte quitte la Main (revalidatePath('/hand')) avant de naviguer,
  // pour éviter une course où /pantheon serait consulté avant la fin de l'archivage.
  await expect(page.getByText('Carte à finir')).toHaveCount(0);

  // 4. La carte apparaît au Panthéon
  // Assertion discriminante : le texte "Aucune carte terminée..." de l'état vide
  // matche aussi /carte.*terminée/i, donc on vérifie la carte précise + le compteur singulier.
  await page.goto('/pantheon');
  await expect(page.getByRole('listitem', { name: 'Carte à finir' })).toBeVisible();
  await expect(page.getByText('1 carte terminée')).toBeVisible();
});
