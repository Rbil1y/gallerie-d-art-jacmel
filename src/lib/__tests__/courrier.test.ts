import { describe, expect, it } from 'vitest'
import { lienCourrier } from '../courrier'
import { ARTWORKS } from '../../content/artworks'

const lire = (l: string) => new URLSearchParams(l.split('?')[1].replace(/\+/g, '%2B'))

describe('écrire à la maison', () => {
  it('sans œuvre : un simple objet', () => {
    expect(lire(lienCourrier([])).get('subject')).toBe('Visite de la galerie')
    expect(lire(lienCourrier([])).get('body')).toBeNull()
  })
  it('reprend chaque œuvre retenue', () => {
    const p = lire(lienCourrier(ARTWORKS.slice(0, 3)))
    expect(p.get('subject')).toContain('3 œuvres')
    for (const a of ARTWORKS.slice(0, 3)) expect(p.get('body')).toContain(a.titre)
  })
})
