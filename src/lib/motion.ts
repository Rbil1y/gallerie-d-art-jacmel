// Jetons de mouvement partagés entre CSS (tokens.css) et motion/react.

/** Charnière des persiennes : départ lent, arrivée posée. */
export const HINGE = [0.7, 0, 0.2, 1] as const
/** Interface : réponse immédiate, sans rebond. */
export const SETTLE = [0.2, 0.8, 0.2, 1] as const

/** Ressort critique (aucun dépassement) — déplacements, fondus d’interface. */
export const SPRING = { type: 'spring', bounce: 0, duration: 0.4 } as const
/** Feuilles et tiroirs. */
export const SHEET = { type: 'spring', bounce: 0, duration: 0.45 } as const
/** Après un geste avec élan (balayage) : léger rebond. */
export const FLICK = { type: 'spring', bounce: 0.2, duration: 0.4 } as const

/** Mouvement réduit (préférence système), sauf si la démonstration force le mouvement (?motion=full). */
export const reducedMotion = () =>
  typeof window !== 'undefined' &&
  document.documentElement.dataset.motion !== 'full' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Petit appareil : la porte s’efface au lieu de s’ouvrir en volume, pour que l’arrivée reste fluide. */
export const appareilModeste = () => {
  if (typeof navigator === 'undefined') return false
  const n = navigator as Navigator & { deviceMemory?: number }
  return (n.hardwareConcurrency ?? 8) <= 2 || (n.deviceMemory ?? 8) <= 2
}

export const finePointer = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches

/** Une courbe cubic-bezier de CSS, en fonction : x de 0 à 1 → sa valeur (qui peut dépasser 1, comme en CSS). */
export function bezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t
  const sy = (t: number) => ((ay * t + by) * t + cy) * t
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x
      const d = dx(t)
      if (Math.abs(e) < 1e-6 || Math.abs(d) < 1e-6) break
      t -= e / d
    }
    if (Math.abs(sx(t) - x) > 1e-5) {
      // Newton s’est perdu : dichotomie
      let lo = 0
      let hi = 1
      t = x
      for (let i = 0; i < 32 && Math.abs(sx(t) - x) > 1e-6; i++) {
        if (sx(t) < x) lo = t
        else hi = t
        t = (lo + hi) / 2
      }
    }
    return sy(t)
  }
}

/**
 * La courbe qui passe par des points [t, v], v croissant : la vitesse n’y casse jamais, et l’on ne recule jamais
 * (interpolation cubique monotone). Départ et arrivée en douceur.
 */
export function courbe(pts: [number, number][]): (t: number) => number {
  const n = pts.length
  if (n < 2) return () => pts[0]?.[1] ?? 0
  const pente = pts.slice(1).map(([t, v], i) => (v - pts[i][1]) / (t - pts[i][0]))
  const tan = pts.map((_, i) => (i === 0 || i === n - 1 || pente[i - 1] + pente[i] === 0 ? 0 : (2 * pente[i - 1] * pente[i]) / (pente[i - 1] + pente[i])))
  return t => {
    if (t <= pts[0][0]) return pts[0][1]
    if (t >= pts[n - 1][0]) return pts[n - 1][1]
    let i = 0
    while (i < n - 2 && t > pts[i + 1][0]) i++
    const [t0, v0] = pts[i]
    const [t1, v1] = pts[i + 1]
    const h = t1 - t0
    const x = (t - t0) / h
    const x2 = x * x
    const x3 = x2 * x
    return (2 * x3 - 3 * x2 + 1) * v0 + (x3 - 2 * x2 + x) * h * tan[i] + (3 * x2 - 2 * x3) * v1 + (x3 - x2) * h * tan[i + 1]
  }
}

export type Trajet = { duration: number; easing: (t: number) => number }

/** Un trajet qui passe par des étapes : [seconde, part du chemin]. */
export function parcours(etapes: [number, number][]): Trajet {
  // une étape déjà passée, ou qui ferait revenir en arrière, ne compte pas
  const pts: [number, number][] = []
  for (const [t, v] of etapes) {
    const der = pts[pts.length - 1]
    if (!der) pts.push([t, 0])
    else if (t > der[0] && v > der[1] && v < 1) pts.push([t, v])
  }
  pts.push([Math.max(etapes[etapes.length - 1][0], pts[pts.length - 1][0] + 0.1), 1])
  const duration = pts[pts.length - 1][0] - pts[0][0]
  const f = courbe(pts)
  return { duration, easing: u => f(pts[0][0] + Math.min(1, Math.max(0, u)) * duration) }
}

/**
 * Prépare un élément que le défilement déplace à chaque image. D’ordinaire, quand une transformation change, Chrome refait
 * l’arbre de tous les calques de la page ; si l’élément porte une animation, il n’ajuste que lui. Celle-ci ne fait rien, et
 * reste en pause. Pour ce qui se déplace seulement : ce qui grandit y garderait la netteté de sa première taille.
 */
export function mobile(el: Element): Animation {
  const an = el.animate([{ transform: 'translateX(0px)' }, { transform: 'translateX(0px)' }], { duration: 1000, fill: 'both', composite: 'add' })
  an.pause()
  return an
}
