import { describe, expect, it } from 'vitest'
import { ARCH, EP, LOGO_VB, flatten, logoMap, pointAt, poly, samplePath, subPts } from './geometry'

describe('polylignes', () => {
  const pl = poly([[0, 0], [3, 4], [3, 10]])

  it('cumule les longueurs', () => {
    expect(pl.len).toBe(11)
    expect(pl.cum).toEqual([0, 5, 11])
  })

  it('donne le point et l’angle à une abscisse curviligne', () => {
    expect(pointAt(pl, 5)).toMatchObject({ x: 3, y: 4 })
    expect(pointAt(pl, 99)).toMatchObject({ x: 3, y: 10 })
  })

  it('extrait une sous-polyligne', () => {
    const [x, y] = subPts(pl, 1, 6)[0]
    expect(x).toBeCloseTo(0.6, 10)
    expect(y).toBeCloseTo(0.8, 10)
    expect(subPts(pl, 1, 6)).toHaveLength(3)
  })
})

describe('flatten', () => {
  it('aplatit M H V Z', () => {
    const sub = flatten('M0 0H10V10Z')
    expect(sub).toHaveLength(1)
    expect(sub[0][0]).toEqual([0, 0])
    expect(sub[0]).toContainEqual([10, 10])
  })

  it('gère les arcs et les relatifs', () => {
    const sub = flatten('M0 0 a5 5 0 0 1 10 0')
    expect(sub).toHaveLength(1)
    const last = sub[0][sub[0].length - 1]
    expect(last[0]).toBeCloseTo(10, 6)
    expect(last[1]).toBeCloseTo(0, 6)
  })
})

describe('samplePath', () => {
  it('échantillonne les tracés de l’épure', () => {
    for (const d of Object.values(ARCH)) {
      const arch = samplePath(d, null, 0.4)
      expect(arch.length).toBeGreaterThan(0)
      for (const p of arch) expect(p.len).toBeGreaterThan(0)
    }
  })

  it('applique le repère du logo', () => {
    const map = logoMap([34, 45.2, 32, 27.8])
    expect(map.s).toBeCloseTo(32 / LOGO_VB[2], 10)
    const [pl] = samplePath(`M${LOGO_VB[0]} ${LOGO_VB[1]}L${LOGO_VB[0] + 100} ${LOGO_VB[1]}`, map, 0.4)
    expect(pl.pts[0][0]).toBeCloseTo(34, 10)
    expect(pl.pts[0][1]).toBeCloseTo(45.2, 10)
  })

  it('exporte la mise en page du dos SR', () => {
    expect(EP.logo).toEqual([34, 45.2, 32, 27.8])
  })
})
