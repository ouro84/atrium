// e2e/card-lifecycle.spec.ts
// Parcours de cycle de vie non couverts par core-loop :
// RG-01 Exposition pleine (E-06), RG-03 gel de la Réserve (E-08), RG-06 suppression (E-09, E-09c),
// remisage/reprise HAND↔DECK (E-07). Session = compte A (storageState).
import { test, expect } from '@playwright/test';
import { seedCard, seedArchivedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
});

test.beforeEach(async () => {
  await cleanupUserCards(userId); // isolation entre tests
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('E-06 — Exposition pleine (RG-01) : exposer bloqué à 5 cartes', async ({ page }) => {
  // 5 cartes en Exposition + 1 en Réserve
  for (let i = 1; i <= 5; i++) {
    await seedCard(userId, { name_base: `Active ${i}`, status: 'HAND' });
  }
  await seedCard(userId, { name_base: 'En attente', status: 'DECK' });

  await page.goto('/reserve');
  await expect(page.getByText('En attente')).toBeVisible();

  // Bandeau d'avertissement + bouton Exposer désactivé
  await expect(
    page.getByText('Exposition pleine (5/5) — libère un emplacement pour exposer')
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: "Exposition pleine — impossible d'exposer" })
  ).toBeDisabled();
});

test('E-08 — Gel de la Réserve (RG-03) : carte DECK non interactive', async ({ page }) => {
  await seedCard(userId, { name_base: 'Gelée', status: 'DECK' });

  await page.goto('/reserve');
  await expect(page.getByText('Gelée')).toBeVisible();

  // La carte n'est pas cliquable (pas de role=button sur l'article) et aucune quête exposée.
  // Scopé à la grille de cartes (pas toute la page) : le toolbar de tri/filtre/
  // groupement de Réserve (issue #105) a sa propre checkbox "Grouper par catégorie",
  // sans rapport avec l'interactivité de la carte elle-même.
  await expect(page.getByRole('button', { name: /^Gelée — / })).toHaveCount(0);
  await expect(page.locator('main [role="list"] > li').getByRole('checkbox')).toHaveCount(0);
});

test('E-09a — Suppression (RG-06) : possible depuis la Réserve', async ({ page }) => {
  await seedCard(userId, { name_base: 'À supprimer', status: 'DECK' });

  await page.goto('/reserve');
  await expect(page.getByText('À supprimer')).toBeVisible();

  await page.getByRole('button', { name: 'Supprimer À supprimer' }).click();
  await page.getByRole('button', { name: 'Supprimer définitivement' }).click();

  // Server Action deleteCard async + revalidate : la carte quitte la Réserve.
  await expect(page.getByText('À supprimer')).toHaveCount(0);
});

test('E-09b — Suppression (RG-06) : aucun contrôle de suppression en Exposition', async ({ page }) => {
  await seedCard(userId, { name_base: 'Protégée', status: 'HAND' });

  await page.goto('/exposition');
  await expect(page.getByText('Protégée')).toBeVisible();

  // Une carte HAND ne peut pas être supprimée : pas de bouton Supprimer.
  await expect(page.getByRole('button', { name: /^Supprimer / })).toHaveCount(0);
});

test('E-07 — Remisage/reprise : HAND → DECK puis ré-exposition', async ({ page }) => {
  await seedCard(userId, { name_base: 'Bascule', status: 'HAND' });

  // Remisage depuis l'Exposition
  await page.goto('/exposition');
  await expect(page.getByText('Bascule')).toBeVisible();
  await page.getByRole('button', { name: 'Remiser Bascule' }).click();
  await expect(page.getByText('Bascule')).toHaveCount(0); // quitte l'Exposition

  // Réapparaît dans la Réserve, exposable
  await page.goto('/reserve');
  await expect(page.getByText('Bascule')).toBeVisible();
  await page.getByRole('button', { name: 'Exposer Bascule' }).click();
  await expect(page.getByText('Bascule')).toHaveCount(0); // quitte la Réserve

  // De retour en Exposition
  await page.goto('/exposition');
  await expect(page.getByText('Bascule')).toBeVisible();
});

test('E-09c — Suppression (RG-06) : possible depuis le Panthéon, après confirmation', async ({ page }) => {
  await seedArchivedCard(userId, { name: 'Souvenir de test', questsTotal: 3, questsCompleted: 3 });

  await page.goto('/pantheon');
  await page.getByText('Souvenir de test').click();

  const inspector = page.getByRole('complementary');
  await inspector.getByRole('button', { name: 'Supprimer' }).click();

  // Confirmation requise : la carte est toujours là tant que non confirmé.
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  // La carte reste affichée à la fois dans la grille et dans l'aperçu de
  // l'inspecteur toujours ouvert — deux correspondances attendues ici.
  await expect(page.getByText('Souvenir de test').first()).toBeVisible();

  await inspector.getByRole('button', { name: 'Supprimer' }).click();
  await page.getByRole('button', { name: 'Supprimer définitivement' }).click();

  await expect(page.getByText('Souvenir de test')).toHaveCount(0);
});
