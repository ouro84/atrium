#!/usr/bin/env node
// scripts/perf/list-requests.mjs — requêtes d'une page chargée (poids transféré, par type, plus lourdes en tête).
// Usage : node scripts/perf/list-requests.mjs --base http://localhost:3000 --pages /exposition,/reserve [--vp mob|desk] [--min 10] [--wait 6000] [--poll-secs 0] [--auth e2e/.auth/user.json]
// --poll-secs N : reste N secondes de plus et compte les requêtes vers /rest/v1/cards (polling des illustrations).
import { chromium } from '@playwright/test';
import { existsSync } from 'node:fs';

const argv = process.argv.slice(2);
const opt = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : d;
};
const base = opt('base', 'http://localhost:3000');
const pages = opt('pages', '/exposition,/reserve').split(',');
const vp = opt('vp', 'mob');
const minKb = Number(opt('min', '10'));
const wait = Number(opt('wait', '6000'));
const pollSecs = Number(opt('poll-secs', '0'));
const auth = opt('auth', 'e2e/.auth/user.json');
if (!existsSync(auth)) {
  console.error(`session e2e absente (${auth}) : voir scripts/perf/README.md, section Prérequis`);
  process.exit(1);
}
const VIEW = vp === 'mob'
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
  : { viewport: { width: 1440, height: 900 } };

const browser = await chromium.launch();
try {
  for (const path of pages) {
    const ctx = await browser.newContext({ ...VIEW, storageState: auth });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    const reqs = new Map();
    const pollTimes = [];
    const t0 = Date.now();
    cdp.on('Network.requestWillBeSent', e => {
      reqs.set(e.requestId, { url: e.request.url, type: e.type });
      if (/\/rest\/v1\/cards\?/.test(e.request.url)) pollTimes.push(Date.now() - t0);
    });
    cdp.on('Network.loadingFinished', e => {
      const r = reqs.get(e.requestId);
      if (r) r.bytes = e.encodedDataLength;
    });
    await page.goto(new URL(path, base).href, { waitUntil: 'load', timeout: 90000 });
    if (new URL(page.url()).pathname !== path) {
      console.error(`${path} : redirigé vers ${page.url()} (session expirée ?) : voir scripts/perf/README.md, section Prérequis`);
      process.exitCode = 1;
      await ctx.close();
      continue;
    }
    await page.waitForTimeout(wait + pollSecs * 1000);
    const rows = [...reqs.values()].filter(r => r.bytes != null);
    const byType = {};
    for (const r of rows) byType[r.type] = (byType[r.type] ?? 0) + r.bytes / 1024;
    console.log(`\n## ${path} (${vp}) — ${rows.length} requêtes, ${(rows.reduce((s, r) => s + r.bytes, 0) / 1024).toFixed(0)} Ko`);
    console.log('par type (Ko) :', Object.entries(byType).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(' · '));
    for (const r of rows.sort((a, b) => b.bytes - a.bytes).filter(r => r.bytes / 1024 >= minKb))
      console.log(`${(r.bytes / 1024).toFixed(0).padStart(6)} Ko  ${r.type.padEnd(10)} ${r.url.replace(base, '').slice(0, 110)}`);
    if (pollSecs) console.log(`requêtes /rest/v1/cards : ${pollTimes.length} (à ${pollTimes.map(t => (t / 1000).toFixed(1)).join(' s, ')} s)`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
