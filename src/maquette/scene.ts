// La maquette 3D du centre-ville de Jacmel, construite en direct d’après les données cuites
// (scripts/maquette/construire.mjs) : chaque maison à sa vraie place, avec sa vraie forme.
// La galerie y a sa vraie façade : de loin, son double peint (maquette/facade.ts) ; de près, la façade du DOM
// (components/Doors) que la caméra vient poser exactement dessus, jusqu’à ce qu’elle remplisse l’écran.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { ETAGE, REZ, disposition, type Disposition } from '../lib/facade'
import { lireDonnees, lireTexture, type NomTexture } from './actifs'
import { peindreFacade, type Lumiere, type Textes } from './facade'

type P2 = [number, number]
/** tp : toit-terrasse imposé ; mc : couleur des murs ; tc : couleur de la tôle ; fo : forme particulière (scripts/maquette/corrections.json) */
type Maison = { p: P2[]; c: P2; s: number; e: number; r: number; n: number; t: number; f: number[]; id: number; g?: number; tp?: number; mc?: string; tc?: string; fo?: string }
type Donnees = {
  B: number
  SMAX: number
  GR: number
  relief: number[]
  maisons: Maison[]
  arbres: [number, number, number, number][]
  palmiers: [number, number, number, number][]
  canots: [number, number, number, number, number][]
  vehicules: [number, number, number, number][]
  wharf: P2[][]
  clotures: { p: P2[]; h: number; c: number }[]
  gens: [number, number, number][]
  poteaux: P2[][]
  angle: number
  galerie: P2
}
type V = [number, number, number]
type C = [number, number, number]

const hache = (a: number, b = 0) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return x - Math.floor(x)
}
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const lin = (h: string): C => {
  const c = new THREE.Color(h)
  return [c.r, c.g, c.b]
}
const BLANC: C = [1, 1, 1]
const fois = (c: C, k: number): C => [c[0] * k, c[1] * k, c[2] * k]

/** Un lot de triangles partageant un matériau. */
class Lot {
  p: number[] = []
  n: number[] = []
  uv: number[] = []
  c: number[] = []
  tri(a: V, b: V, c: V, ua: P2, ub: P2, uc: P2, ca: C, cb: C, cc: C, n?: V) {
    const g = cross(sub(b, a), sub(c, a))
    const nn = n ?? norm(g)
    if (n && dot(g, n) < 0) {
      ;[b, c] = [c, b]
      ;[ub, uc] = [uc, ub]
      ;[cb, cc] = [cc, cb]
    }
    for (const [q, u, k] of [
      [a, ua, ca],
      [b, ub, cb],
      [c, uc, cc],
    ] as [V, P2, C][]) {
      this.p.push(q[0], q[1], q[2])
      this.n.push(nn[0], nn[1], nn[2])
      this.uv.push(u[0], u[1])
      this.c.push(k[0], k[1], k[2])
    }
  }
  /** a et b en bas, c et d en haut ; uv = [u0, v0, u1, v1]. */
  quad(a: V, b: V, c: V, d: V, n: V, uv: [number, number, number, number], col: C, colHaut: C = col) {
    const [u0, v0, u1, v1] = uv
    this.tri(a, b, c, [u0, v0], [u1, v0], [u1, v1], col, col, colHaut, n)
    this.tri(a, c, d, [u0, v0], [u1, v1], [u0, v1], col, colHaut, colHaut, n)
  }
  /** Parallélépipède tourné autour de y. */
  boite(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, ang: number, col: C, colBas: C = col) {
    const c = Math.cos(ang)
    const s = Math.sin(ang)
    const P = (a: number, b: number, y: number): V => [cx + a * c - b * s, y, cz + a * s + b * c]
    const a = sx / 2
    const b = sz / 2
    const y0 = cy - sy / 2
    const y1 = cy + sy / 2
    const uv: [number, number, number, number] = [0, 0, 1, 1]
    const N = (x: number, z: number): V => [x * c - z * s, 0, x * s + z * c]
    this.quad(P(-a, -b, y0), P(a, -b, y0), P(a, -b, y1), P(-a, -b, y1), N(0, -1), uv, colBas, col)
    this.quad(P(a, b, y0), P(-a, b, y0), P(-a, b, y1), P(a, b, y1), N(0, 1), uv, colBas, col)
    this.quad(P(a, -b, y0), P(a, b, y0), P(a, b, y1), P(a, -b, y1), N(1, 0), uv, colBas, col)
    this.quad(P(-a, b, y0), P(-a, -b, y0), P(-a, -b, y1), P(-a, b, y1), N(-1, 0), uv, colBas, col)
    this.quad(P(-a, -b, y1), P(a, -b, y1), P(a, b, y1), P(-a, b, y1), [0, 1, 0], uv, col)
  }
  geometrie() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    return g
  }
}

/** Une barre de section carrée, de a à b (flèche de grue, mât, poutre inclinée). */
function barre(lot: Lot, a: V, b: V, ep: number, col: C) {
  const d = norm(sub(b, a))
  const ref: V = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
  const u = norm(cross(d, ref))
  const v = norm(cross(d, u))
  const h = ep / 2
  const coin = (p: V, su: number, sv: number): V => [p[0] + (u[0] * su + v[0] * sv) * h, p[1] + (u[1] * su + v[1] * sv) * h, p[2] + (u[2] * su + v[2] * sv) * h]
  for (const [su0, sv0, su1, sv1, n] of [
    [1, -1, 1, 1, u],
    [1, 1, -1, 1, v],
    [-1, 1, -1, -1, [-u[0], -u[1], -u[2]]],
    [-1, -1, 1, -1, [-v[0], -v[1], -v[2]]],
  ] as [number, number, number, number, V][])
    lot.quad(coin(a, su0, sv0), coin(a, su1, sv1), coin(b, su1, sv1), coin(b, su0, sv0), n, [0, 0, 1, 1], col, fois(col, 0.92))
}

const tuile = (col: number, rang: number): [number, number, number, number] => {
  const e = 0.012
  return [(col + e) / 8, 1 - (rang + 1 - e) / 8, (col + 1 - e) / 8, 1 - (rang + e) / 8]
}

/** Plus petit rectangle orienté contenant le polygone. */
function rectangle(p: P2[]) {
  let best = { aire: Infinity, cx: 0, cz: 0, ux: 1, uz: 0, hl: 1, hw: 1 }
  for (let i = 0; i < p.length; i++) {
    const a = p[i]
    const b = p[(i + 1) % p.length]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (l < 0.5) continue
    const ux = (b[0] - a[0]) / l
    const uz = (b[1] - a[1]) / l
    let a0 = Infinity
    let a1 = -Infinity
    let b0 = Infinity
    let b1 = -Infinity
    for (const q of p) {
      const s = q[0] * ux + q[1] * uz
      const t = -q[0] * uz + q[1] * ux
      a0 = Math.min(a0, s)
      a1 = Math.max(a1, s)
      b0 = Math.min(b0, t)
      b1 = Math.max(b1, t)
    }
    const aire = (a1 - a0) * (b1 - b0)
    if (aire < best.aire) {
      const ma = (a0 + a1) / 2
      const mb = (b0 + b1) / 2
      best = { aire, cx: ma * ux - mb * uz, cz: ma * uz + mb * ux, ux, uz, hl: (a1 - a0) / 2, hw: (b1 - b0) / 2 }
    }
  }
  // le grand axe d’abord
  if (best.hw > best.hl) {
    const { ux, uz, hl, hw } = best
    best.ux = -uz
    best.uz = ux
    best.hl = hw
    best.hw = hl
  }
  return best
}

// vu du ciel (vol de drone du 16 octobre 2026) : la tôle grise domine, puis la rouge ; un peu de rouille, de bleu, de vert d'eau
const TEINTES_TOLE = ['#c9cac4', '#d2d3ce', '#b7bab6', '#a9503c', '#b4654a', '#86654f', '#5f86ae', '#6fa39a']
const TEINTES_BOIS = ['#f4eee0', '#2e8c86', '#f4eee0', '#e9c98e', '#f4eee0', '#3f7a4a']
const HAUT_ETAGE = 3.75
const BAIE = 3.2

/** Où se trouve la façade du DOM à l’écran, pour l’image qui vient d’être rendue. */
export type EtatFacade = {
  /** la transformation CSS qui pose l’élément (largeur × hauteur px, origine en haut à gauche) sur la maison */
  css: string
  /** hauteur du rez-de-chaussée à l’écran, rapportée à celle de l’écran : 1 à l’arrivée */
  echelle: number
  /** l’élément couvre tout l’écran */
  couvre: boolean
  /** la caméra est arrivée et ne bouge plus : la façade peut être calée au pixel */
  posee: boolean
  /** décalage horizontal de l’élément une fois posé (px) */
  tx: number
}

export type FacadeMaquette = { disposition: Disposition; textes: Textes; lumiere: Lumiere }

export type Maquette = {
  /** pas : l’approche, de 0 (la maquette sur son socle) à 1 (devant la porte) ; devant : la façade du DOM est là, opaque,
   *  inutile de peindre ce qu’elle recouvre ; cachee : elle couvre tout, la caméra avance encore mais il n’y a rien à
   *  peindre ; repos : et la caméra est arrivée, plus rien à faire ; depart : le pas d’où la caméra part pour rejoindre
   *  `pas` sans à-coup (elle prend le relais de l’affiche) */
  regler: (r: { souris?: [number, number]; pas?: number; devant?: boolean; cachee?: boolean; repos?: boolean; depart?: number }) => void
  soleil: (elevation: number, azimut: number, chaud: number, nuit: boolean) => void
  dimensionner: () => void
  pointGalerie: () => { x: number; y: number }
  /** combien de fois la ville paraît plus grande qu’au repos, à la dernière image (pendant la descente) */
  grossissement: () => number
  /** le pas où elle paraît `g` fois plus grande */
  pasPour: (g: number) => number
  /** la façade du DOM, largeur × hauteur px, posée sur la maison telle que la voit la dernière image ; `pas` : telle que
   *  la verrait la caméra à cet autre pas de l’approche */
  facade: (largeur: number, hauteur: number, pas?: number) => EtatFacade | null
  /** repeint le double de la façade (nouvelle disposition, nouveaux textes, autre lumière) */
  peindreFacade: (f: FacadeMaquette) => Promise<void>
  /** une image tout de suite ; `allegee` : celle du défilement rapide, pour la contrôler */
  rendre: (allegee?: boolean) => void
  /** ce qu’a mesuré le banc d’essai au démarrage */
  mesure: () => { ms: number; allegement: number; echantillons: number }
  detruire: () => void
}

export type OptionsMaquette = {
  /** taille à l’écran du socle, rapportée à la hauteur du canevas */
  echelle: () => number
  dprMax?: number
  /** mesure l’appareil et renonce s’il est trop lent */
  exigeant?: boolean
  /** appelé à chaque image, la caméra placée et avant de peindre : le point rouge et la façade la suivent */
  cameraPlacee?: () => void
  /** false : jamais d’image allégée pendant le défilement (les affiches, l’atelier) */
  allegement?: boolean
  /** la façade de la galerie, telle que le DOM la dessinera (sinon : une disposition d’écran 16:10) */
  facade?: () => FacadeMaquette
}

export async function creerMaquette(canvas: HTMLCanvasElement, options: OptionsMaquette): Promise<Maquette> {
  /** jalons de la construction, lisibles dans l’onglet Performance du navigateur */
  const jalon = (nom: string) => performance.mark(`maquette:${nom}`)
  jalon('début')
  const D: Donnees = await lireDonnees()
  const { B, GR, relief } = D

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' })
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = THREE.NoToneMapping // appliqué à la dernière passe, après la profondeur de champ
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.VSMShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.autoClear = false
  const anis = Math.min(4, renderer.capabilities.getMaxAnisotropy())
  /** Rend la main au navigateur : la construction ne doit jamais figer la page. */
  const souffle = () => new Promise<void>(r => setTimeout(r, 0))

  const tex = async (nom: NomTexture, srgb = false, rep = false) => {
    const t = new THREE.Texture((await lireTexture(nom)) as unknown as HTMLImageElement)
    t.flipY = false
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.anisotropy = anis
    t.generateMipmaps = true
    t.minFilter = THREE.LinearMipmapLinearFilter
    if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.needsUpdate = true
    return t
  }
  // La pièce qui sert de ciel à la mer : ses programmes se préparent en arrière-plan pendant que les textures se chargent.
  const piece = new RoomEnvironment()
  const rtTemoin = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
  renderer.setRenderTarget(rtTemoin)
  const piecePrete = renderer.compileAsync(piece, new THREE.PerspectiveCamera())
  const [solC, solN, solR, solE, facC, facN, facE, toleC, toleN, cotes, fer, beton, feuilles, palme] = await Promise.all([
    tex('sol', true),
    tex('sol-normale'),
    tex('sol-rugosite'),
    tex('sol-lumiere', true),
    tex('facades', true),
    tex('facades-normale'),
    tex('facades-nuit', true),
    tex('tole', true, true),
    tex('tole-normale', false, true),
    tex('cotes', true),
    tex('fer', false, true),
    tex('beton', true, true),
    tex('feuilles', true),
    tex('palme', true),
  ])

  jalon('textures décodées')
  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  await piecePrete
  const envRT = pmrem.fromScene(piece, 0.04)
  rtTemoin.dispose()
  scene.environment = envRT.texture
  scene.environmentIntensity = 0.5

  jalon('environnement')
  // ---------- matériaux ----------
  // Chaque matériau rend sa couleur déjà « développée » (courbe filmique) : elle tient alors sur 8 bits, quatre fois moins
  // lourde à déplacer pour un GPU intégré. Il écrit aussi sa netteté (1 = au point), que lira la profondeur de champ.
  const uNet = { value: new THREE.Vector2(100, 0.01) } // distance de mise au point, 1 / étendue de la zone nette
  // `courbe` false : la couleur sort telle quelle (la façade peinte doit garder exactement les teintes du DOM)
  const film = <T extends THREE.Material>(m: T, net = true, courbe = true): T => {
    m.onBeforeCompile = sh => {
      sh.uniforms.uNet = uNet
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'layout(location = 1) out highp vec4 gNet;\nuniform vec2 uNet;\nvoid main() {')
        .replace(
          '#include <tonemapping_fragment>',
          `${courbe ? '{ vec3 x = gl_FragColor.rgb; gl_FragColor.rgb = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }' : ''}
          gNet = vec4(1.0 - smoothstep(0.0, 1.0, abs(1.0 / gl_FragCoord.w - uNet.x) * uNet.y), 0.0, 0.0, ${net ? '1.0' : '0.0'});`,
        )
    }
    m.customProgramCacheKey = () => (net ? (courbe ? 'film' : 'film-plat') : 'film-fond')
    return m
  }
  const matFacade = film(new THREE.MeshLambertMaterial({ map: facC, normalMap: facN, normalScale: new THREE.Vector2(1.1, 1.1), vertexColors: true, emissive: 0xffffff, emissiveMap: facE, emissiveIntensity: 0 }))
  const matTole = film(new THREE.MeshLambertMaterial({ map: toleC, normalMap: toleN, normalScale: new THREE.Vector2(0.9, 0.9), vertexColors: true, side: THREE.DoubleSide }))
  const matPlein = film(new THREE.MeshLambertMaterial({ vertexColors: true }))
  const matBeton = film(new THREE.MeshLambertMaterial({ map: beton, vertexColors: true }))
  const matFer = film(new THREE.MeshLambertMaterial({ alphaMap: fer, alphaTest: 0.5, vertexColors: true, side: THREE.DoubleSide }))
  const matSol = film(new THREE.MeshStandardMaterial({ map: solC, normalMap: solN, normalScale: new THREE.Vector2(1, 1), roughnessMap: solR, roughness: 1, emissive: 0xffffff, emissiveMap: solE, emissiveIntensity: 0 }))
  // La nuit, la mer : la carte de rugosité la distingue de la terre (elle seule est lisse). Son bleu de midi, peint dans la
  // texture, devient indigo ; et la lune y pose un chemin de lumière, brisé par les vagues.
  const uNuit = { value: 0 }
  /** d’où vient la lune, pour que son reflet tombe dans la baie, vu de la maquette au repos */
  const uLune = { value: new THREE.Vector3(0, 1, 0) }
  {
    const filmer = matSol.onBeforeCompile
    matSol.onBeforeCompile = (sh, r) => {
      filmer.call(matSol, sh, r)
      sh.uniforms.uNuit = uNuit
      sh.uniforms.uLune = uLune
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'uniform float uNuit;\nuniform vec3 uLune;\nvoid main() {')
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          // le bord turquoise des hauts-fonds est rugueux comme la plage : lui se reconnaît à sa couleur
          float eau = uNuit * max(1.0 - smoothstep(0.1, 0.34, roughnessFactor), smoothstep(0.06, 0.2, diffuseColor.b - diffuseColor.r));
          float clarte = dot(diffuseColor.rgb, vec3(0.2, 0.5, 0.3));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.085, 0.27) * (0.35 + 1.5 * clarte) + vec3(0.2, 0.24, 0.36) * smoothstep(0.45, 0.9, clarte), eau);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            vec3 lune = normalize((viewMatrix * vec4(uLune, 0.0)).xyz);
            float reflet = max(dot(reflect(-normalize(vViewPosition), normal), lune), 0.0);
            totalEmissiveRadiance += eau * vec3(0.62, 0.72, 1.0) * (0.012 * pow(reflet, 26.0) + 0.3 * pow(reflet, 900.0));
          }`,
        )
    }
    matSol.customProgramCacheKey = () => 'film-sol'
  }
  const matCotes = film(new THREE.MeshLambertMaterial({ map: cotes }))
  const matSocle = film(new THREE.MeshLambertMaterial({ color: '#2a201a' }))

  const facades = new Lot()
  const toles = new Lot()
  const pleins = new Lot()
  const fers = new Lot()
  const betons = new Lot()

  const hauteur = (x: number, z: number) => {
    const fx = Math.min(GR - 1e-3, Math.max(0, (x / B + 0.5) * GR))
    const fz = Math.min(GR - 1e-3, Math.max(0, (z / B + 0.5) * GR))
    const i = Math.floor(fx)
    const j = Math.floor(fz)
    const u = fx - i
    const v = fz - j
    const L = GR + 1
    const a = relief[j * L + i]
    const b = relief[j * L + i + 1]
    const c = relief[(j + 1) * L + i]
    const d = relief[(j + 1) * L + i + 1]
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
  }

  const repos = { az: 0.16, el: 0.74, d: 1 }
  // la porte de la galerie : le milieu de sa plus longue façade sur rue, et le sens de la rue
  const porte = (() => {
    const m = D.maisons.find(q => q.g)
    let mieux = { x: D.galerie[0], z: D.galerie[1], nx: 0, nz: 1, l: 0, i: -1 }
    if (m)
      m.p.forEach((a, i) => {
        const b = m.p[(i + 1) % m.p.length]
        const l = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (m.f[i] && l > mieux.l) mieux = { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, nx: (b[1] - a[1]) / l, nz: -(b[0] - a[0]) / l, l, i }
      })
    return mieux
  })()
  // Le repère de la façade : U vers la droite pour qui la regarde depuis la rue, le sol juste devant la porte.
  const U = new THREE.Vector3(porte.nz, 0, -porte.nx)
  const ySol = hauteur(porte.x + porte.nx * 3, porte.z + porte.nz * 3)
  /** largeur de la façade, d’un angle à l’autre */
  const LARGEUR = porte.l || 18
  const ENTERRE = 0.6
  // À l’arrivée, l’œil est là où l’attend la perspective de la porte du DOM (persiennes.css : --persp = 1,9 × 0,74 du cadre) :
  // le rez-de-chaussée remplit l’écran, et les deux 3D se confondent.
  const D_FIN = REZ * 1.9 * 0.74
  const FOV_FIN = (2 * Math.atan(REZ / 2 / D_FIN) * 180) / Math.PI
  /** dans l’axe de la porte, ce qui est plus près que ça de la façade, et dans le champ de l’arrivée, est écarté */
  const dansLaRue = (x: number, z: number, marge = 0) => {
    const le = (x - porte.x) * porte.nx + (z - porte.z) * porte.nz
    const lat = (x - porte.x) * U.x + (z - porte.z) * U.z
    return le > -1 - marge && le < 30 && Math.abs(lat) < LARGEUR / 2 + 1.5 + marge + Math.max(0, le) * 0.62
  }
  // Rien entre la rue et la porte : les passants, les voitures, les arbres et les poteaux de ce bout de rue s’écartent.
  const gens = D.gens.filter(([x, z]) => !dansLaRue(x, z))
  const vehicules = D.vehicules.filter(([x, z]) => !dansLaRue(x, z, 2.5))
  const arbres = D.arbres.filter(([x, z, s]) => !dansLaRue(x, z, s * 1.3))
  const palmiers = D.palmiers.filter(([x, z, , s]) => !dansLaRue(x, z, 6 * s))
  const poteaux = D.poteaux.flatMap(ligne => {
    const morceaux: P2[][] = [[]]
    for (const q of ligne) {
      if (dansLaRue(q[0], q[1], 2)) morceaux.push([])
      else morceaux[morceaux.length - 1].push(q)
    }
    return morceaux.filter(m => m.length > 0)
  })
  const azPorte = (() => {
    let a = Math.atan2(porte.nx, porte.nz)
    while (a - repos.az > Math.PI) a -= Math.PI * 2
    while (a - repos.az < -Math.PI) a += Math.PI * 2
    return a
  })()
  // Les maisons sont construites des plus proches du regard aux plus lointaines : le GPU écarte ainsi,
  // avant de les colorer, presque tous les murs cachés par d'autres.
  const azTri = repos.az * 0.3 + azPorte * 0.7
  const ordre = [...D.maisons].sort((a, b) => b.c[0] * Math.sin(azTri) + b.c[1] * Math.cos(azTri) - (a.c[0] * Math.sin(azTri) + a.c[1] * Math.cos(azTri)))

  // ---------- les maisons ----------
  let mesure = { ms: 0, allegement: 1, echantillons: 4 }
  let tranche = 0
  for (const m of ordre) {
    if (m.t === 1) continue
    if (++tranche % 24 === 0) await souffle()
    // la galerie : un haut rez-de-chaussée (sa façade, peinte puis réelle), un étage, posée au niveau de la rue devant sa porte
    const estGalerie = !!m.g
    const y0 = estGalerie ? ySol : hauteur(m.c[0], m.c[1]) + 0.02
    const n = m.p.length
    const couleur = Math.floor(m.r * 8) % 8
    const r2 = hache(m.id % 7919, 3)
    const baraque = m.s < 30 && m.r < 0.5 && !m.n
    const parpaing = !m.n && !baraque && r2 < 0.22 && m.t === 0
    const institution = m.t === 3 || m.t === 2
    const H = HAUT_ETAGE * (m.t === 2 ? 1.25 : 1)
    const hMurs = estGalerie ? REZ + ETAGE : H * m.e
    const R = rectangle(m.p)
    const rectangulaire = m.s / (4 * R.hl * R.hw) > 0.8 && R.hl < 44
    const pente = rectangulaire && !m.tp && (m.n || m.t > 1 || r2 > 0.4) // quatre maisons ordinaires sur dix en toit-terrasse
    // la galerie : le même enduit ocre que sa façade (#eedcb6 sur un atlas déjà crème)
    const teinteMur = estGalerie ? lin('#f6e3bd') : m.mc ? lin(m.mc) : BLANC
    const hPar = pente ? 0 : 0.55

    for (let i = 0; i < n; i++) {
      const A = m.p[i]
      const Bq = m.p[(i + 1) % n]
      const L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1])
      if (L < 0.3) continue
      const nx = (Bq[1] - A[1]) / L
      const nz = -(Bq[0] - A[0]) / L
      const normale: V = [nx, 0, nz]
      const nb = Math.max(1, Math.round(L / BAIE))
      const rue = m.f[i] === 1
      // la façade de la galerie a son propre maillage, plus bas
      if (estGalerie && i === porte.i) continue
      for (let k = 0; k < m.e; k++) {
        const yb = estGalerie ? (k === 0 ? y0 - ENTERRE : y0 + REZ) : y0 + k * H - (k === 0 ? 0.6 : 0)
        const yt = estGalerie ? (k === 0 ? y0 + REZ : y0 + REZ + ETAGE) : y0 + (k + 1) * H
        for (let j = 0; j < nb; j++) {
          const t0 = j / nb
          const t1 = (j + 1) / nb
          const a: P2 = [A[0] + (Bq[0] - A[0]) * t1, A[1] + (Bq[1] - A[1]) * t1]
          const b: P2 = [A[0] + (Bq[0] - A[0]) * t0, A[1] + (Bq[1] - A[1]) * t0]
          const h1 = hache(m.id % 3571, j * 7 + k * 13 + i)
          let t: [number, number, number, number]
          if (m.fo === 'pierre') {
            t = k === 0 ? tuile(1, 7) : tuile(7, 3)
          } else if (estGalerie) {
            // les autres murs : de hautes portes-fenêtres à persiennes vertes côté rue, l’enduit nu ailleurs
            t = rue ? tuile(7, 7) : tuile(7, 4)
          } else if (m.t === 2) {
            t = k === 0 ? tuile(1, 7) : tuile(7, 3)
          } else if (baraque) {
            t = tuile(m.r < 0.25 ? 3 : 4, 7)
          } else if (parpaing) {
            t = rue && j % 2 === 0 ? tuile(couleur, 0) : tuile(2, 7)
          } else if (institution) {
            t = k === 0 ? tuile(7, j % 2 ? 1 : 0) : tuile(7, 3)
          } else if (rue) {
            if (k === 0) t = m.n ? (h1 < 0.3 ? tuile(couleur, 5) : h1 < 0.7 ? tuile(couleur, h1 < 0.48 ? 6 : 0) : tuile(couleur, 1)) : j % 2 ? tuile(couleur, 1) : tuile(couleur, 0)
            else t = m.n ? tuile(couleur, 2) : tuile(couleur, 3)
          } else {
            t = L > 9 && !m.n && h1 < 0.05 ? tuile(5, 7) : h1 < 0.3 ? tuile(couleur, k === 0 ? 1 : 3) : tuile(couleur, 4)
          }
          const claire = 0.92 + hache(m.id % 811, 2) * 0.12
          const bas = fois(teinteMur, (k === 0 ? 0.74 : 0.92) * claire)
          const haut = fois(teinteMur, claire * (k === m.e - 1 ? 0.9 : 1))
          facades.quad([a[0], yb, a[1]], [b[0], yb, b[1]], [b[0], yt, b[1]], [a[0], yt, a[1]], normale, t, bas, haut)
        }
      }
      if (hPar) {
        // acrotère du toit-terrasse
        const y1 = y0 + hMurs
        const col = m.mc ? fois(teinteMur, 0.9) : fois(lin('#c9c2b4'), 0.95)
        pleins.quad([A[0], y1, A[1]], [Bq[0], y1, Bq[1]], [Bq[0], y1 + hPar, Bq[1]], [A[0], y1 + hPar, A[1]], normale, [0, 0, 1, 1], col)
      }
      // galeries à balcon : la signature de Jacmel (pas devant la galerie : rien entre la rue et sa façade)
      if (!estGalerie && rue && m.n && L >= 5 && m.t === 0 && !baraque && (m.e >= 2 || r2 > 0.55)) {
        const d = 1.5
        const ang = Math.atan2(Bq[1] - A[1], Bq[0] - A[0])
        const mx = (A[0] + Bq[0]) / 2
        const mz = (A[1] + Bq[1]) / 2
        const bois = lin(TEINTES_BOIS[Math.floor(r2 * TEINTES_BOIS.length) % TEINTES_BOIS.length])
        const hT = y0 + hMurs
        const Q = (t: number, off: number, y: number): V => [A[0] + (Bq[0] - A[0]) * t + nx * off, y, A[1] + (Bq[1] - A[1]) * t + nz * off]
        if (m.e >= 2) {
          pleins.boite(mx + nx * d * 0.5, y0 + H, mz + nz * d * 0.5, L, 0.2, d, ang, fois(bois, 0.92))
          const tint = lin(m.r < 0.5 ? '#26262a' : '#f0ead8')
          fers.quad(Q(0, d, y0 + H + 0.1), Q(1, d, y0 + H + 0.1), Q(1, d, y0 + H + 1.25), Q(0, d, y0 + H + 1.25), [nx, 0, nz], [0, 0.5, L / 3, 1], tint)
        }
        for (let j = 0; j <= nb; j++) {
          const q = Q(j / nb, d - 0.1, 0)
          pleins.boite(q[0], y0 + hMurs / 2, q[2], 0.2, hMurs, 0.2, ang, bois, fois(bois, 0.72))
        }
        // auvent de tôle, dentelle de bois
        const tole = fois(lin(TEINTES_TOLE[Math.floor(m.r * 8) % 8]), 1)
        toles.quad(Q(0, d + 0.3, hT - 0.05), Q(1, d + 0.3, hT - 0.05), Q(1, -0.05, hT + 0.55), Q(0, -0.05, hT + 0.55), norm([nx * 0.3, 1, nz * 0.3]), [0, 0, L / 3.2, (d + 0.3) / 3.2], tole)
        fers.quad(Q(0, d + 0.02, hT - 0.72), Q(1, d + 0.02, hT - 0.72), Q(1, d + 0.02, hT - 0.06), Q(0, d + 0.02, hT - 0.06), [nx, 0, nz], [0, 0.27, L / 1.6, 0.5], lin('#f7f2e6'))
      }
    }

    // ---------- toits ----------
    const yT = y0 + hMurs
    if (pente) {
      const o = 0.5
      const { cx, cz, ux, uz, hl, hw } = R
      const vx = -uz
      const vz = ux
      const P = (a: number, b: number, y: number): V => [cx + ux * a + vx * b, y, cz + uz * a + vz * b]
      const rise = Math.min(hw * 0.6, m.t === 2 ? 6.5 : 3.4)
      const A = hl + o
      const W = hw + o
      const yE = yT - 0.08
      const yR = yT + rise
      const hip = r2 > 0.42 || m.t > 1
      const Rl = hip ? Math.max(0.2, hl - hw * 0.85) : A
      const tole = lin(m.g ? '#c9cac4' : (m.tc ?? TEINTES_TOLE[Math.floor(hache(m.id % 2003) * 8) % 8]))
      const sl = Math.hypot(W, rise) / 6.4
      const du = hache(m.id % 991, 1)
      const dv = hache(m.id % 991, 2)
      const haut: V = [0, 1, 0]
      const nFace = (a: V, b: V, c: V) => {
        const q = norm(cross(sub(b, a), sub(c, a)))
        return dot(q, haut) < 0 ? ([-q[0], -q[1], -q[2]] as V) : q
      }
      const q1: [V, V, V, V] = [P(-A, -W, yE), P(A, -W, yE), P(Rl, 0, yR), P(-Rl, 0, yR)]
      const q2: [V, V, V, V] = [P(A, W, yE), P(-A, W, yE), P(-Rl, 0, yR), P(Rl, 0, yR)]
      for (const q of [q1, q2]) toles.quad(q[0], q[1], q[2], q[3], nFace(q[0], q[1], q[2]), [du, dv, du + (2 * A) / 6.4, dv + sl], tole)
      if (hip) {
        for (const s of [1, -1]) {
          const a = P(s * A, -W, yE)
          const b = P(s * A, W, yE)
          const c = P(s * Rl, 0, yR)
          toles.tri(a, b, c, [du, dv], [du + (2 * W) / 6.4, dv], [du + W / 6.4, dv + sl], tole, tole, tole, nFace(a, b, c))
        }
      } else {
        const mur = lin(['#e9dcc0', '#dcb67c', '#dc9c7e', '#a9d0ba', '#82bfb8', '#a8c6da', '#e8d384', '#f0eadd'][couleur])
        for (const s of [1, -1]) {
          const a = P(s * hl, -hw, yT)
          const b = P(s * hl, hw, yT)
          const c = P(s * hl, 0, yR - 0.1)
          pleins.tri(a, b, c, [0, 0], [1, 0], [0.5, 1], mur, mur, mur, norm([ux * s, 0, uz * s]))
        }
      }
      // faîtage
      {
        const a = P(-Rl, 0, yR + 0.07)
        const b = P(Rl, 0, yR + 0.07)
        const lg = Math.hypot(b[0] - a[0], b[2] - a[2])
        if (lg > 0.5) pleins.boite((a[0] + b[0]) / 2, yR + 0.06, (a[2] + b[2]) / 2, lg, 0.14, 0.42, Math.atan2(uz, ux), fois(tole, 0.82))
      }
      // rives et sous-face
      const rive = lin(TEINTES_BOIS[Math.floor(r2 * 6) % 6])
      const ep = 0.2
      const S: [number, number, number, number][] = [
        [-A, -W, A, -W],
        [A, W, -A, W],
      ]
      if (hip) S.push([A, -W, A, W], [-A, W, -A, -W])
      for (const [a0, b0, a1, b1] of S) {
        const n0 = norm(sub(P(a0 + a1, b0 + b1, 0), P(0, 0, 0)))
        pleins.quad(P(a0, b0, yE - ep), P(a1, b1, yE - ep), P(a1, b1, yE), P(a0, b0, yE), n0, [0, 0, 1, 1], rive)
      }
      pleins.quad(P(-A, -W, yE - 0.02), P(A, -W, yE - 0.02), P(A, W, yE - 0.02), P(-A, W, yE - 0.02), [0, -1, 0], [0, 0, 1, 1], fois(rive, 0.5))
    } else {
      const contour = m.p.map(q => new THREE.Vector2(q[0], q[1]))
      const faces = THREE.ShapeUtils.triangulateShape(contour, [])
      const col = fois(lin('#bfb8aa'), 0.86 + hache(m.id % 613) * 0.2)
      for (const [a, b, c] of faces) {
        const A: V = [m.p[a][0], yT + 0.06, m.p[a][1]]
        const Bv: V = [m.p[b][0], yT + 0.06, m.p[b][1]]
        const Cv: V = [m.p[c][0], yT + 0.06, m.p[c][1]]
        const uvm = (q: V): P2 => [q[0] / 11, q[2] / 11]
        betons.tri(A, Bv, Cv, uvm(A), uvm(Bv), uvm(Cv), col, col, col, [0, 1, 0])
      }
      // réservoir noir et fers en attente : le toit-terrasse haïtien
      if (!m.tp && m.s > 45 && r2 < 0.55) {
        const tx = m.c[0] + (r2 - 0.25) * R.hl * 0.9
        const tz = m.c[1] + (m.r - 0.5) * R.hw * 0.9
        // vus du ciel : réservoirs noirs, et nombre de bleus
        pleins.boite(tx, yT + 0.86, tz, 1.5, 1.6, 1.5, r2 * 3, lin(hache(m.id % 433, 5) < 0.35 ? '#2f5f9e' : '#1f2226'))
      }
      // panneaux solaires sur un toit-terrasse sur cinq
      if (!m.tp && m.s > 60 && hache(m.id % 577, 6) < 0.2) {
        const { cx, cz, ux, uz, hl, hw } = R
        const ang = Math.atan2(uz, ux)
        const n = Math.min(4, Math.max(1, Math.floor(hl / 2.4)))
        for (let k = 0; k < n; k++) {
          const a = (k - (n - 1) / 2) * 2.3
          pleins.boite(cx + ux * a - uz * hw * 0.3, yT + 0.35, cz + uz * a + ux * hw * 0.3, 2, 0.12, Math.min(3.2, hw * 0.9), ang, lin('#1d2a3d'), lin('#3c4652'))
        }
      }
      if (!m.tp && m.s > 40) for (const q of m.p.slice(0, 6)) pleins.boite(q[0] * 0.97 + m.c[0] * 0.03, yT + 0.9, q[1] * 0.97 + m.c[1] * 0.03, 0.09, 1.6, 0.09, 0, lin('#4a4038'))
    }
  }

  jalon('maisons')
  await souffle()
  // ---------- le Marché en fer ----------
  for (const m of ordre.filter(q => q.t === 1)) {
    const y0 = hauteur(m.c[0], m.c[1]) + 0.05
    const { cx, cz, ux, uz, hl, hw } = rectangle(m.p)
    const vx = -uz
    const vz = ux
    const ang = Math.atan2(uz, ux)
    const P = (a: number, b: number, y: number): V => [cx + ux * a + vx * b, y, cz + uz * a + vz * b]
    const H1 = 7.2
    // après l'incendie de 2025 : une moitié n'est plus qu'une charpente noircie, l'autre garde son toit rouillé
    const brule = m.fo === 'brule'
    const vert = lin(brule ? '#2c6c64' : '#2f7a72')
    const toit = lin(brule ? '#8b4a36' : '#a9503c')
    const charbon = lin('#2b2521')
    // dallage et étals
    const dal = P(0, 0, y0)
    pleins.boite(dal[0], y0 + 0.12, dal[2], hl * 2, 0.24, hw * 2, ang, lin('#b9ad98'))
    const nA = Math.max(2, Math.round((hl * 2) / 6))
    const nB = Math.max(2, Math.round((hw * 2) / 6))
    const etal = ['#c8483a', '#e0b84a', '#3f8a6a', '#3a70a8', '#e6e0d0', '#d8743a']
    for (let i = 1; i < nA; i++)
      for (let j = 1; j < nB; j++) {
        const q = P(-hl + (2 * hl * i) / nA, -hw + (2 * hw * j) / nB, 0)
        // fermé depuis l'incendie : plus d'étals, seulement leurs socles de béton
        if (brule) pleins.boite(q[0], y0 + 0.5, q[2], 1.2, 0.55, 1.2, ang, lin('#a39b8e'))
        else {
          const h = 1.2 + hache(i, j) * 1.5
          pleins.boite(q[0], y0 + 0.24 + h / 2, q[2], 3.6, h, 2.2, ang, lin(etal[(i * 3 + j * 5) % 6]))
        }
      }
    // arcades de fer tout autour
    const bords: [number, number, number, number, number][] = [
      [-hl, -hw, hl, -hw, nA],
      [hl, hw, -hl, hw, nA],
      [hl, -hw, hl, hw, nB],
      [-hl, hw, -hl, -hw, nB],
    ]
    for (const [a0, b0, a1, b1, n] of bords) {
      const nor = norm(sub(P((a0 + a1) / 2, (b0 + b1) / 2, 0), P(0, 0, 0)))
      for (let k = 0; k < n; k++) {
        const t0 = k / n
        const t1 = (k + 1) / n
        const p0 = P(a0 + (a1 - a0) * t1, b0 + (b1 - b0) * t1, y0)
        const p1 = P(a0 + (a1 - a0) * t0, b0 + (b1 - b0) * t0, y0)
        const hw2: V = [p0[0], y0 + H1, p0[2]]
        const hw3: V = [p1[0], y0 + H1, p1[2]]
        facades.quad(p0, p1, hw3, hw2, nor, tuile(0, 7), BLANC)
        pleins.boite(p1[0], y0 + H1 / 2, p1[2], 0.42, H1, 0.42, ang, vert, fois(vert, 0.75))
      }
    }
    // grande toiture à lanterne
    const o = 1.1
    const A = hl + o
    const W = hw + o
    const yE = y0 + H1
    const yB = yE + 3.2
    const wI = hw * 0.42
    const yL = yB + 2.6
    const yR = yL + 2.8
    const up: V = [0, 1, 0]
    const f = (a: V, b: V, c: V) => {
      const q = norm(cross(sub(b, a), sub(c, a)))
      return dot(q, up) < 0 ? ([-q[0], -q[1], -q[2]] as V) : q
    }
    // la couverture s'arrête au milieu quand l'autre moitié a brûlé
    const fin = brule ? 0 : A
    /** une poutre de la charpente, de a à b : sa face de dessus et un flanc */
    const poutre = (a: V, b: V, larg: number, col: C) => {
      const w = norm(cross(sub(b, a), up))
      const e: V = [w[0] * larg * 0.5, w[1] * larg * 0.5, w[2] * larg * 0.5]
      const a1: V = [a[0] - e[0], a[1] - e[1], a[2] - e[2]]
      const a2: V = [a[0] + e[0], a[1] + e[1], a[2] + e[2]]
      const b1: V = [b[0] - e[0], b[1] - e[1], b[2] - e[2]]
      const b2: V = [b[0] + e[0], b[1] + e[1], b[2] + e[2]]
      pleins.quad(a1, a2, b2, b1, f(a1, a2, b2), [0, 0, 1, 1], col)
      const bas = (q: V): V => [q[0], q[1] - 0.38, q[2]]
      pleins.quad(bas(a1), bas(b1), b1, a1, w, [0, 0, 1, 1], fois(col, 0.8))
      pleins.quad(bas(b2), bas(a2), a2, b2, [-w[0], -w[1], -w[2]], [0, 0, 1, 1], fois(col, 0.8))
    }
    if (brule) {
      // la charpente nue : fermes tous les 2,6 m, pannes en long
      for (let a = 0.3; a <= A; a += 2.6)
        for (const s of [1, -1]) {
          poutre(P(a, s * W, yE), P(a * 0.96, s * wI, yB), 0.26, charbon)
          poutre(P(a * 0.96, s * wI, yB), P(a * 0.96, s * wI, yL), 0.22, charbon)
          poutre(P(a * 0.98, s * (wI + 0.5), yL - 0.1), P(a * 0.98, 0, yR), 0.24, charbon)
        }
      for (const [b, y] of [[W, yE], [-W, yE], [wI, yB], [-wI, yB], [wI, yL], [-wI, yL], [0, yR]] as [number, number][]) poutre(P(0, b, y + 0.05), P(A * 0.97, b, y + 0.05), 0.22, charbon)
      // la cloison de tôle qui ferme la moitié restée couverte
      const brun = lin('#7b4a38')
      const n0: V = [ux, 0, uz]
      for (const s of [1, -1]) {
        pleins.quad(P(0, s * W, yE - 0.2), P(0, s * wI, yE - 0.2), P(0, s * wI, yB), P(0, s * W, yE), n0, [0, 0, 1, 1], brun)
        pleins.quad(P(0, s * wI, yE - 0.2), P(0, 0, yE - 0.2), P(0, 0, yR), P(0, s * wI, yL), n0, [0, 0, 1, 1], brun)
      }
    }
    for (const s of [1, -1]) {
      const a = P(-A, s * W, yE)
      const b = P(fin, s * W, yE)
      const c = P(fin * 0.96, s * wI, yB)
      const d = P(-A * 0.96, s * wI, yB)
      toles.quad(a, b, c, d, f(a, b, c), [0, 0, (A + fin) / 3.2, Math.hypot(W - wI, yB - yE) / 3.2], toit)
      // lanterne vitrée
      const n: V = norm(sub(P(0, s, 0), P(0, 0, 0)))
      const nL = Math.max(3, Math.round((A * 1.9) / 4))
      for (let k = 0; k < nL; k++) {
        const t0 = (k / nL) * 2 - 1
        const t1 = ((k + 1) / nL) * 2 - 1
        if (brule && t0 >= 0) continue
        facades.quad(P(A * 0.96 * t1, s * wI, yB), P(A * 0.96 * t0, s * wI, yB), P(A * 0.96 * t0, s * wI, yL), P(A * 0.96 * t1, s * wI, yL), n, tuile(0, 7), BLANC)
      }
      const a2 = P(-A * 0.98, s * (wI + 0.5), yL - 0.1)
      const b2 = P(fin * 0.98, s * (wI + 0.5), yL - 0.1)
      const c2 = P(fin * 0.98, 0, yR)
      const d2 = P(-A * 0.98, 0, yR)
      toles.quad(a2, b2, c2, d2, f(a2, b2, c2), [0, 0, (A + fin) / 3.2, Math.hypot(wI, yR - yL) / 3.2], toit)
      if (brule && s === 1) continue // le pignon de ce côté a brûlé
      // pignon de la lanterne
      const e1 = P(s * A * 0.97, -wI, yL)
      const e2 = P(s * A * 0.97, wI, yL)
      const e3 = P(s * A * 0.97, 0, yR - 0.1)
      pleins.tri(e1, e2, e3, [0, 0], [1, 0], [0.5, 1], vert, vert, vert, norm([ux * s, 0, uz * s]))
      // pente d’about
      const g1 = P(s * A, -W, yE)
      const g2 = P(s * A, W, yE)
      const g3 = P(s * A * 0.96, wI, yB)
      const g4 = P(s * A * 0.96, -wI, yB)
      toles.quad(g1, g2, g3, g4, f(g1, g2, g3), [0, 0, (2 * W) / 3.2, 0.9], toit)
    }
  }

  // ---------- le wharf ----------
  for (const w of D.wharf) {
    for (let i = 1; i < w.length; i++) {
      const [ax, az] = w[i - 1]
      const [bx, bz] = w[i]
      const l = Math.hypot(bx - ax, bz - az)
      const inB = (x: number, z: number) => Math.abs(x) < B / 2 - 1 && Math.abs(z) < B / 2 - 1
      const nseg = Math.ceil(l / 4)
      for (let k = 0; k < nseg; k++) {
        const t = (k + 0.5) / nseg
        const x = ax + (bx - ax) * t
        const z = az + (bz - az) * t
        if (!inB(x, z) || hauteur(x, z) > 0.05) continue
        const ang = Math.atan2(bz - az, bx - ax)
        pleins.boite(x, 1.1, z, l / nseg + 0.1, 0.5, 8, ang, lin('#a79f90'))
        for (const s of [-1, 1]) pleins.boite(x - Math.sin(ang) * s * 3.6, 0.3, z + Math.cos(ang) * s * 3.6, 0.5, 1.4, 0.5, 0, lin('#4b4238'))
      }
    }
  }

  // ---------- les navires (vol de drone du 16 octobre 2026) ----------
  /** Un cargo : coque effilée à l'étrave, pont et panneaux de cale, château à l'arrière, grues de bord. */
  const navire = (cx: number, cz: number, ang: number, L: number, coque: C, grues: boolean) => {
    const ux = Math.cos(ang)
    const uz = Math.sin(ang)
    const Pn = (a: number, b: number, y: number): V => [cx + ux * a - uz * b, y, cz + uz * a + ux * b]
    const larg = L * 0.16
    // demi-largeur le long de la coque, de la poupe (-1/2) à l'étrave (+1/2)
    const prof: [number, number][] = [
      [-0.5, 0.82],
      [-0.44, 0.97],
      [-0.2, 1],
      [0.26, 1],
      [0.38, 0.86],
      [0.46, 0.5],
      [0.5, 0.06],
    ]
    const yQ = -0.4
    const yP = 3.6
    const pont = lin('#584a40')
    const flottaison = lin('#2a2523')
    for (let i = 1; i < prof.length; i++) {
      const [t0, w0] = prof[i - 1]
      const [t1, w1] = prof[i]
      const a0 = t0 * L
      const a1 = t1 * L
      for (const sgn of [1, -1]) {
        const h0 = (w0 * larg) / 2
        const h1 = (w1 * larg) / 2
        // la coque, un peu rentrée vers le bas ; une bande sombre à la flottaison
        pleins.quad(Pn(a0, sgn * h0 * 0.9, yQ), Pn(a1, sgn * h1 * 0.9, yQ), Pn(a1, sgn * h1 * 0.94, 0.6), Pn(a0, sgn * h0 * 0.94, 0.6), norm([-uz * sgn, -0.2, ux * sgn]), [0, 0, 1, 1], flottaison)
        pleins.quad(Pn(a0, sgn * h0 * 0.94, 0.6), Pn(a1, sgn * h1 * 0.94, 0.6), Pn(a1, sgn * h1, yP), Pn(a0, sgn * h0, yP), [-uz * sgn, 0, ux * sgn], [0, 0, 1, 1], fois(coque, 0.82), coque)
        // le liston blanc
        pleins.quad(Pn(a0, sgn * h0, yP), Pn(a1, sgn * h1, yP), Pn(a1, sgn * h1, yP + 0.5), Pn(a0, sgn * h0, yP + 0.5), [-uz * sgn, 0, ux * sgn], [0, 0, 1, 1], lin('#ece8de'))
      }
      const h0 = (w0 * larg) / 2
      const h1 = (w1 * larg) / 2
      pleins.quad(Pn(a0, -h0, yP), Pn(a1, -h1, yP), Pn(a1, h1, yP), Pn(a0, h0, yP), [0, 1, 0], [0, 0, 1, 1], pont)
    }
    // tableau arrière
    const hp = (prof[0][1] * larg) / 2
    pleins.quad(Pn(-L / 2, hp * 0.9, yQ), Pn(-L / 2, -hp * 0.9, yQ), Pn(-L / 2, -hp, yP), Pn(-L / 2, hp, yP), [-ux, 0, -uz], [0, 0, 1, 1], fois(coque, 0.7))
    // panneaux de cale
    for (const t of [-0.16, 0.04, 0.24]) {
      const q = Pn(L * t, 0, 0)
      pleins.boite(q[0], yP + 0.35, q[2], L * 0.16, 0.7, larg * 0.62, ang, lin('#7c5d4a'), lin('#5a4438'))
    }
    // le château : trois étages en retrait, fenêtres en bandeau, passerelle débordante
    const blanc = lin('#ece8de')
    const xc = -L / 2 + L * 0.1
    for (let k = 0; k < 3; k++) {
      const q = Pn(xc - k * 0.3, 0, 0)
      const y = yP + 0.5 + k * 2.5
      pleins.boite(q[0], y + 1.25, q[2], L * 0.13 - k * 0.6, 2.5, larg * (0.84 - k * 0.06), ang, blanc, fois(blanc, 0.84))
      pleins.boite(q[0], y + 1.6, q[2], L * 0.13 - k * 0.6 + 0.06, 0.55, larg * (0.84 - k * 0.06) + 0.06, ang, lin('#27303a'))
    }
    {
      const q = Pn(xc + L * 0.05, 0, 0)
      pleins.boite(q[0], yP + 8.3, q[2], 2.2, 1.6, larg * 1.04, ang, blanc, fois(blanc, 0.84))
      pleins.boite(q[0] , yP + 8.5, q[2], 2.26, 0.5, larg * 1.05, ang, lin('#27303a'))
      const f = Pn(xc - L * 0.05, 0, 0)
      pleins.boite(f[0], yP + 10.2, f[2], 2.2, 3.2, 1.8, ang, lin('#d8d2c6'))
      pleins.boite(f[0], yP + 12, f[2], 2.24, 0.6, 1.84, ang, lin('#1f1f22'))
      const mt = Pn(xc + L * 0.03, 0, 0)
      barre(pleins, [mt[0], yP + 9.1, mt[2]], [mt[0], yP + 13.5, mt[2]], 0.2, blanc)
    }
    // grues de bord : fût, et flèche inclinée vers l'avant
    if (grues)
      for (const t of [-0.06, 0.14, 0.34]) {
        const q = Pn(L * t, larg * 0.32, 0)
        const pied: V = [q[0], yP, q[2]]
        const tete: V = [q[0], yP + 7.2, q[2]]
        barre(pleins, pied, tete, 0.9, blanc)
        const bout = Pn(L * (t + 0.15), -larg * 0.1, yP + 10.5)
        barre(pleins, tete, bout, 0.42, lin('#e2c24a'))
        barre(pleins, [tete[0], tete[1] + 1.4, tete[2]], bout, 0.08, lin('#3a3a3a'))
      }
  }
  {
    let quai: { x: number; z: number; ux: number; uz: number; d: number; ax: number; az: number } | null = null
    for (const w of D.wharf) {
      const enMer = w.filter(([x, z]) => Math.abs(x) < B / 2 - 28 && Math.abs(z) < B / 2 - 28 && hauteur(x, z) <= 0.05)
      if (enMer.length < 2) continue
      const [ax, az] = enMer[0]
      const [bx, bz] = enMer[enMer.length - 1]
      const d = Math.hypot(bx - ax, bz - az)
      if (!quai || d > quai.d) quai = { x: bx, z: bz, ux: (bx - ax) / (d || 1), uz: (bz - az) / (d || 1), d, ax, az }
    }
    if (quai && quai.d > 24) {
      const L = Math.min(58, quai.d * 0.95)
      // le long du quai, du côté du large ; l'étrave dépasse un peu le bout de la jetée
      const cx = quai.x - quai.ux * (L / 2 - 7) - quai.uz * 15
      const cz = quai.z - quai.uz * (L / 2 - 7) + quai.ux * 15
      navire(cx, cz, Math.atan2(quai.uz, quai.ux), L, lin('#8e2e24'), true)
      // bollards et lampadaires sur la jetée
      for (let d = 4; d < quai.d; d += 7) {
        const x = quai.ax + quai.ux * d
        const z = quai.az + quai.uz * d
        pleins.boite(x - quai.uz * 3.4, 1.65, z + quai.ux * 3.4, 0.45, 0.6, 0.45, 0, lin('#2a2624'))
        if (Math.round(d / 7) % 3 === 0) {
          pleins.boite(x + quai.uz * 3.5, 4.1, z - quai.ux * 3.5, 0.18, 5.4, 0.18, 0, lin('#9a9a96'))
          pleins.boite(x + quai.uz * 3.1, 6.8, z - quai.ux * 3.1, 1, 0.22, 0.4, Math.atan2(quai.uz, quai.ux) + Math.PI / 2, lin('#d9d6cc'))
        }
      }
      // le second navire, au mouillage dans la baie : le point d'eau libre le plus proche d'une position au large
      const cible = [quai.x + quai.ux * 170 + quai.uz * 40, quai.z + quai.uz * 170 - quai.ux * 40]
      let mieux: [number, number] | null = null
      /** dégagement autour d'un point : jusqu'où, en mètres, il n'y a que de l'eau dans le socle */
      const degagement = (x: number, z: number) => {
        let r = 0
        for (const rr of [12, 24, 36, 48, 60, 72]) {
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2
            const px = x + Math.cos(a) * rr
            const pz = z + Math.sin(a) * rr
            if (Math.abs(px) > B / 2 - 4 || Math.abs(pz) > B / 2 - 4 || hauteur(px, pz) > 0.02) return r
          }
          r = rr
        }
        return r
      }
      let meilleur = -Infinity
      for (let x = -B / 2 + 30; x < B / 2 - 30; x += 6)
        for (let z = -B / 2 + 30; z < B / 2 - 30; z += 6) {
          if (Math.hypot(x - quai.x, z - quai.z) < 90) continue
          const r = degagement(x, z)
          if (r < 36) continue
          const note = r * 4 - Math.hypot(x - cible[0], z - cible[1])
          if (note > meilleur) {
            meilleur = note
            mieux = [x, z]
          }
        }
      if (mieux) navire(mieux[0], mieux[1], Math.atan2(quai.uz, quai.ux) + 2.2, 50, lin('#6e3a2c'), false)
    }
  }

  // ---------- la galerie : un point de repère discret au-dessus de son toit ----------
  const yGal = ySol + REZ + ETAGE + 6

  const groupe = new THREE.Group()
  scene.add(groupe)
  // ordre de dessin : ce qui cache d'abord (toits, murs), ce qui est caché ensuite (le sol en dernier)
  const RANG = { toit: 0, mur: 1, detail: 2, petit: 3, feuilles: 5, sol: 8, socle: 9 }
  const ajouter = (lot: Lot, mat: THREE.Material, rang: number) => {
    const me = new THREE.Mesh(lot.geometrie(), mat)
    me.castShadow = true
    me.receiveShadow = true
    me.renderOrder = rang
    groupe.add(me)
    return me
  }
  ajouter(toles, matTole, RANG.toit)
  ajouter(betons, matBeton, RANG.toit)
  ajouter(facades, matFacade, RANG.mur)
  ajouter(pleins, matPlein, RANG.detail)
  ajouter(fers, matFer, RANG.detail).customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: fer, alphaTest: 0.5 })

  // ---------- la façade de la galerie, peinte ----------
  // Un canevas sans éclairage ni courbe : il porte déjà la lumière du DOM. La nuit et l’heure dorée s’y posent comme
  // sur les matières de persiennes.css (--matiere) ; les lampes de la nuit sont peintes à part et s’ajoutent.
  const uFac = { tLum: { value: null as THREE.Texture | null }, uJour: { value: 1 }, uChaud: { value: 0.3 } }
  let texFac: THREE.CanvasTexture | null = null
  let texLum: THREE.CanvasTexture | null = null
  const matFacadeGalerie = new THREE.MeshBasicMaterial()
  matFacadeGalerie.onBeforeCompile = sh => {
    sh.uniforms.uNet = uNet
    Object.assign(sh.uniforms, uFac)
    sh.fragmentShader = sh.fragmentShader
      .replace(
        'void main() {',
        `layout(location = 1) out highp vec4 gNet;
        uniform vec2 uNet; uniform sampler2D tLum; uniform float uJour, uChaud;
        vec3 versSrgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
        vec3 versLin(vec3 c){ return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
        void main() {`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        { vec3 s = versSrgb(diffuseColor.rgb);
          s = mix(s, vec3(1., .588, .275), uChaud * uJour * .16);
          s = mix(s, vec3(.035, .059, .173), (1. - uJour) * .74);
          diffuseColor.rgb = versLin(s) + texture2D(tLum, vMapUv).rgb * (1. - uJour); }`,
      )
      .replace('#include <tonemapping_fragment>', 'gNet = vec4(1.0 - smoothstep(0.0, 1.0, abs(1.0 / gl_FragCoord.w - uNet.x) * uNet.y), 0.0, 0.0, 1.0);')
  }
  matFacadeGalerie.customProgramCacheKey = () => 'facade-galerie'
  const largeurTex = Math.min(renderer.capabilities.maxTextureSize, (window.devicePixelRatio || 1) > 1.3 ? 3072 : 2048)
  const enTexture = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = anis
    t.generateMipmaps = true
    t.minFilter = THREE.LinearMipmapLinearFilter
    return t
  }
  async function peindreLaFacade(fa: FacadeMaquette) {
    const { albedo, lumiere } = await peindreFacade(fa.disposition, LARGEUR, ENTERRE, fa.textes, fa.lumiere, largeurTex / LARGEUR)
    const ancienne = [texFac, texLum]
    texFac = enTexture(albedo)
    texLum = enTexture(lumiere)
    matFacadeGalerie.map = texFac
    uFac.tLum.value = texLum
    uFac.uJour.value = fa.lumiere.jour
    uFac.uChaud.value = fa.lumiere.chaud
    for (const t of ancienne) t?.dispose()
  }
  await peindreLaFacade(
    options.facade?.() ?? {
      disposition: disposition(1440, 900),
      textes: { main: 'Gallerie d’art', script: 'de Jacmel', small: 'Rue Barranquilla', rue: 'Rue Barranquilla' },
      lumiere: { jour: 1, chaud: 0.3, sunX: 0.6, rgb: [255, 240, 214], ombreX: 16, ombreY: 12 },
    },
  )
  {
    const gauche = new THREE.Vector3(porte.x, 0, porte.z).addScaledVector(U, -LARGEUR / 2)
    const droite = new THREE.Vector3(porte.x, 0, porte.z).addScaledVector(U, LARGEUR / 2)
    const yb = ySol - ENTERRE
    const yh = ySol + REZ + ETAGE
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([gauche.x, yb, gauche.z, droite.x, yb, droite.z, droite.x, yh, droite.z, gauche.x, yh, gauche.z], 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 2, 3].flatMap(() => [porte.nx, 0, porte.nz]), 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
    g.setIndex([0, 1, 2, 0, 2, 3])
    const me = new THREE.Mesh(g, matFacadeGalerie)
    me.renderOrder = RANG.mur
    me.castShadow = true
    groupe.add(me)
  }

  jalon('marché et wharf')
  // ---------- le sol et le socle ----------
  {
    const g = new THREE.PlaneGeometry(B, B, GR, GR)
    g.rotateX(-Math.PI / 2)
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) pos.setY(i, relief[i])
    g.computeVertexNormals()
    const sol = new THREE.Mesh(g, matSol)
    sol.renderOrder = RANG.sol
    sol.receiveShadow = true
    sol.castShadow = true
    groupe.add(sol)

    const T = 26
    const lot = new Lot()
    const seg = (x0: number, z0: number, x1: number, z1: number, b: number, n: V) => {
      for (let i = 0; i < GR; i++) {
        const t0 = i / GR
        const t1 = (i + 1) / GR
        const a: P2 = [x0 + (x1 - x0) * t0, z0 + (z1 - z0) * t0]
        const c: P2 = [x0 + (x1 - x0) * t1, z0 + (z1 - z0) * t1]
        const ha = hauteur(a[0], a[1])
        const hc = hauteur(c[0], c[1])
        const v1 = 1 - b / 4
        const v0 = 1 - (b + 1) / 4
        lot.tri([a[0], -T, a[1]], [c[0], -T, c[1]], [c[0], hc, c[1]], [t0, v0], [t1, v0], [t1, v1], BLANC, BLANC, BLANC, n)
        lot.tri([a[0], -T, a[1]], [c[0], hc, c[1]], [a[0], ha, a[1]], [t0, v0], [t1, v1], [t0, v1], BLANC, BLANC, BLANC, n)
      }
    }
    const h = B / 2
    seg(-h, h, h, h, 0, [0, 0, 1])
    seg(h, h, h, -h, 1, [1, 0, 0])
    seg(h, -h, -h, -h, 2, [0, 0, -1])
    seg(-h, -h, -h, h, 3, [-1, 0, 0])
    const flancs = new THREE.Mesh(lot.geometrie(), matCotes)
    flancs.castShadow = true
    flancs.renderOrder = RANG.socle
    flancs.receiveShadow = true
    groupe.add(flancs)

    // plinthe de bois sombre, filet de laiton
    const pl = new THREE.Mesh(new THREE.BoxGeometry(B + 7, 13, B + 7), matSocle)
    pl.position.y = -T - 6.5
    pl.renderOrder = RANG.socle
    pl.castShadow = true
    pl.receiveShadow = true
    groupe.add(pl)
    const laiton = new THREE.Mesh(new THREE.BoxGeometry(B + 7.6, 0.7, B + 7.6), film(new THREE.MeshLambertMaterial({ color: '#94702f' })))
    laiton.position.y = -T - 0.3
    laiton.renderOrder = RANG.socle
    groupe.add(laiton)

    // ombre douce sous l’objet : celle d’un socle posé, pas un halo
    const c = document.createElement('canvas')
    c.width = c.height = 512
    const ctx = c.getContext('2d')!
    ctx.filter = 'blur(22px)'
    ctx.fillStyle = 'rgba(18,12,6,.72)'
    ctx.fillRect(66, 66, 380, 380)
    const ombre = new THREE.Mesh(new THREE.PlaneGeometry(B * 1.38, B * 1.38), film(new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }), false))
    ombre.rotation.x = -Math.PI / 2
    ombre.position.set(2.5, -T - 13.1, 3.5)
    scene.add(ombre)
  }

  jalon('sol')
  await souffle()
  // ---------- clôtures, poteaux, passants ----------
  {
    const crepis = ['#d8cdb4', '#c9c0ae', '#e2d6bd', '#b8b3a6', '#d9b98c', '#a9c4b6'].map(lin)
    for (const c of D.clotures) {
      const coul = crepis[Math.floor(c.c * 6) % 6]
      for (let i = 1; i < c.p.length; i++) {
        const [ax, az] = c.p[i - 1]
        const [bx, bz] = c.p[i]
        const l = Math.hypot(bx - ax, bz - az)
        const mx = (ax + bx) / 2
        const mz = (az + bz) / 2
        const y = hauteur(mx, mz)
        pleins.boite(mx, y + c.h / 2, mz, l + 0.1, c.h, 0.28, Math.atan2(bz - az, bx - ax), coul, fois(coul, 0.68))
        pleins.boite(mx, y + c.h + 0.05, mz, l + 0.14, 0.1, 0.42, Math.atan2(bz - az, bx - ax), fois(coul, 1.08))
      }
    }
    const fil: number[] = []
    const bois = lin('#5e4a36')
    for (const ligne of poteaux) {
      ligne.forEach(([x, z], i) => {
        const y = hauteur(x, z)
        pleins.boite(x, y + 4.4, z, 0.2, 8.8, 0.2, 0, bois, fois(bois, 0.7))
        pleins.boite(x, y + 8.3, z, 1.5, 0.12, 0.14, i, bois)
        if (i === 0) return
        const [px, pz] = ligne[i - 1]
        const py = hauteur(px, pz)
        for (const dec of [-0.55, 0, 0.55]) {
          const seg = 8
          for (let k = 0; k < seg; k++) {
            const t0 = k / seg
            const t1 = (k + 1) / seg
            const sag = (t: number) => 4 * t * (1 - t) * 0.62
            fil.push(px + (x - px) * t0 + dec * 0.3, py + 8.3 + (y - py) * t0 - sag(t0), pz + (z - pz) * t0 + dec, px + (x - px) * t1 + dec * 0.3, py + 8.3 + (y - py) * t1 - sag(t1), pz + (z - pz) * t1 + dec)
          }
        }
      })
    }
    const gf = new THREE.BufferGeometry()
    gf.setAttribute('position', new THREE.Float32BufferAttribute(fil, 3))
    groupe.add(new THREE.LineSegments(gf, film(new THREE.LineBasicMaterial({ color: 0x14130f, transparent: true, opacity: 0.44 }))))

    const corps = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.24, 1.0, 2, 8), film(new THREE.MeshLambertMaterial()), gens.length)
    const tetes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 10, 8), film(new THREE.MeshLambertMaterial({ color: '#3a271b' })), gens.length)
    corps.castShadow = true
    const hab = ['#d83a34', '#f2c230', '#1f8a70', '#2b67b7', '#f4efe2', '#c32f83', '#2a2b33', '#e07a2f', '#f8f6ef'].map(h => new THREE.Color(h))
    const M = new THREE.Matrix4()
    gens.forEach(([x, z, c], i) => {
      const y = hauteur(x, z)
      M.makeTranslation(x, y + 0.86, z)
      corps.setMatrixAt(i, M)
      corps.setColorAt(i, hab[Math.floor(c * 9) % 9])
      M.makeTranslation(x, y + 1.78, z)
      tetes.setMatrixAt(i, M)
    })
    corps.renderOrder = tetes.renderOrder = RANG.petit
    groupe.add(corps, tetes)
  }

  jalon('rues')
  await souffle()
  // ---------- arbres : couronnes de feuilles ----------
  const verts = ['#2d5a30', '#376436', '#426f38', '#29502f', '#4e7a3c', '#335c33', '#5a8040'].map(h => new THREE.Color(h))
  {
    const lot = new Lot()
    const tirage = (i: number, j: number) => hache(i + 1.7, j + 0.3)
    for (let i = 0; i < 74; i++) {
      // des cartes de feuillage réparties sur une calotte
      const u = tirage(i, 1)
      const v = tirage(i, 2)
      const th = u * Math.PI * 2
      const cp = 1 - v * 1.45
      const sp = Math.sqrt(Math.max(0, 1 - cp * cp))
      const d: V = [Math.cos(th) * sp, cp * 0.78, Math.sin(th) * sp]
      const R = 0.68 + tirage(i, 3) * 0.3
      const c: V = [d[0] * R, d[1] * R, d[2] * R]
      const t1 = norm(cross(d, [tirage(i, 4) - 0.5, tirage(i, 5) - 0.5, tirage(i, 6) - 0.5]))
      const t2 = norm(cross(d, t1))
      const S = 0.6 + tirage(i, 7) * 0.3
      const a: V = [c[0] - t1[0] * S - t2[0] * S, c[1] - t1[1] * S - t2[1] * S, c[2] - t1[2] * S - t2[2] * S]
      const b: V = [c[0] + t1[0] * S - t2[0] * S, c[1] + t1[1] * S - t2[1] * S, c[2] + t1[2] * S - t2[2] * S]
      const e: V = [c[0] + t1[0] * S + t2[0] * S, c[1] + t1[1] * S + t2[1] * S, c[2] + t1[2] * S + t2[2] * S]
      const f: V = [c[0] - t1[0] * S + t2[0] * S, c[1] - t1[1] * S + t2[1] * S, c[2] - t1[2] * S + t2[2] * S]
      const k = 0.5 + (d[1] + 0.8) * 0.36
      const col = fois(BLANC, k)
      lot.quad(a, b, e, f, norm([d[0], d[1] + 0.25, d[2]]), [0, 0, 1, 1], col)
    }
    const geo = lot.geometrie()
    const mat = film(new THREE.MeshLambertMaterial({ map: feuilles, alphaTest: 0.45, vertexColors: true, side: THREE.DoubleSide }))
    const inst = new THREE.InstancedMesh(geo, mat, arbres.length * 2)
    inst.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: feuilles, alphaTest: 0.45 })
    inst.castShadow = true
    inst.receiveShadow = true
    const troncs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.32, 1, 7), film(new THREE.MeshLambertMaterial({ color: '#57412d' })), arbres.length)
    troncs.castShadow = true
    const M = new THREE.Matrix4()
    const Q = new THREE.Quaternion()
    const E = new THREE.Euler()
    let k = 0
    arbres.forEach(([x, z, s, c], i) => {
      const y = hauteur(x, z)
      const haut = 1.25 * s
      M.compose(new THREE.Vector3(x, y + haut / 2, z), Q.identity(), new THREE.Vector3(1, haut, 1))
      troncs.setMatrixAt(i, M)
      for (let j = 0; j < 2; j++) {
        E.set(0, hache(i, j + 2) * 6.28, 0)
        const t = s * (j === 0 ? 1.12 : 0.74)
        const a = hache(i, j) * 6.28
        const r = j === 0 ? 0 : s * 0.62
        const ax = 0.82 + hache(i, j + 5) * 0.42
        const az = 0.82 + hache(i, j + 6) * 0.42
        M.compose(new THREE.Vector3(x + Math.cos(a) * r, y + haut + s * (j === 0 ? 0.5 : 0.28), z + Math.sin(a) * r), Q.setFromEuler(E), new THREE.Vector3(t * ax, t * (0.66 + hache(i, j + 7) * 0.26), t * az))
        inst.setMatrixAt(k, M)
        inst.setColorAt(k, verts[Math.floor(c * 7 + j) % 7])
        k++
      }
    })
    inst.renderOrder = RANG.feuilles
    troncs.renderOrder = RANG.petit
    groupe.add(inst, troncs)
  }

  await souffle()
  // ---------- palmiers ----------
  {
    const stipe = new Lot()
    const brun = lin('#80694e')
    const ex = (h: number) => (h * h) / 90
    for (let s = 0; s < 7; s++) {
      const a0 = (s / 7) * Math.PI * 2
      const a1 = ((s + 1) / 7) * Math.PI * 2
      for (let y = 0; y < 6; y++) {
        const R0 = 0.36 - y * 0.03
        const R1 = 0.36 - (y + 1) * 0.03
        const h0 = (y / 6) * 11
        const h1 = ((y + 1) / 6) * 11
        const p = (R: number, a: number, h: number): V => [Math.cos(a) * R + ex(h), h, Math.sin(a) * R]
        stipe.quad(p(R0, a0, h0), p(R0, a1, h0), p(R1, a1, h1), p(R1, a0, h1), norm([Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)]), [0, 0, 1, 1], fois(brun, 0.74 + y * 0.05))
      }
    }
    const fr = new Lot()
    const top: V = [121 / 90, 11, 0]
    for (let f = 0; f < 15; f++) {
      const a = (f / 15) * Math.PI * 2 + (f % 2) * 0.13
      const L = 5.6 + (f % 3) * 0.9
      const lever = f % 2 ? 0.8 : 0.3
      const dir: V = [Math.cos(a), 0, Math.sin(a)]
      const lat: V = [-Math.sin(a), 0, Math.cos(a)]
      const larg = 1.15
      const P = (t: number, c: number): V => {
        const d = t * L
        const y = lever * d - 0.17 * d * d
        return [top[0] + dir[0] * d + lat[0] * c, top[1] + y - Math.abs(c) * 0.28, top[2] + dir[2] * d + lat[2] * c]
      }
      const teinte = fois(BLANC, f % 3 === 0 ? 1 : f % 3 === 1 ? 0.84 : 0.92)
      for (let i = 0; i < 8; i++) {
        const t0 = i / 8
        const t1 = (i + 1) / 8
        for (const s of [-1, 1]) {
          fr.quad(P(t0, 0), P(t1, 0), P(t1, s * larg), P(t0, s * larg), [0, 1, 0], [t0, 0.5, t1, s > 0 ? 1 : 0], fois(teinte, 0.74 + t0 * 0.3), teinte)
        }
      }
    }
    const nbp = palmiers.length
    const mP = film(new THREE.MeshLambertMaterial({ map: palme, alphaTest: 0.4, vertexColors: true, side: THREE.DoubleSide, color: '#4e7a3a' }))
    const iF = new THREE.InstancedMesh(fr.geometrie(), mP, nbp)
    iF.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: palme, alphaTest: 0.4 })
    iF.castShadow = true
    iF.receiveShadow = true
    const iS = new THREE.InstancedMesh(stipe.geometrie(), film(new THREE.MeshLambertMaterial({ vertexColors: true })), nbp)
    iS.castShadow = true
    const M = new THREE.Matrix4()
    const E = new THREE.Euler()
    const Q = new THREE.Quaternion()
    palmiers.forEach(([x, z, a, s], i) => {
      E.set(0, a, 0)
      M.compose(new THREE.Vector3(x, hauteur(x, z), z), Q.setFromEuler(E), new THREE.Vector3(s, s, s))
      iF.setMatrixAt(i, M)
      iS.setMatrixAt(i, M)
    })
    iF.renderOrder = RANG.feuilles
    iS.renderOrder = RANG.petit
    groupe.add(iF, iS)
  }

  jalon('végétation')
  await souffle()
  // ---------- canots et tap-taps ----------
  {
    const lot = new Lot()
    const profil = [0.02, 0.5, 0.82, 1, 1, 0.8, 0.46, 0.02]
    const L = 7
    for (let i = 0; i < profil.length - 1; i++) {
      const x0 = (i / (profil.length - 1) - 0.5) * L
      const x1 = ((i + 1) / (profil.length - 1) - 0.5) * L
      const w0 = profil[i] * 0.72
      const w1 = profil[i + 1] * 0.72
      for (const s of [-1, 1]) {
        lot.quad([x0, 0, s * w0 * 0.55], [x1, 0, s * w1 * 0.55], [x1, 0.72, s * w1], [x0, 0.72, s * w0], norm([0, 0.5, s]), [0, 0, 1, 1], BLANC)
      }
      lot.quad([x0, 0.3, -w0 * 0.9], [x1, 0.3, -w1 * 0.9], [x1, 0.3, w1 * 0.9], [x0, 0.3, w0 * 0.9], [0, 1, 0], [0, 0, 1, 1], fois(BLANC, 0.5))
    }
    const inst = new THREE.InstancedMesh(lot.geometrie(), film(new THREE.MeshLambertMaterial({ vertexColors: true })), D.canots.length)
    inst.castShadow = true
    const couleurs = ['#c23a2c', '#e9c64a', '#f1ede2', '#2e7f79', '#2d4f8e', '#e07a2f'].map(h => new THREE.Color(h))
    const M = new THREE.Matrix4()
    const E = new THREE.Euler()
    const Q = new THREE.Quaternion()
    D.canots.forEach(([x, z, a, c, flotte], i) => {
      E.set(0, a, 0)
      M.compose(new THREE.Vector3(x, flotte ? 0.05 : hauteur(x, z) + 0.05, z), Q.setFromEuler(E), new THREE.Vector3(1, 1, 1))
      inst.setMatrixAt(i, M)
      inst.setColorAt(i, couleurs[Math.floor(c * 6) % 6])
    })
    inst.renderOrder = RANG.petit
    groupe.add(inst)

    const v = new Lot()
    const noir = lin('#16171a')
    v.boite(0.9, 1.5, 0, 3.9, 1.7, 2.1, 0, BLANC)
    v.boite(-1.75, 1.15, 0, 1.5, 1.2, 2, 0, BLANC)
    v.boite(0.9, 2.42, 0, 4.2, 0.14, 2.3, 0, fois(BLANC, 1.1))
    v.boite(-1.75, 1.45, 0, 0.8, 0.5, 1.92, 0, lin('#27313a'))
    for (const q of [-1.9, 1.7]) for (const s of [-1, 1]) v.boite(q, 0.42, s * 1.02, 0.86, 0.84, 0.3, 0, noir)
    const vi = new THREE.InstancedMesh(v.geometrie(), film(new THREE.MeshLambertMaterial({ vertexColors: true })), vehicules.length)
    vi.castShadow = true
    const tap = ['#d83a34', '#f2c230', '#1f8a70', '#2b67b7', '#f07f2e', '#c32f83', '#f4efe2'].map(h => new THREE.Color(h))
    vehicules.forEach(([x, z, a, c], i) => {
      E.set(0, -a, 0)
      M.compose(new THREE.Vector3(x, hauteur(x, z) + 0.02, z), Q.setFromEuler(E), new THREE.Vector3(1, 1, 1))
      vi.setMatrixAt(i, M)
      vi.setColorAt(i, tap[Math.floor(c * 7) % 7])
    })
    vi.renderOrder = RANG.petit
    groupe.add(vi)
  }

  jalon('canots et tap-taps')
  // ---------- lumière ----------
  const sun = new THREE.DirectionalLight('#fff0dc', 3.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  const cam = sun.shadow.camera as THREE.OrthographicCamera
  const e = B * 0.82
  cam.left = -e
  cam.right = e
  cam.top = e
  cam.bottom = -e
  cam.near = 50
  cam.far = 2400
  sun.shadow.bias = -0.0002
  sun.shadow.normalBias = 0.4
  sun.shadow.radius = 2.4
  sun.shadow.blurSamples = 14
  const ciel = new THREE.HemisphereLight('#f2f6fb', '#b8a488', 1.55)
  scene.add(sun, sun.target, ciel)

  const a = (D.angle * Math.PI) / 180
  const est = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a))
  const nord = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a))

  let dernierSoleil = ''
  function soleil(elevation: number, azimut: number, chaud: number, nuit: boolean) {
    // rien à refaire s’il n’a pas bougé : la carte d’ombre coûte une image entière
    const s = `${elevation}|${azimut}|${chaud}|${nuit}`
    if (s === dernierSoleil) return
    dernierSoleil = s
    const el = (Math.max(14, Math.min(58, nuit ? 52 : elevation)) * Math.PI) / 180
    const az = ((nuit ? 150 : azimut) * Math.PI) / 180
    const dir = new THREE.Vector3().addScaledVector(est, Math.sin(az) * Math.cos(el)).addScaledVector(nord, Math.cos(az) * Math.cos(el)).add(new THREE.Vector3(0, Math.sin(el), 0))
    sun.position.copy(dir).multiplyScalar(1200)
    sun.target.position.set(0, 0, 0)
    sun.target.updateMatrixWorld()
    sun.color.set(nuit ? '#8ea6e0' : new THREE.Color('#fff4e6').lerp(new THREE.Color('#ffb675'), chaud).getStyle())
    sun.intensity = nuit ? 0.9 : 3.9
    scene.environmentIntensity = nuit ? 0.17 : 0.46
    ciel.intensity = nuit ? 0.32 : 1.55
    ciel.color.set(nuit ? '#7f92c8' : '#f2f6fb')
    ciel.groundColor.set(nuit ? '#2a2f44' : '#b8a488')
    matFacade.emissiveIntensity = nuit ? 1.9 : 0
    matSol.emissiveIntensity = nuit ? 1.5 : 0
    uNuit.value = nuit ? 1 : 0
    matCotes.color.set(nuit ? '#5a628c' : '#ffffff')
    {
      const d = (B * 0.86) / (0.6 * Math.tan((FOV0 * Math.PI) / 360))
      const oeil = new THREE.Vector3(Math.sin(repos.az) * Math.cos(repos.el), Math.sin(repos.el), Math.cos(repos.az) * Math.cos(repos.el)).multiplyScalar(d)
      uLune.value.set(B * 0.17, 0, B * 0.31).sub(oeil).normalize()
      uLune.value.y *= -1
    }
    renderer.shadowMap.needsUpdate = true
    aRendre = true
  }

  // ---------- caméra ----------
  // De la maquette sur son socle (longue focale) à la rue, face à la porte. On descend dans la ville en tournant vers la
  // galerie ; on passe au-dessus de la maison d’en face, le regard toujours assez plongeant pour voir le pied de la
  // façade par-dessus son toit ; puis on se pose au milieu de la rue, à hauteur d’homme, l’œil et la focale exactement
  // ceux de la porte du DOM. Le pas d’approche se lit en distance (logarithme) : la ville défile à vitesse égale.
  const FOV0 = 24
  const camera = new THREE.PerspectiveCamera(FOV0, 1, 20, 8000)
  const etat = { sx: 0, sy: 0, csx: 0, csy: 0, pas: 0, cpas: 0, devant: false, cachee: false, repos: false }
  const cible = new THREE.Vector3()
  const galerie = new THREE.Vector3(D.galerie[0], yGal, D.galerie[1])
  const centreFacade = new THREE.Vector3(porte.x, ySol + REZ / 2, porte.z)
  /** fin de la descente : la façade tient environ un tiers de l’écran */
  const D1 = 36
  const EL1 = 0.36
  /** la part du pas donnée à la descente ; le reste à l’arrivée dans la rue */
  const COUPURE = 0.55
  /** quand la 3D prend le relais de l’affiche en cours de route, le temps de rejoindre le défilement */
  const RELAIS_MS = 1200
  let relais: { de: number; t0: number } | null = null
  /** la descente démarre doucement ; elle garde sa vitesse à la coupure, où l’arrivée la reprend */
  const descente = (u: number) => u * u * (2 - u)
  // Tailles lues une fois par redimensionnement : les demander à chaque image obligerait le navigateur à tout remesurer.
  const vue = { l: 1, h: 1, dpr: 1, echelle: 1 }
  const distance = { d: 1, d0: 1 }
  let aRendre = true
  let raf = 0
  let vivant = true
  const lisse = (t: number) => {
    const x = Math.min(1, Math.max(0, t))
    return x * x * (3 - 2 * x)
  }

  function placerCamera() {
    camera.aspect = vue.l / vue.h
    // au repos, à l’écran, le socle occupe `echelle` de la hauteur du canevas
    const dist0 = (B * 0.86) / (vue.echelle * Math.tan((FOV0 * Math.PI) / 360))
    const a = Math.min(1, Math.max(0, etat.cpas))
    const ln0 = Math.log(dist0)
    const ln1 = Math.log(D1)
    const ln2 = Math.log(D_FIN)
    // la descente démarre doucement ; l’arrivée ralentit jusqu’à se poser ; les deux vitesses se raccordent
    let ln: number
    if (a < COUPURE) ln = ln0 + (ln1 - ln0) * descente(a / COUPURE)
    else {
      const v = (a - COUPURE) / (1 - COUPURE)
      ln = ln1 + (ln2 - ln1) * (1 - (1 - v) * (1 - v))
    }
    const d = Math.exp(ln)
    const uD = Math.min(1, Math.max(0, (ln0 - ln) / (ln0 - ln1)))
    const vD = Math.min(1, Math.max(0, (ln1 - ln) / (ln1 - ln2)))
    // la souris fait pencher la maquette ; plus du tout une fois dans la rue
    const souris = (1 - 0.72 * lisse(uD)) * (1 - lisse(vD))
    const az = repos.az + (azPorte - repos.az) * lisse(uD) + etat.csx * 0.11 * souris
    const el = (vD > 0 ? EL1 * (1 - Math.pow(vD, 3.2)) : repos.el + (EL1 - repos.el) * lisse(uD)) + etat.csy * 0.055 * souris
    camera.fov = FOV0 + (FOV_FIN - FOV0) * lisse(vD)
    cible.set(0, -12, 14).lerp(centreFacade, lisse(uD))
    camera.position.set(cible.x + Math.sin(az) * Math.cos(el) * d, cible.y + Math.sin(el) * d, cible.z + Math.cos(az) * Math.cos(el) * d)
    camera.near = Math.max(vD > 0 ? 2.5 : 4, d * 0.2)
    camera.far = d + B * 4
    camera.lookAt(cible)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    distance.d = d
    distance.d0 = dist0
  }

  // ---------- ce que la façade du DOM recouvre ----------
  // Opaque, elle cache la plus grande part de l’image pendant l’arrivée. Un rectangle un peu plus petit qu’elle, écrit en
  // premier, tout contre l’œil et dans la seule profondeur, épargne au GPU ce qui est derrière : un tiers de son temps.
  const masque = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = -0.9999 * gl_Position.w; }',
      // les deux sorties de la cible sont déclarées, aucune n’est écrite (colorWrite)
      fragmentShader: 'layout(location = 1) out highp vec4 gNet; void main() { gl_FragColor = vec4(0.0); gNet = vec4(0.0); }',
      depthFunc: THREE.AlwaysDepth,
      colorWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      blending: THREE.NoBlending,
    }),
  )
  masque.renderOrder = -1000
  masque.frustumCulled = false
  masque.matrixAutoUpdate = false
  masque.visible = false
  scene.add(masque)
  /** la marge gardée peinte sous le bord de la façade, en pixels : le flou de la scène y puise encore */
  const MARGE = 30
  function placerMasque(lpx: number, hpx: number, echelle: number) {
    const k = REZ / hpx
    const marge = MARGE / echelle
    const l = (lpx - 2 * marge) * k
    const h = (hpx - 2 * marge) * k
    masque.matrix.makeBasis(new THREE.Vector3().copy(U).multiplyScalar(l), new THREE.Vector3(0, h, 0), new THREE.Vector3().crossVectors(U, new THREE.Vector3(0, 1, 0)))
    masque.matrix.setPosition(centreFacade)
    masque.matrixWorldNeedsUpdate = true
  }

  // ---------- la façade du DOM, posée sur la maison ----------
  // L’élément (largeur × hauteur px, son rez-de-chaussée haut de REZ mètres, centré sur la porte) est envoyé à l’écran
  // par une homographie : ce que la caméra fait du plan de la façade, en une matrice CSS.
  const PV = new THREE.Matrix4()
  function etatFacade(lpx: number, hpx: number): EtatFacade | null {
    const k = REZ / hpx
    const O = new THREE.Vector3(porte.x, ySol + REZ, porte.z).addScaledVector(U, (-lpx * k) / 2)
    PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const e = PV.elements
    // une colonne de PV × [U k | −k ŷ | O] : x, y et w du découpage
    const col = (x: number, y: number, z: number, w: number) => [
      e[0] * x + e[4] * y + e[8] * z + e[12] * w,
      e[1] * x + e[5] * y + e[9] * z + e[13] * w,
      e[3] * x + e[7] * y + e[11] * z + e[15] * w,
    ]
    const L = vue.l
    const Hh = vue.h
    const ecr = (c: number[]) => [(L / 2) * (c[0] + c[2]), (Hh / 2) * (c[2] - c[1]), c[2]]
    const [a0, b0, w0] = ecr(col(U.x * k, U.y * k, U.z * k, 0))
    const [a1, b1, w1] = ecr(col(0, -k, 0, 0))
    const [a2, b2, w2] = ecr(col(O.x, O.y, O.z, 1))
    const w = (x: number, y: number) => w0 * x + w1 * y + w2
    if (Math.min(w(0, 0), w(lpx, 0), w(lpx, hpx), w(0, hpx)) < 0.05) return null
    const pt = (x: number, y: number) => [(a0 * x + a1 * y + a2) / w(x, y), (b0 * x + b1 * y + b2) / w(x, y)]
    const f = (v: number) => +(v / w2).toPrecision(9)
    const css = `matrix3d(${f(a0)},${f(b0)},0,${f(w0)},${f(a1)},${f(b1)},0,${f(w1)},0,0,1,0,${f(a2)},${f(b2)},0,1)`
    const h0 = pt(lpx / 2, 0)
    const h1 = pt(lpx / 2, hpx)
    const echelle = Math.hypot(h1[0] - h0[0], h1[1] - h0[1]) / Hh
    // l’écran entier est-il dans le quadrilatère ? (à un pixel et demi près)
    const q = [pt(0, 0), pt(lpx, 0), pt(lpx, hpx), pt(0, hpx)]
    const dedans = (x: number, y: number) => {
      for (let i = 0; i < 4; i++) {
        const [x1, y1] = q[i]
        const [x2, y2] = q[(i + 1) % 4]
        if ((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1) < -1.5 * Math.hypot(x2 - x1, y2 - y1)) return false
      }
      return true
    }
    const couvre = dedans(0, 0) && dedans(L, 0) && dedans(L, Hh) && dedans(0, Hh)
    placerMasque(lpx, hpx, echelle)
    return { css, echelle, couvre, posee: etat.pas >= 1 && etat.cpas >= 1, tx: (L - lpx) / 2 }
  }

  // ---------- le rendu : profondeur de champ de macro, sortie filmique ----------
  // Un jeu de cibles : la scène (deux sorties anticrénelées, la couleur développée en 8 bits sRGB et la netteté)
  // et deux demi-images pour le flou. La profondeur n'est jamais « résolue » : ce chemin coûte plusieurs millisecondes
  // par image sur un GPU intégré.
  type Jeu = { k: number; scene: THREE.WebGLRenderTarget; a: THREE.WebGLRenderTarget; b: THREE.WebGLRenderTarget }
  /** `k` : la définition, rapportée à celle de l’écran ; `echantillons` : l’anticrénelage */
  const jeu = (k: number, echantillons = 4): Jeu => {
    const sc = new THREE.WebGLRenderTarget(4, 4, { count: 2, samples: echantillons, depthBuffer: true, resolveDepthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat })
    sc.textures[0].colorSpace = THREE.SRGBColorSpace
    sc.textures[1].format = THREE.RedFormat
    const demi = () => {
      const r = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat })
      r.texture.colorSpace = THREE.SRGBColorSpace
      return r
    }
    return { k, scene: sc, a: demi(), b: demi() }
  }
  const jeter = (j: Jeu) => {
    j.scene.dispose()
    j.a.dispose()
    j.b.dispose()
  }
  /** L'image à pleine définition : toujours celle qu'on voit à l'arrêt. */
  const jeuNet = jeu(1)
  /** Sur un appareil qui ne tiendrait pas 60 images par seconde, une image plus légère pendant que le défilement va vite. */
  let jeuVif: Jeu | null = null
  let dernier = jeuNet

  const ecran = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  const scenePost = new THREE.Scene()
  scenePost.add(ecran)
  const camPost = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }'
  // Les images gardées sont développées ; pour les mêler comme de la lumière, on les « redéveloppe à l'envers » d'abord.
  const COURBE = `
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      vec3 brut(vec3 y){ y = min(y, vec3(1.)); vec3 q = .59*y-.03; vec3 k = 2.51-2.43*y; return (q+sqrt(q*q+.56*y*k))/(2.*k); }
      vec4 lumiere(sampler2D s, vec2 uv){ vec4 c = texture2D(s,uv); return vec4(brut(c.rgb/max(c.a,1e-4))*c.a, c.a); }
      vec4 developpe(vec4 c){ return vec4(aces(c.rgb/max(c.a,1e-4))*c.a, c.a); }`
  const flou = new THREE.ShaderMaterial({
    vertexShader: VS,
    uniforms: { t: { value: null }, dir: { value: new THREE.Vector2() } },
    fragmentShader: `uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;${COURBE}
      void main(){ vec4 c = lumiere(t,vUv)*.227;
        c += (lumiere(t,vUv+dir*1.385)+lumiere(t,vUv-dir*1.385))*.316;
        c += (lumiere(t,vUv+dir*3.231)+lumiere(t,vUv-dir*3.231))*.0703;
        gl_FragColor=developpe(c); }`,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  })
  const finale = new THREE.ShaderMaterial({
    vertexShader: VS,
    uniforms: { t: { value: null }, b: { value: null }, n: { value: null } },
    fragmentShader: `uniform sampler2D t,b,n; varying vec2 vUv;${COURBE}
      vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
      void main(){
        float coc = 1. - texture2D(n,vUv).r;
        vec4 c = texture2D(t,vUv);
        if (coc > .004) c = developpe(mix(lumiere(t,vUv), lumiere(b,vUv), coc));
        float a = clamp(c.a, 0., 1.);
        gl_FragColor = vec4(min(srgb(c.rgb/max(a,1e-4))*a, vec3(a)), a); // jamais plus de couleur que d'opacité
      }`,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  })

  const tailler = (j: Jeu) => {
    const l = Math.max(2, Math.round(vue.l * vue.dpr * j.k))
    const h = Math.max(2, Math.round(vue.h * vue.dpr * j.k))
    j.scene.setSize(l, h)
    j.a.setSize(l >> 1, h >> 1)
    j.b.setSize(l >> 1, h >> 1)
  }
  function dimensionner() {
    const l = canvas.clientWidth || 1
    const h = canvas.clientHeight || 1
    const echelle = options.echelle()
    const dpr = Math.min(window.devicePixelRatio || 1, options.dprMax ?? (l * h > 1.1e6 ? 1.25 : 2))
    // rien n’a changé (la barre d’adresse d’un téléphone qui se replie) : on ne refait pas les images
    if (l === vue.l && h === vue.h && echelle === vue.echelle && dpr === vue.dpr) return
    Object.assign(vue, { l, h, echelle, dpr })
    renderer.setPixelRatio(vue.dpr)
    renderer.setSize(vue.l, vue.h, false)
    tailler(jeuNet)
    if (jeuVif) tailler(jeuVif)
    aRendre = true
  }

  // au repos, le socle n'occupe qu'un cinquième de l'écran : les passes d'image s'y limitent
  const coin = new THREE.Vector3()
  function zone(j: Jeu): [number, number, number, number] {
    const W = j.scene.width
    const Hc = j.scene.height
    if (distance.d < distance.d0 * 0.5) return [0, 0, W, Hc]
    let x0 = 1
    let x1 = -1
    let y0 = 1
    let y1 = -1
    const h = (B / 2) * 1.42 // tout le socle, et toute son ombre douce (1,38 B)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        for (const y of [-40, 24]) {
          coin.set(sx * h, y, sz * h).project(camera)
          x0 = Math.min(x0, coin.x)
          x1 = Math.max(x1, coin.x)
          y0 = Math.min(y0, coin.y)
          y1 = Math.max(y1, coin.y)
        }
    const X0 = Math.max(0, Math.floor((x0 * 0.5 + 0.5) * W) - 8)
    const Y0 = Math.max(0, Math.floor((y0 * 0.5 + 0.5) * Hc) - 8)
    const X1 = Math.min(W, Math.ceil((x1 * 0.5 + 0.5) * W) + 8)
    const Y1 = Math.min(Hc, Math.ceil((y1 * 0.5 + 0.5) * Hc) + 8)
    return [X0, Y0, Math.max(1, X1 - X0), Math.max(1, Y1 - Y0)]
  }

  function peindre(j: Jeu) {
    const [zx, zy, zw, zh] = zone(j)
    const partiel = zw < j.scene.width || zh < j.scene.height
    const dist = camera.position.distanceTo(cible)
    uNet.value.set(dist, 1 / Math.max(16, dist * (0.58 - 0.3 * etat.cpas))) // profondeur nette étroite : c’est elle qui dit « miniature »
    masque.visible = etat.devant
    // ni ciseau ni effacement partiel sur la cible anticrénelée : ils font quitter au GPU ses chemins rapides
    renderer.setRenderTarget(j.scene)
    renderer.clear()
    renderer.render(scene, camera)
    for (const q of [j.a, j.b]) {
      // effacées en entier : un effacement limité à la zone laisserait autour d'elle une image plus ancienne,
      // que le bord du flou ferait reparaître comme un cadre
      if (partiel) {
        q.scissorTest = false
        renderer.setRenderTarget(q)
        renderer.clear()
      }
      q.scissorTest = partiel
      q.scissor.set(zx >> 1, zy >> 1, (zw >> 1) + 2, (zh >> 1) + 2)
    }
    const px = 1 / j.a.width
    const py = 1 / j.a.height
    const rayon = (0.72 + etat.cpas * 0.5) * Math.max(1, vue.dpr * 0.8) * j.k
    ecran.material = flou
    let source = j.scene.textures[0]
    for (const [cx, cy, sortie] of [
      [rayon, 0, j.a],
      [0, rayon, j.b],
      [rayon * 2, 0, j.a],
      [0, rayon * 2, j.b],
    ] as [number, number, THREE.WebGLRenderTarget][]) {
      flou.uniforms.t.value = source
      flou.uniforms.dir.value.set(px * cx, py * cy)
      renderer.setRenderTarget(sortie)
      renderer.render(scenePost, camPost)
      source = sortie.texture
    }
    ecran.material = finale
    finale.uniforms.t.value = j.scene.textures[0]
    finale.uniforms.b.value = j.b.texture
    finale.uniforms.n.value = j.scene.textures[1]
    renderer.setRenderTarget(null)
    renderer.setScissorTest(false)
    if (partiel) renderer.clear()
    renderer.setScissorTest(partiel)
    const e = vue.dpr * j.k
    renderer.setScissor(Math.floor(zx / e), Math.floor(zy / e), Math.ceil(zw / e) + 1, Math.ceil(zh / e) + 1)
    renderer.render(scenePost, camPost)
    renderer.setScissorTest(false)
    dernier = j
  }

  /** le pas de l’approche où la maquette est grossie g fois : où la distance est divisée par g */
  function pasPour(g: number) {
    const but = Math.log(Math.max(1, g)) / Math.log(distance.d0 / D1)
    let lo = 0
    let hi = 1
    for (let i = 0; i < 24; i++) {
      const m = (lo + hi) / 2
      if (descente(m) < but) lo = m
      else hi = m
    }
    return lo * COUPURE
  }

  let tPrec = 0
  function boucle(t: number) {
    if (!vivant) return
    raf = requestAnimationFrame(boucle)
    // lissages en temps réel, pas en images : une image lente ne laisse pas la caméra en arrière
    const dt = Math.min(0.25, tPrec ? (t - tPrec) / 1000 : 1 / 60)
    tPrec = t
    const k = 1 - Math.exp(-dt / 0.19)
    etat.csx += (etat.sx - etat.csx) * k
    etat.csy += (etat.sy - etat.csy) * k
    const avant = etat.cpas
    if (relais) {
      relais.t0 ||= t
      const u = (t - relais.t0) / RELAIS_MS
      etat.cpas = relais.de + (etat.pas - relais.de) * lisse(u)
      if (u >= 1) relais = null
    } else etat.cpas += (etat.pas - etat.cpas) * (1 - Math.exp(-dt / 0.084))
    // presque arrivé : on arrive, pour que la dernière image soit exactement celle de la porte
    if (Math.abs(etat.pas - etat.cpas) < 0.0004) etat.cpas = etat.pas
    const elan = Math.abs(etat.pas - etat.cpas)
    // la façade du DOM couvre tout l’écran : rien à peindre derrière elle
    if (etat.repos) return
    // on s'arrête sur une image nette : après une image allégée, il en faut toujours une dernière à pleine définition
    if (Math.abs(etat.sx - etat.csx) + Math.abs(etat.sy - etat.csy) + elan > 0.0004 || avant !== etat.cpas || (dernier !== jeuNet && !etat.cachee)) aRendre = true
    if (!aRendre) return
    aRendre = false
    placerCamera()
    // la façade se pose d’abord : c’est elle qui dit si l’on verrait quelque chose de cette image
    options.cameraPlacee?.()
    if (!etat.cachee && !etat.repos) peindre(jeuVif && elan > 0.004 ? jeuVif : jeuNet)
  }

  soleil(38, 120, 0.2, false)
  dimensionner()
  placerCamera()
  jalon('scène prête')
  for (const t of [solC, solN, solR, solE, facC, facN, facE, toleC, toleN, cotes, fer, beton, feuilles, palme, texFac!, texLum!]) {
    renderer.initTexture(t)
    await souffle()
  }
  // les programmes sont compilés pour la cible où ils serviront : sinon ils le seraient une seconde fois, d'un bloc, à la première image
  jalon('textures envoyées')
  // Tous les programmes sont préparés en arrière-plan, pour la cible où ils serviront. Sans cela ils le seraient d'un
  // bloc à la première image, page figée : ceux de la scène, mais aussi ceux des ombres et des passes d'image.
  const temoins = new THREE.Group()
  for (const o of groupe.children) {
    if (!(o instanceof THREE.Mesh) || !o.castShadow) continue
    const m = o.material as THREE.MeshLambertMaterial
    const d = (o.customDepthMaterial ??= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })) as THREE.MeshDepthMaterial
    // three fera lui-même ces réglages au moment de l'ombre : le programme préparé doit être celui-là
    d.side = m.side
    d.alphaMap = m.alphaMap ?? null
    d.alphaTest = m.alphaTest
    d.map = m.map ?? null
    if (o instanceof THREE.InstancedMesh) {
      const t = new THREE.InstancedMesh(o.geometry, d, o.count)
      t.instanceMatrix = o.instanceMatrix
      t.instanceColor = o.instanceColor
      temoins.add(t)
    } else temoins.add(new THREE.Mesh(o.geometry, d))
  }
  renderer.setRenderTarget(jeuNet.scene)
  const prets = [renderer.compileAsync(scene, camera), renderer.compileAsync(temoins, camera, scene)]
  ecran.material = flou
  renderer.setRenderTarget(jeuNet.a)
  prets.push(renderer.compileAsync(scenePost, camPost))
  await Promise.all(prets)
  ecran.material = finale
  renderer.setRenderTarget(null)
  await renderer.compileAsync(scenePost, camPost)
  jalon('programmes compilés')
  await souffle()
  peindre(jeuNet)
  jalon('première image')

  // Banc d’essai, sur la vue la plus chargée de l’approche : grossie six fois, la ville remplit juste l’écran et presque
  // tout s’y voit encore. Il décide deux choses : si l’appareil est vraiment trop lent, l’affiche fixe reste ; s’il est
  // juste, les images du défilement rapide seront un peu allégées.
  {
    const gl = renderer.getContext() as WebGL2RenderingContext
    const chrono = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    const image = () => new Promise(r => requestAnimationFrame(r))
    const salve = (n: number, chaque?: (f: () => void) => void) => {
      for (let i = 0; i < n; i++) {
        etat.csx = Math.sin(i) * 0.3
        placerCamera()
        if (chaque) chaque(() => peindre(jeuNet))
        else peindre(jeuNet)
      }
    }
    etat.cpas = pasPour(6)
    await image()
    salve(3) // réveille le GPU
    let t = 0
    if (chrono) {
      // le GPU chronomètre lui-même quatre images
      const q: WebGLQuery[] = []
      salve(4, f => {
        const x = gl.createQuery()!
        gl.beginQuery(chrono.TIME_ELAPSED_EXT, x)
        f()
        gl.endQuery(chrono.TIME_ELAPSED_EXT)
        q.push(x)
      })
      for (let i = 0; i < 40 && !gl.getQueryParameter(q[3], gl.QUERY_RESULT_AVAILABLE); i++) await image()
      const ms = q.filter(x => gl.getQueryParameter(x, gl.QUERY_RESULT_AVAILABLE)).map(x => gl.getQueryParameter(x, gl.QUERY_RESULT) / 1e6).sort((x, y) => x - y)
      if (ms.length && !gl.getParameter(chrono.GPU_DISJOINT_EXT)) t = ms[ms.length >> 1]
      for (const x of q) gl.deleteQuery(x)
    }
    if (!t) {
      // à défaut, l'horloge : quatre images à la suite, puis on attend que le GPU ait vraiment fini
      const pixel = new Uint8Array(4)
      const t0 = performance.now()
      salve(4)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      t = (performance.now() - t0) / 4 - 1
    }
    etat.cpas = etat.csx = 0
    if (options.exigeant && t > 70) {
      vivant = false
      envRT.dispose()
      pmrem.dispose()
      jeter(jeuNet)
      renderer.dispose()
      throw new Error('appareil trop lent')
    }
    // Mesurée ainsi, à froid, une image coûte environ un tiers de plus qu'en plein défilement. Au-delà de 10 ms réelles
    // pour la seule maquette, la page entière ne tiendrait pas dans les 16,7 ms d'une image à 60 par seconde.
    // Ce qui coûte, ce sont les pixels de la ville, et surtout leur anticrénelage : deux échantillons au lieu de quatre
    // retirent un cinquième du temps, et ne se voient pas en mouvement. Une image plus petite en retirerait autant, mais
    // brouillerait les matières, et l'image nette reviendrait d'un coup à l'arrêt, comme une mise au point.
    const [k, echantillons] = options.allegement === false || t <= 13 ? [1, 4] : t <= 18 ? [1, 2] : t <= 30 ? [0.85, 2] : [0.72, 2]
    if (k < 1 || echantillons < 4) {
      jeuVif = jeu(k, echantillons)
      tailler(jeuVif)
      // préparé d'avance : la première image allégée ne coûte rien de plus que les autres
      peindre(jeuVif)
    }
    mesure = { ms: +t.toFixed(1), allegement: k, echantillons }
    placerCamera()
    peindre(jeuNet)
  }
  jalon('banc d’essai')
  raf = requestAnimationFrame(boucle)

  const v = new THREE.Vector3()
  return {
    regler({ souris, pas, devant, cachee, repos: r, depart }) {
      if (souris) [etat.sx, etat.sy] = souris
      if (pas !== undefined) etat.pas = Math.min(1, Math.max(0, pas))
      if (depart !== undefined) {
        etat.cpas = depart
        relais = Math.abs(etat.pas - depart) > 0.002 ? { de: depart, t0: 0 } : null
        if (!relais) etat.cpas = etat.pas
      }
      if (souris || pas !== undefined) aRendre = true
      if (devant !== undefined && devant !== etat.devant) {
        etat.devant = devant
        aRendre = true
      }
      if (cachee !== undefined && cachee !== etat.cachee) {
        etat.cachee = cachee
        if (!cachee) aRendre = true
      }
      if (r !== undefined && r !== etat.repos) {
        etat.repos = r
        if (!r) aRendre = true
      }
    },
    soleil,
    dimensionner,
    pointGalerie() {
      v.copy(galerie).project(camera)
      return { x: (v.x * 0.5 + 0.5) * vue.l, y: (-v.y * 0.5 + 0.5) * vue.h }
    },
    grossissement: () => distance.d0 / distance.d,
    pasPour,
    facade(largeur, hauteur, pas) {
      if (pas === undefined) return etatFacade(largeur, hauteur)
      // la caméra va voir là-bas et revient : rien n’est peint entre les deux
      const ici = [etat.pas, etat.cpas]
      etat.pas = etat.cpas = pas
      placerCamera()
      const e = etatFacade(largeur, hauteur)
      ;[etat.pas, etat.cpas] = ici
      placerCamera()
      return e
    },
    async peindreFacade(fa) {
      await peindreLaFacade(fa)
      if (!vivant) return
      renderer.initTexture(texFac!)
      renderer.initTexture(texLum!)
      aRendre = true
    },
    rendre(allegee = false) {
      placerCamera()
      peindre(allegee && jeuVif ? jeuVif : jeuNet)
    },
    mesure: () => mesure,
    detruire() {
      vivant = false
      cancelAnimationFrame(raf)
      envRT.dispose()
      pmrem.dispose()
      jeter(jeuNet)
      if (jeuVif) jeter(jeuVif)
      texFac?.dispose()
      texLum?.dispose()
      renderer.dispose()
    },
  }
}
