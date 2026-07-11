// e2e/reveal-overlay.spec.ts
import { test, expect } from '@playwright/test';

// Nécessite GENERATE_MOCK_MODE=true (bypass dev-only de Gemini/image-gen,
// voir CLAUDE.md) pour déclencher un vrai passage par RevealOverlay sans
// consommer de quota réel. Fail-closed sur NODE_ENV==='production'
// (app/api/generate/route.ts) : le job e2e de la CI tourne `next build` +
// `next start` (production), donc ce bypass y est toujours désactivé —
// auto-skip, comme les autres checks env-gated du projet (check:gemini,
// check:image-gen). À lancer en local (`npm run test:e2e -- reveal-overlay`)
// avec `npm run dev` + GENERATE_MOCK_MODE=true dans .env.local.
test.skip(!!process.env.CI, 'GENERATE_MOCK_MODE désactivé en CI (build production, fail-closed)');

test.describe('RevealOverlay — regressions issue #125', () => {
  test('skeleton et carte révélée occupent exactement la même largeur (mismatch de taille)', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByLabel('Titre du projet').fill('E2E reveal size match');
    await page.getByLabel('Catégorie').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Invoquer la carte' }).click();

    await page.getByRole('status').waitFor({ timeout: 10_000 });

    const slot = page.locator('[class*="cardSlot"]').first();
    await expect(slot).toBeVisible({ timeout: 10_000 });
    const widthBeforeReveal = (await slot.boundingBox())!.width;

    // Le flip complet (bandeau + retournement) peut prendre jusqu'à ~16s
    // (BANNER_AT_MS=13000 + FLIP_MS=1300, RevealOverlay.tsx).
    await expect(page.getByRole('button', { name: 'Continuer' })).toBeVisible({ timeout: 20_000 });
    const widthAfterReveal = (await slot.boundingBox())!.width;

    expect(widthAfterReveal).toBeCloseTo(widthBeforeReveal, 0);
  });

  test('le flip 3D se produit réellement — la carte est visible et lisible après le reveal', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByLabel('Titre du projet').fill('E2E reveal flip real');
    await page.getByLabel('Catégorie').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Invoquer la carte' }).click();

    await page.getByRole('status').waitFor({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'Continuer' })).toBeVisible({ timeout: 20_000 });

    // Régression #125 : la carte disparaissait au reveal (collision de
    // shorthand `animation` entre .cardSlot et .cardSlotImpact) — verrouille
    // qu'un vrai article de carte (CardBase) est visible, pas juste le bouton.
    await expect(page.locator('article').first()).toBeVisible();
  });

  test('le glow derrière le skeleton reste toujours perceptible (jamais quasi invisible)', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByLabel('Titre du projet').fill('E2E reveal aura floor');
    await page.getByLabel('Catégorie').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Invoquer la carte' }).click();

    await page.getByRole('status').waitFor({ timeout: 10_000 });
    const aura = page.locator('[class*="cardSlotAura"]').first();
    await expect(aura).toBeVisible({ timeout: 15_000 });
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[class*="cardSlotAura"]');
        return !!el && getComputedStyle(el).boxShadow !== 'none';
      },
      { timeout: 15_000 }
    );

    // Régression : le creux du pulse était trop bas (alpha 40%) — quasi
    // invisible sur fond sombre, lu comme un on/off plutôt qu'une respiration.
    // Échantillonne sur un peu plus d'un cycle (auraPulse = 2.8s) et vérifie
    // qu'aucun échantillon ne retombe sous un plancher de visibilité.
    const alphas: number[] = [];
    for (let i = 0; i < 16; i++) {
      const boxShadow = await aura.evaluate(el => getComputedStyle(el).boxShadow);
      const match = boxShadow.match(/\/\s*([\d.]+)\)/);
      if (match) alphas.push(parseFloat(match[1]));
      await page.waitForTimeout(200);
    }

    // Plancher fixé à 0.45 : entre l'ancien creux buggé (40%, quasi invisible,
    // lu comme du on/off) et le nouveau plancher voulu (55%). Un seuil trop
    // bas (ex. 0.35) ne détecterait pas une régression vers l'ancien 40%.
    expect(alphas.length).toBeGreaterThan(0);
    expect(Math.min(...alphas)).toBeGreaterThan(0.45);
  });
});
