// e2e/quest-edit.spec.ts
// RG-19 (issue #158) : édition des quêtes depuis l'inspecteur, persistée en base.
// Reste sous 4 quêtes au total : au-delà, RG-20 déclencherait un vrai appel LLM
// (la carte seedée n'a pas de name_nv1).
import { test, expect, type Page } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { gotoRoom, waitForHydratedGrid } from './helpers/page';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
});

test.afterEach(async () => {
  // Une carte seedée par test : le second test ne doit pas voir celle du premier.
  await cleanupUserCards(userId);
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

// Les Server Actions d'édition postent vers la page courante (/exposition).
// À créer AVANT le geste qui déclenche l'action (Promise.all).
function serverAction(page: Page) {
  return page.waitForResponse(
    resp => resp.request().method() === 'POST' && resp.url().includes('/exposition') && resp.status() === 200
  );
}

test('ajouter, renommer et supprimer une quête et une sous-étape (RG-19)', async ({ page }) => {
  await seedCard(userId, { status: 'HAND', name_base: 'Carte éditable' });

  await gotoRoom(page, '/exposition');
  await waitForHydratedGrid(page);
  await page.getByText('Carte éditable').click();
  await page.getByRole('button', { name: 'Modifier les quêtes' }).click();

  // Ajouter une quête
  await page.getByRole('button', { name: '+ Ajouter une quête' }).click();
  const newQuest = page.getByRole('textbox', { name: 'Nouvelle quête' });
  await newQuest.fill('Étape 3');
  await Promise.all([serverAction(page), newQuest.press('Enter')]);
  // La quête temporaire est remplacée par la vraie : le titre redevient éditable.
  await expect(page.getByRole('textbox', { name: 'Titre de la quête 3' })).toHaveValue('Étape 3');
  await expect(page.getByRole('textbox', { name: 'Titre de la quête 3' })).toBeEditable();

  // Renommer la première
  const first = page.getByRole('textbox', { name: 'Titre de la quête 1' });
  await first.fill('Étape renommée');
  await Promise.all([serverAction(page), first.press('Enter')]);
  await expect(first).toHaveValue('Étape renommée');

  // Ajouter, renommer puis supprimer une sous-étape
  await page.getByRole('button', { name: 'Ajouter une sous-étape à la quête 1' }).click();
  const newStep = page.getByRole('textbox', { name: 'Nouvelle sous-étape' });
  await newStep.fill('Sous-étape e2e');
  await Promise.all([serverAction(page), newStep.press('Enter')]);
  const stepField = page.getByRole('textbox', { name: 'Sous-étape 1 de la quête 1', exact: true });
  // Sous-étape temporaire remplacée par la vraie : le libellé redevient éditable.
  await expect(stepField).toHaveValue('Sous-étape e2e');
  await expect(stepField).toBeEditable();
  await stepField.fill('Sous-étape renommée');
  await Promise.all([serverAction(page), stepField.press('Enter')]);
  await expect(stepField).toHaveValue('Sous-étape renommée');
  const deleteStep = page.getByRole('button', { name: 'Supprimer la sous-étape « Sous-étape renommée »' });
  await expect(deleteStep).toBeEnabled();
  await Promise.all([serverAction(page), deleteStep.click()]);
  await expect(deleteStep).toHaveCount(0);

  // Supprimer la deuxième (confirmation)
  await page.getByRole('button', { name: 'Supprimer la quête « Étape 2 »' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Supprimer la quête ?');
  await Promise.all([serverAction(page), dialog.getByRole('button', { name: 'Supprimer', exact: true }).click()]);
  await expect(page.getByRole('button', { name: 'Supprimer la quête « Étape 2 »' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Terminé', exact: true }).click();

  // Persistance : recharger et vérifier en vue normale.
  await page.reload();
  await waitForHydratedGrid(page);
  await page.getByText('Carte éditable').click();
  await expect(page.getByRole('checkbox', { name: 'Étape renommée', exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Étape 3', exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Étape 2', exact: true })).toHaveCount(0);
  await expect(page.getByText('Sous-étape e2e')).toHaveCount(0);
  await expect(page.getByText('Sous-étape renommée')).toHaveCount(0);
});

test('la dernière quête ne peut pas être supprimée', async ({ page }) => {
  await seedCard(userId, { status: 'HAND', name_base: 'Carte minimale' });

  await gotoRoom(page, '/exposition');
  await waitForHydratedGrid(page);
  await page.getByText('Carte minimale').click();
  await page.getByRole('button', { name: 'Modifier les quêtes' }).click();

  // Supprimer « Étape 2 » (confirmé) : il ne reste qu'une quête.
  await page.getByRole('button', { name: 'Supprimer la quête « Étape 2 »' }).click();
  await Promise.all([
    serverAction(page),
    page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer', exact: true }).click(),
  ]);

  await expect(page.getByRole('button', { name: 'Supprimer la quête « Étape 1 »' })).toBeDisabled();
  await expect(page.getByText('Une carte garde au moins une quête')).toBeVisible();
});
