// La porte de la façade (components/Doors), conduite par le défilement : la béquille tourne, les lames s’ouvrent, les
// battants, puis l’on passe le seuil. Elle rejoue l’horloge de l’ancienne arrivée, celle que persiennes.css décrit en
// transitions, mais image par image : chaque pièce reçoit sa position, et seulement si elle a changé.
import { bezier } from './motion'
import type { Disposition } from './facade'

/** La durée de l’ouverture, en secondes, si le temps la jouait. */
const DUREE = 3.25
const LOQUET = bezier(0.3, 0.6, 0.3, 1.25)
const LAMES = bezier(0.5, 0.05, 0.2, 1.06)
const BATTANTS = bezier(0.58, 0.03, 0.24, 1)
const POUSSEE = bezier(0.62, 0.02, 0.34, 1)
const DOUX = bezier(0.25, 0.1, 0.25, 1)
/** au-delà de 1 : la petite surcourse de la courbe des lames */
const SURCOURSE = 1.1
/** la part de la profondeur de champ que l’on franchit en entrant : on s’arrête juste devant le plan de la porte */
const AVANCE = 0.87
/** la distance du mur de la pièce, derrière la porte, comptée de la même façon (la porte est à 1) */
const FOND = 3.4

const borne = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ecrire = (el: HTMLElement, k: 'transform' | 'opacity', val: string) => {
  if (el.style[k] !== val) el.style[k] = val
}
const opacite = (v: number) => String(+v.toFixed(3))

/**
 * L’angle des battants grands ouverts, en degrés : 100, comme ils s’ouvraient à l’arrivée ; davantage sur un écran large,
 * pour qu’ils sortent tout à fait du champ quand on passe la porte, au lieu de rester au bord.
 */
export function angleOuvert(d: Disposition) {
  const demi = d.porteL / 2
  const embrasure = d.p * 4.4
  for (let deg = 100; deg < 132; deg++) {
    const r = (deg * Math.PI) / 180
    // le bord libre du battant, vu de l’œil une fois la porte franchie : est-il au-delà du bord de l’écran ?
    const x = demi * (1 - Math.cos(r))
    const z = d.persp * (1 - AVANCE) + embrasure + demi * Math.sin(r)
    if ((x * d.persp) / z > (d.l / 2) * 1.07) return deg
  }
  return 132
}

/** une pièce qui pivote : son retard dans l’ouverture, et l’animation (en pause) dont on règle le temps */
type Animee = { retard: number; an: Animation; t: number }
export type Porte = {
  /** Porte calme (mouvement réduit, petit appareil) : les battants s’effacent d’un bloc, rien ne pivote. */
  calme: boolean
  /** les battants grands ouverts, en degrés */
  angle: number
  battants: HTMLElement
  lames: Animee[]
  tringles: Animee[]
  levier: HTMLElement
  gauche: HTMLElement
  droite: HTMLElement
  scene: HTMLElement
  /** le mur, devant la baie : il avance avec elle */
  face: HTMLElement
  interieur: HTMLElement
  ombre: HTMLElement
  ombres: HTMLElement[]
  charnieres: HTMLElement[]
  palmes: HTMLElement
  vignette: HTMLElement
}

/** Les pièces de la porte que l’ouverture fait bouger, et le décalage de chaque lame (Doors.tsx : --pd, --d). */
export function pieces(racine: HTMLElement, d: Disposition, calme: boolean): Porte | null {
  const baie = racine.querySelector<HTMLElement>('.doors__bay--live')
  const q = (s: string, r: ParentNode = racine) => r.querySelector<HTMLElement>(s)
  if (!baie) return null
  const ms = (el: HTMLElement | null, k: string) => parseFloat(el?.style.getPropertyValue(k) ?? '') || 0
  // Les lames portent leurs variables en style en ligne (Doors.tsx : --i, --sh, --hi) : y écrire une rotation à chaque
  // image ferait recalculer, et repeindre, le bois texturé de chacune. Une animation en pause, dont on règle le temps,
  // les fait tourner sans toucher à leur style.
  const anime = (el: HTMLElement, de: string, a: string) => {
    const an = el.animate([{ transform: de }, { transform: a }], { duration: SURCOURSE * 1000, fill: 'both', easing: 'linear' })
    an.pause()
    an.currentTime = 0
    return an
  }
  const p = d.p
  const lames = (calme ? [] : [...baie.querySelectorAll<HTMLElement>('.doors__slat')]).map(el => {
    const a = ms(el, '--a')
    return { retard: (ms(el.parentElement, '--pd') + ms(el, '--d')) / 1000, an: anime(el, `rotateX(${18 + a}deg)`, `rotateX(${18 + a + SURCOURSE * 56}deg)`), t: 0 }
  })
  const tringles = (calme ? [] : [...baie.querySelectorAll<HTMLElement>('.doors__rod')]).map(el => ({
    retard: ms(el.parentElement, '--pd') / 1000,
    an: anime(el, `translate3d(0, 0, ${p * 0.31}px)`, `translate3d(0, ${SURCOURSE * p * -0.42}px, ${p * 0.31 + SURCOURSE * p * 0.41}px)`),
    t: 0,
  }))
  const battants = q('.doors__leaves', baie)
  const levier = q('.doors__leaf--r .doors__lever', baie)
  const gauche = q('.doors__leaf--l', baie)
  const droite = q('.doors__leaf--r', baie)
  const scene = q('.doors__scene')
  const face = q('.doors__face')
  const interieur = q('.doors__interior', baie)
  const ombre = q('.doors__cast', baie)
  const palmes = q('.doors__palms')
  const vignette = q('.doors__vignette')
  if (!battants || !levier || !gauche || !droite || !scene || !face || !interieur || !ombre || !palmes || !vignette) return null
  return { calme, angle: angleOuvert(d), battants, lames, tringles, levier, gauche, droite, scene, face, interieur, ombre, ombres: [...baie.querySelectorAll<HTMLElement>('.doors__shade')], charnieres: [...baie.querySelectorAll<HTMLElement>('.doors__hinge')], palmes, vignette }
}

export function ranger(porte: Porte | null) {
  for (const l of [...(porte?.lames ?? []), ...(porte?.tringles ?? [])]) l.an.cancel()
}

/**
 * La porte à l’instant u (0 : fermée ; 1 : on est entré). Chaque valeur est une transformation directe : une variable
 * héritée (--louver, --open) ferait recalculer et repeindre les pseudo-éléments texturés de chaque lame, à chaque image.
 * Rend l’ouverture des battants, et ce que l’on voit de la pièce : la taille de son mur du fond (1 : on y est), et ce
 * qu’on y lit. Entre les lames, un mur nu : un texte haché en tranches ne serait que du bruit.
 */
export function ouvrir(porte: Porte, d: Disposition, u: number): { g: number; mur: number; lisible: number } {
  if (porte.calme) {
    const g = DOUX(borne((u - 0.04) / 0.52))
    for (const el of [porte.battants, porte.interieur, porte.ombre, ...porte.charnieres]) ecrire(el, 'opacity', opacite(1 - g))
    return { g, mur: 1, lisible: 1 }
  }
  const t = u * DUREE
  const loquet = LOQUET(borne(t / 0.38))
  ecrire(porte.levier, 'transform', `rotate(${(loquet * 36).toFixed(2)}deg)`)
  for (const l of [...porte.lames, ...porte.tringles]) {
    const ct = Math.round(borne(LAMES(borne((t - 0.42 - l.retard) / 0.9)), 0, SURCOURSE) * 1000)
    if (ct !== l.t) l.an.currentTime = l.t = ct
  }
  const g = BATTANTS(borne((t - 1.44) / 1.7))
  const dr = BATTANTS(borne((t - 1.55) / 1.7))
  const z = (-loquet * d.p * 0.16).toFixed(2)
  ecrire(porte.gauche, 'transform', `translateZ(${z}px) rotateY(${(g * porte.angle).toFixed(2)}deg)`)
  ecrire(porte.droite, 'transform', `translateZ(${z}px) rotateY(${(-dr * porte.angle).toFixed(2)}deg)`)
  const k = POUSSEE(borne((t - 1.53) / 1.7)) * AVANCE
  for (const el of [porte.scene, porte.face]) ecrire(el, 'transform', `translateZ(${(k * d.persp).toFixed(1)}px)`)
  ecrire(porte.interieur, 'opacity', opacite(borne(1 - g * 1.5)))
  ecrire(porte.ombre, 'opacity', opacite(borne(1 - g * 5)))
  for (const o of porte.ombres) ecrire(o, 'opacity', opacite(g * 0.34))
  return { g, mur: (FOND - AVANCE) / (FOND - k), lisible: borne((g - 0.07) / 0.3) }
}

/** L’ombre des palmes et la vignette n’existent qu’à l’arrivée devant la porte, et s’en vont avec les battants. */
export function ambiance(porte: Porte, arrivee: number, jour: number, g: number) {
  const ombre = arrivee * jour * 0.2 * Math.max(0, 1 - g * 3)
  ecrire(porte.palmes, 'opacity', opacite(ombre))
  ecrire(porte.vignette, 'opacity', opacite(arrivee * Math.max(0, 1 - g * 2.2)))
  // les palmes ne se balancent que si on les voit : ailleurs, l’animation ferait redessiner la page pour rien
  const bouge = porte.palmes.firstElementChild as HTMLElement | null
  const etat = ombre > 0 ? 'running' : 'paused'
  if (bouge && bouge.style.animationPlayState !== etat) bouge.style.animationPlayState = etat
}

/**
 * Le bois et l’arête de chaque lame de la porte, figés en valeurs littérales. Leurs fonds sont écrits avec des variables
 * (persiennes.css : --i, --sh, --hi, --matiere) ; quand une lame tourne, Chrome recalcule ses pseudo-éléments, tient
 * un fond fait de variables pour changé, et repeint la lame à chaque image. Mêmes valeurs, figées : plus rien à repeindre.
 */
export function figerLames(racine: HTMLElement): HTMLStyleElement | null {
  const baie = racine.querySelector('.doors__bay--live')
  if (!baie) return null
  // tout ce que le raccourci background (et la place du pseudo-élément) tirent de variables
  const props = ['background-image', 'background-position', 'background-size', 'background-repeat', 'background-color', 'background-origin', 'background-clip', 'background-attachment', 'top', 'right', 'bottom', 'left', 'height']
  const regles: string[] = []
  baie.querySelectorAll<HTMLElement>('.doors__slat').forEach((el, i) => {
    el.dataset.lame = String(i)
    for (const pseudo of ['::before', '::after']) {
      const cs = getComputedStyle(el, pseudo)
      regles.push(`.seuil__facade .doors__slat[data-lame="${i}"]${pseudo}{${props.map(k => `${k}:${cs.getPropertyValue(k)} !important`).join(';')}}`)
    }
  })
  const st = document.createElement('style')
  st.dataset.lames = ''
  st.textContent = regles.join(String.fromCharCode(10))
  document.head.append(st)
  return st
}
