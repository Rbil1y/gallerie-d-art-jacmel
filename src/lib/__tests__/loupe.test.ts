import { describe, expect, it } from 'vitest'
import { approcher, tenir, FACE } from '../loupe'

const oeuvre = { l: 600, h: 400 }
const vue = { l: 900, h: 700 }

describe('s’approcher d’une œuvre', () => {
  it('le point visé ne bouge pas', () => {
    const v = approcher(FACE, 3, 100, -50, 8)
    // le point de l’œuvre sous le curseur, avant : (100, -50) ; après : v + 3 × (100, -50)
    expect(v.x + 3 * 100).toBeCloseTo(100)
    expect(v.y + 3 * -50).toBeCloseTo(-50)
  })
  it('jamais plus loin que de face, ni plus près que la photographie', () => {
    expect(approcher(FACE, 0.2, 0, 0, 4).s).toBe(1)
    expect(approcher(FACE, 50, 0, 0, 4).s).toBe(4)
  })
  it('l’œuvre ne quitte pas la vue', () => {
    expect(tenir({ s: 1, x: 300, y: 300 }, oeuvre, vue, 4)).toEqual({ s: 1, x: 0, y: 0 })
    expect(tenir({ s: 3, x: 5000, y: -5000 }, oeuvre, vue, 4)).toEqual({ s: 3, x: 450, y: -250 })
  })
})
