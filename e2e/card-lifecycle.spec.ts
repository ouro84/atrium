// e2e/card-lifecycle.spec.ts
// Parcours de cycle de vie non couverts par core-loop :
// RG-01 Main pleine (E-06), RG-03 gel du Deck (E-08), RG-06 suppression (E-09),
// pause/reprise HAND↔DECK (E-07). Session = compte A (storageState).
import { test, expect } from '@playwright/test';
import { seedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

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

test('E-06 — Main pleine (RG-01) : piocher bloqué à 5 cartes', async ({ page }) => {
  // 5 cartes en Main + 1 en Deck
  for (let i = 1; i <= 5; i++) {
    await seedCard(userId, { name_base: `Active ${i}`, status: 'HAND' });
  }
  await seedCard(userId, { name_base: 'En attente', status: 'DECK' });

  await page.goto('/deck');
  await expect(page.getByText('En attente')).toBeVisible();

  // Bandeau d'avertissement + bouton Piocher désactivé
  await expect(
    page.getByText('Main pleine (5/5) — libère un emplacement pour piocher')
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Main pleine — impossible de piocher' })
  ).toBeDisabled();
});

test('E-08 — Gel du Deck (RG-03) : carte DECK non interactive', async ({ page }) => {
  await seedCard(userId, { name_base: 'Gelée', status: 'DECK' });

  await page.goto('/deck');
  await expect(page.getByText('Gelée')).toBeVisible();

  // La carte n'est pas cliquable (pas de role=button sur l'article) et aucune quête exposée.
  await expect(page.getByRole('button', { name: /^Gelée — / })).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
});

test('E-09a — Suppression (RG-06) : possible depuis le Deck', async ({ page }) => {
  await seedCard(userId, { name_base: 'À supprimer', status: 'DECK' });

  await page.goto('/deck');
  await expect(page.getByText('À supprimer')).toBeVisible();

  await page.getByRole('button', { name: 'Supprimer À supprimer' }).click();

  // Server Action deleteCard async + revalidate : la carte quitte le Deck.
  await expect(page.getByText('À supprimer')).toHaveCount(0);
});

test('E-09b — Suppression (RG-06) : aucun contrôle de suppression en Main', async ({ page }) => {
  await seedCard(userId, { name_base: 'Protégée', status: 'HAND' });

  await page.goto('/hand');
  await expect(page.getByText('Protégée')).toBeVisible();

  // Une carte HAND ne peut pas être supprimée : pas de bouton Supprimer.
  await expect(page.getByRole('button', { name: /^Supprimer / })).toHaveCount(0);
});

test('E-07 — Pause/reprise : HAND → DECK puis re-pioche', async ({ page }) => {
  await seedCard(userId, { name_base: 'Bascule', status: 'HAND' });

  // Pause depuis la Main
  await page.goto('/hand');
  await expect(page.getByText('Bascule')).toBeVisible();
  await page.getByRole('button', { name: 'Mettre Bascule en pause' }).click();
  await expect(page.getByText('Bascule')).toHaveCount(0); // quitte la Main

  // Réapparaît dans le Deck, piochable
  await page.goto('/deck');
  await expect(page.getByText('Bascule')).toBeVisible();
  await page.getByRole('button', { name: 'Piocher Bascule' }).click();
  await expect(page.getByText('Bascule')).toHaveCount(0); // quitte le Deck

  // De retour en Main
  await page.goto('/hand');
  await expect(page.getByText('Bascule')).toBeVisible();
});
