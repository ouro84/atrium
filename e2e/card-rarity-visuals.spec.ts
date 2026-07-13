// e2e/card-rarity-visuals.spec.ts
// Non-régression refonte visuelle rareté/type : data-rarity/data-shine cohérents
// par palier (SR/SSR/UR/LR) en grille réelle, et Gold Scarcity Rule (une carte
// ARCHIVED ne porte le style gold que si elle est UR/LR) vérifiée dans un vrai
// navigateur — pas seulement en jsdom (CardBase.test.tsx).
import { test, expect } from '@playwright/test';
import { seedCard, seedArchivedCard, cleanupUserCards, getUserIdByEmail } from './helpers/admin';

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
});

test.beforeEach(async () => {
  await cleanupUserCards(userId);
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

test('Exposition : data-rarity/data-shine et classes matière cohérents par palier', async ({ page }) => {
  await seedCard(userId, { name_base: 'Carte SR', status: 'HAND', rarity: 'SR' });
  await seedCard(userId, { name_base: 'Carte SSR', status: 'HAND', rarity: 'SSR' });
  await seedCard(userId, { name_base: 'Carte UR', status: 'HAND', rarity: 'UR' });
  await seedCard(userId, { name_base: 'Carte LR', status: 'HAND', rarity: 'LR' });

  await page.goto('/exposition');

  const sr = page.getByRole('button', { name: /^Carte SR — / });
  await expect(sr).toHaveAttribute('data-rarity', 'sr');
  await expect(sr).toHaveAttribute('data-shine', 'none');
  await expect(sr).toHaveClass(/cardMatteSR/);

  const ssr = page.getByRole('button', { name: /^Carte SSR — / });
  await expect(ssr).toHaveAttribute('data-rarity', 'ssr');
  await expect(ssr).toHaveAttribute('data-shine', 'none');
  await expect(ssr).toHaveClass(/cardSatinSSR/);

  const ur = page.getByRole('button', { name: /^Carte UR — / });
  await expect(ur).toHaveAttribute('data-rarity', 'ur');
  await expect(ur).toHaveAttribute('data-shine', 'holo');
  await expect(ur).not.toHaveClass(/cardMatteSR|cardSatinSSR/);

  const lr = page.getByRole('button', { name: /^Carte LR — / });
  await expect(lr).toHaveAttribute('data-rarity', 'lr');
  await expect(lr).toHaveAttribute('data-shine', 'holo-supreme');
  await expect(lr).not.toHaveClass(/cardMatteSR|cardSatinSSR/);
});

test('Exposition : zone couverte par palier reflète l\'inspiration nommée (SR=nom/badges, UR=art zone, LR=carte entière)', async ({ page }) => {
  // jsdom ne calcule pas les pseudo-éléments (getComputedStyle(el, '::after')
  // retourne toujours vide) — seul un vrai navigateur permet de vérifier le
  // clip-path réellement appliqué. Voir CardBase.module.css : SR = bande nom/
  // badges seulement ; SSR = plus d'effet lumière en grille (retiré, feedback)
  // → pas de ::after (clip 'none') ; UR ("Cosmos Holo") = art zone seule ;
  // LR ("Shiny Vault") = carte entière, aucun clip.
  await seedCard(userId, { name_base: 'Carte SR', status: 'HAND', rarity: 'SR' });
  await seedCard(userId, { name_base: 'Carte SSR', status: 'HAND', rarity: 'SSR' });
  await seedCard(userId, { name_base: 'Carte UR', status: 'HAND', rarity: 'UR' });
  await seedCard(userId, { name_base: 'Carte LR', status: 'HAND', rarity: 'LR' });

  await page.goto('/exposition');

  const clipOf = (name: RegExp) =>
    page.getByRole('button', { name }).evaluate(el => getComputedStyle(el, '::after').clipPath);

  const srClip = await clipOf(/^Carte SR — /);
  const ssrClip = await clipOf(/^Carte SSR — /);
  const urClip = await clipOf(/^Carte UR — /);
  const lrClip = await clipOf(/^Carte LR — /);

  expect(srClip).toBe('inset(50% 0px 38%)');
  // SSR grille : effet lumière retiré (feedback) → plus de ::after, pas de clip.
  expect(ssrClip).toBe('none');
  expect(urClip).toBe('inset(0px 0px 50%)'); // art zone seule (Cosmos Holo)
  expect(lrClip).toBe('none'); // aucun clip : LR (Shiny Vault) couvre l'illustration
});

test('Panthéon : une carte archivée non-UR/LR ne porte jamais le style gold (Gold Scarcity Rule)', async ({ page }) => {
  await seedArchivedCard(userId, { name: 'Archivée SR', questsTotal: 2, questsCompleted: 2, rarity: 'SR' });
  await seedArchivedCard(userId, { name: 'Archivée LR', questsTotal: 2, questsCompleted: 2, rarity: 'LR' });

  await page.goto('/pantheon');

  const archivedSR = page.getByRole('button', { name: /^Archivée SR — / });
  await expect(archivedSR).toHaveClass(/cardArchived/);
  await expect(archivedSR).not.toHaveClass(/cardHolo/);

  const archivedLR = page.getByRole('button', { name: /^Archivée LR — / });
  await expect(archivedLR).toHaveClass(/cardArchived/);
  await expect(archivedLR).toHaveClass(/cardHoloSupreme/);
});
