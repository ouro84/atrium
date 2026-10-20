// components/atelier/engraving/heightmap.ts
// Carte de hauteur de la plaque gravée (issue #194, PR b) et travail cadencé du graveur : pièces
// (sillons, pointe sèche, lettrage), file de travail, outil, copeaux et paliers d'uniformes.
// Port fidèle du prototype « graveur » (`artist/reveal.js`, l. 221-470), l'état global `S` du
// prototype devenant un `Workshop` passé explicitement.

import { poly, pointAt, subPts, type LogoMap, type Polyline, type Pt } from '@/lib/engraving/geometry';

const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));

export const EASE_FN = {
  io: (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t: number): number => 1 - Math.pow(1 - t, 3),
  lin: (t: number): number => t,
};

// ---- Carte de hauteur (canvas 2D hors écran) ---------------------------------------------
// R = surface (255) qui descend dans les sillons profonds (min, « darken ») ; G = barbes (max,
// « lighten ») ; B = épure de la pointe sèche (max). Un sillon en V = quatre traits concentriques
// de plus en plus profonds : darken garde le plus profond, donc le profil se compose sans
// s'additionner aux croisements.
export interface HeightMap {
  c: HTMLCanvasElement;
  x: CanvasRenderingContext2D;
  k: number;
}

// Rend null sans canvas 2D (jsdom) : la scène se passe alors de plaque dessinée.
export function makeMap(w: number, h: number): HeightMap | null {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  if (!x) return null;
  x.fillStyle = 'rgb(255,0,0)';
  x.fillRect(0, 0, w, h);
  x.lineCap = 'round';
  x.lineJoin = 'round';
  return { c, x, k: w / 100 };
}

function strokePts(m: HeightMap, pts: Pt[]): void {
  const x = m.x;
  const k = m.k;
  x.beginPath();
  x.moveTo(pts[0][0] * k, pts[0][1] * k);
  for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0] * k, pts[i][1] * k);
  x.stroke();
}

const W4 = [1, 0.72, 0.46, 0.2];
const D4 = [0.24, 0.52, 0.8, 1];
export const SILLON_W = 0.7; // largeur des sillons (1 = tour 18)

function groove(m: HeightMap, pts: Pt[], w: number, depth: number): void {
  const x = m.x;
  x.globalCompositeOperation = 'darken';
  for (let i = 0; i < 4; i++) {
    x.lineWidth = Math.max(0.6, w * W4[i] * m.k);
    x.strokeStyle = `rgb(${Math.round(255 * (1 - depth * D4[i]))},255,255)`;
    strokePts(m, pts);
  }
}

function burr(m: HeightMap, pts: Pt[], w: number, amt: number): void {
  const x = m.x;
  x.globalCompositeOperation = 'lighten';
  x.lineWidth = w * 2.2 * m.k;
  x.strokeStyle = `rgb(0,${Math.round(255 * amt * 0.45)},0)`;
  strokePts(m, pts);
  x.lineWidth = w * 1.65 * m.k;
  x.strokeStyle = `rgb(0,${Math.round(255 * amt)},0)`;
  strokePts(m, pts);
}

function scribe(m: HeightMap, pts: Pt[], w: number, depth: number): void {
  const x = m.x;
  x.globalCompositeOperation = 'lighten';
  for (let i = 0; i < 4; i++) {
    x.lineWidth = Math.max(0.6, w * W4[i] * m.k);
    x.strokeStyle = `rgb(0,0,${Math.round(255 * depth * D4[i])})`;
    strokePts(m, pts);
  }
}

// Remet une zone à plat (clef de voûte LR : l'arc ne la traverse pas).
export function planish(m: HeightMap, path2d: Path2D): void {
  const x = m.x;
  x.save();
  x.setTransform(m.k, 0, 0, m.k, 0, 0);
  x.globalCompositeOperation = 'lighten';
  x.fillStyle = 'rgb(255,0,0)';
  x.fill(path2d);
  x.globalCompositeOperation = 'darken';
  x.fillStyle = 'rgb(255,0,0)';
  x.fill(path2d);
  x.restore();
}

// ---- Pièces de travail ------------------------------------------------------------------
// Une pièce = une polyligne parcourue par l'outil à une vitesse (unités / s) ; kind : cut (sillon
// profond), scribe (pointe sèche), text (lettrage révélé le long de sa ligne), lift (outil levé).
export interface Clip {
  p: Path2D;
  m: [number, number, number];
}

export interface CutOpts {
  w: number;
  depth: number;
  burr?: number;
  chips?: boolean;
  taper?: boolean;
  clip?: Clip;
}

export interface TextOpts {
  mask: HTMLCanvasElement;
  y0: number;
  y1: number;
}

export interface CutPiece {
  kind: 'cut' | 'scribe';
  pl: Polyline;
  speed: number;
  o: CutOpts;
}

export interface TextPiece {
  kind: 'text';
  pl: Polyline;
  speed: number;
  o: TextOpts;
}

export interface LiftPiece {
  kind: 'lift';
  pl: Polyline;
  speed: number;
}

export type Piece = CutPiece | TextPiece | LiftPiece;

// Ligne de lettrage mesurée sur le vrai dos (repère carte, police du DOM).
export interface TextLine {
  text: string;
  font: string;
  ls: string;
  x: number;
  x1: number;
  base: number;
  mid: number;
  y0: number;
  y1: number;
  fine?: boolean;
  speedK?: number;
}

export interface Tool {
  x: number;
  y: number;
  i: number;
  target: number;
}

export interface Chip {
  x: number;
  y: number;
  a: number;
  t0: number;
  life: number;
}

// Uniformes animés de la plaque.
export interface Uniforms {
  mix: number;
  ghost: number;
  pon: number;
  matter: number;
  ep: number;
  film: number;
  ink: number;
  wipe: number;
  turn: number;
  lx: number;
  ly: number;
  lz: number;
  rake: number;
  rakeI: number;
}

export interface Tween {
  key: keyof Uniforms;
  to: number;
  dur: number;
  t0: number;
  from: number | null;
  fn: (t: number) => number;
}

export interface TrackJob {
  kind: 'track';
  pieces: Piece[];
  after?: () => void;
  list: Piece[];
  i: number;
  s: number;
}

export interface WaitJob {
  kind: 'wait';
  ms: number;
}

export interface CallJob {
  kind: 'call';
  fn: () => void;
}

export type Job = TrackJob | WaitJob | CallJob;

// L'atelier : ce que le travail cadencé lit et écrit (l'état `S` du prototype, en partie).
export interface Workshop {
  now: number;
  speed: number;
  map: HeightMap | null;
  tool: Tool;
  chips: Chip[];
  chipRun: number;
  dirty: boolean;
  queue: Job[];
  job: Job | null;
  tw: Tween[];
  u: Uniforms;
}

// `ws` (l'atelier) reçoit les copeaux d'une taille vivante.
export function drawPiece(m: HeightMap, pc: Piece, s0: number, s1: number, live: boolean, ws: Workshop | null = null): void {
  if (pc.kind === 'lift') return;
  if (pc.kind === 'text') {
    const o = pc.o;
    const a = pointAt(pc.pl, s0).x;
    const b = pointAt(pc.pl, s1).x;
    const k = m.k;
    const xa = Math.floor(Math.min(a, b) * k) - 1;
    const xb = Math.ceil(Math.max(a, b) * k) + 1;
    const ya = Math.floor(o.y0 * k);
    const yb = Math.ceil(o.y1 * k);
    if (xb <= xa || yb <= ya) return;
    m.x.globalCompositeOperation = 'darken';
    m.x.drawImage(o.mask, xa, ya, xb - xa, yb - ya, xa, ya, xb - xa, yb - ya);
    // Devant le burin, la lettre s'amorce en pente (trois bandes de moins en moins creuses) :
    // plus de falaise verticale qui faisait d'un glyphe à demi taillé un pavé (« ATRIU▮ »).
    if (live && b > a) {
      const st = Math.max(1, Math.round(0.4 * k));
      const AL = [0.55, 0.3, 0.12];
      for (let i = 0; i < 3; i++) {
        const x0 = xb + i * st;
        if (x0 >= o.mask.width) break;
        m.x.globalAlpha = AL[i];
        m.x.drawImage(o.mask, x0, ya, st, yb - ya, x0, ya, st, yb - ya);
      }
      m.x.globalAlpha = 1;
    }
    return;
  }
  const o = pc.o;
  const pts = subPts(pc.pl, Math.max(0, s0 - 0.12), s1);
  let t = 1;
  if (o.taper) t = Math.pow(clamp(Math.min(s1 / 1.6, (pc.pl.len - s1) / 1.6, 1), 0.25, 1), 0.6);
  const x = m.x;
  // Retour du propriétaire après le tour 18 : sillons 30 % plus fins (épure, gravure, barbes).
  // Les hachures du champlevé (o.clip) gardent leur largeur : elles doivent se toucher.
  const w = o.w * (o.clip ? 1 : SILLON_W);
  if (o.clip) {
    x.save();
    x.setTransform(o.clip.m[0], 0, 0, o.clip.m[0], o.clip.m[1], o.clip.m[2]);
    x.clip(o.clip.p);
    x.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (pc.kind === 'scribe') {
    scribe(m, pts, w, o.depth * t);
    if (o.burr) burr(m, pts, w * 0.8, o.burr * t);
  } else {
    groove(m, pts, w * (0.75 + 0.25 * t), o.depth * t);
    if (o.burr) burr(m, pts, w, o.burr * t);
  }
  if (o.clip) x.restore();
  if (live && o.chips && ws) {
    ws.chipRun += s1 - s0;
    while (ws.chipRun > 3.6) {
      ws.chipRun -= 3.6;
      const p = pointAt(pc.pl, s1);
      ws.chips.push({ x: p.x, y: p.y, a: p.a, t0: ws.now, life: 620 + (ws.chips.length % 3) * 90 });
      if (ws.chips.length > 6) ws.chips.shift();
    }
  }
}

export function cutPieces(lines: Polyline[], kind: 'cut' | 'scribe', speed: number, o: CutOpts): CutPiece[] {
  return lines.map((pl) => ({ pl, kind, speed, o }));
}

// Masque d'un lettrage : glyphes teintés à la profondeur voulue, légèrement adoucis (parois en V).
function textMask(m: HeightMap, lines: TextLine[], depth: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = m.c.width;
  c.height = m.c.height;
  const x = c.getContext('2d');
  if (!x) return c;
  x.filter = `blur(${(0.018 * m.k).toFixed(2)}px)`; // parois raides : arête nette, comme au burin
  x.fillStyle = `rgb(${Math.round(255 * (1 - depth))},255,255)`;
  x.textBaseline = 'alphabetic';
  for (const L of lines) {
    x.font = L.font;
    try {
      x.letterSpacing = L.ls;
    } catch (e) {
      console.warn('[engraving] letterSpacing', e);
    }
    // Tour 15 : la légende (italique fine, ~6 px à la plaque) s'empâtait : les deux flancs éclairés
    // et l'encre doublaient chaque glyphe, qui touchait son voisin. Le graveur la taille un rien plus
    // petite (88 %) et rend l'écart en approche : même longueur de ligne, glyphes plus fins et séparés.
    if (L.fine && L.text.length > 1) {
      const w0 = x.measureText(L.text).width;
      x.font = L.font.replace(/([\d.]+)px/, (_s, v: string) => `${(parseFloat(v) * 0.88).toFixed(2)}px`);
      const w1 = x.measureText(L.text).width;
      const ls0 = parseFloat(L.ls) || 0;
      try {
        x.letterSpacing = `${(ls0 + Math.max(0, w0 - w1) / (L.text.length - 1)).toFixed(2)}px`;
      } catch (e) {
        console.warn('[engraving] letterSpacing', e);
      }
    }
    x.fillText(L.text, L.x * m.k, L.base * m.k);
    // taille-douce : le trait du lettrage fin est aminci (érosion par un contour blanc), sinon
    // les deux parois éclairées de chaque glyphe doublent sa graisse à l'image.
    // Tour 12 : sauf la légende (italique fine) : érodée, elle s'effaçait en flou à 390 px.
    if (depth < 0.5) {
      x.strokeStyle = 'rgb(255,255,255)';
      x.lineWidth = (L.fine ? 0.03 : 0.045) * m.k;
      x.strokeText(L.text, L.x * m.k, L.base * m.k);
    }
  }
  return c;
}

export function textPieces(m: HeightMap, lines: TextLine[], depth: number, speed: number): TextPiece[] {
  const mask = textMask(m, lines, depth);
  return lines.map((L) => ({
    pl: poly([
      [L.x - 0.5, L.mid],
      [L.x1 + 0.5, L.mid],
    ]),
    kind: 'text',
    speed: speed * (L.speedK || 1),
    o: { mask, y0: L.y0 - 0.4, y1: L.y1 + 0.6 },
  }));
}

// Champlevé : le fond d'un motif creusé taille par taille (hachures parallèles qui se fondent),
// découpé au contour exact du motif. `k` : échelle de la carte de hauteur (px par unité).
export function hatch(
  path2d: Path2D,
  map: LogoMap,
  bb: [number, number, number, number],
  sp: number,
  depth: number,
  speed: number,
  k: number,
): CutPiece[] {
  const [x0, y0, x1, y1] = bb;
  // Le motif est rastérisé une fois (6 px par unité) : le test d'appartenance lit des pixels.
  const RZ = 6;
  const ox = x0 - 0.5;
  const oy = y0 - 0.5;
  const w = Math.ceil((x1 - x0 + 1) * RZ);
  const h = Math.ceil((y1 - y0 + 1) * RZ);
  const rc = document.createElement('canvas');
  rc.width = w;
  rc.height = h;
  const rx = rc.getContext('2d', { willReadFrequently: true });
  if (!rx || !(w > 0) || !(h > 0)) return [];
  rx.setTransform(map.s * RZ, 0, 0, map.s * RZ, (map.x - map.ox * map.s - ox) * RZ, (map.y - map.oy * map.s - oy) * RZ);
  rx.fill(path2d);
  const px = rx.getImageData(0, 0, w, h).data;
  const inside = (x: number, y: number): boolean => {
    const i = Math.round((y - oy) * RZ);
    const j = Math.round((x - ox) * RZ);
    return i >= 0 && j >= 0 && i < h && j < w && px[(i * w + j) * 4 + 3] > 127;
  };
  // Diagonales à 45° (x + y = c) en zigzag continu : un seul tracé, découpé au contour.
  const pts: Pt[] = [];
  const n = Math.ceil((x1 - x0 + y1 - y0) / sp);
  for (let i = 0; i <= n; i++) {
    const c = x0 + y0 + i * sp;
    const segs: [Pt, Pt][] = [];
    let run: Pt | null = null;
    for (let x = x0 - 0.5; x <= x1 + 0.5; x += 0.25) {
      const y = c - x;
      const on = inside(x, y);
      if (on && !run) run = [x, y];
      if (!on && run) {
        segs.push([run, [x, y]]);
        run = null;
      }
    }
    if (run) segs.push([run, [x1 + 0.5, c - x1 - 0.5]]);
    const ok = segs.filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.3);
    if (i % 2) ok.reverse().forEach(([a, b]) => pts.push(b, a));
    else ok.forEach(([a, b]) => pts.push(a, b));
  }
  if (pts.length < 2) return [];
  const clip: Clip = { p: path2d, m: [map.s * k, (map.x - map.ox * map.s) * k, (map.y - map.oy * map.s) * k] };
  return cutPieces([poly(pts)], 'cut', speed, { w: sp * 1.35, depth, burr: 0, chips: false, clip });
}

// ---- Travail cadencé (file de pièces, outil, copeaux) -------------------------------------
function liftTo(from: Pt, to: Pt): LiftPiece {
  const d = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const ms = Math.min(90, 25 + d * 6) + d * 2;
  return { pl: poly([from, to]), kind: 'lift', speed: d / (ms / 1000) || 1 };
}

export function track(pieces: Piece[], after?: () => void): TrackJob {
  return { kind: 'track', pieces, after, list: [], i: 0, s: 0 };
}
export function waitJob(ms: number): WaitJob {
  return { kind: 'wait', ms };
}
export function callJob(fn: () => void): CallJob {
  return { kind: 'call', fn };
}

function startJob(S: Workshop, j: Job): void {
  if (j.kind === 'track') {
    j.list = [];
    let cur: Pt = [S.tool.x, S.tool.y];
    for (const pc of j.pieces) {
      const st = pc.pl.pts[0];
      if (Math.hypot(st[0] - cur[0], st[1] - cur[1]) > 0.05) j.list.push(liftTo(cur, st));
      j.list.push(pc);
      const en = pc.pl.pts[pc.pl.pts.length - 1];
      cur = [en[0], en[1]];
    }
  }
  if (j.kind === 'call') j.fn();
}

function stepJob(S: Workshop, j: Job, dt: number): number {
  if (j.kind === 'call') return dt;
  if (j.kind === 'wait') {
    j.ms -= dt;
    return j.ms <= 0 ? -j.ms : -1;
  }
  let budget = dt;
  while (budget > 0 && j.i < j.list.length) {
    const pc = j.list[j.i];
    const left = pc.pl.len - j.s;
    const need = (left / pc.speed) * 1000;
    const take = Math.min(budget, need);
    const s1 = j.s + (take / 1000) * pc.speed;
    if (S.map) drawPiece(S.map, pc, j.s, s1, true, S);
    const p = pointAt(pc.pl, s1);
    S.tool.x = p.x;
    S.tool.y = p.y;
    S.tool.target = pc.kind === 'lift' ? 0.18 : pc.kind === 'scribe' ? 0.7 : pc.kind === 'text' ? 0.75 : 1;
    if (pc.kind !== 'lift') S.dirty = true;
    j.s = s1;
    budget -= take;
    if (s1 >= pc.pl.len - 1e-6) {
      j.i++;
      j.s = 0;
    }
  }
  if (j.i >= j.list.length) {
    if (j.after) j.after();
    return budget;
  }
  return -1;
}

export function runQueue(S: Workshop, dt: number): void {
  let budget = dt * S.speed;
  let guard = 0;
  while (guard++ < 64) {
    if (!S.job) {
      const next = S.queue.shift();
      if (!next) {
        S.tool.target = 0;
        return;
      }
      S.job = next;
      startJob(S, next);
    }
    const left = stepJob(S, S.job, budget);
    if (left < 0) return;
    S.job = null;
    budget = left;
  }
}

// Paliers d'uniformes (non bloquants).
export function tween(S: Workshop, key: keyof Uniforms, to: number, dur: number, delay = 0, fn: (t: number) => number = EASE_FN.io): void {
  S.tw = S.tw.filter((t) => t.key !== key);
  S.tw.push({ key, to, dur: Math.max(1, dur), t0: S.now + delay, from: null, fn });
}

export function runTweens(S: Workshop): void {
  S.tw = S.tw.filter((t) => {
    if (S.now < t.t0) return true;
    if (t.from === null) t.from = S.u[t.key];
    const p = clamp((S.now - t.t0) / t.dur);
    S.u[t.key] = t.from + (t.to - t.from) * t.fn(p);
    return p < 1;
  });
}
