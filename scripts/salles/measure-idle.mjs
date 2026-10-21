#!/usr/bin/env node
// scripts/salles/measure-idle.mjs
//
// Mesure MANUELLE de l'idle des salles (Cabinet des feuilles, PR 0a ; spec §3 et §6). Port de
// `d/boucle-11/tools/idle.mjs` et `fps.mjs` du concours des salles. Pour chaque viewport × thème × page :
//   - couches : éléments distincts portant une animation en cours, infinie ou de durée active > 10 s
//     (convention du reveal : des itérations finies longues remplacent `infinite`), visibles à l'écran ;
//   - écarts d'image 0-5 s et 5-10 s (moyenne des écarts absolus, échelle 0-255) : l'idle se voit-il ?
//   - images/s sous CPU ralenti 4× (CDP) : médiane de 5 fenêtres de 2 s, et pire image (ms) ;
//   - témoin figé dans la même passe (contexte `reducedMotion: 'reduce'`, mêmes images/s) : sépare le
//     bruit de la machine du coût de l'idle.
// Sortie : une ligne TSV par mesure, suffixée `HORS BUDGET` si les couches dépassent layerBudget().
// Pas un test : outil lancé à la main par les PR de salle (voir scripts/salles/README.md).
//
// Usage :
//   node scripts/salles/measure-idle.mjs [--base URL] [--pages /a,/b|URL] [--vp mob|desk]
//                                        [--theme light|dark] [--auth fichier | --no-auth]

import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { layerBudget, meanAbsDiff, median, parseArgs } from './idle-metrics.mjs';

const USAGE = `Usage : node scripts/salles/measure-idle.mjs [options]

Options :
  --base URL         URL de l'appli (défaut http://localhost:3000)
  --pages LISTE      chemins ou URL complètes (http(s):, file:) séparés par des virgules
                     (défaut /exposition,/reserve,/pantheon,/profil,/login)
  --vp mob|desk      un seul viewport (mob 390 × 844, desk 1440 × 900 ; défaut : les deux)
  --theme light|dark un seul thème (défaut : les deux ; cookie atrium-theme sur l'hôte de --base)
  --auth FICHIER     storageState Playwright (défaut e2e/.auth/user.json)
  --no-auth          sans session (les routes protégées redirigent vers /login)
  --help             cette aide

Prérequis : une appli servie (npm run build && npm run start, ou npm run dev:pwa) et une session
produite par le projet Playwright « setup » (e2e/.auth/user.json).
Colonnes : page vp thème couches N/budget écart0-5 écart5-10 i/s-idle i/s-témoin pire-image`;

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(USAGE);
  process.exit(0);
}

const args = parseArgs(process.argv.slice(2));
const VIEWPORT_SIZE = { mob: { width: 390, height: 844 }, desk: { width: 1440, height: 900 } };
const isHttp = /^https?:/i.test(args.base);
const storageState = args.auth && existsSync(args.auth) ? args.auth : undefined;
if (args.auth && !storageState) {
  console.warn(`[measure-idle] session ${args.auth} introuvable : les routes protégées redirigent vers /login.`);
}

/** URL complète d'une page (une URL http(s): ou file: passe telle quelle). */
const urlOf = p => (/^(https?|file):/i.test(p) ? p : new URL(p, args.base).href);

/** Contexte Playwright : viewport, mouvement, session, cookie de thème. */
async function newContext(browser, vp, theme, reducedMotion) {
  const ctx = await browser.newContext({ viewport: VIEWPORT_SIZE[vp], reducedMotion, storageState });
  if (isHttp) {
    const { hostname } = new URL(args.base);
    await ctx.addCookies([{ name: 'atrium-theme', value: theme, domain: hostname, path: '/', sameSite: 'Lax' }]);
  }
  return ctx;
}

/** Couches animées : éléments distincts portant une animation en cours (infinie ou active > 10 s) et visible. */
const countLayers = page => page.evaluate(() => new Set(document.getAnimations().filter(a => {
  if (a.playState !== 'running') return false;
  const t = a.effect && a.effect.getComputedTiming(); if (!t) return false;
  // Une boucle longue à itérations finies (≥ 45 s, comme le reveal) compte comme une couche d'idle.
  if (t.iterations !== Infinity && !(t.activeDuration > 10000)) return false;
  const el = a.effect.target; if (!el) return false;
  for (let e = el; e; e = e.parentElement) if (getComputedStyle(e).display === 'none') return false;
  const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
}).map(a => a.effect.target)).size);

/** Images par seconde sur une fenêtre de 2 s. */
const fpsWindow = page => page.evaluate(() => new Promise(res => {
  let n = 0; const t0 = performance.now();
  function f(t) { n++; if (t - t0 < 2000) requestAnimationFrame(f); else res(n / ((t - t0) / 1000)); }
  requestAnimationFrame(f);
}));

/** Pire intervalle entre deux images (ms) sur 2 s. */
const worstFrame = page => page.evaluate(() => new Promise(res => {
  let worst = 0, last = performance.now(); const t0 = last;
  function f(t) { worst = Math.max(worst, t - last); last = t; if (t - t0 < 2000) requestAnimationFrame(f); else res(worst); }
  requestAnimationFrame(f);
}));

/** Ouvre la page à CPU normal, attend 1,2 s ; renvoie la page et sa session CDP. */
async function open(ctx, url) {
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.goto(url);
  await page.waitForTimeout(1200);
  return { page, cdp };
}

/** Médiane de 5 fenêtres de 2 s sous CPU ralenti 4×. */
async function throttledFps(page, cdp) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const runs = [];
  for (let r = 0; r < 5; r++) runs.push(await fpsWindow(page));
  return median(runs);
}

const shot = async page => new Uint8Array(await sharp(await page.screenshot()).raw().toBuffer());

const browser = await chromium.launch();
try {
  for (const vp of args.viewports) for (const theme of args.themes) {
    const idleCtx = await newContext(browser, vp, theme, 'no-preference');
    const frozenCtx = await newContext(browser, vp, theme, 'reduce');
    for (const p of args.pages) {
      const url = urlOf(p);
      const { page, cdp } = await open(idleCtx, url);
      const layers = await countLayers(page);
      const s0 = await shot(page);
      await page.waitForTimeout(5000);
      const s5 = await shot(page);
      await page.waitForTimeout(5000);
      const s10 = await shot(page);
      const fps = await throttledFps(page, cdp);
      const worst = await worstFrame(page);
      await page.close();

      const frozen = await open(frozenCtx, url);
      const fpsFrozen = await throttledFps(frozen.page, frozen.cdp);
      await frozen.page.close();

      const budget = layerBudget(vp);
      const cols = [
        p, vp, theme, `couches ${layers}/${budget}`,
        `écart0-5 ${meanAbsDiff(s0, s5).toFixed(2)}`, `écart5-10 ${meanAbsDiff(s5, s10).toFixed(2)}`,
        `i/s idle ${Math.round(fps)}`, `i/s témoin ${Math.round(fpsFrozen)}`, `pire image ${Math.round(worst)} ms`,
      ];
      console.log(cols.join('\t') + (layers > budget ? '\tHORS BUDGET' : ''));
    }
    await idleCtx.close();
    await frozenCtx.close();
  }
} finally {
  await browser.close();
}
