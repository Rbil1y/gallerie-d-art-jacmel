// Les images du site hors du site : celle qui s’affiche quand on partage son lien (public/partage.jpg), l’icône d’écran
// d’accueil (public/icone-180.png), et la porte fermée de la page 404 (public/porte-fermee.jpg).
// Le serveur de développement doit tourner. npm run dev, puis : npm run partage [port]
import sharp from 'sharp'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC = join(ROOT, 'public')
const PORT_DEV = process.argv[2] ?? '5177'

const icone = decodeURIComponent(/href="data:image\/svg\+xml,([^"]+)"/.exec(readFileSync(join(ROOT, 'index.html'), 'utf8'))[1])
const dessin = await sharp(Buffer.from(icone), { density: 72 * 4.6 }).resize(136, 136).png().toBuffer()
await sharp({ create: { width: 180, height: 180, channels: 3, background: '#F9F8F5' } })
  .composite([{ input: dessin }])
  .png()
  .toFile(join(PUBLIC, 'icone-180.png'))

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(c => c && existsSync(c))
if (!CHROME) throw new Error('Chrome introuvable : définissez CHROME=/chemin/vers/chrome')
const port = 9300 + Math.floor(Math.random() * 300)
const profil = join(tmpdir(), `partage-${port}`)
const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profil}`, '--no-first-run', '--hide-scrollbars', '--ignore-gpu-blocklist', '--enable-gpu', 'about:blank'], { stdio: 'ignore' })
const sleep = ms => new Promise(r => setTimeout(r, ms))
let cible
for (let i = 0; i < 60 && !cible; i++) {
  await sleep(200)
  cible = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(l => l.find(t => t.type === 'page')).catch(() => undefined)
}
try {
  if (!cible) throw new Error('Chrome ne répond pas')
  const ws = new WebSocket(cible.webSocketDebuggerUrl)
  await new Promise(r => (ws.onopen = r))
  let id = 0
  const attente = new Map()
  ws.onmessage = e => {
    const m = JSON.parse(e.data)
    attente.get(m.id)?.(m.result)
    attente.delete(m.id)
  }
  const send = (method, params = {}) => new Promise(r => { attente.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  const ev = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value
  await send('Page.enable')
  // un mardi, à 15 h 30 : la maison est ouverte, le soleil déjà bas
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const D=Date,o=Date.UTC(2026,10,10,20,30)-D.now();class F extends D{constructor(...a){a.length?super(...a):super(D.now()+o)}static now(){return D.now()+o}};window.Date=F})()` })
  for (const [nom, w, h, p] of [['partage', 1200, 630, 0.79], ['porte-fermee', 1600, 900, 0.53]]) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false })
    await send('Page.navigate', { url: `http://localhost:${PORT_DEV}/?motion=full` })
    let pret = false
    for (let i = 0; i < 120 && !pret; i++) {
      await sleep(200)
      pret = await ev(`!!document.querySelector('.seuil.is-vivante') && document.querySelector('.seuil__facade')?.style.opacity === '0.003'`)
    }
    if (!pret) throw new Error('la page n’est pas prête : npm run dev tourne-t-il ?')
    await ev(`scrollTo({top:(document.querySelector('.seuil').offsetHeight-innerHeight)*${p},behavior:'instant'})`)
    await sleep(2600)
    const s = await send('Page.captureScreenshot', { format: 'png' })
    const o = await sharp(Buffer.from(s.data, 'base64')).jpeg({ quality: 82, mozjpeg: true }).toFile(join(PUBLIC, `${nom}.jpg`))
    console.log(`${nom}.jpg ${o.width}×${o.height} ${Math.round(o.size / 1024)} Ko`)
  }
  ws.close()
} finally {
  proc.kill()
  await sleep(500)
  try {
    rmSync(profil, { recursive: true, force: true })
  } catch {}
}
process.exit(0)
