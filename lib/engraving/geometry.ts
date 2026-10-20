// Géométrie pure du dos de carte gravé (issue #194, PR b) : polylignes, aplatisseur de tracés SVG
// et tracés de l'épure. Port fidèle du prototype « graveur » (aucun DOM, aucune dépendance).

export type Pt = [number, number]

export interface Polyline {
  pts: Pt[]
  cum: number[]
  len: number
}

export type Rect = [number, number, number, number]

// Repère tracé → repère carte : (px - ox) * s + (x, y).
export interface LogoMap {
  x: number
  y: number
  ox: number
  oy: number
  s: number
}

// Repère 100 × 140, celui du SVG du dos de carte.
export const ARCH: Record<'guide' | 'bead' | 'fillet' | 'jambOut' | 'jambIn' | 'key' | 'gem', string> = {
  guide: 'M6 134 L6 50 A44 44 0 0 1 94 50 L94 134', // épure au compas, commune à toutes les raretés
  fillet: 'M6 134 L6 50 A44 44 0 0 1 94 50 L94 134 Z',
  bead: 'M8 132 L8 50 A42 42 0 0 1 92 50 L92 132 Z',
  jambOut: 'M4.4 139.5 L4.4 50 A45.6 45.6 0 0 1 95.6 50 L95.6 139.5',
  jambIn: 'M6.6 139.5 L6.6 50 A43.4 43.4 0 0 1 93.4 50 L93.4 139.5',
  key: 'M46 3.6 L54 3.6 L52.8 10.6 L47.2 10.6 Z',
  gem: 'M50 5.1 L51.3 7.1 L50 9.1 L48.7 7.1 Z',
}

// Mise en page du dos SR (mesurée), pour l'épure tant que la rareté est inconnue.
export const EP: Record<'logo' | 'word' | 'cart', Rect> = {
  logo: [34, 45.2, 32, 27.8],
  word: [35, 75.6, 30, 4.2],
  cart: [8.4, 82, 83.1, 49.5],
}

// Cadre utile du logo (viewBox recadré, `components/ui/logo-path.ts`).
export const LOGO_VB: Rect = [640, 640, 1220, 1060]

const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v))

export function poly(pts: Pt[]): Polyline {
  const cum = [0]
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  }
  return { pts, cum, len: cum[cum.length - 1] }
}

function seg(pl: Polyline, s: number): number {
  let i = 1
  while (i < pl.cum.length - 1 && pl.cum[i] < s) i++
  return i
}

export function pointAt(pl: Polyline, s: number): { x: number; y: number; a: number } {
  if (pl.pts.length < 2) return { x: pl.pts[0][0], y: pl.pts[0][1], a: 0 }
  const d = clamp(s, 0, pl.len)
  const i = seg(pl, d)
  const a = pl.pts[i - 1]
  const b = pl.pts[i]
  const L = pl.cum[i] - pl.cum[i - 1] || 1
  const t = (d - pl.cum[i - 1]) / L
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, a: Math.atan2(b[1] - a[1], b[0] - a[0]) }
}

export function subPts(pl: Polyline, s0: number, s1: number): Pt[] {
  const a = clamp(s0, 0, pl.len)
  const b = clamp(s1, 0, pl.len)
  const p0 = pointAt(pl, a)
  const p1 = pointAt(pl, b)
  const out: Pt[] = [[p0.x, p0.y]]
  for (let i = 1; i < pl.pts.length - 1; i++) if (pl.cum[i] > a && pl.cum[i] < b) out.push(pl.pts[i])
  out.push([p1.x, p1.y])
  return out
}

// Aplatit un tracé (M L H V C S A Z, absolus ou relatifs) en sous-tracés de points :
// getPointAtLength coûtait ~350 ms sur le logo (O(n²)), ceci moins de 5 ms. Pas de Q, ni de
// rotation d'axe pour les arcs : le logo et l'épure n'en ont pas.
export function flatten(d: string): Pt[][] {
  const tok = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? []
  const subs: Pt[][] = []
  let cur: Pt[] = []
  let x = 0
  let y = 0
  let sx = 0
  let sy = 0
  let cmd = ''
  let i = 0
  let lcx = 0
  let lcy = 0
  const num = (): number => Number.parseFloat(tok[i++])
  const cubic = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): void => {
    const n = Math.max(
      2,
      Math.min(24, Math.ceil((Math.hypot(x1 - x, y1 - y) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2)) / 6)),
    )
    for (let k = 1; k <= n; k++) {
      const t = k / n
      const u = 1 - t
      cur.push([
        u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
        u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
      ])
    }
    lcx = x2
    lcy = y2
    x = x3
    y = y3
  }
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++]
    const rel = cmd === cmd.toLowerCase()
    const C = cmd.toUpperCase()
    const ox = rel ? x : 0
    const oy = rel ? y : 0
    if (C === 'M') {
      x = ox + num()
      y = oy + num()
      sx = x
      sy = y
      cur = [[x, y]]
      subs.push(cur)
      cmd = rel ? 'l' : 'L'
      lcx = x
      lcy = y
    } else if (C === 'L') {
      x = ox + num()
      y = oy + num()
      cur.push([x, y])
      lcx = x
      lcy = y
    } else if (C === 'H') {
      x = (rel ? x : 0) + num()
      cur.push([x, y])
      lcx = x
      lcy = y
    } else if (C === 'V') {
      y = (rel ? y : 0) + num()
      cur.push([x, y])
      lcx = x
      lcy = y
    } else if (C === 'C') {
      cubic(ox + num(), oy + num(), ox + num(), oy + num(), ox + num(), oy + num())
    } else if (C === 'S') {
      const x1 = 2 * x - lcx
      const y1 = 2 * y - lcy
      cubic(x1, y1, ox + num(), oy + num(), ox + num(), oy + num())
    } else if (C === 'A') {
      // Arc elliptique (conversion extrémités vers centre, spec SVG), sans rotation d'axe.
      let rx = Math.abs(num())
      let ry = Math.abs(num())
      num()
      const fa = num()
      const fs = num()
      const x2 = ox + num()
      const y2 = oy + num()
      const dx = (x - x2) / 2
      const dy = (y - y2) / 2
      const lam = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry)
      if (lam > 1) {
        rx *= Math.sqrt(lam)
        ry *= Math.sqrt(lam)
      }
      const sg = fa === fs ? -1 : 1
      const num2 = rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx
      const co = sg * Math.sqrt(Math.max(0, num2 / (rx * rx * dy * dy + ry * ry * dx * dx)))
      const cx = (co * (rx * dy)) / ry + (x + x2) / 2
      const cy = (co * -(ry * dx)) / rx + (y + y2) / 2
      const a0 = Math.atan2((y - cy) / ry, (x - cx) / rx)
      let da = Math.atan2((y2 - cy) / ry, (x2 - cx) / rx) - a0
      if (fs && da < 0) da += 2 * Math.PI
      if (!fs && da > 0) da -= 2 * Math.PI
      const n = Math.max(4, Math.ceil((Math.abs(da) * Math.max(rx, ry)) / 0.8))
      for (let k = 1; k <= n; k++) {
        const t = a0 + (da * k) / n
        cur.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)])
      }
      x = x2
      y = y2
      lcx = x
      lcy = y
    } else if (C === 'Z') {
      cur.push([sx, sy])
      x = sx
      y = sy
      lcx = x
      lcy = y
      cur = [[x, y]]
      subs.push(cur)
    } else {
      i++
    }
  }
  return subs.filter((sp) => sp.length > 1)
}

function resample(pts: Pt[], map: LogoMap | null, step: number): Polyline {
  const P: Pt[] = pts.map(([px, py]) => (map ? [map.x + (px - map.ox) * map.s, map.y + (py - map.oy) * map.s] : [px, py]))
  const pl = poly(P)
  const n = Math.max(1, Math.round(pl.len / step))
  const out: Pt[] = []
  for (let k = 0; k <= n; k++) {
    const q = pointAt(pl, (k / n) * pl.len)
    out.push([q.x, q.y])
  }
  return poly(out)
}

// Échantillonne un tracé SVG (map : repère du tracé vers repère de la carte) en polylignes
// espacées d'environ `step` ; un saut (moveTo d'un sous-tracé) ouvre une nouvelle polyligne.
export function samplePath(d: string, map: LogoMap | null, step: number): Polyline[] {
  return flatten(d)
    .map((sp) => resample(sp, map, step))
    .filter((pl) => pl.len > 0.2)
}

export function logoMap(r: Rect): LogoMap {
  const s = r[2] / LOGO_VB[2]
  return { x: r[0], y: r[1], ox: LOGO_VB[0], oy: LOGO_VB[1], s }
}
