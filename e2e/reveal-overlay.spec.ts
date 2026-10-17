// e2e/reveal-overlay.spec.ts
import { test, expect } from '@playwright/test';
import sharp from 'sharp';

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

    await page.getByRole('dialog', { name: 'Révélation de ta carte' }).getByRole('status').waitFor({ timeout: 10_000 });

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

    await page.getByRole('dialog', { name: 'Révélation de ta carte' }).getByRole('status').waitFor({ timeout: 10_000 });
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

    await page.getByRole('dialog', { name: 'Révélation de ta carte' }).getByRole('status').waitFor({ timeout: 10_000 });
    const aura = page.locator('[class*="cardSlotAura"]').first();
    await expect(aura).toBeVisible({ timeout: 15_000 });
    // Le pulse vit sur le ::after (opacity seule, jamais transform ni
    // box-shadow — animer une géométrie force un repaint logiciel par frame
    // (cause du lag) et/ou déplace le point de contact avec le bord (cause du
    // cadre noir, feedback 4e essai) — voir RevealOverlay.module.css.test.ts).
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[class*="cardSlotAura"]');
        return !!el && getComputedStyle(el, '::after').opacity !== '';
      },
      { timeout: 15_000 }
    );

    // Régression : le creux du pulse était trop bas — quasi invisible sur
    // fond sombre, lu comme un on/off plutôt qu'une respiration. Échantillonne
    // sur un peu plus d'un cycle (auraBreathe = 2.8s) et vérifie qu'aucun
    // échantillon ne retombe sous un plancher de visibilité.
    const opacities: number[] = [];
    for (let i = 0; i < 16; i++) {
      const opacity = await aura.evaluate(el => parseFloat(getComputedStyle(el, '::after').opacity));
      opacities.push(opacity);
      await page.waitForTimeout(200);
    }

    // Plancher fixé à 0.3 : sous le plancher voulu pour ::after (0.4) mais
    // largement au-dessus de 0 — détecte un futur creux ramené trop bas.
    // Le plancher visuel réel est plus haut que ça car ::before (liseré +
    // halo serré, jamais animé) reste visible à 100% en permanence quel que
    // soit ce que fait ::after — ce test verrouille seulement la composante
    // ::after de la respiration, pas le plancher visuel global.
    expect(opacities.length).toBeGreaterThan(0);
    expect(Math.min(...opacities)).toBeGreaterThan(0.3);
  });

  test('le liseré de glow reste collé au bord de la carte pendant toute la respiration (pas de cadre noir)', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByLabel('Titre du projet').fill('E2E reveal aura rim');
    await page.getByLabel('Catégorie').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Invoquer la carte' }).click();

    await page.getByRole('dialog', { name: 'Révélation de ta carte' }).getByRole('status').waitFor({ timeout: 10_000 });
    const aura = page.locator('[class*="cardSlotAura"]').first();
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[class*="cardSlotAura"]');
        return !!el && getComputedStyle(el, '::before').boxShadow !== 'none';
      },
      { timeout: 15_000 }
    );

    // Régression (feedback : "cadre noir entre la carte et le glow") : scaler
    // la boîte qui touche exactement le bord de la carte l'en écarte. Le
    // liseré (::before) ne doit donc JAMAIS être scalé (transform identité)
    // pendant tout le cycle de respiration (auraBreathe = 2.8s) — seul ::after
    // (le halo qui respire par-dessus) a le droit de bouger.
    const transforms = new Set<string>();
    for (let i = 0; i < 16; i++) {
      const transform = await aura.evaluate(el => getComputedStyle(el, '::before').transform);
      transforms.add(transform);
      await page.waitForTimeout(200);
    }

    expect([...transforms]).toEqual(expect.arrayContaining([expect.stringMatching(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/)]));
    expect(transforms.size).toBe(1);
  });

  test('le glow est visuellement continu du bord de la carte vers l\'extérieur, à tout instant du cycle (pas d\'anneau sombre)', async ({ page }) => {
    // Régression (feedback, 4e essai, capture d'écran annotée d'un anneau
    // sombre entre la carte et le glow) : les assertions ci-dessus sur
    // transform/opacity vérifient les VALEURS CSS déclarées, mais pas le
    // RENDU réel — un ::before glued et un ::after opacity-only peuvent quand
    // même produire un rendu avec un creux de luminosité si les tailles de
    // halo sont mal choisies. Seul un échantillonnage de pixels sur une
    // vraie capture d'écran peut verrouiller le rendu final. Échantillonne
    // une ligne horizontale du coin haut-gauche à 4 instants du cycle de
    // respiration (auraBreathe = 2.8s) et vérifie qu'elle est monotone
    // (aucune chute de luminosité) du fond jusqu'au bord de la carte.
    await page.goto('/atelier');
    await page.getByLabel('Titre du projet').fill('E2E reveal glow continuity');
    await page.getByLabel('Catégorie').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Invoquer la carte' }).click();

    await page.getByRole('dialog', { name: 'Révélation de ta carte' }).getByRole('status').waitFor({ timeout: 10_000 });
    const slot = page.locator('[class*="cardSlot"]').first();
    await slot.waitFor({ timeout: 15_000 });
    await page.waitForTimeout(400);

    const slotBox = await slot.boundingBox();
    if (!slotBox) throw new Error('cardSlot introuvable');
    const clip = { x: Math.max(0, slotBox.x - 40), y: Math.max(0, slotBox.y - 40), width: 100, height: 100 };

    for (let i = 0; i < 4; i++) {
      const buffer = await page.screenshot({ clip });
      const { data, info } = await sharp(buffer).raw().toBuffer({ resolveWithObject: true });
      const y = 70; // sous le coin arrondi, dans le segment droit du bord gauche
      const brightness: number[] = [];
      for (let x = 0; x < 39; x++) {
        const idx = (y * info.width + x) * info.channels;
        brightness.push(data[idx] + data[idx + 1] + data[idx + 2]);
      }
      // Tolérance de 5 (bruit de compression PNG / anti-aliasing) : une vraie
      // chute (cadre noir) fait plusieurs dizaines de points, pas 5.
      const dips = brightness.slice(1).filter((v, idx) => v < brightness[idx] - 5).length;
      expect(dips, `frame ${i} (échantillon: ${brightness.join(',')})`).toBe(0);
      await page.waitForTimeout(700);
    }
  });

  test('le liseré de la carte révélée est toujours coloré par le type, jamais le repli neutre (feedback)', async ({ page }) => {
    // Régression : une carte qui atterrit en DECK (Exposition déjà pleine,
    // RG-01a — arrive systématiquement en session de test répétée) retombait
    // sur la couleur par défaut de .card (CardBase.module.css), au lieu de la
    // couleur du type. Depuis le gabarit TCG (#153), l'article n'a plus de
    // bordure : le type colore le liseré (outline) de la fenêtre d'illustration
    // du gabarit standard. Rareté forcée à SR (gabarit standard) via les
    // options avancées pour un résultat déterministe : sinon le fixture mock
    // est tiré au hasard (SR/SSR/UR/LR) et un tirage full art (UR, LR), sans
    // liseré de fenêtre, ne vérifierait rien.
    await page.goto('/atelier');
    await page.getByLabel('Titre du projet').fill('E2E reveal border color');
    await page.getByLabel('Catégorie').selectOption({ index: 1 });
    await page.getByText('Options avancées').click();
    await page.locator('#rarity').selectOption('SR');
    await page.getByRole('button', { name: 'Invoquer la carte' }).click();

    await page.getByRole('dialog', { name: 'Révélation de ta carte' }).getByRole('status').waitFor({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'Continuer' })).toBeVisible({ timeout: 20_000 });

    const article = page.locator('article').first();
    const { outlineColor, typeColor, fallbackColor, rarity } = await article.evaluate(el => {
      // Les valeurs calculées sont substituées (var() résolu) : on compare des
      // couleurs, pas des références.
      const win = el.querySelector('[class*="_win"]');
      if (!win) throw new Error('fenêtre d’illustration introuvable');
      const probe = document.createElement('span');
      probe.style.color = getComputedStyle(el).getPropertyValue('--card-type-color').trim();
      const fallback = document.createElement('span');
      fallback.style.color = 'var(--color-card-muted)'; // repli de .card (CardBase.module.css)
      document.body.append(probe, fallback);
      const out = {
        outlineColor: getComputedStyle(win).outlineColor,
        typeColor: getComputedStyle(probe).color,
        fallbackColor: getComputedStyle(fallback).color,
        rarity: (el as HTMLElement).dataset.rarity,
      };
      probe.remove();
      fallback.remove();
      return out;
    });

    expect(rarity).toBe('sr'); // SR forcée : gabarit standard, avec liseré de fenêtre
    expect(outlineColor).toBe(typeColor);
    expect(outlineColor).not.toBe(fallbackColor); // repli neutre de .card
  });
});
