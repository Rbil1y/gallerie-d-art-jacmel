import { describe, expect, it } from 'vitest'
import { recul, tracer } from '../marche'

const R = { allure: 1.6, halte: 120, glisse: 20 }
const arrets = [{ x: 900, echelle: 0.86 }, { x: 1700 }, { x: 2600, echelle: 0.9 }]
const t = tracer(arrets, 4000, R)

describe('la marche le long du mur', () => {
  it('part de la porte et arrive au bout', () => {
    expect(t.x(0)).toBe(0)
    expect(t.x(-50)).toBe(0)
    expect(t.x(t.longueur)).toBe(4000)
    expect(t.x(t.longueur + 500)).toBe(4000)
  })
  it('ne recule jamais', () => {
    let avant = -1
    for (let s = 0; s <= t.longueur; s += 5) {
      const x = t.x(s)
      expect(x).toBeGreaterThanOrEqual(avant)
      avant = x
    }
  })
  it('s et x se répondent', () => {
    for (const x of [10, 900, 1300, 2600, 3990]) expect(t.x(t.s(x))).toBeCloseTo(x, 0)
  })
  it('ralentit devant une œuvre', () => {
    const vitesse = (x: number) => t.x(t.s(x) + 10) - t.x(t.s(x) - 10)
    expect(vitesse(1700)).toBeLessThan(vitesse(2150) / 2)
  })
  it('recule devant les grandes, tout près aux deux bouts', () => {
    expect(t.echelle(0)).toBe(1)
    expect(t.echelle(900)).toBeCloseTo(0.86)
    expect(t.echelle(1700)).toBeCloseTo(1)
    expect(t.echelle(4000)).toBe(1)
  })
  it('sans arrêt, ou plus court que l’écran', () => {
    expect(tracer([], 1000, R).x(1e6)).toBe(1000)
    expect(tracer([], 0, R).longueur).toBe(0)
    expect(tracer([], 0, R).x(10)).toBe(0)
  })
  it('le recul suit la taille', () => {
    expect(recul(54, 36)).toBe(1)
    expect(recul(100, 150)).toBeCloseTo(0.86)
  })
})
