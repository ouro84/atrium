#!/usr/bin/env node
// scripts/perf/trace-inspector.mjs
//
// Profil de l'ouverture de l'inspecteur (issue #154, PR 4) : trace Chromium (CPU ×4, mobile 390×844 DPR 2) du clic sur la
// première carte de l'Exposition jusqu'à 2,5 s plus tard, puis somme des durées par nom d'événement et par fil.
// Sert à trouver ce qui compose le « délai de présentation » de l'INP (le JS ne pèse que ~2 ms).
// Option --css "<règles>" : injecte une feuille de style avant le clic (expérience : « et si cet effet n'existait pas ? »).
// Option --init "<js>" : script exécuté avant la page (expérience sur le comportement du navigateur ou du code).
// Option --trace : trace Chromium de la dernière passe ; --invalidations ajoute le suivi des invalidations (très coûteux : fausse l'INP).
// Option --runs N : répète et affiche l'INP (pointerdown) de chaque passe.
// Mode A/B entrelacé : --base-b <url> compare deux serveurs (A = --base, B = --base-b : par exemple main sur :3000 et une branche sur :3001), --ab "<css>" et/ou --ab-init "<js>", --pairs N (défaut 6) : alterne baseline et variante, écart B−A par paire.
//
// Usage : node scripts/perf/trace-inspector.mjs [--base http://localhost:3000] [--css "…"] [--runs 3] [--top 25] [--vp mob|desk]
// Prérequis : build de production servi, compte e2e seedé, session e2e/.auth/user.json (voir README).

import { chromium } from '@playwright/test';
import { existsSync } from 'node:fs';

const argv = process.argv.slice(2);
const opt = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : d;
};
const base = opt('base', 'http://localhost:3000');
const css = opt('css', '');
const init = opt('init', '');
const runs = Number(opt('runs', '1'));
const top = Number(opt('top', '25'));
const vp = opt('vp', 'mob');
const auth = opt('auth', 'e2e/.auth/user.json');
if (!existsSync(auth)) {
  console.error(`session e2e absente (${auth}) : voir scripts/perf/README.md`);
  process.exit(1);
}
const VIEW = vp === 'mob'
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
  : { viewport: { width: 1440, height: 900 } };

const browser = await chromium.launch();
const inps = [];
if (opt('ab', '') !== '' || opt('ab-init', '') !== '' || opt('base-b', '') !== '') {
  await runAb();
  process.exit(0);
}
try {
  for (let run = 0; run < runs; run++) {
    const ctx = await browser.newContext({ ...VIEW, storageState: auth });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.__ev = [];
      new PerformanceObserver(l => {
        for (const e of l.getEntries()) if (e.interactionId) window.__ev.push({ dur: e.duration, delay: e.processingStart - e.startTime, pres: e.startTime + e.duration - e.processingEnd });
      }).observe({ type: 'event', durationThreshold: 16, buffered: true });
    });
    if (init) await page.addInitScript(init);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto(new URL('/exposition', base).href, { waitUntil: 'load', timeout: 90000 });
    await page.waitForTimeout(3500);
    if (css) await page.addStyleTag({ content: css });
    const box = await page.locator('main [role="list"] > li').first().boundingBox();
    if (!box) throw new Error('aucune carte dans l’Exposition (compte e2e seedé ?)');
    const lastTrace = argv.includes('--trace') && run === runs - 1;
    if (lastTrace) await browser.startTracing(page, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', ...(argv.includes('--invalidations') ? ['disabled-by-default-devtools.timeline.invalidationTracking'] : []), 'blink', 'cc', 'gpu', 'viz', 'v8'] });
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 3);
    await page.waitForTimeout(2500);
    let buf = null;
    if (lastTrace) buf = await browser.stopTracing();
    const ev = await page.evaluate(() => window.__ev);
    const worst = ev.sort((a, b) => b.dur - a.dur)[0];
    inps.push(worst ? Math.round(worst.dur) : null);
    if (lastTrace && buf) summarize(JSON.parse(buf.toString()));
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(`INP par passe (ms) : ${inps.join(', ')}  médiane ${med(inps.filter(x => x != null))}${css ? `  [css: ${css.slice(0, 80)}]` : ''}`);

function summarize(trace) {
  const events = Array.isArray(trace) ? trace : trace.traceEvents;
  const threadName = new Map();
  for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') threadName.set(`${e.pid}:${e.tid}`, e.args.name);
  // Fenêtre : du premier événement d'entrée (pointerdown/mousedown) aux 2,5 s suivantes.
  const down = events.find(e => e.name === 'EventDispatch' && /pointerdown|mousedown/.test(e.args?.data?.type ?? ''));
  const t0 = down ? down.ts : Math.min(...events.filter(e => e.ts).map(e => e.ts));
  const t1 = t0 + 2_500_000;
  const agg = new Map();
  for (const e of events) {
    if (e.ph !== 'X' || !e.dur || e.ts < t0 || e.ts > t1) continue;
    const th = threadName.get(`${e.pid}:${e.tid}`) ?? 'autre';
    if (!/CrRendererMain|Compositor|Raster|GPU|VizCompositor|CrGpuMain/i.test(th)) continue;
    const k = `${th.replace(/\d+$/, '')} · ${e.name}`;
    const a = agg.get(k) ?? { n: 0, ms: 0 };
    a.n += 1;
    a.ms += e.dur / 1000;
    agg.set(k, a);
  }
  detail(events, t0, t1);
  longTasks(events, t0, t1, threadName);
  const rows = [...agg.entries()].sort((a, b) => b[1].ms - a[1].ms).slice(0, top);
  console.log(`\nTrace : ${Math.round((t1 - t0) / 1000)} ms depuis le clic. Somme des durées (peut dépasser la fenêtre : événements imbriqués et fils parallèles).`);
  for (const [k, v] of rows) console.log(`${v.ms.toFixed(0).padStart(7)} ms  ×${String(v.n).padEnd(5)} ${k}`);
}

// Détail des recalculs de style et des mises en page coûteux, avec les raisons d'invalidation les plus fréquentes.
function detail(events, t0, t1) {
  const inWin = events.filter(e => e.ts >= t0 && e.ts <= t1);
  const style = inWin.filter(e => e.name === 'UpdateLayoutTree' && e.dur > 15_000).sort((a, b) => a.ts - b.ts);
  console.log('\nRecalculs de style > 15 ms (décalage depuis le clic, durée, éléments touchés) :');
  for (const e of style) console.log(`  +${Math.round((e.ts - t0) / 1000)} ms  ${Math.round(e.dur / 1000)} ms  éléments ${e.args?.elementCount ?? '?'}`);
  const layout = inWin.filter(e => e.name === 'Layout' && e.dur > 15_000).sort((a, b) => a.ts - b.ts);
  console.log('Mises en page > 15 ms :');
  for (const e of layout) console.log(`  +${Math.round((e.ts - t0) / 1000)} ms  ${Math.round(e.dur / 1000)} ms  objets ${e.args?.beginData?.totalObjects ?? '?'} sales ${e.args?.beginData?.dirtyObjects ?? '?'}`);
  const reasons = new Map();
  for (const e of inWin) {
    if (!/InvalidationTracking/.test(e.name)) continue;
    const d = e.args?.data ?? {};
    const k = `${e.name.replace('Tracking', '')} · ${d.reason ?? d.invalidationSet ?? d.changedAttribute ?? d.changedClass ?? d.changedId ?? ''} · ${d.nodeName ?? ''} ${d.selectorPart ?? ''}`.slice(0, 150);
    reasons.set(k, (reasons.get(k) ?? 0) + 1);
  }
  console.log("Causes d'invalidation les plus fréquentes :");
  for (const [k, n] of [...reasons.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`  ×${String(n).padEnd(5)} ${k}`);
}

// Longues tâches du fil principal après le clic : pour chacune, répartition entre script, style, mise en page, peinture.
function longTasks(events, t0, t1, threadName) {
  const mainKey = [...threadName.entries()].find(([, n]) => n === 'CrRendererMain')?.[0];
  if (!mainKey) return;
  const on = events.filter(e => e.ph === 'X' && e.dur && `${e.pid}:${e.tid}` === mainKey && e.ts >= t0 && e.ts <= t1);
  const tasks = on.filter(e => e.name === 'RunTask' && e.dur > 40_000).sort((a, b) => a.ts - b.ts);
  const KINDS = { FunctionCall: 'script', 'v8.run': 'script', UpdateLayoutTree: 'style', Layout: 'layout', PrePaint: 'prepaint', Paint: 'paint', Layerize: 'layerize', 'Commit': 'commit', UpdateLayer: 'updatelayer', 'ImageDecodeTask': 'decode' };
  console.log('\nLongues tâches du fil principal (> 40 ms) : décalage, durée, répartition (ms, sans doublon d\'imbrication) :');
  for (const t of tasks) {
    const inside = on.filter(e => e !== t && KINDS[e.name] && e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur).sort((a, b) => a.ts - b.ts || b.dur - a.dur);
    const sum = {};
    let until = 0;
    for (const e of inside) {
      if (e.ts < until) continue; // imbriqué dans un événement déjà compté
      until = e.ts + e.dur;
      sum[KINDS[e.name]] = (sum[KINDS[e.name]] ?? 0) + e.dur / 1000;
    }
    console.log(`  +${String(Math.round((t.ts - t0) / 1000)).padStart(5)} ms  ${String(Math.round(t.dur / 1000)).padStart(5)} ms  ${Object.entries(sum).map(([k, v]) => `${k} ${Math.round(v)}`).join(' · ')}`);
  }
}

// Mode A/B entrelacé : alterne baseline et variante (--ab "<css>" et/ou --ab-init "<js>") sur N paires, pour annuler la dérive de la machine.
async function once(rule, initScript, target = base) {
  const ctx = await browser.newContext({ ...VIEW, storageState: auth });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    window.__ev = [];
    new PerformanceObserver(l => {
      for (const e of l.getEntries()) if (e.interactionId) window.__ev.push({ dur: e.duration });
    }).observe({ type: 'event', durationThreshold: 16, buffered: true });
  });
  if (initScript) await page.addInitScript(initScript);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(new URL('/exposition', target).href, { waitUntil: 'load', timeout: 90000 });
  await page.waitForTimeout(3000);
  if (rule) await page.addStyleTag({ content: rule });
  const box = await page.locator('main [role="list"] > li').first().boundingBox();
  if (!box) throw new Error('aucune carte dans l’Exposition (compte e2e seedé ?)');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 3);
  await page.waitForTimeout(2200);
  const ev = await page.evaluate(() => window.__ev);
  await ctx.close();
  return ev.length ? Math.round(Math.max(...ev.map(e => e.dur))) : null;
}
function med(a) {
  return [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
}
async function runAb() {
  const rule = opt('ab', '');
  const initScript = opt('ab-init', '');
  const pairs = Number(opt('pairs', '6'));
  const baseB = opt('base-b', base);
  try {
    await once('', ''); // chauffe (cache de l'optimiseur, polices)
    if (baseB !== base) await once('', '', baseB);
    const raw = [];
    for (let i = 0; i < pairs; i++) {
      const a = await once('', '');
      const b = await once(rule, initScript, baseB);
      raw.push([a, b]);
    }
    // Une paire dont A ou B n'a capté aucun événement est écartée : null − a vaudrait 0 et fausserait la médiane.
    const complete = raw.filter(([a, b]) => a != null && b != null);
    const dropped = raw.length - complete.length;
    if (dropped > 0) console.log(`paires écartées : ${dropped}`);
    if (complete.length === 0) {
      console.log('aucune paire complète : pas de résultat');
      return;
    }
    const A = complete.map(([a]) => a);
    const B = complete.map(([, b]) => b);
    const deltas = complete.map(([a, b]) => b - a);
    console.log(`A (baseline) ${A.join(' ')}  médiane ${med(A)}`);
    console.log(`B (variante) ${B.join(' ')}  médiane ${med(B)}`);
    console.log(`écart B−A par paire : ${deltas.join(' ')}  médiane ${med(deltas)}  [${baseB !== base ? `${base} → ${baseB} ` : ''}${(rule || initScript).slice(0, 90)}]`);
  } finally {
    await browser.close();
  }
}
