// e2e/card-lifecycle.spec.ts
// Parcours de cycle de vie non couverts par core-loop :
// RG-01 Exposition pleine (E-06), RG-03 gel de la Réserve (E-08), RG-06 suppression (E-09, E-09c),
// remisage/reprise HAND↔DECK (E-07). Session = compte A (storageState).
// Depuis #192, la Réserve n'a plus de boutons d'action : « Consulter {nom} » ouvre la
// fiche en lecture seule, où vivent « Exposer » et le menu « Actions de la carte ».
import { test, expect } from '@playwright/test';
import { seedCard, seedArchivedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { waitForHydratedExposition } from './helpers/exposition';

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

  // Bandeau d'avertissement de la grille
  await expect(
    page.getByText('Exposition pleine — libère une place.')
  ).toBeVisible();

  // Dans la fiche : « Exposer · complet » indisponible, avec sa raison écrite.
  await page.getByRole('button', { name: 'Consulter En attente' }).click();
  const inspector = page.getByRole('dialog', { name: 'Inspecteur : En attente' });
  const full = inspector.getByRole('button', { name: 'Exposer En attente · complet' });
  await expect(full).toBeDisabled();
  await expect(full).toHaveAttribute('aria-disabled', 'true');
  await expect(
    inspector.getByText('L’Exposition est pleine (5 sur 5) : remise d’abord une carte pour exposer celle-ci.')
  ).toBeVisible();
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

  // La fiche s'ouvre en lecture seule (#192) : cases désactivées, aucune édition.
  await page.getByRole('button', { name: 'Consulter Gelée' }).click();
  const inspector = page.getByRole('dialog', { name: 'Inspecteur : Gelée' });
  const boxes = inspector.getByRole('checkbox');
  await expect(boxes.first()).toBeVisible();
  const count = await boxes.count();
  expect(count).toBeGreaterThanOrEqual(1);
  for (let i = 0; i < count; i++) {
    await expect(boxes.nth(i)).toBeDisabled();
  }
  await expect(inspector.getByRole('button', { name: 'Modifier les quêtes' })).toHaveCount(0);
});

test('E-09a — Suppression (RG-06) : possible depuis la Réserve', async ({ page }) => {
  await seedCard(userId, { name_base: 'À supprimer', status: 'DECK' });

  await page.goto('/reserve');
  await expect(page.getByText('À supprimer')).toBeVisible();

  await page.getByRole('button', { name: 'Consulter À supprimer' }).click();
  const inspector = page.getByRole('dialog', { name: 'Inspecteur : À supprimer' });
  await inspector.getByRole('button', { name: 'Actions de la carte' }).click();
  await page.getByRole('menuitem', { name: 'Supprimer…' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer définitivement' }).click();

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
  await waitForHydratedExposition(page);
  await expect(page.getByText('Bascule')).toBeVisible();
  // « Remiser » est un menuitem du menu ⋯ du cartel (#190).
  await page.getByRole('button', { name: 'Actions : Bascule' }).click();
  await page.getByRole('menuitem', { name: 'Remiser Bascule' }).click();
  await expect(page.getByText('Bascule')).toHaveCount(0); // quitte l'Exposition

  // Réapparaît dans la Réserve, exposable
  await page.goto('/reserve');
  await expect(page.getByText('Bascule')).toBeVisible();
  await page.getByRole('button', { name: 'Consulter Bascule' }).click();
  const inspector = page.getByRole('dialog', { name: 'Inspecteur : Bascule' });
  await inspector.getByRole('button', { name: 'Exposer Bascule' }).click();
  await expect(page.getByText('Bascule')).toHaveCount(0); // quitte la Réserve, la fiche se démonte avec elle

  // De retour en Exposition
  await page.goto('/exposition');
  await expect(page.getByText('Bascule')).toBeVisible();
});

test('E-09c — Suppression (RG-06) : possible depuis le Panthéon, après confirmation', async ({ page }) => {
  await seedArchivedCard(userId, { name: 'Souvenir de test', questsTotal: 3, questsCompleted: 3 });

  await page.goto('/pantheon');
  await page.getByText('Souvenir de test').click();

  const inspector = page.getByRole('dialog', { name: /Inspecteur/ });
  await inspector.getByRole('button', { name: 'Actions de la carte' }).click();
  await page.getByRole('menuitem', { name: 'Supprimer…' }).click();

  // Confirmation requise : la carte est toujours là tant que non confirmé.
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  // La carte reste affichée à la fois dans la grille et dans l'aperçu de
  // l'inspecteur toujours ouvert — deux correspondances attendues ici.
  await expect(page.getByText('Souvenir de test').first()).toBeVisible();

  await inspector.getByRole('button', { name: 'Actions de la carte' }).click();
  await page.getByRole('menuitem', { name: 'Supprimer…' }).click();
  await page.getByRole('button', { name: 'Supprimer définitivement' }).click();

  await expect(page.getByText('Souvenir de test')).toHaveCount(0);
});
