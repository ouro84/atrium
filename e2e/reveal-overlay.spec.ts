// e2e/reveal-overlay.spec.ts
import { test, expect } from '@playwright/test';
import { cleanupUserCards, getUserIdByEmail } from './helpers/admin';
import { gotoRoom, waitForReact } from './helpers/page';

// Nécessite GENERATE_MOCK_MODE=true (bypass dev-only de Gemini/image-gen,
// voir app/api/generate/CLAUDE.md) pour passer par RevealOverlay sans consommer
// de quota réel. Fail-closed sur NODE_ENV==='production' : le job e2e de la CI
// tourne un build de production, donc ce bypass y est toujours désactivé —
// auto-skip, comme les autres checks env-gated du projet. À lancer en local
// (`npx playwright test e2e/reveal-overlay.spec.ts`) avec un serveur de dev
// (`npx next dev --webpack` depuis un worktree) et GENERATE_MOCK_MODE=true.
// Le mock insère de vraies cartes dans la base partagée : le compte e2e est
// vidé avant et après, comme dans les autres specs.
test.skip(!!process.env.CI, 'GENERATE_MOCK_MODE désactivé en CI (build production, fail-closed)');

let userId: string;

test.beforeAll(async () => {
  userId = await getUserIdByEmail(process.env.E2E_USER_EMAIL!);
  await cleanupUserCards(userId);
});

test.afterAll(async () => {
  await cleanupUserCards(userId);
});

async function invoke(page: import('@playwright/test').Page, title: string) {
  await gotoRoom(page, '/atelier');
  // Saisie avant l'hydratation perdue (#155) : attendre que React tienne le champ.
  await waitForReact(page.getByLabel('Titre du projet'));
  await page.getByLabel('Titre du projet').fill(title);
  await page.getByRole('group', { name: 'Catégorie' }).getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Graver la carte' }).click();
  return page.getByRole('dialog', { name: 'Révélation de ta carte' });
}

// Cartel du graveur : « {rareté} · {type} » (lib/engraving/timeline.ts).
const CARTEL = /^(SR — Facile|SSR — Technique|UR — Expert|LR — Maîtrise rare) · \S/;

test.describe('RevealOverlay — l’Atelier du graveur (#194, PR b)', () => {
  test('la plaque gravée se retourne, cartel et date, puis « Continuer » mène à sa salle', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));

    const dialog = await invoke(page, 'E2E reveal continuer');
    await expect(dialog).toBeVisible();

    // Avec le mock (illustration immédiate), l'attente est courte et le
    // dévoilement dure au plus 2,66 s (LR, PLAN de lib/engraving/timeline.ts).
    const proceed = dialog.getByRole('button', { name: 'Continuer' });
    await expect(proceed).toBeVisible({ timeout: 20_000 });

    // État final : le recto, le cartel, la date et le nom annoncé (région live).
    await expect(dialog.locator('article')).toBeVisible();
    await expect(dialog.getByText(CARTEL)).toBeVisible();
    await expect(dialog.getByText(/^Entrée au musée le \d{1,2} \S+ \d{4}$/)).toBeVisible();
    await expect(dialog.getByRole('status')).toHaveText(/^Carte dévoilée : \S/);
    // Le canvas WebGL est retiré à l'état final (contexte libéré) ; sur le repli (plaque fixe,
    // data-plate="img"), les images de repli sont retirées aussi (mémoire rendue).
    await expect(dialog.locator('canvas[data-plate="gl"]')).toHaveCount(0);
    await expect(dialog.locator('canvas[data-plate="img"]')).toHaveCount(0);

    await proceed.click();
    await expect(page).toHaveURL(/\/(exposition|reserve)$/);
    expect(pageErrors).toEqual([]);
  });

  test('aucun bandeau arcade, boutade ni ancien texte pendant la séquence', async ({ page }) => {
    const dialog = await invoke(page, 'E2E reveal sans arcade');
    await expect(dialog.getByRole('button', { name: 'Continuer' })).toBeVisible({ timeout: 20_000 });
    await expect(dialog).not.toContainText(/RARE !/);
    await expect(dialog).not.toContainText(/façonne ta carte/i);
  });
});
