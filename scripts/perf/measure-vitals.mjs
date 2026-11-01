#!/usr/bin/env node
// scripts/perf/measure-vitals.mjs
//
// Mesure MANUELLE de la performance visuelle des grilles de cartes (issue #154) : LCP, CLS, INP, poids et
// nombre de requêtes, images servies trop grandes, coûts d'idle (fil principal, images/s, couches animées),
// effets coûteux (backdrop-filter, will-change, fusions, filtres). Même script pour l'état actuel et pour
// une référence (autre build servi sur --base) : seuls des sélecteurs génériques sont utilisés.
// Profil « mobile d'entrée de gamme » : 390×844, DPR 2, CPU ×4, réseau « Fast 4G » de DevTools (--net).
//
// Usage : node scripts/perf/measure-vitals.mjs --base http://localhost:3000 --label actuel
//           [--pages /exposition,/reserve] [--vp mob,desk] [--net fast4g,slow4g,none] [--runs 3]
//           [--auth e2e/.auth/user.json] [--theme light|dark] [--json sortie.json] [--no-inp]
// Prérequis : appli servie (npm run build && npm run start), compte e2e seedé
// (scripts/dev-mock/seed-audit-cards.mjs puis scripts/perf/seed-perf-art.mjs).

import { chromium } from '@playwright/test';
import { existsSync, writeFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : def;
};
const flag = name => argv.includes(`--${name}`);
const base = opt('base', 'http://localhost:3000');
const label = opt('label', 'mesure');
const pages = opt('pages', '/exposition,/reserve').split(',');
const vps = opt('vp', 'mob,desk').split(',');
const nets = opt('net', 'fast4g').split(',');
const runs = Number(opt('runs', '3'));
const auth = opt('auth', 'e2e/.auth/user.json');
const theme = opt('theme', 'light');
const jsonOut = opt('json');
if (!existsSync(auth)) {
  console.error(`session e2e absente (${auth}) : voir scripts/perf/README.md, section Prérequis`);
  process.exit(1);
}
const withInp = !flag('no-inp');

const VIEWPORT = {
  mob: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  desk: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const NET = {
  fast4g: { offline: false, latency: 165, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 },
  slow4g: { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
  none: null,
};
const median = a => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const INIT = () => {
  const m = (window.__m = { lcp: null, lcpEl: null, cls: 0, fcp: null, events: [] });
  new PerformanceObserver(l => {
    for (const e of l.getEntries()) {
      m.lcp = e.startTime;
      m.lcpEl = (e.url || (e.element && e.element.tagName) || '').slice(-60);
    }
  }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver(l => {
    for (const e of l.getEntries()) if (!e.hadRecentInput) m.cls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver(l => {
    for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') m.fcp = e.startTime;
  }).observe({ type: 'paint', buffered: true });
  new PerformanceObserver(l => {
    for (const e of l.getEntries()) if (e.interactionId) m.events.push({ name: e.name, dur: e.duration, id: e.interactionId, delay: e.processingStart - e.startTime, proc: e.processingEnd - e.processingStart, pres: e.startTime + e.duration - e.processingEnd });
  }).observe({ type: 'event', durationThreshold: 16, buffered: true });
};

const sample = page =>
  page.evaluate(() => {
    const all = [...document.querySelectorAll('body *')];
    const cs = all.map(e => [e, getComputedStyle(e)]);
    const vis = e => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const imgs = [...document.images].filter(vis).map(i => {
      const r = i.getBoundingClientRect();
      return {
        src: i.currentSrc.split('?')[0].split('/').slice(-2).join('/'),
        nw: i.naturalWidth,
        nh: i.naturalHeight,
        cw: Math.round(r.width),
        ch: Math.round(r.height),
        lazy: i.loading,
        ratio: +((i.naturalWidth * i.naturalHeight) / Math.max(1, r.width * r.height * devicePixelRatio ** 2)).toFixed(1),
      };
    });
    const anims = document
      .getAnimations()
      .filter(a => a.playState === 'running')
      .map(a => {
        const t = a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming();
        const el = a.effect && a.effect.target;
        const r = el && el.getBoundingClientRect && el.getBoundingClientRect();
        return {
          name: a.animationName || a.constructor.name,
          inf: !!t && t.iterations === Infinity,
          onScreen: !!r && r.width > 0 && r.bottom > 0 && r.top < innerHeight,
        };
      });
    const count = fn => cs.filter(([, s]) => fn(s)).length;
    return {
      nodes: document.getElementsByTagName('*').length,
      backdropFilter: count(s => s.backdropFilter && s.backdropFilter !== 'none'),
      filter: count(s => s.filter && s.filter !== 'none'),
      willChange: count(s => s.willChange && s.willChange !== 'auto'),
      blend: count(s => (s.mixBlendMode && s.mixBlendMode !== 'normal') || (s.backgroundBlendMode && s.backgroundBlendMode !== 'normal')),
      maskImage: count(s => (s.maskImage && s.maskImage !== 'none') || (s.webkitMaskImage && s.webkitMaskImage !== 'none')),
      animRunning: anims.length,
      animInfinite: anims.filter(a => a.inf).length,
      animInfOnScreen: anims.filter(a => a.inf && a.onScreen).length,
      animNames: [...new Set(anims.map(a => a.name))].join('|').slice(0, 160),
      imgCount: imgs.length,
      imgs,
      cards: document.querySelectorAll('main [role="list"] > li').length,
    };
  });

const fps = (page, ms) =>
  page.evaluate(
    d =>
      new Promise(res => {
        let n = 0;
        const t0 = performance.now();
        const f = t => {
          n++;
          if (t - t0 < d) requestAnimationFrame(f);
          else res(n / ((t - t0) / 1000));
        };
        requestAnimationFrame(f);
      }),
    ms,
  );
const metrics = async cdp => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));

async function once(browser, vp, net, path) {
  const ctx = await browser.newContext({ ...VIEWPORT[vp], storageState: auth });
  await ctx.addCookies([{ name: 'atrium-theme', value: theme, domain: new URL(base).hostname, path: '/', sameSite: 'Lax' }]);
  const page = await ctx.newPage();
  await page.addInitScript(INIT);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  if (NET[net]) await cdp.send('Network.emulateNetworkConditions', NET[net]);
  const reqs = new Map();
  let polls = 0;
  cdp.on('Network.requestWillBeSent', e => {
    reqs.set(e.requestId, { url: e.request.url, type: e.type });
    if (/\/rest\/v1\/cards\?/.test(e.request.url)) polls++;
  });
  cdp.on('Network.loadingFinished', e => {
    const r = reqs.get(e.requestId);
    if (r) r.bytes = e.encodedDataLength;
  });
  const t0 = Date.now();
  await page.goto(new URL(path, base).href, { waitUntil: 'load', timeout: 90000 });
  const loadMs = Date.now() - t0;
  if (new URL(page.url()).pathname !== path) throw new Error(`redirigé vers ${page.url()} (session expirée ?)`);
  await page.waitForTimeout(4000);
  const m1 = await page.evaluate(() => ({ lcp: window.__m.lcp, lcpEl: window.__m.lcpEl, cls: window.__m.cls, fcp: window.__m.fcp }));
  const bytes = { total: 0, img: 0, js: 0, css: 0, font: 0, doc: 0, other: 0 };
  let nReq = 0;
  for (const r of reqs.values()) {
    if (!r.bytes || /\/rest\/v1\/|\/auth\/v1\//.test(r.url)) continue;
    nReq++;
    const k = { Image: 'img', Script: 'js', Stylesheet: 'css', Font: 'font', Document: 'doc' }[r.type] ?? 'other';
    bytes[k] += r.bytes;
    bytes.total += r.bytes;
  }
  const snap = await sample(page);
  // Idle : 8 s sans interaction ; fil principal et images/s.
  const a = await metrics(cdp);
  const f = await fps(page, 4000);
  await page.waitForTimeout(4000);
  const b = await metrics(cdp);
  const idle = {
    task: (b.TaskDuration - a.TaskDuration) / 8,
    script: (b.ScriptDuration - a.ScriptDuration) / 8,
    layout: (b.LayoutDuration - a.LayoutDuration) / 8,
    style: (b.RecalcStyleDuration - a.RecalcStyleDuration) / 8,
    fps: f,
    heapMB: b.JSHeapUsedSize / 1048576,
  };
  const pollsSeen = polls;
  // INP : ouvre puis ferme l'inspecteur de deux cartes (Exposition seulement : sur la Réserve un clic exposerait la carte).
  let inp = null;
  let inpParts = null;
  if (withInp && path === '/exposition') {
    for (let i = 0; i < 2; i++) {
      const box = await page.locator('main [role="list"] > li').nth(i).boundingBox();
      if (!box) continue;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 3);
      await page.waitForTimeout(1800);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(900);
    }
    const ev = await page.evaluate(() => window.__m.events);
    const byId = new Map();
    for (const e of ev) if (e.dur > (byId.get(e.id)?.dur ?? 0)) byId.set(e.id, e);
    const worst = [...byId.values()].sort((a, b) => b.dur - a.dur)[0];
    inp = worst ? worst.dur : null;
    inpParts = worst ? { delay: worst.delay, proc: worst.proc, pres: worst.pres, type: worst.name } : null;
  }
  await ctx.close();
  return { lcp: m1.lcp, lcpEl: m1.lcpEl, cls: m1.cls, fcp: m1.fcp, loadMs, bytes, nReq, snap, idle, inp, inpParts, polls: pollsSeen };
}

const browser = await chromium.launch();
const out = [];
try {
  for (const path of pages)
    for (const vp of vps)
      for (const net of nets) {
        const rs = [];
        for (let i = 0, tries = 0; i < runs && tries < runs + 3; tries++) {
          try {
            rs.push(await once(browser, vp, net, path));
            i++;
          } catch (err) {
            console.error(`[${label} ${path} ${vp} ${net}] passe ignorée : ${String(err.message).split('\n')[0]}`);
          }
        }
        if (!rs.length) continue;
        const g = f => median(rs.map(f).filter(x => x != null));
        const r0 = rs[0];
        const row = {
          label, path, vp, net, runs,
          lcp: g(r => r.lcp), lcpEl: r0.lcpEl, fcp: g(r => r.fcp), cls: g(r => r.cls), inp: rs.some(r => r.inp != null) ? g(r => r.inp) : null,
          kbTotal: g(r => r.bytes.total / 1024), kbImg: g(r => r.bytes.img / 1024), kbJs: g(r => r.bytes.js / 1024),
          kbCss: g(r => r.bytes.css / 1024), kbFont: g(r => r.bytes.font / 1024), nReq: g(r => r.nReq),
          idleTaskMsPerS: g(r => r.idle.task * 1000), idleScriptMsPerS: g(r => r.idle.script * 1000),
          idleStyleMsPerS: g(r => r.idle.style * 1000), idleLayoutMsPerS: g(r => r.idle.layout * 1000),
          idleFps: g(r => r.idle.fps), heapMB: g(r => r.idle.heapMB),
          nodes: r0.snap.nodes, cards: r0.snap.cards, backdropFilter: r0.snap.backdropFilter, filter: r0.snap.filter,
          willChange: r0.snap.willChange, blend: r0.snap.blend, maskImage: r0.snap.maskImage,
          animRunning: r0.snap.animRunning, animInfinite: r0.snap.animInfinite, animInfOnScreen: r0.snap.animInfOnScreen,
          animNames: r0.snap.animNames, inpParts: (rs.find(r => r.inpParts) || {}).inpParts, imgCount: r0.snap.imgCount, pollRequests: g(r => r.polls), imgs: r0.snap.imgs,
        };
        out.push(row);
        const short = Object.fromEntries(Object.entries(row).filter(([k]) => k !== 'imgs'));
        console.log(JSON.stringify(Object.fromEntries(Object.entries(short).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(2) : v]))));
      }
} finally {
  await browser.close();
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(out, null, 1));
