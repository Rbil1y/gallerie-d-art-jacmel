// La marche le long du mur : du défilement (s, en pixels depuis la porte) à la place du visiteur (x, en pixels de mur).
// On marche d’un pas égal, on ralentit devant chaque œuvre, et l’on s’avance ou l’on recule selon sa taille.
import { courbe } from './motion'

/** Un arrêt : où le visiteur se tient, et de combien le mur paraît alors réduit (1 : tout près). */
export type Arret = { x: number; echelle?: number }

export type Trace = {
  /** le défilement que prend toute la marche */
  longueur: number
  /** où l’on est, d’après le défilement */
  x: (s: number) => number
  /** le défilement qui y mène */
  s: (x: number) => number
  echelle: (x: number) => number
}

type Reglages = {
  /** pixels de mur par pixel de défilement, entre deux arrêts */
  allure: number
  /** la durée d’un arrêt, en pixels de défilement… */
  halte: number
  /** …pendant laquelle on glisse encore d’autant de mur, de part et d’autre */
  glisse: number
}

/** `arrets` : de gauche à droite. `bout` : la dernière place, le bord droit de l’écran au bout du mur. */
export function tracer(arrets: Arret[], bout: number, { allure, halte, glisse }: Reglages): Trace {
  const pts: [number, number][] = [[0, 0]]
  const avancer = (x: number, ds: number) => {
    const [s0, x0] = pts[pts.length - 1]
    if (x > x0 + 0.5) pts.push([s0 + Math.max(1, ds), x])
  }
  for (const a of arrets) {
    if (a.x <= 0 || a.x >= bout) continue
    const de = a.x - glisse
    avancer(de, (de - pts[pts.length - 1][1]) / allure)
    avancer(Math.min(bout, a.x + glisse), halte)
  }
  avancer(bout, (bout - pts[pts.length - 1][1]) / allure)
  const longueur = pts[pts.length - 1][0]
  const x = courbe(pts)
  const s = (cible: number) => {
    let bas = 0
    let haut = longueur
    for (let i = 0; i < 40 && haut - bas > 0.05; i++) {
      const m = (bas + haut) / 2
      if (x(m) < cible) bas = m
      else haut = m
    }
    return (bas + haut) / 2
  }
  // le recul se lit entre deux arrêts, en douceur ; tout près aux deux bouts, à la porte et devant la mer
  const plans = [{ x: 0, echelle: 1 }, ...arrets.filter(a => a.x > 0 && a.x < bout), { x: bout, echelle: 1 }]
  const echelle = (p: number) => {
    let i = 0
    while (i < plans.length - 2 && p > plans[i + 1].x) i++
    const a = plans[i]
    const b = plans[i + 1]
    const t = Math.min(1, Math.max(0, (p - a.x) / Math.max(1, b.x - a.x)))
    const e0 = a.echelle ?? 1
    return e0 + ((b.echelle ?? 1) - e0) * t * t * (3 - 2 * t)
  }
  return { longueur, x, s, echelle }
}

/** De combien on recule devant une œuvre : les grandes se voient d’un peu plus loin, les petites de tout près. */
export function recul(hCm: number, lCm: number) {
  const t = Math.min(1, Math.max(0, (Math.max(hCm, lCm) - 70) / 40))
  return 1 - 0.14 * t
}
