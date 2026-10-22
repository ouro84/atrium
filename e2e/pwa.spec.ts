// e2e/pwa.spec.ts
// Le service worker (public/sw.js) n'est généré qu'en build de production ou en
// dev avec `npm run dev:pwa` (next dev --webpack) — voir CLAUDE.md. En CI, l'étape
// `npm run build` + `npm run start` (ci.yml, job e2e) garantit un SW actif. En
// local, lancer `npm run build && npm run start` dans un terminal, puis
// `npm run test:e2e -- pwa.spec.ts` dans un autre (reuseExistingServer détecte le
// serveur déjà démarré).
import { test, expect } from '@playwright/test';

test('le shell reste servi et une navigation non précachée tombe sur /offline hors-ligne', async ({
  page,
  context,
}) => {
  await page.goto('/exposition');
  await page.evaluate(() => navigator.serviceWorker.ready);

  // Deuxième navigation : la page est maintenant contrôlée par le SW actif
  // (le tout premier chargement n'est jamais contrôlé par le SW qu'il installe).
  await page.goto('/exposition');
  const controlled = await page.evaluate(() => navigator.serviceWorker.controller !== null);
  expect(controlled).toBe(true);

  await context.setOffline(true);

  await page.goto('/exposition');
  await expect(page.getByTestId('logo').first()).toBeVisible();

  await page.goto('/route-inexistante-test-offline');
  await expect(page.getByRole('heading', { name: 'Le musée est fermé' })).toBeVisible();

  await context.setOffline(false);
});
