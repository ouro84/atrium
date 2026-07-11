// e2e/holo-perf-spike.spec.ts — @perf
// Mesure de faisabilité WebGL (spike, voir plan), PAS un test de correction
// fonctionnelle : exclu de la suite par défaut (comme @smoke), lancé via
// `npm run test:e2e:holo-spike`. Critère n°1 du brainstorm : fluidité mobile
// ET desktop, mesurée réellement — jamais supposée. L'émulation CDP ne
// reproduit ni le vrai driver GPU de Safari iOS ni le throttling thermique
// réel : une vérification manuelle sur téléphone réel reste obligatoire avant
// tout "go", ce test automatisé n'est qu'un premier filtre chiffré.
import { test, expect, devices } from '@playwright/test';

const SEQUENCE_MS = 4000;

async function runTiltSequence(page: import('@playwright/test').Page) {
  const box = await page.locator('[data-testid="holo-spike-card"]').boundingBox();
  if (!box) throw new Error('holo-spike-card introuvable');

  await page.evaluate(
    ({ box, durationMs }) => {
      return new Promise<void>(resolve => {
        const el = document.querySelector('[data-testid="holo-spike-card"]') as HTMLElement;
        const start = performance.now();
        function frame(now: number) {
          const elapsed = now - start;
          const t = elapsed / durationMs;
          if (t >= 1) {
            resolve();
            return;
          }
          // parcours elliptique fixe, déterministe (pas un mousemove humain)
          const angle = t * Math.PI * 4;
          const cx = box.x + box.width / 2 + Math.cos(angle) * (box.width / 2.2);
          const cy = box.y + box.height / 2 + Math.sin(angle) * (box.height / 2.2);
          el.dispatchEvent(
            new PointerEvent('pointermove', { clientX: cx, clientY: cy, bubbles: true })
          );
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
    },
    { box, durationMs: SEQUENCE_MS }
  );
}

async function measureFps(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    window.__holoFrameTimes = [];
  });
  await runTiltSequence(page);
  const times = await page.evaluate(() => window.__holoFrameTimes ?? []);

  if (times.length < 2) return { avgFps: 0, p95FrameMs: Infinity, frameCount: times.length };

  const deltas: number[] = [];
  for (let i = 1; i < times.length; i++) deltas.push(times[i] - times[i - 1]);
  deltas.sort((a, b) => a - b);

  const totalMs = times[times.length - 1] - times[0];
  const avgFps = (times.length - 1) / (totalMs / 1000);
  const p95FrameMs = deltas[Math.floor(deltas.length * 0.95)];

  return { avgFps, p95FrameMs, frameCount: times.length };
}

test.describe('Spike perf holo — @perf', () => {
  test('Desktop non-throttlé — référence', async ({ page }) => {
    await page.goto('/dev/holo-spike');
    await page.waitForTimeout(1000);
    const { avgFps, p95FrameMs, frameCount } = await measureFps(page);
    console.log(`[holo-perf] Desktop: avgFps=${avgFps.toFixed(1)} p95FrameMs=${p95FrameMs.toFixed(1)} frames=${frameCount}`);
    expect(avgFps).toBeGreaterThanOrEqual(55);
    expect(p95FrameMs).toBeLessThanOrEqual(20);
  });

  test('Mobile émulé + throttle CPU 4x — seuil de décision', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'CDP throttling — Chromium uniquement');
    await page.setViewportSize(devices['iPhone 13'].viewport);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    await page.goto('/dev/holo-spike');
    await page.waitForTimeout(1000);
    const { avgFps, p95FrameMs, frameCount } = await measureFps(page);
    console.log(`[holo-perf] Mobile 4x: avgFps=${avgFps.toFixed(1)} p95FrameMs=${p95FrameMs.toFixed(1)} frames=${frameCount}`);
    expect(avgFps).toBeGreaterThanOrEqual(45);
    expect(p95FrameMs).toBeLessThanOrEqual(33);
  });

  test('Mobile émulé + throttle CPU 6x — informatif (non bloquant)', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'CDP throttling — Chromium uniquement');
    await page.setViewportSize(devices['iPhone 13'].viewport);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });

    await page.goto('/dev/holo-spike');
    await page.waitForTimeout(1000);
    const { avgFps, p95FrameMs, frameCount } = await measureFps(page);
    console.log(`[holo-perf] Mobile 6x (informatif): avgFps=${avgFps.toFixed(1)} p95FrameMs=${p95FrameMs.toFixed(1)} frames=${frameCount}`);
    // Pas d'assertion bloquante — voir plan §2, ce palier ne juge que la marge.
  });
});
