// e2e/reveal-overlay.spec.ts
import { test, expect } from '@playwright/test';

// Nécessite GENERATE_MOCK_MODE=true (bypass dev-only de Gemini/image-gen,
// voir app/api/generate/CLAUDE.md) pour passer par RevealOverlay sans consommer
// de quota réel. Fail-closed sur NODE_ENV==='production' : le job e2e de la CI
// tourne un build de production, donc ce bypass y est toujours désactivé —
// auto-skip, comme les autres checks env-gated du projet. À lancer en local
// (`npx playwright test e2e/reveal-overlay.spec.ts`) avec un serveur de dev
// (`npx next dev --webpack` depuis un worktree) et GENERATE_MOCK_MODE=true.
// Attention : le mock insère de vraies cartes dans la base partagée.
test.skip(!!process.env.CI, 'GENERATE_MOCK_MODE désactivé en CI (build production, fail-closed)');

async function invoke(page: import('@playwright/test').Page, title: string) {
  await page.goto('/atelier');
  await page.getByLabel('Titre du projet').fill(title);
  await page.getByLabel('Catégorie').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Invoquer la carte' }).click();
  return page.getByRole('dialog', { name: 'Révélation de ta carte' });
}

test.describe('RevealOverlay — reveal provisoire (#194, PR a)', () => {
  test('la carte est dévoilée, puis « Continuer » mène à sa salle', async ({ page }) => {
    const dialog = await invoke(page, 'E2E reveal continuer');
    await expect(dialog).toBeVisible();

    // Plus d'attente imposée : avec le mock (illustration immédiate), la carte
    // arrive en quelques secondes au plus.
    await expect(dialog.locator('article')).toBeVisible({ timeout: 15_000 });
    await dialog.getByRole('button', { name: 'Continuer' }).click();
    await expect(page).toHaveURL(/\/(exposition|reserve)$/);
  });

  test('aucun bandeau arcade ni boutade pendant la séquence', async ({ page }) => {
    const dialog = await invoke(page, 'E2E reveal sans arcade');
    await expect(dialog.getByRole('status')).toContainText('façonne ta carte');
    await expect(dialog.getByRole('button', { name: 'Continuer' })).toBeVisible({ timeout: 15_000 });
    await expect(dialog).not.toContainText(/RARE !/);
  });
});
