// e2e/pending-card-art.spec.ts
import { test, expect } from '@playwright/test';
import { seedCard, setCardImageUrl, cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { gotoRoom } from './helpers/page';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('carte sans illustration → carte lisible et cliquable, zone d’art en attente, puis bascule sur la vraie image (issue #125)', async ({ page }) => {
  // image_url_base: null explicite (les autres specs e2e reçoivent un
  // placeholder par défaut, voir helpers/admin.ts) : simule une carte dont
  // l'illustration n'est pas encore arrivée, l'état ciblé par PendingCardArt.
  const cardId = await seedCard(userId, { name_base: 'Carte en attente', status: 'HAND', image_url_base: null });

  await gotoRoom(page, '/exposition');
  // Régression prod : un skeleton plein masquait la carte et bloquait le clic
  // pendant tout le poll. Nom visible et zone d'art en attente dès le départ.
  await expect(page.getByText('Carte en attente')).toBeVisible();
  await expect(page.getByRole('status', { name: 'Illustration en cours…' })).toBeAttached();
  await expect(page.locator('main article img')).toHaveCount(0);

  await setCardImageUrl(cardId, 'https://picsum.photos/seed/e2e125/400/560');

  await expect(page.getByRole('status', { name: 'Illustration en cours…' })).toHaveCount(0, { timeout: 5_000 });
  await expect(page.locator('main article img')).toHaveCount(1);
});
