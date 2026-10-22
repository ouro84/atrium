import { describe, expect, it } from 'vitest'
import { MAT, PLAN, RARITY_LABELS, STATUS_COPY, cartelText, dateText, paintingStatus } from './timeline'

const RARITIES = ['SR', 'SSR', 'UR', 'LR'] as const

describe('PLAN', () => {
  it('garde les durées du prototype', () => {
    expect(PLAN.SR).toEqual({ ff: [0, 320], rake: null, flip: [740, 620], lift: 0, seal: null, sweep: null, date: [1200, 420], end: 1640 })
    expect(PLAN.SSR.end).toBe(1620)
    expect(PLAN.UR.end).toBe(1840)
    expect(PLAN.LR.end).toBe(2660)
  })

  it('termine toujours après le retournement', () => {
    for (const r of RARITIES) expect(PLAN[r].end).toBeGreaterThanOrEqual(PLAN[r].flip[0] + PLAN[r].flip[1])
  })
})

describe('MAT', () => {
  it('renomme les jetons gv en reveal et garde les jetons card', () => {
    expect(MAT.LR.fresh).toBe('--color-card-gold')
    expect(MAT.SR.inkA).toBe('--color-reveal-ink-stone')
    for (const r of RARITIES) {
      for (const v of Object.values(MAT[r])) {
        if (typeof v === 'string') expect(v).not.toContain('--color-gv-')
      }
    }
  })
})

describe('textes', () => {
  it('compose le cartel', () => {
    expect(RARITY_LABELS.LR).toBe('LR — Maîtrise rare')
    expect(cartelText('LR', 'Feu')).toBe('LR — Maîtrise rare · Feu')
  })

  it('formate la date en français', () => {
    expect(dateText(new Date(2026, 9, 19))).toBe('Entrée au musée le 19 octobre 2026')
  })

  it('garde les libellés d’attente', () => {
    expect(STATUS_COPY).toEqual({ composing: 'L’Atelier compose ta carte…' })
  })

  it('nomme la carte dans le statut de peinture', () => {
    expect(paintingStatus('Gelée')).toBe('L’illustration de Gelée est peinte…')
  })
})
