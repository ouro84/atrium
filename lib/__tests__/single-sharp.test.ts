import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Next dépend en option de sharp ^0.34 ; le projet de ^0.35. Deux libvips dans un même
// processus se télescopent (GLib-GObject-CRITICAL, « colourspace: parameter space not set »)
// et /_next/image renvoie alors l'original sans le redimensionner (issue #154).
const ROOT = join(__dirname, '..', '..')

describe('une seule copie de sharp', () => {
  it('package.json force sharp sous next sur la copie de la racine', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      overrides?: { next?: { sharp?: string } }
    }
    expect(pkg.overrides?.next?.sharp).toBe('$sharp')
  })

  it('le lock ne contient aucune copie de sharp imbriquée sous next', () => {
    const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8')) as {
      packages: Record<string, { version?: string }>
    }
    const nested = Object.keys(lock.packages).filter(
      (key) =>
        key === 'node_modules/next/node_modules/sharp' ||
        key.startsWith('node_modules/next/node_modules/@img/sharp-'),
    )
    expect(nested).toEqual([])
  })

  it('le lock ne contient qu\'une version de sharp', () => {
    const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8')) as {
      packages: Record<string, { version?: string }>
    }
    const versions = new Set(
      Object.entries(lock.packages)
        .filter(([key]) => key.endsWith('node_modules/sharp'))
        .map(([, value]) => value.version),
    )
    expect([...versions]).toHaveLength(1)
  })
})
