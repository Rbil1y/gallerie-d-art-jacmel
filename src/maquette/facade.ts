// Le double peint de la façade de la galerie : la texture de la maison dans la maquette, vue de loin.
// Il reprend mesure pour mesure persiennes.css (via lib/facade.ts), avec les mêmes matières. En approchant, la façade
// du DOM vient se poser exactement dessus, puis la remplace : l’œil ne doit pas voir le passage.
// Tout se dessine en px du cadre : x depuis l’axe de la porte, y depuis le haut du rez-de-chaussée.
import enduitUrl from '../assets/textures/enduit.webp'
import filHUrl from '../assets/textures/peinture-h.webp'
import filVUrl from '../assets/textures/peinture-v.webp'
import voluteUrl from '../assets/doors/imposte-volute.svg'
import soleilUrl from '../assets/doors/imposte-soleil.svg'
import lanterneUrl from '../assets/doors/lanterne.svg'
import vitreUrl from '../assets/doors/lanterne-vitre.svg'
import serrureUrl from '../assets/doors/plaque-serrure.svg'
import bequilleUrl from '../assets/doors/bequille.svg'
import { ETAGE, REZ, type Disposition } from '../lib/facade'

export type Lumiere = {
  /** --sun-day : 1 en plein jour, 0 la nuit */
  jour: number
  /** --sun-warm */
  chaud: number
  /** --sun-x : −1 soleil à droite → 1 soleil à gauche */
  sunX: number
  /** --light-rgb */
  rgb: [number, number, number]
  /** --shadow-x, --shadow-y, en px */
  ombreX: number
  ombreY: number
}
export type Textes = { main: string; script: string; small: string; rue: string }
export type Peinture = { albedo: HTMLCanvasElement; lumiere: HTMLCanvasElement }

type Images = Record<'enduit' | 'filH' | 'filV' | 'volute' | 'soleil' | 'lanterne' | 'vitre' | 'serrure' | 'bequille', HTMLImageElement>
let images: Promise<Images> | null = null
const charger = () =>
  (images ??= (async () => {
    const urls = { enduit: enduitUrl, filH: filHUrl, filV: filVUrl, volute: voluteUrl, soleil: soleilUrl, lanterne: lanterneUrl, vitre: vitreUrl, serrure: serrureUrl, bequille: bequilleUrl }
    const out = {} as Images
    await Promise.all(
      Object.entries(urls).map(async ([k, u]) => {
        const i = new Image()
        i.src = u
        await i.decode().catch(() => undefined)
        out[k as keyof Images] = i
      }),
    )
    return out
  })())

/** Les SVG tracés une fois, à une taille confortable pour la façade peinte. */
// (leur viewBox, et le facteur de tracé)
const TAILLES: [keyof Images, number, number, number][] = [
  ['volute', 60, 78, 3],
  ['soleil', 180, 78, 3],
  ['lanterne', 80, 150, 2.4],
  ['vitre', 80, 150, 2.4],
  ['serrure', 30, 130, 2],
  ['bequille', 90, 24, 2],
]
let traces_: Promise<Map<HTMLImageElement, ImageBitmap>> | null = null
const tracer = (im: Images) =>
  (traces_ ??= (async () => {
    const m = new Map<HTMLImageElement, ImageBitmap>()
    await Promise.all(
      TAILLES.map(async ([k, w, h, x]) => {
        // un SVG sans taille propre donne une image vide à createImageBitmap : on le trace d’abord sur un canevas
        const c = document.createElement('canvas')
        c.width = Math.round(w * x)
        c.height = Math.round(h * x)
        c.getContext('2d')!.drawImage(im[k], 0, 0, c.width, c.height)
        try {
          m.set(im[k], await createImageBitmap(c))
        } catch {
          /* le SVG sera dessiné tel quel */
        }
      }),
    )
    return m
  })())

/** Hasard déterministe (le même que Doors.tsx) : chaque lame garde ses défauts. */
const alea = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
const rgba = (c: string | number[], a: number) => (typeof c === 'string' ? c : `rgba(${c[0]},${c[1]},${c[2]},${a})`)

type Ctx = CanvasRenderingContext2D

export async function peindreFacade(d: Disposition, largeur: number, enterre: number, textes: Textes, lum: Lumiere, resolution: number): Promise<Peinture> {
  const im = await charger()
  const traces = await tracer(im)
  /** rend la main au navigateur entre deux parties du dessin : jamais une longue tâche d’un bloc */
  const souffle = () => new Promise<void>(r => setTimeout(r, 0))
  await Promise.all([
    document.fonts.load('900 40px "Besley Variable"'),
    document.fonts.load('italic 360 20px "Newsreader Variable"'),
    document.fonts.load('600 12px "Hanken Grotesk Variable"'),
    document.fonts.load('700 12px "Hanken Grotesk Variable"'),
  ]).catch(() => undefined)

  const W = Math.round(largeur * resolution)
  const H = Math.round((enterre + REZ + ETAGE) * resolution)
  const albedo = document.createElement('canvas')
  albedo.width = W
  albedo.height = H
  const lumiere = document.createElement('canvas')
  lumiere.width = W >> 1
  lumiere.height = H >> 1
  const k = REZ / d.h // mètres par px du cadre
  const f = k * resolution // px du canevas par px du cadre
  const a = albedo.getContext('2d', { alpha: false })!
  // les lampes de la nuit, sur fond noir : elles s’ajoutent à la façade (maquette/scene.ts)
  const e = lumiere.getContext('2d', { alpha: false })!
  e.fillStyle = '#000'
  e.fillRect(0, 0, lumiere.width, lumiere.height)
  a.setTransform(f, 0, 0, f, W / 2, ETAGE * resolution)
  e.setTransform(f / 2, 0, 0, f / 2, W / 4, (ETAGE * resolution) / 2)

  const { p, porteL, porteH, haut, ecart, s, l, h } = d
  const xMax = largeur / 2 / k
  const yToit = -ETAGE / k
  const yBas = h + enterre / k
  const jour = lum.jour
  const tuileEnduit = 40 * p
  const tuileBois = 30 * p

  // Un motif par image et par canevas, recalé avant chaque remplissage : en créer un par lame enverrait l’image au
  // processeur graphique des centaines de fois.
  const motifs = new Map<Ctx, Map<HTMLImageElement, CanvasPattern>>()
  const motif = (c: Ctx, img: HTMLImageElement, tuile: number, ox = 0, oy = 0) => {
    let parCtx = motifs.get(c)
    if (!parCtx) motifs.set(c, (parCtx = new Map()))
    let m = parCtx.get(img)
    if (!m) parCtx.set(img, (m = c.createPattern(img, 'repeat')!))
    const k_ = tuile / (img.naturalWidth || 1)
    m.setTransform(new DOMMatrix([k_, 0, 0, k_, ox, oy]))
    return m
  }
  // Les SVG (ferronnerie, béquilles, lanternes) sont tracés une fois, assez grands, en images prêtes à recopier :
  // un SVG redessiné est recalculé trait par trait à chaque fois.
  const svg = (img: HTMLImageElement) => traces.get(img) ?? img
  /** l’ombre de chaque lame sur la suivante : un dégradé d’une lame, répété au pas des lames */
  const motifLame = (arrets: [number, string][]) => {
    const t = document.createElement('canvas')
    t.width = 2
    t.height = 64
    const c = t.getContext('2d')!
    const g = c.createLinearGradient(0, 0, 0, 64)
    for (const [o, col] of arrets) g.addColorStop(o, col)
    c.fillStyle = g
    c.fillRect(0, 0, 2, 64)
    return a.createPattern(t, 'repeat')!
  }
  const LAME_PLATE = motifLame([
    [0, 'rgba(4,18,18,0.66)'],
    [0.09, 'rgba(4,18,18,0.34)'],
    [0.3, 'rgba(4,18,18,0.08)'],
    [0.44, 'rgba(4,18,18,0)'],
    [0.8, 'rgba(255,255,255,0.06)'],
    [0.91, 'rgba(255,255,255,0.2)'],
    [0.95, 'rgba(255,255,255,0.08)'],
    [1, 'rgba(0,0,0,0.34)'],
  ])
  const LAME_VIVE = motifLame([
    [0, 'rgba(3,16,16,0.82)'],
    [0.21, 'rgba(3,16,16,0.82)'],
    [0.25, 'rgba(3,16,16,0.66)'],
    [0.38, 'rgba(3,16,16,0.26)'],
    [0.52, 'rgba(3,16,16,0.06)'],
    [0.62, 'rgba(3,16,16,0)'],
    [0.84, 'rgba(255,255,255,0.07)'],
    [0.93, 'rgba(255,255,255,0.26)'],
    [0.96, 'rgba(255,255,255,0.12)'],
    [1, 'rgba(0,0,0,0.34)'],
  ])
  /** un dégradé vertical sur un rectangle, arrêts en fraction de sa hauteur */
  const vertical = (c: Ctx, x: number, y: number, w: number, hh: number, arrets: [number, string][]) => {
    const g = c.createLinearGradient(0, y, 0, y + hh)
    for (const [o, col] of arrets) g.addColorStop(Math.min(1, Math.max(0, o)), col)
    c.fillStyle = g
    c.fillRect(x, y, w, hh)
  }
  const horizontal = (c: Ctx, x: number, y: number, w: number, hh: number, arrets: [number, string][]) => {
    const g = c.createLinearGradient(x, 0, x + w, 0)
    for (const [o, col] of arrets) g.addColorStop(Math.min(1, Math.max(0, o)), col)
    c.fillStyle = g
    c.fillRect(x, y, w, hh)
  }
  /** une ombre portée de CSS (box-shadow), sous un rectangle : trois voiles décalés plutôt qu’un flou, bien plus coûteux */
  const ombreSous = (x: number, y: number, w: number, hh: number, dx: number, dy: number, flou: number, alpha: number) => {
    for (const k_ of [1, 0.6, 0.25]) {
      a.fillStyle = `rgba(26,17,8,${((alpha / 3) * (1.2 - k_ * 0.4)).toFixed(3)})`
      a.fillRect(x + dx - flou * k_, y + dy - flou * k_, w + flou * k_ * 2, hh + flou * k_ * 2)
    }
  }
  const alphaOmbre = 0.14 + jour * 0.3
  /** pierre enduite et badigeonnée (encadrements, bandeau) : l’enduit tel quel, sous un lait de chaux */
  const pierre = (c: Ctx, x: number, y: number, w: number, hh: number, ox: number, oy: number) => {
    c.fillStyle = motif(c, im.enduit, tuileEnduit, x + ox, y + oy)
    c.fillRect(x, y, w, hh)
    c.fillStyle = 'rgba(238,228,208,0.46)'
    c.fillRect(x, y, w, hh)
  }

  // ---------- le mur, du sol enterré à l’avant-toit ----------
  a.fillStyle = '#eedcb6'
  a.fillRect(-xMax, yToit, xMax * 2, yBas - yToit)
  // l’enduit part du bord gauche de la façade du DOM, comme son mur : les deux se raccordent grain pour grain
  a.globalCompositeOperation = 'multiply'
  a.fillStyle = motif(a, im.enduit, tuileEnduit, -d.demi, 0)
  a.fillRect(-xMax, yToit, xMax * 2, yBas - yToit)
  a.globalCompositeOperation = 'source-over'

  // la lumière du jour sur le rez-de-chaussée (mesurée sur le cadre, comme le mur du DOM)
  {
    a.save()
    a.beginPath()
    a.rect(-xMax, 0, xMax * 2, h)
    a.clip()
    a.translate(-lum.sunX * 0.34 * l, 0.06 * h)
    a.scale(0.85 * l, 0.75 * h)
    const g = a.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, rgba(lum.rgb, jour * 0.3))
    g.addColorStop(0.72, rgba(lum.rgb, 0))
    a.fillStyle = g
    a.fillRect(-4, -1, 8, 4)
    a.restore()
  }
  // l’ombre du bandeau sur le haut du rez-de-chaussée
  vertical(a, -xMax, 0, xMax * 2, 0.08 * h, [
    [0, 'rgba(24,16,8,0.42)'],
    [0.425, 'rgba(24,16,8,0.12)'],
    [1, 'rgba(24,16,8,0)'],
  ])
  // le soubassement, prolongé sous le sol
  {
    const y = 0.84 * h
    a.fillStyle = '#bba884'
    a.fillRect(-xMax, y, xMax * 2, yBas - y)
    a.globalCompositeOperation = 'multiply'
    a.fillStyle = motif(a, im.enduit, tuileEnduit, -d.demi - 310, y - 80)
    a.fillRect(-xMax, y, xMax * 2, yBas - y)
    a.globalCompositeOperation = 'source-over'
    vertical(a, -xMax, y, xMax * 2, h - y, [
      [0, 'rgba(36,26,16,0)'],
      [0.4, 'rgba(36,26,16,0.08)'],
      [1, 'rgba(36,26,16,0.58)'],
    ])
    a.fillStyle = 'rgba(36,26,16,0.58)'
    a.fillRect(-xMax, h, xMax * 2, yBas - h)
    const lig = 0.01 * h
    vertical(a, -xMax, y, xMax * 2, 0.016 * h, [
      [0, 'rgba(255,255,255,0.2)'],
      [lig / (0.016 * h) - 0.001, 'rgba(255,255,255,0.2)'],
      [lig / (0.016 * h), 'rgba(30,20,10,0.3)'],
      [1, 'rgba(30,20,10,0)'],
    ])
  }

  await souffle()
  // ---------- l’étage : bandeau, fenêtres à persiennes, avant-toit ----------
  const baies = [0]
  for (let i = 1; i < 6; i++) {
    const x = i * d.entraxe
    if (x + porteL / 2 + s + 0.35 / k > xMax) break
    baies.push(-x, x)
  }
  const bordBaies = Math.max(...baies) + porteL / 2 + s
  const ailes = xMax - bordBaies > 2.4 / k ? [-(bordBaies + xMax) / 2, (bordBaies + xMax) / 2] : []
  {
    const hb = 0.3 / k
    pierre(a, -xMax, -hb, xMax * 2, hb, -40, -420)
    vertical(a, -xMax, -hb, xMax * 2, hb, [
      [0, 'rgba(255,255,255,0.5)'],
      [0.3, 'rgba(255,255,255,0.08)'],
      [0.65, 'rgba(40,28,14,0.1)'],
      [1, 'rgba(40,28,14,0.4)'],
    ])
    const lf = porteL * 0.62
    const hf = 2.25 / k
    const yf = -(0.78 / k) - hf
    for (const x of [...baies, ...ailes]) fenetreEtage(x - lf / 2, yf, lf, hf)
    // l’avant-toit déborde : son ombre sur le haut du mur
    vertical(a, -xMax, yToit, xMax * 2, 0.5 / k, [
      [0, 'rgba(20,14,8,0.55)'],
      [0.35, 'rgba(20,14,8,0.18)'],
      [1, 'rgba(20,14,8,0)'],
    ])
  }

  // ---------- les baies du rez-de-chaussée ----------
  await souffle()
  for (const x of baies) {
    if (x === 0) continue
    baiePlate(x - porteL / 2, haut, porteL, porteH)
    await souffle()
  }
  baieVive()
  await souffle()

  // ---------- marches, enseigne, lanternes, plaque ----------
  marche(-porteL * 0.76, haut + porteH + 0.041 * h, porteL * 1.52, h - (haut + porteH + 0.041 * h))
  marche(-porteL * 0.62, haut + porteH, porteL * 1.24, 0.041 * h)
  enseigne()
  if (!d.etroite) {
    const xl = porteL / 2 + 2 * p + (ecart - 4 * p) / 2
    for (const sgn of [-1, 1]) lanterne(sgn * xl, 0.21 * h)
    plaque(-xl, 0.4 * h)
  }
  // (l’ombre des palmes n’existe qu’à l’arrivée, sur la façade du DOM : son double n’en a pas)
  return { albedo, lumiere }

  // ======================================================================================

  function fenetreEtage(x: number, y: number, w: number, hh: number) {
    const q = p * 0.8
    const se = q * 1.6
    // encadrement, corniche, appui
    ombreSous(x - se, y - se * 1.1, w + se * 2, hh + se * 1.1, lum.ombreX * 0.3, lum.ombreY * 0.36, 0.5 * p, alphaOmbre)
    pierre(a, x - se, y - se * 1.1, w + se * 2, hh + se * 1.1, -140, -220)
    horizontal(a, x - se, y - se * 1.1, w + se * 2, hh + se * 1.1, [
      [0, 'rgba(255,255,255,0.18)'],
      [0.03, 'rgba(255,255,255,0)'],
      [0.97, 'rgba(40,28,14,0)'],
      [1, 'rgba(40,28,14,0.2)'],
    ])
    ombreSous(x - se - 0.7 * q, y - se * 1.1 - 0.9 * q, w + se * 2 + 1.4 * q, 1.2 * q, lum.ombreX * 0.3, 0.42 * p, 0.4 * p, alphaOmbre)
    ombreSous(x - se - 0.5 * q, y + hh, w + se * 2 + q, 0.9 * q, lum.ombreX * 0.3, 0.42 * p, 0.4 * p, alphaOmbre)
    pierre(a, x - se - 0.7 * q, y - se * 1.1 - 0.9 * q, w + se * 2 + 1.4 * q, 1.2 * q, -40, -420)
    pierre(a, x - se - 0.5 * q, y + hh, w + se * 2 + q, 0.9 * q, -60, -700)
    vertical(a, x - se - 0.7 * q, y - se * 1.1 - 0.9 * q, w + se * 2 + 1.4 * q, 1.2 * q, [
      [0, 'rgba(255,255,255,0.5)'],
      [0.6, 'rgba(40,28,14,0.12)'],
      [1, 'rgba(40,28,14,0.42)'],
    ])
    // feuillure sombre, puis deux volets à lames
    a.fillStyle = '#6a5c45'
    a.fillRect(x, y, w, hh)
    const xi = x + q * 0.8
    const yi = y + q * 0.8
    const wi = w - q * 1.6
    const hi = hh - q * 1.6
    a.fillStyle = '#17110c'
    a.fillRect(xi, yi, wi, hi)
    const lv = wi / 2
    for (const [i, vx] of [
      [0, xi],
      [1, xi + lv],
    ] as [number, number][]) {
      cadreVolet(vx, yi, lv, hi, q, 31 + i * 17 + Math.round(x))
    }
    // nuit : un peu de lampe entre les lames d’une fenêtre sur deux
    if (Math.round(x / w) % 2 === 0) {
      e.fillStyle = 'rgba(255,196,120,0.55)'
      for (let yy = yi + q * 1.4; yy < yi + hi - q; yy += q) e.fillRect(xi + q, yy, wi - q * 2, q * 0.22)
    }
    // la vitre de l’imposte n’existe pas ici ; l’ombre du linteau, si le soleil est là
    castOmbre(x, y, w, hh, q)
  }

  function cadreVolet(x: number, y: number, w: number, hh: number, q: number, graine: number) {
    // un volet de fenêtre : montants, traverses, une seule grille de lames
    a.fillStyle = motif(a, im.filV, tuileBois, -90 - graine * 7, -400)
    a.fillRect(x, y, w, hh)
    const bord = q * 1.3
    lames(x + bord, y + bord, w - bord * 2, hh - bord * 2, q, graine, false)
    a.fillStyle = motif(a, im.filH, tuileBois, -60 - graine * 3, -480)
    a.fillRect(x + bord, y, w - bord * 2, bord)
    a.fillRect(x + bord, y + hh - bord, w - bord * 2, bord)
    vertical(a, x, y, w, hh, [
      [0, 'rgba(255,255,255,0.08)'],
      [0.5, 'rgba(0,0,0,0)'],
      [1, 'rgba(0,0,0,0.2)'],
    ])
    a.fillStyle = 'rgba(4,16,16,0.5)'
    a.fillRect(x + w - 0.12 * q, y, 0.12 * q, hh)
  }

  /** un panneau de lames (persiennes.css : --ombre-lame), en quatre passes : le bois, sa teinte, l’ombre de chaque lame
   *  sur la suivante répétée au pas des lames, puis les défauts propres à chacune */
  function lames(x: number, y: number, w: number, hh: number, q: number, graine: number, vives: boolean) {
    const n = Math.max(1, Math.round(hh / q))
    const hl = hh / n
    a.fillStyle = motif(a, im.filH, tuileBois, x - graine * 137, y - graine * 61)
    a.fillRect(x, y, w, hh)
    a.fillStyle = 'rgba(42,128,122,0.2)'
    a.fillRect(x, y, w, hh)
    const m = vives ? LAME_VIVE : LAME_PLATE
    m.setTransform(new DOMMatrix([1, 0, 0, hl / 64, 0, y]))
    a.fillStyle = m
    a.fillRect(x, y, w, hh)
    for (let i = 0; i < n; i++) {
      const kk = i + graine
      const yy = y + i * hl
      const v = alea(kk + 0.75) * 0.07 - alea(kk + 0.25) * 0.14
      a.fillStyle = v > 0 ? `rgba(255,255,255,${v.toFixed(3)})` : `rgba(0,0,0,${(-v).toFixed(3)})`
      a.fillRect(x, yy, w, hl)
    }
  }

  /** l’ombre du linteau et du tableau sur la menuiserie (persiennes.css : .doors__cast) */
  function castOmbre(x: number, y: number, w: number, hh: number, q: number) {
    if (jour < 0.02) return
    const col = `rgba(8,10,14,${(jour * 0.58).toFixed(3)})`
    const dy = Math.max(0, lum.ombreY * 2.3) + q * 0.6
    vertical(a, x, y, w, dy, [
      [0, col],
      [1, 'rgba(8,10,14,0)'],
    ])
    const dx = Math.abs(lum.ombreX) * 1.6 + q * 0.6
    if (lum.ombreX >= 0)
      horizontal(a, x, y, dx, hh, [
        [0, col],
        [1, 'rgba(8,10,14,0)'],
      ])
    else
      horizontal(a, x + w - dx, y, dx, hh, [
        [0, 'rgba(8,10,14,0)'],
        [1, col],
      ])
  }

  /** l’encadrement de pierre d’une baie, sa corniche et sa clef */
  function encadrement(x: number, y: number, w: number, hh: number, q: number) {
    const se = q * 2
    const ex = x - se
    const ey = y - se * 1.2
    const ew = w + se * 2
    const eh = hh + se * 1.2
    ombreSous(ex, ey, ew, eh, lum.ombreX * 0.3, lum.ombreY * 0.36, 0.5 * q, alphaOmbre)
    pierre(a, ex, ey, ew, eh, -140, -220)
    horizontal(a, ex, ey, ew, eh, [
      [0, 'rgba(255,255,255,0.18)'],
      [0.03, 'rgba(255,255,255,0)'],
      [0.97, 'rgba(40,28,14,0)'],
      [1, 'rgba(40,28,14,0.2)'],
    ])
    a.strokeStyle = 'rgba(60,46,28,0.42)'
    a.lineWidth = 1 / Math.max(f, 0.001) // un px d’écran à l’arrivée : ici, presque rien
    a.strokeRect(ex, ey, ew, eh)
    // corniche
    ombreSous(ex - 0.8 * q, ey - 0.9 * q, ew + 1.6 * q, 1.25 * q, lum.ombreX * 0.3, 0.42 * q, 0.4 * q, alphaOmbre)
    pierre(a, ex - 0.8 * q, ey - 0.9 * q, ew + 1.6 * q, 1.25 * q, -40, -420)
    vertical(a, ex - 0.8 * q, ey - 0.9 * q, ew + 1.6 * q, 1.25 * q, [
      [0, 'rgba(255,255,255,0.55)'],
      [0.26, 'rgba(255,255,255,0.1)'],
      [0.62, 'rgba(40,28,14,0.12)'],
      [1, 'rgba(40,28,14,0.42)'],
    ])
    // clef
    const kw = 3.6 * q
    const kh = 2.5 * q
    const kx = -kw / 2 + x + w / 2
    const ky = ey + 0.1 * q
    a.save()
    a.beginPath()
    a.moveTo(kx, ky)
    a.lineTo(kx + kw, ky)
    a.lineTo(kx + kw * 0.8, ky + kh)
    a.lineTo(kx + kw * 0.2, ky + kh)
    a.closePath()
    a.clip()
    pierre(a, kx, ky, kw, kh, -520, -90)
    horizontal(a, kx, ky, kw, kh, [
      [0, 'rgba(255,255,255,0.3)'],
      [0.42, 'rgba(255,255,255,0)'],
      [1, 'rgba(40,28,14,0.24)'],
    ])
    a.restore()
  }

  /** dormant, imposte vitrée en fer forgé, charnières et battants (persiennes.css : Menuiserie) */
  function menuiserie(x: number, y: number, w: number, q: number, vive: boolean) {
    // battants
    const lx = x + 1.2 * q
    const ly = y + 7.7 * q
    const lw = (w - 2.4 * q) / 2
    const lh = 34.4 * q
    a.fillStyle = '#17110c'
    a.fillRect(lx, ly, lw * 2, lh)
    for (const cote of ['l', 'r'] as const) battant(cote === 'l' ? lx : lx + lw, ly, lw, q, cote, vive)
    // dormant
    const creme = (xx: number, yy: number, ww: number, hh: number, vertical_: boolean, ox: number, oy: number) => {
      a.fillStyle = motif(a, vertical_ ? im.filV : im.filH, tuileBois, ox, oy)
      a.fillRect(xx, yy, ww, hh)
      a.fillStyle = 'rgba(238,228,208,0.87)'
      a.fillRect(xx, yy, ww, hh)
      const arrets: [number, string][] = [
        [0, 'rgba(255,255,255,0.3)'],
        [vertical_ ? 0.2 : 0.22, 'rgba(255,255,255,0)'],
        [vertical_ ? 0.76 : 0.74, 'rgba(30,22,12,0)'],
        [1, vertical_ ? 'rgba(30,22,12,0.36)' : 'rgba(30,22,12,0.34)'],
      ]
      if (vertical_) horizontal(a, xx, yy, ww, hh, arrets)
      else vertical(a, xx, yy, ww, hh, arrets)
    }
    creme(x, y, w, 1.2 * q, false, -30, -340)
    // imposte : la vitre, les volutes, le soleil
    const ix = x + 1.2 * q
    const iy = y + 1.2 * q
    const iw = w - 2.4 * q
    const ih = 5.2 * q
    vitre(a, ix, iy, iw, ih, false)
    vitre(e, ix, iy, iw, ih, true)
    for (const c of [a, e]) {
      c.save()
      c.beginPath()
      c.rect(ix, iy, iw, ih)
      c.clip()
      const tv = ih * (60 / 78)
      const n = Math.ceil(iw / tv / 2) + 1
      for (let i = -n; i <= n; i++) c.drawImage(svg(im.volute), ix + iw / 2 - tv / 2 + i * tv, iy, tv, ih)
      const sw = ih * (180 / 78)
      vitre(c, ix + iw / 2 - sw / 2, iy, sw, ih, c === e)
      c.drawImage(svg(im.soleil), ix + iw / 2 - sw / 2, iy, sw, ih)
      c.restore()
    }
    vertical(a, ix, iy, iw, ih * 0.25, [
      [0, 'rgba(8,10,14,0.42)'],
      [1, 'rgba(8,10,14,0)'],
    ])
    creme(x, y + 6.4 * q, w, 1.3 * q, false, -30, -340)
    vertical(a, x, y + 7.7 * q, w, 0.6 * q, [
      [0, 'rgba(8,10,14,0.46)'],
      [1, 'rgba(8,10,14,0)'],
    ])
    creme(x, y, 1.2 * q, 42.5 * q, true, -190, -80)
    creme(x + w - 1.2 * q, y, 1.2 * q, 42.5 * q, true, -190, -80)
    creme(x, y + 42.1 * q, w, 0.4 * q, false, -30, -340)
    // charnières
    for (const yy of [8.9, 23.7, 37.1])
      for (const xx of [x + 0.96 * q, x + w - 0.96 * q - 0.52 * q]) {
        horizontal(a, xx, y + yy * q, 0.52 * q, 3.1 * q, [
          [0, '#14120f'],
          [0.26, '#4f4a42'],
          [0.4, '#8d877b'],
          [0.66, '#2c2925'],
          [1, '#0d0c0a'],
        ])
      }
  }

  function battant(x: number, y: number, w: number, q: number, cote: 'l' | 'r', vive: boolean) {
    const graine = cote === 'l' ? 11 : 47
    const stH = 1.6 * q
    const stM = 1.95 * q
    const insL = cote === 'l' ? stH : stM
    const insR = cote === 'l' ? stM : stH
    const px = x + insL
    const pw = w - insL - insR
    // lames, haut puis bas, avec leur tringle
    for (const [top, n, depuis] of [
      [1.6, 15, 0],
      [18.8, 7, 15],
    ] as [number, number, number][]) {
      lames(px, y + top * q, pw, n * q, q, depuis + graine, vive)
      horizontal(a, px + pw / 2 - 0.21 * q, y + (top + 0.5) * q, 0.42 * q, (n - 1) * q, [
        [0, 'rgba(255,255,255,0.22)'],
        [0.42, 'rgba(46,140,134,0.9)'],
        [1, 'rgba(0,0,0,0.32)'],
      ])
      // moulure : face haute dans l’ombre, face basse au soleil
      const b = 0.26 * q
      a.fillStyle = '#1b5c58'
      a.fillRect(px, y + top * q, pw, b)
      a.fillStyle = '#46a59d'
      a.fillRect(px, y + (top + n) * q - b, pw, b)
      a.fillStyle = '#2e8c86'
      a.fillRect(px, y + top * q, b, n * q)
      a.fillStyle = '#266f6a'
      a.fillRect(px + pw - b, y + top * q, b, n * q)
      vertical(a, px, y + top * q, pw, 0.9 * q, [
        [0, 'rgba(3,14,14,0.62)'],
        [1, 'rgba(3,14,14,0)'],
      ])
    }
    // montants
    const montant = (mx: number, mw: number, gx: number, gy: number) => {
      a.fillStyle = motif(a, im.filV, tuileBois, gx - (cote === 'r' ? 260 : 0), gy - (cote === 'r' ? 170 : 0))
      a.fillRect(mx, y, mw, 34.4 * q)
      horizontal(a, mx, y, mw, 34.4 * q, [
        [0, 'rgba(255,255,255,0.17)'],
        [0.07, 'rgba(255,255,255,0.03)'],
        [0.9, 'rgba(0,0,0,0)'],
        [1, 'rgba(0,0,0,0.26)'],
      ])
    }
    if (cote === 'l') {
      montant(x, stH, -90, -400)
      montant(x + w - stM, stM, -420, -130)
    } else {
      montant(x, stM, -420, -130)
      montant(x + w - stH, stH, -90, -400)
    }
    // traverses
    for (const [top, hh, gx, gy] of [
      [0, 1.6, -60, -480],
      [16.6, 2.2, -340, -95],
      [25.8, 1, -510, -250],
      [32.4, 2, -150, -555],
    ] as [number, number, number, number][]) {
      a.fillStyle = motif(a, im.filH, tuileBois, gx, gy)
      a.fillRect(px, y + top * q, pw, hh * q)
      vertical(a, px, y + top * q, pw, hh * q, [
        [0, 'rgba(255,255,255,0.12)'],
        [0.14, 'rgba(255,255,255,0)'],
        [0.84, 'rgba(0,0,0,0)'],
        [1, top > 30 ? 'rgba(24,16,8,0.42)' : 'rgba(0,0,0,0.26)'],
      ])
    }
    // panneau à plate-bande
    {
      const ry = y + 26.8 * q
      const rh = 5.6 * q
      a.fillStyle = motif(a, im.filH, tuileBois, cote === 'l' ? -230 : -470, cote === 'l' ? -300 : -60)
      a.fillRect(px, ry, pw, rh)
      const b = 1.05 * q
      a.fillStyle = 'rgba(255,255,255,0.17)'
      a.fillRect(px, ry, pw, b)
      a.fillStyle = 'rgba(0,0,0,0.36)'
      a.fillRect(px, ry + rh - b, pw, b)
      a.fillStyle = 'rgba(0,0,0,0.14)'
      a.fillRect(px + pw - b, ry + b, b, rh - b * 2)
      a.fillStyle = 'rgba(255,255,255,0.05)'
      a.fillRect(px, ry + b, b, rh - b * 2)
      a.strokeStyle = '#1b5c58'
      a.lineWidth = 0.14 * q
      a.strokeRect(px, ry, pw, rh)
    }
    // quincaillerie
    a.save()
    const plx = cote === 'l' ? x + w - 0.725 * q - 1.05 * q : x + 0.725 * q
    a.drawImage(svg(im.serrure), plx, y + 15.42 * q, 1.05 * q, 4.55 * q)
    if (cote === 'l') {
      a.translate(x + w - 0.77 * q, y + 16.53 * q)
      a.scale(-1, 1)
      a.drawImage(svg(im.bequille), 0, 0, 3.6 * q, 0.96 * q)
    } else a.drawImage(svg(im.bequille), x + 0.77 * q, y + 16.53 * q, 3.6 * q, 0.96 * q)
    a.restore()
    if (cote === 'r') {
      // couvre-joint
      horizontal(a, x - 0.55 * q, y, 1.1 * q, 34.4 * q, [
        [0, 'rgba(4,16,16,0.6)'],
        [0.22, 'rgba(70,165,157,0.9)'],
        [0.4, 'rgba(90,180,170,0.9)'],
        [0.62, 'rgba(46,140,134,0.9)'],
        [1, 'rgba(4,16,16,0.7)'],
      ])
    }
    // nuit : la lampe de la galerie, entre les lames de la porte
    if (vive) {
      e.fillStyle = 'rgba(255,200,130,0.62)'
      for (const [top, n] of [
        [1.6, 15],
        [18.8, 7],
      ] as [number, number][])
        for (let i = 1; i < n; i++) e.fillRect(px, y + (top + i) * q - 0.12 * q, pw, 0.24 * q)
    }
  }

  /** la vitre de l’imposte (persiennes.css : --vitre), de jour ou allumée */
  function vitre(c: Ctx, x: number, y: number, w: number, hh: number, nuit: boolean) {
    c.save()
    c.beginPath()
    c.rect(x, y, w, hh)
    c.clip()
    if (nuit) {
      c.translate(x + w / 2, y + hh)
      c.scale(w * 0.6, hh * 1.2)
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, '#ffdca0')
      g.addColorStop(0.56, '#eaa654')
      g.addColorStop(1, '#9c5f28')
      c.fillStyle = g
      c.fillRect(-2, -2, 4, 4)
    } else {
      const g = c.createLinearGradient(0, y, 0, y + hh)
      g.addColorStop(0, '#a9c0c6')
      g.addColorStop(0.44, '#71909b')
      g.addColorStop(1, '#3f525e')
      c.fillStyle = g
      c.fillRect(x, y, w, hh)
    }
    c.restore()
  }

  function baiePlate(x: number, y: number, w: number, hh: number) {
    const q = hh / 44.5
    encadrement(x, y, w, hh, q)
    // l’ébrasement, peint
    a.fillStyle = '#6a5c45'
    a.fillRect(x, y, w, q)
    a.fillStyle = '#dacfba'
    a.fillRect(x, y + hh - q, w, q)
    a.fillStyle = '#85765b'
    a.fillRect(x, y + q, q, hh - 2 * q)
    a.fillStyle = '#c2b394'
    a.fillRect(x + w - q, y + q, q, hh - 2 * q)
    menuiserie(x + q, y + q, w - 2 * q, q, false)
    castOmbre(x + q, y + q, w - 2 * q, hh - 2 * q, q)
  }

  /** la porte du milieu, vue de face à l’arrivée : son ébrasement en perspective, sa menuiserie en retrait */
  function baieVive() {
    const x = -porteL / 2
    const y = haut
    const w = porteL
    const hh = porteH
    encadrement(x, y, w, hh, p)
    const prof = 4.4 * p
    const persp = d.persp
    const oeil = h / 2
    // le fond de la baie, rapetissé par la profondeur autour de l’œil (au centre du cadre)
    const r = persp / (persp + prof)
    const fx = x * r
    const fy = oeil + (y - oeil) * r
    const fw = w * r
    const fh = hh * r
    // ébrasement : quatre trapèzes, du bord de la baie au fond
    const tra = (pts: number[][], fond: number, dir: [number, number, number, number]) => {
      a.save()
      a.beginPath()
      a.moveTo(pts[0][0], pts[0][1])
      for (const q of pts.slice(1)) a.lineTo(q[0], q[1])
      a.closePath()
      a.clip()
      const bx = Math.min(...pts.map(q => q[0]))
      const by = Math.min(...pts.map(q => q[1]))
      const bw = Math.max(...pts.map(q => q[0])) - bx
      const bh = Math.max(...pts.map(q => q[1])) - by
      a.fillStyle = '#efe4cd'
      a.fillRect(bx, by, bw, bh)
      a.globalCompositeOperation = 'multiply'
      a.fillStyle = motif(a, im.enduit, tuileEnduit, bx - 200, by - 120)
      a.fillRect(bx, by, bw, bh)
      a.globalCompositeOperation = 'source-over'
      a.fillStyle = `rgba(14,9,4,${fond})`
      a.fillRect(bx, by, bw, bh)
      const g = a.createLinearGradient(dir[0], dir[1], dir[2], dir[3])
      g.addColorStop(0, 'rgba(14,9,4,0)')
      g.addColorStop(1, 'rgba(14,9,4,0.32)')
      a.fillStyle = g
      a.fillRect(bx, by, bw, bh)
      a.restore()
    }
    tra([[x, y], [x + w, y], [fx + fw, fy], [fx, fy]], 0.5, [0, y, 0, fy])
    tra([[x, y + hh], [x + w, y + hh], [fx + fw, fy + fh], [fx, fy + fh]], 0.04, [0, y + hh, 0, fy + fh])
    tra([[x, y], [fx, fy], [fx, fy + fh], [x, y + hh]], 0.34 + lum.sunX * 0.22, [x, 0, fx, 0])
    tra([[x + w, y], [fx + fw, fy], [fx + fw, fy + fh], [x + w, y + hh]], 0.34 - lum.sunX * 0.22, [x + w, 0, fx + fw, 0])
    menuiserie(fx, fy, fw, p * r, true)
    castOmbre(fx, fy, fw, fh, p * r)
  }

  function marche(x: number, y: number, w: number, hh: number) {
    ombreSous(x, y, w, hh, lum.ombreX * 0.3, 0, 0.6 * p, 0.26)
    a.fillStyle = motif(a, im.enduit, tuileEnduit, x - 60, y - 700)
    a.fillRect(x, y, w, hh)
    a.fillStyle = 'rgba(200,190,170,0.5)'
    a.fillRect(x, y, w, hh)
    vertical(a, x, y, w, hh, [
      [0, 'rgba(255,255,255,0.2)'],
      [0.44, 'rgba(255,255,255,0)'],
      [0.4401, 'rgba(255,255,255,0.36)'],
      [0.47, 'rgba(255,255,255,0.36)'],
      [0.4701, 'rgba(26,18,10,0.3)'],
      [1, 'rgba(26,18,10,0.5)'],
    ])
    a.strokeStyle = 'rgba(40,30,20,0.3)'
    a.lineWidth = 1 / f
    a.strokeRect(x, y, w, hh)
  }

  function enseigne() {
    const bw = Math.min(0.94 * l, porteL * 1.2)
    const bh = 0.122 * h
    const bx = -bw / 2
    const by = 0.017 * h
    ombreSous(bx, by, bw, bh, lum.ombreX * 0.4, 0.5 * p + lum.ombreY * 0.3, 0.55 * p, 0.2 + jour * 0.34)
    a.fillStyle = motif(a, im.filH, tuileBois, bx - 80, by - 210)
    a.fillRect(bx, by, bw, bh)
    a.fillStyle = 'rgba(11,42,40,0.68)'
    a.fillRect(bx, by, bw, bh)
    a.fillStyle = 'rgba(0,0,0,0.44)'
    for (const t of [1 / 3, 2 / 3]) a.fillRect(bx, by + bh * t - 1 / f, bw, 1 / f)
    vertical(a, bx, by, bw, bh, [
      [0, 'rgba(255,255,255,0.08)'],
      [0.18, 'rgba(255,255,255,0)'],
      [0.82, 'rgba(0,0,0,0)'],
      [1, 'rgba(0,0,0,0.26)'],
    ])
    a.strokeStyle = '#2e8c86'
    a.lineWidth = 0.32 * p
    a.strokeRect(bx + 0.16 * p, by + 0.16 * p, bw - 0.32 * p, bh - 0.32 * p)
    a.strokeStyle = 'rgba(12,26,24,0.7)'
    a.lineWidth = 1 / f
    a.strokeRect(bx, by, bw, bh)
    a.strokeStyle = 'rgba(243,235,220,0.34)'
    a.strokeRect(bx + 0.42 * p, by + 0.42 * p, bw - 0.84 * p, bh - 0.84 * p)
    // la moulure du haut
    a.fillStyle = 'rgba(0,0,0,0.35)'
    a.fillRect(bx - 0.5 * p, by + 0.1 * p, bw + p, 1.5 / f)
    vertical(a, bx - 0.5 * p, by - 0.34 * p, bw + p, 0.44 * p, [
      [0, '#46a59d'],
      [0.56, '#2e8c86'],
      [1, '#1b5c58'],
    ])
    // les lettres peintes
    const chars = [...textes.main].length
    const em = Math.min((bw * 0.84) / chars / 0.78, 0.049 * h)
    const hMain = em
    const hScript = em * 0.5 * 1.05
    const pSmall = Math.max(9, em * 0.21)
    const hSmall = pSmall * 1.3
    const gap = em * 0.12
    const total = hMain + gap + hScript + gap + hSmall
    let yy = by + bh / 2 - total / 2
    a.textAlign = 'center'
    a.textBaseline = 'middle'
    a.font = `900 ${em}px "Besley Variable", Rockwell, Georgia, serif`
    a.letterSpacing = `${(em * 0.07).toFixed(2)}px`
    const main = textes.main.toLocaleUpperCase('fr')
    const cy = yy + hMain / 2 + em * 0.04
    // la lettre décalée de son ombre, comme le pinceau du peintre d’enseignes
    a.fillStyle = 'rgba(0,0,0,0.42)'
    a.fillText(main, em * 0.06, cy + em * 0.09)
    a.fillStyle = '#7c5620'
    a.fillText(main, em * 0.044, cy + em * 0.06)
    a.fillStyle = '#c48f3f'
    a.fillText(main, em * 0.022, cy + em * 0.03)
    a.fillStyle = '#f3ebdc'
    a.fillText(main, 0, cy)
    yy += hMain + gap
    a.letterSpacing = '0px'
    a.font = `italic 360 ${em * 0.5}px "Newsreader Variable", Georgia, serif`
    a.fillText(textes.script, 0, yy + hScript / 2)
    yy += hScript + gap
    a.font = `600 ${pSmall}px "Hanken Grotesk Variable", system-ui, sans-serif`
    a.letterSpacing = `${(pSmall * 0.16).toFixed(2)}px`
    a.globalAlpha = 0.86
    a.fillText(textes.small.toLocaleUpperCase('fr'), 0, yy + hSmall / 2)
    a.globalAlpha = 1
    a.letterSpacing = '0px'
  }

  function lanterne(cx: number, top: number) {
    const lw = 3.7 * p
    const lh = 6.94 * p
    const x = cx - lw / 2
    // son ombre sur le mur : la même ferronnerie, sombre et décalée
    if (jour > 0.02) {
      a.save()
      a.globalAlpha = jour * 0.35
      a.filter = 'brightness(0)'
      a.drawImage(svg(im.lanterne), x + lum.ombreX * 0.26, top + lum.ombreY * 0.3, lw, lh)
      a.restore()
    }
    a.drawImage(svg(im.lanterne), x, top, lw, lh)
    // la nuit : la vitre allumée, puis la ferronnerie par-dessus, et le halo sur le mur
    e.drawImage(svg(im.vitre), x, top, lw, lh)
    e.drawImage(svg(im.lanterne), x, top, lw, lh)
    const gy = top + lh * 0.56
    const g = e.createRadialGradient(cx, gy, 0, cx, gy, 23 * p)
    g.addColorStop(0, 'rgba(255,206,132,0.5)')
    g.addColorStop(0.34, 'rgba(255,186,104,0.2)')
    g.addColorStop(0.66, 'rgba(255,176,92,0.06)')
    g.addColorStop(1, 'rgba(255,176,92,0)')
    e.fillStyle = g
    e.fillRect(cx - 23 * p, gy - 23 * p, 46 * p, 46 * p)
  }

  function plaque(cx: number, top: number) {
    const fs = 0.82 * p
    a.font = `700 ${fs}px "Hanken Grotesk Variable", system-ui, sans-serif`
    a.letterSpacing = `${(fs * 0.06).toFixed(2)}px`
    const nom = textes.rue.replace(/^Rue\s+/i, '').toLocaleUpperCase('fr')
    const tw = a.measureText(nom).width
    const pw = tw + 1.6 * p
    const ph = fs * 1.05 * (1 + 0.68) + 0.84 * p
    const x = cx - pw / 2
    ombreSous(x, top, pw, ph, lum.ombreX * 0.14, lum.ombreY * 0.16, 0.22 * p, alphaOmbre)
    a.fillStyle = '#1d2a5e'
    a.beginPath()
    a.roundRect(x, top, pw, ph, 0.22 * p)
    a.fill()
    const g = a.createLinearGradient(x, top, x + pw * 0.4, top + ph)
    g.addColorStop(0, 'rgba(255,255,255,0.18)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    a.fillStyle = g
    a.fill()
    a.strokeStyle = '#f3efe4'
    a.lineWidth = 0.09 * p
    a.strokeRect(x + 0.12 * p, top + 0.12 * p, pw - 0.24 * p, ph - 0.24 * p)
    a.fillStyle = '#f3efe4'
    a.textAlign = 'center'
    a.textBaseline = 'middle'
    const y1 = top + 0.42 * p + fs * 0.68 * 1.05 * 0.5
    a.font = `700 ${fs * 0.68}px "Hanken Grotesk Variable", system-ui, sans-serif`
    a.letterSpacing = `${(fs * 0.68 * 0.2).toFixed(2)}px`
    a.globalAlpha = 0.9
    a.fillText('RUE', cx, y1)
    a.globalAlpha = 1
    a.font = `700 ${fs}px "Hanken Grotesk Variable", system-ui, sans-serif`
    a.letterSpacing = `${(fs * 0.06).toFixed(2)}px`
    a.fillText(nom, cx, y1 + fs * 0.68 * 1.05 * 0.5 + fs * 1.05 * 0.5)
    a.letterSpacing = '0px'
  }
}
