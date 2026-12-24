// Détoure le fer découpé de « Lasirèn » : la grande figure dressée dans l’axe de la porte (src/sections/Mur.tsx).
// assets/photos/lasiren.jpg → src/assets/fer/lasiren-{1200,2200}.webp (fer seul, fond transparent) et lasiren-ombre.webp
// (sa silhouette floue, l’ombre portée au mur). Fichiers versionnés : à relancer seulement si la photo change.
//   npm run detourage
// Convient à toute pièce sombre photographiée sur un mur clair et uni.
import sharp from 'sharp'
import { mkdir, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'src', 'assets', 'fer')
await mkdir(OUT, { recursive: true })

const L = 2200
/** au-dessus, et pas plus brun que GRIS (rouge moins bleu) : le mur, ou un reflet du métal (luminance 0–255) */
const MUR = 122
const GRIS = 23
/** l’ombre du fer sur le mur descend jusque-là : lisse et grise, quand le fer est martelé et brun */
const OMBRE = 92

/** les retouches à la main, propres à cette photo (en pixels, pour L = 2200) : le front, un reflet qui passerait pour du mur ;
 *  et deux jours entre les mèches, que leur ombre ferait passer pour un reflet */
const GARDER = [1040, 215, 1190, 320]
const PERCER = [1150, 70, 1270, 160]
const dans = ([x0, y0, x1, y1], i) => i % W >= x0 && i % W <= x1 && i >= y0 * W && i < y1 * W

const lire = flou => {
  const s = sharp(join(ROOT, 'assets/photos/lasiren.jpg')).resize(L).removeAlpha()
  return (flou ? s.blur(flou) : s).raw().toBuffer({ resolveWithObject: true })
}
const [{ data, info }, { data: doux }] = await Promise.all([lire(0), lire(1.6)])
const { width: W, height: H } = info
const N = W * H
const lum = new Float32Array(N)
const teinte = new Float32Array(N)
for (let i = 0; i < N; i++) {
  lum[i] = 0.299 * doux[i * 3] + 0.587 * doux[i * 3 + 1] + 0.114 * doux[i * 3 + 2]
  teinte[i] = doux[i * 3] - doux[i * 3 + 2]
}
/** ce qui change autour d’un point, à 3 px : presque rien sur le mur, beaucoup sur le métal */
const grain = i => Math.max(Math.abs(lum[i + 3] - lum[i - 3]) || 0, Math.abs(lum[i + 3 * W] - lum[i - 3 * W]) || 0)
const voisins = (i, f) => {
  const x = i % W
  if (x > 0) f(i - 1)
  if (x < W - 1) f(i + 1)
  if (i >= W) f(i - W)
  if (i < N - W) f(i + W)
}

const clair = i => lum[i] >= MUR && teinte[i] <= GRIS

// les régions claires, une à une : grandes, ou petites mais lisses, c’est le mur vu entre les branches ; le reste, des
// reflets sur le métal
const mur = new Uint8Array(N)
const vu = new Uint8Array(N)
const pile = new Int32Array(N)
for (let d = 0; d < N; d++) {
  if (vu[d] || !clair(d)) continue
  let n = 0
  let g = 0
  pile[n++] = d
  vu[d] = 1
  for (let k = 0; k < n; k++) {
    if (grain(pile[k]) < 26 || lum[pile[k]] > 172) g++
    voisins(pile[k], j => {
      if (vu[j] || !clair(j)) return
      vu[j] = 1
      pile[n++] = j
    })
  }
  if (dans(GARDER, d)) continue
  if (n >= 2500 || (n >= 260 && dans(PERCER, pile[n >> 1])) || (n >= 260 && g / n > 0.45)) for (let q = 0; q < n; q++) mur[pile[q]] = 1
}
// puis le mur gagne dans son ombre, tant qu’elle reste lisse et grise : il s’arrête à l’arête du fer
{
  let n = 0
  for (let i = 0; i < N; i++) if (mur[i]) pile[n++] = i
  for (let k = 0; k < n; k++) {
    const i = pile[k]
    voisins(i, j => {
      if (mur[j] || lum[j] < OMBRE || teinte[j] > GRIS || lum[i] - lum[j] > 11 || grain(j) > 46) return
      mur[j] = 1
      pile[n++] = j
    })
  }
}

// les miettes : un éclat isolé, trop petit pour être du fer
vu.fill(0)
for (let d = 0; d < N; d++) {
  if (vu[d] || mur[d]) continue
  let n = 0
  pile[n++] = d
  vu[d] = 1
  for (let k = 0; k < n; k++)
    voisins(pile[k], j => {
      if (vu[j] || mur[j]) return
      vu[j] = 1
      pile[n++] = j
    })
  if (n < 6000) for (let q = 0; q < n; q++) mur[pile[q]] = 1
}

// le bord : la découpe, à peine adoucie et rentrée d’un pixel ; sa couleur est celle du fer juste à côté, jamais celle du
// mur, sinon un liseré clair l’entourerait la nuit
const plein = Buffer.alloc(N)
for (let i = 0; i < N; i++) plein[i] = mur[i] ? 0 : 255
const { data: bord, info: ib } = await sharp(plein, { raw: { width: W, height: H, channels: 1 } }).blur(1.5).raw().toBuffer({ resolveWithObject: true })
const sortie = Buffer.alloc(N * 4)
const R = 4
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const i = y * W + x
    const b = bord[i * ib.channels] / 255
    const t = Math.min(1, Math.max(0, (b - 0.5) / 0.4))
    const a = t * t * (3 - 2 * t)
    sortie[i * 4 + 3] = Math.round(a * 255)
    let [r, v, u, n] = [0, 0, 0, 0]
    if (a > 0 && b < 0.985)
      for (let q = Math.max(0, y - R); q <= Math.min(H - 1, y + R); q++)
        for (let p = Math.max(0, x - R); p <= Math.min(W - 1, x + R); p++) {
          const j = q * W + p
          if (bord[j * ib.channels] < 251) continue
          r += data[j * 3]
          v += data[j * 3 + 1]
          u += data[j * 3 + 2]
          n++
        }
    const c = n ? [r / n, v / n, u / n] : [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]]
    for (let k = 0; k < 3; k++) sortie[i * 4 + k] = c[k]
  }

const fer = () => sharp(sortie, { raw: { width: W, height: H, channels: 4 } })
for (const w of [1200, 2200]) await fer().resize(w).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(join(OUT, `lasiren-${w}.webp`))

// l’ombre : la silhouette seule, floue, avec de la marge pour que le flou ne soit pas coupé (sauf en bas, posé au sol)
const o = 640
const h = Math.round((o * H) / W)
const m = 40
const marge = await fer().resize(o, h).extend({ top: m, left: m, right: m, bottom: 0, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
const alpha = await sharp(marge).extractChannel(3).blur(5).raw().toBuffer({ resolveWithObject: true })
const noir = Buffer.alloc(alpha.info.width * alpha.info.height * 4)
for (let i = 0; i < alpha.info.width * alpha.info.height; i++) noir[i * 4 + 3] = alpha.data[i * alpha.info.channels]
await sharp(noir, { raw: { width: alpha.info.width, height: alpha.info.height, channels: 4 } }).webp({ quality: 60, alphaQuality: 80, effort: 6 }).toFile(join(OUT, 'lasiren-ombre.webp'))

for (const f of ['lasiren-1200.webp', 'lasiren-2200.webp', 'lasiren-ombre.webp']) console.log(f, Math.round((await stat(join(OUT, f))).size / 1024), 'Ko')
console.log(`${W}×${H}, ombre ${alpha.info.width}×${alpha.info.height}`)
