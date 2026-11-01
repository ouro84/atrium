// e2e/journal.spec.ts
// RG-23 (issue #161) : journal photo — ajout avec compression réelle (2400×1200
// → 1600×800), format illisible rejeté, légende, visionneuse, suppression,
// purge Storage à la suppression de la carte.
import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';
import {
  seedCard, seedArchivedCard, cleanupUserCards, cleanupUserPhotos, getUserIdByEmail,
  getCardPhotos, getCardActivity, listJournalObjects,
} from './helpers/admin';
import { gotoRoom, waitForHydratedGrid } from './helpers/page';

let userId: string;
let jpeg: Buffer;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserPhotos(userId);
  await cleanupUserCards(userId);
  jpeg = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#4436c5' } }).jpeg().toBuffer();
});

test.afterEach(async () => {
  await cleanupUserPhotos(userId);
  await cleanupUserCards(userId);
});

function serverAction(page: Page, path: string) {
  return page.waitForResponse(
    resp => resp.request().method() === 'POST' && resp.url().includes(path) && resp.status() === 200
  );
}

test('Exposition : ajouter, légender, parcourir et supprimer une photo', async ({ page }) => {
  const old = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const cardId = await seedCard(userId, { status: 'HAND', name_base: 'Carte journal', last_activity_at: old });

  await gotoRoom(page, '/exposition');
  await waitForHydratedGrid(page);
  await page.getByRole('heading', { name: 'Carte journal' }).click();
  await page.getByRole('tab', { name: 'Journal (0)' }).click();
  await expect(page.getByText("Aucune photo. Garde une trace de l'avancement.")).toBeVisible();

  await page.getByLabel('Ajouter des photos').setInputFiles([
    { name: 'chantier.jpg', mimeType: 'image/jpeg', buffer: jpeg },
    { name: 'iphone.heic', mimeType: 'image/heic', buffer: Buffer.from('pas une image') },
  ]);

  await expect(page.getByText('Format non pris en charge — utilise JPEG, PNG ou WebP.')).toBeVisible();
  // L'ajout compresse la photo, l'envoie au Storage puis relit la liste : borné par le réseau Supabase, pas par
  // l'hydratation (#155 : « Ajouter des photos » est encore désactivé à 5 s sur un échec) -> délai propre à cette étape.
  await expect(page.getByRole('button', { name: 'Ouvrir la photo 1' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('tab', { name: 'Journal (1)' })).toBeVisible();

  const [row] = await getCardPhotos(cardId);
  expect(row.width).toBe(1600);
  expect(row.height).toBe(800);
  expect(row.storage_path).toMatch(new RegExp(`^${userId}/${cardId}/[0-9a-f-]{36}\\.(webp|jpg)$`));
  expect(new Date(await getCardActivity(cardId)).getTime()).toBeGreaterThan(new Date(old).getTime());

  // Visionneuse : date d'ajout, légende persistée, Escape.
  await page.getByRole('button', { name: 'Ouvrir la photo 1' }).click();
  const viewer = page.getByRole('dialog', { name: 'Photo 1 sur 1' });
  await expect(viewer).toContainText('Ajoutée le');
  await viewer.getByLabel('Légende').fill('Mur porteur');
  await Promise.all([serverAction(page, '/exposition'), viewer.getByRole('button', { name: 'Enregistrer' }).click()]);
  await expect.poll(async () => (await getCardPhotos(cardId))[0]?.caption).toBe('Mur porteur');
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);

  // Suppression confirmée.
  await page.getByRole('button', { name: 'Ouvrir la photo 1' }).click();
  await page.getByRole('button', { name: 'Supprimer la photo' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('Supprimer la photo ?');
  await Promise.all([serverAction(page, '/exposition'), confirm.getByRole('button', { name: 'Supprimer', exact: true }).click()]);
  await expect(page.getByText("Aucune photo. Garde une trace de l'avancement.")).toBeVisible();
  await expect.poll(() => listJournalObjects(userId, cardId)).toEqual([]);
});

test('Panthéon : ajout autorisé, puis la suppression de la carte purge ses photos', async ({ page }) => {
  const cardId = await seedArchivedCard(userId, { name: 'Carte au Panthéon', questsTotal: 1, questsCompleted: 1 });

  await gotoRoom(page, '/pantheon');
  await waitForHydratedGrid(page);
  await page.getByText('Carte au Panthéon').click();
  await page.getByRole('tab', { name: 'Journal (0)' }).click();
  await page.getByLabel('Ajouter des photos').setInputFiles({ name: 'fini.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  // L'ajout compresse la photo, l'envoie au Storage puis relit la liste : borné par le réseau Supabase, pas par
  // l'hydratation (#155 : « Ajouter des photos » est encore désactivé à 5 s sur un échec) -> délai propre à cette étape.
  await expect(page.getByRole('button', { name: 'Ouvrir la photo 1' })).toBeVisible({ timeout: 20_000 });
  expect(await listJournalObjects(userId, cardId)).toHaveLength(1);

  // #192 / #193 : la suppression de la carte passe par le menu « Actions de la carte » de la fiche.
  await page.getByRole('dialog', { name: /Inspecteur/ }).getByRole('button', { name: 'Actions de la carte' }).click();
  await page.getByRole('menuitem', { name: 'Supprimer…' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('ainsi que sa photo du journal.');
  await Promise.all([serverAction(page, '/pantheon'), confirm.getByRole('button', { name: 'Supprimer définitivement' }).click()]);

  await expect.poll(() => listJournalObjects(userId, cardId)).toEqual([]);
});
