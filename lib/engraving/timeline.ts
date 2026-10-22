// Durées, matières et textes du reveal du graveur (issue #194, PR b). Pur : aucune dépendance au DOM.
// Port fidèle du prototype ; les jetons `--color-gv-*` du prototype s'appellent ici `--color-reveal-*`.

export type EngravingRarity = 'SR' | 'SSR' | 'UR' | 'LR'

// Dévoilement, [début, durée] en ms. ff : la gravure en cours se termine ; rake : lumière
// rasante de présentation ; flip : la plaque se retourne ; sweep : nappe d'or sur le recto (LR) ;
// seal : le cachet est pressé ; date : la ligne de la date. end : résolution.
export interface UnveilPlan {
  ff: [number, number]
  rake: [number, number] | null
  flip: [number, number]
  lift: number
  seal: [number, number] | null
  sweep: [number, number] | null
  date: [number, number]
  end: number
}

export const PLAN: Record<EngravingRarity, UnveilPlan> = {
  // En SR, la taille se termine vite (320 ms) et le dos encré tient 420 ms de face avant de
  // tourner (le retournement part à 740 ms) : sinon le dos n'était jamais lu achevé (tours 13 et 14 du prototype).
  SR: { ff: [0, 320], rake: null, flip: [740, 620], lift: 0, seal: null, sweep: null, date: [1200, 420], end: 1640 },
  SSR: { ff: [0, 540], rake: [160, 640], flip: [560, 700], lift: 0.012, seal: [1180, 340], sweep: null, date: [1180, 420], end: 1620 },
  UR: { ff: [0, 640], rake: [180, 760], flip: [700, 760], lift: 0.02, seal: [1380, 360], sweep: null, date: [1380, 440], end: 1840 },
  LR: { ff: [0, 760], rake: [160, 900], flip: [840, 860], lift: 0.035, seal: [2200, 420], sweep: [1600, 900], date: [2200, 460], end: 2660 },
}

// Matières : éclairage du shader et encres. alb/spec/fresh/inkA/inkB/chipC sont des noms de jetons
// CSS, lus puis passés en uniformes.
export interface Material {
  kd: number
  ks: number
  shin: number
  micro: number
  aniso: number
  metal: number
  chip: number
  depth: number
  alb: string
  spec: string
  fresh: string
  inkA: string
  inkB: string
  chipC: string
}

export const MAT: Record<EngravingRarity, Material> = {
  SR: { kd: 0.72, ks: 0.12, shin: 14, micro: 0.5, aniso: 0, metal: 0, chip: 0, depth: 3.0, alb: '--color-card-stone-lo', spec: '--color-card-stone-hi', fresh: '--color-card-stone-hi', inkA: '--color-reveal-ink-stone', inkB: '--color-card-ink', chipC: '--color-card-stone-hi' },
  SSR: { kd: 0.5, ks: 0.34, shin: 30, micro: 0.9, aniso: 1, metal: 0, chip: 1, depth: 2.3, alb: '--color-card-steel-lo', spec: '--color-card-steel-hi', fresh: '--color-card-steel-hi', inkA: '--color-card-steel-ink', inkB: '--color-card-steel-ink', chipC: '--color-card-steel-hi' },
  UR: { kd: 0.5, ks: 0.5, shin: 48, micro: 0.7, aniso: 1, metal: 0, chip: 1, depth: 2.3, alb: '--color-card-silver-lo', spec: '--color-card-silver-hi', fresh: '--color-card-silver-hi', inkA: '--color-card-steel-ink', inkB: '--color-card-steel-ink', chipC: '--color-card-silver-hi' },
  LR: { kd: 0.55, ks: 0.3, shin: 150, micro: 0.02, aniso: 0, metal: 1, chip: 1, depth: 2.4, alb: '--color-card-lacquer-hi', spec: '--color-card-oculus', fresh: '--color-card-gold', inkA: '--color-card-gold', inkB: '--color-card-full-ink', chipC: '--color-card-lacquer-hi' },
}

export const RARITY_LABELS: Record<EngravingRarity, string> = {
  SR: 'SR — Facile',
  SSR: 'SSR — Technique',
  UR: 'UR — Expert',
  LR: 'LR — Maîtrise rare',
}

export const STATUS_COPY = {
  composing: 'L’Atelier compose ta carte…',
} as const

export function paintingStatus(name: string): string {
  return `L’illustration de ${name} est peinte…`
}

export function cartelText(rarity: EngravingRarity, typeLabel: string): string {
  return `${RARITY_LABELS[rarity]} · ${typeLabel}`
}

export function dateText(date: Date): string {
  return `Entrée au musée le ${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`
}
