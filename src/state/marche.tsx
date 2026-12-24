// La marche : passé la porte, le défilement fait avancer le long d’un seul mur, de la terre à la mer.
// L’écran reste collé à la maison (styles/seuil.css : .passage) pendant que le mur glisse ; ici, on le mesure, on écrit sa
// place à chaque image, et on pose dans la page les repères dont la navigation a besoin.
// Mouvement réduit, ou écran très bas : pas de marche, les mêmes pièces se suivent de haut en bas.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { PLAN_MUR, pointer, surLePlan } from '../components/Plan'
import { useScrollApi, type Room } from './scroll'
import { tracer, type Arret, type Trace } from '../lib/marche'
import { reducedMotion } from '../lib/motion'
import { useMedia } from '../lib/useMedia'

type Repere = { id: string; s: number }
export type Reperes = {
  longueur: number
  ancres: Repere[]
  pieces: { room: Room; de: number; a: number }[]
  /** la place de chaque œuvre et de chaque salle sur la ligne, de 0 à 1 */
  oeuvres: { id: string; f: number }[]
  salles: { id: string; f: number }[]
}
const VIDE: Reperes = { longueur: 0, ancres: [], pieces: [], oeuvres: [], salles: [] }

type Refs = Record<'mur' | 'monde' | 'piste' | 'baie' | 'vous', RefObject<HTMLDivElement | null>>
type MarcheApi = {
  active: boolean
  /** on s’en approche : l’heure de charger les images */
  proche: boolean
  reperes: Reperes
  refs: Refs
  /** en passant la porte : la taille à laquelle paraît le mur du fond (1 : on y est) */
  reculer: (taille: number) => void
  /** aller devant une œuvre */
  versOeuvre: (id: string) => void
  /** aller à une place du mur (0 : la porte ; 1 : la mer), tout de suite */
  versPlace: (f: number) => void
}

const MarcheContext = createContext<MarcheApi | null>(null)
/** L’œuvre devant laquelle on est, à part : elle change en pleine marche, et seule la ligne s’en sert. */
const OeuvreContext = createContext('')

const borne = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export function MarcheProvider({ children }: { children: ReactNode }) {
  const { scrollTo } = useScrollApi()
  const [reduit] = useState(reducedMotion)
  const basse = useMedia('(max-height: 520px)')
  const active = !reduit && !basse
  const [proche, setProche] = useState(false)
  const [reperes, setReperes] = useState(VIDE)
  const [oeuvre, setOeuvre] = useState('')

  const mur = useRef<HTMLDivElement>(null)
  const monde = useRef<HTMLDivElement>(null)
  const piste = useRef<HTMLDivElement>(null)
  const baie = useRef<HTMLDivElement>(null)
  const vous = useRef<HTMLDivElement>(null)
  const refs = useMemo(() => ({ mur, monde, piste, baie, vous }), [])

  const vif = useRef({
    trace: null as Trace | null,
    debut: 0,
    bout: 0,
    largeur: 0,
    oeil: 1700,
    taille: 1,
    demande: 0,
    oeuvres: [] as { id: string; x: number }[],
    /** ce qui se peint, et s’éteint loin de nous : [élément, début, fin] sur le mur */
    /** du mur au plan de la maison : [place sur le mur, place sur le plan] */
    plan: [] as [number, number][],
    morceaux: [] as { el: HTMLElement; a: number; b: number; la: boolean }[],
    /** le sol : court, il nous suit par pas entiers de carreaux ; `fin` : là où il s’arrête, devant la baie */
    sol: { el: null as HTMLElement | null, largeur: 0, pas: 1, fin: 0, n: -1 },
    /** les salles sombres : [début, fin] sur le mur */
    sombres: [] as [number, number][],
    obscur: false,
    mer: false,
    dedans: false,
    arrete: false,
    attente: 0,
  })

  const ecrire = useCallback(() => {
    const v = vif.current
    v.demande = 0
    const m = monde.current
    if (!v.trace || !m) return
    const s = borne(window.scrollY - v.debut, 0, v.trace.longueur)
    const x = v.trace.x(s)
    const e = v.trace.echelle(x) * v.taille
    m.style.transform = `translate3d(${(-x).toFixed(2)}px, 0px, ${(v.oeil * (1 - 1 / e)).toFixed(2)}px)`
    // Seul ce qui est proche reste peint : le mur entier (treize écrans) prendrait au GPU la mémoire de la façade, qu’il
    // faudrait repeindre d’un bloc devant la porte. (Transparent plutôt que caché : le clavier y accède toujours.)
    const g = v.taille < 1 ? 0 : 0.8 * v.largeur
    const d_ = v.taille < 1 ? 1.05 * v.largeur : 1.9 * v.largeur
    for (const q of v.morceaux) {
      // la salle d’après se peint d’avance quand on s’arrête : l’à-coup de sa première peinture ne se voit pas
      const la = q.b > x - g && (q.a < x + d_ || (q.a < x + 3 * v.largeur && (q.la || v.arrete)))
      if (la !== q.la) q.el.style.opacity = (q.la = la) ? '' : '0'
    }
    if (v.sol.el) {
      const n = Math.max(0, Math.floor((v.sol.fin - (x + v.largeur * 1.75)) / v.sol.pas))
      if (n !== v.sol.n) v.sol.el.style.transform = `translate3d(${(v.sol.fin - (v.sol.n = n) * v.sol.pas - v.sol.largeur).toFixed(1)}px, 0px, 0px) rotateX(90deg)`
    }
    // la baie est loin derrière le mur : elle bouge moitié moins
    const mer = x > v.bout - v.largeur * 1.7
    if (baie.current) {
      if (mer !== v.mer) baie.current.style.visibility = (v.mer = mer) ? 'visible' : 'hidden'
      if (mer) baie.current.style.transform = `translate3d(${((v.bout - x) * 0.5).toFixed(1)}px, 0px, 0px)`
    }
    if (vous.current) vous.current.style.transform = `translate3d(${(v.bout ? (x / v.bout) * (vous.current.parentElement?.clientWidth ?? 0) : 0).toFixed(1)}px, 0px, 0px)`
    // la ligne paraît une fois entré ; l’en-tête, le dock et elle passent au noir avec la salle
    const dedans = s > v.largeur * 0.12
    if (dedans !== v.dedans) document.querySelector('.ligne')?.toggleAttribute('data-la', (v.dedans = dedans))
    // …et le point rouge du plan avance avec nous
    let k = 0
    while (k < v.plan.length - 2 && x > v.plan[k + 1][0]) k++
    if (v.plan.length > 1) {
      const [[x0, p0], [x1, p1]] = [v.plan[k], v.plan[k + 1]]
      surLePlan.x = p0 + (p1 - p0) * borne((x - x0) / Math.max(1, x1 - x0), 0, 1)
      pointer()
    }
    const c = x + v.largeur / 2
    const obscur = dedans && window.scrollY < v.debut + v.trace.longueur + 40 && v.sombres.some(([a, b]) => c > a && c < b)
    if (obscur !== v.obscur) {
      v.obscur = obscur
      for (const sel of ['.hdr', '.dock', '.ligne']) document.querySelector(sel)?.toggleAttribute('data-obscur', obscur)
    }
    let id = ''
    let ecart = Infinity
    for (const o of v.oeuvres) if (Math.abs(o.x - x) < ecart) [id, ecart] = [o.id, Math.abs(o.x - x)]
    setOeuvre(id)
  }, [])
  const demander = useCallback(() => {
    const v = vif.current
    v.arrete = false
    v.demande ||= requestAnimationFrame(ecrire)
    clearTimeout(v.attente)
    v.attente = window.setTimeout(() => {
      if (v.taille < 1) return
      v.arrete = true
      v.demande ||= requestAnimationFrame(ecrire)
    }, 160)
  }, [ecrire])

  const reculer = useCallback(
    (taille: number) => {
      if (vif.current.taille === taille) return
      vif.current.taille = taille
      // déjà dans une image (lib/porte) : écrit tout de suite, la porte et la pièce avancent ensemble
      ecrire()
    },
    [ecrire],
  )

  useLayoutEffect(() => {
    const el = mur.current
    const p = piste.current
    if (!active || !el || !p) {
      setReperes(VIDE)
      return
    }
    const v = vif.current
    const mesurer = () => {
      const passage = el.closest<HTMLElement>('.passage')
      const seuil = passage?.querySelector<HTMLElement>('.seuil')
      if (!passage || !seuil) return
      const l = el.clientWidth
      const gauche = (q: HTMLElement) => {
        let x = 0
        for (let n: HTMLElement | null = q; n && n !== p; n = n.offsetParent as HTMLElement | null) x += n.offsetLeft
        return x
      }
      const bout = Math.max(0, p.offsetWidth - l)
      const oeuvres: { id: string; x: number }[] = []
      const arrets: Arret[] = [...p.querySelectorAll<HTMLElement>('[data-arret]')].map(q => {
        const cible = q.querySelector<HTMLElement>('.hung__hit') ?? q
        const x = gauche(cible) + cible.offsetWidth / 2 - l / 2
        if (q.dataset.id) oeuvres.push({ id: q.dataset.id, x: borne(x, 0, bout) })
        return { x, echelle: Number(q.dataset.arret) || 1 }
      })
      const h = el.clientHeight
      const trace = tracer(arrets, bout, { allure: 2.1, halte: h * 0.12, glisse: l * 0.018 })
      const pans = [...p.querySelectorAll<HTMLElement>('[data-pan]')]
      // on arrive au bord de la salle ; ou, sur un écran étroit que son texte remplit, face à lui
      const debuts = pans.map(q => {
        const b = q.querySelector<HTMLElement>('.bloc')
        return borne(b && b.offsetWidth > l * 0.62 ? gauche(b) + b.offsetWidth / 2 - l / 2 : gauche(q), 0, bout)
      })
      Object.assign(v, {
        trace,
        bout,
        largeur: l,
        oeil: parseFloat(getComputedStyle(el).perspective) || 1700,
        debut: passage.getBoundingClientRect().top + window.scrollY + seuil.offsetHeight - h,
        oeuvres,
        sombres: pans.filter(q => q.hasAttribute('data-obscur')).map(q => [gauche(q), gauche(q) + q.offsetWidth]),
      })
      v.plan = [...pans.map((q, i): [number, number] => [debuts[i], PLAN_MUR[q.dataset.pan!]]), [bout, PLAN_MUR.bout]]
      surLePlan.actif = true
      // les retours de mur, à la jonction des salles
      el.querySelectorAll<HTMLElement>('[data-retour]').forEach(r => {
        const q = pans.find(k => k.dataset.pan === r.dataset.retour)
        if (q) r.style.left = `${gauche(q)}px`
      })
      // le sol des salles sombres
      const ombres = [...el.querySelectorAll<HTMLElement>('[data-ombre]')]
      for (const r of ombres) {
        const q = pans.find(k => k.dataset.pan === r.dataset.ombre)
        if (!q) continue
        r.style.left = `${gauche(q)}px`
        r.style.width = `${q.offsetWidth}px`
      }
      for (const q of v.morceaux) q.el.style.opacity = ''
      v.morceaux = [...pans, ...ombres].map(q => {
        const a = q.dataset.ombre ? parseFloat(q.style.left) : gauche(q)
        return { el: q, a, b: a + q.offsetWidth, la: true }
      })
      const sol = el.querySelector<HTMLElement>('.mur__sol')
      const mer = pans[pans.length - 1]
      if (sol && mer) v.sol = { el: sol, largeur: sol.offsetWidth, pas: 2 * parseFloat(getComputedStyle(sol).backgroundSize.split(',').pop()!) || 400, fin: gauche(mer) + parseFloat(getComputedStyle(sol).paddingRight), n: -1 }
      const pieces: Reperes['pieces'] = []
      pans.forEach((q, i) => {
        const room = q.dataset.piece as Room | undefined
        if (!room) return
        const de = trace.s(borne(gauche(q) - l / 2, 0, bout))
        const a = i + 1 < pans.length ? trace.s(borne(gauche(pans[i + 1]) - l / 2, 0, bout)) : trace.longueur
        const der = pieces[pieces.length - 1]
        if (der?.room === room) der.a = a
        else pieces.push({ room, de, a })
      })
      const neuf: Reperes = {
        longueur: Math.round(trace.longueur),
        ancres: [
          ...pans.flatMap((q, i) => (q.dataset.ancre ? [{ id: q.dataset.ancre, s: Math.round(trace.s(debuts[i])) }] : [])),
          ...oeuvres.map(o => ({ id: `piece-${o.id}`, s: Math.round(trace.s(o.x)) })),
        ],
        pieces: pieces.map(q => ({ ...q, de: Math.round(q.de), a: Math.round(q.a) })),
        oeuvres: oeuvres.map(o => ({ id: o.id, f: bout ? +(o.x / bout).toFixed(4) : 0 })),
        salles: pans.flatMap((q, i) => (q.dataset.ancre?.startsWith('salle-') ? [{ id: q.dataset.ancre, f: bout ? +(debuts[i] / bout).toFixed(4) : 0 }] : [])),
      }
      setReperes(old => (JSON.stringify(old) === JSON.stringify(neuf) ? old : neuf))
      demander()
    }
    mesurer()
    const ro = new ResizeObserver(mesurer)
    ro.observe(p)
    ro.observe(el)
    window.addEventListener('scroll', demander, { passive: true })
    return () => {
      ro.disconnect()
      window.removeEventListener('scroll', demander)
      cancelAnimationFrame(v.demande)
      clearTimeout(v.attente)
      v.demande = 0
      surLePlan.actif = false
      if (v.obscur) for (const sel of ['.hdr', '.dock']) document.querySelector(sel)?.removeAttribute('data-obscur')
      Object.assign(v, { trace: null, obscur: false, mer: false, dedans: false })
    }
  }, [active, demander])

  // les images du mur : dès qu’on se met en route (au repos devant la ville, rien ne se charge)
  useEffect(() => {
    if (proche) return
    const voir = () => window.scrollY > window.innerHeight * 0.4 && setProche(true)
    voir()
    window.addEventListener('scroll', voir, { passive: true })
    return () => window.removeEventListener('scroll', voir)
  }, [proche])

  // au clavier, l’œuvre où l’on arrive vient devant soi
  useEffect(() => {
    const el = monde.current
    if (!active || !el) return
    const vers = (e: FocusEvent) => {
      const v = vif.current
      const t = e.target as HTMLElement
      if (!v.trace || !t.matches(':focus-visible')) return
      const r = t.getBoundingClientRect()
      const c = r.left + r.width / 2
      if (c > v.largeur * 0.12 && c < v.largeur * 0.88) return
      const x = v.trace.x(borne(window.scrollY - v.debut, 0, v.trace.longueur))
      scrollTo(v.debut + v.trace.s(borne(x + c - v.largeur / 2, 0, v.bout)))
    }
    el.addEventListener('focusin', vers)
    return () => el.removeEventListener('focusin', vers)
  }, [active, scrollTo])

  // au doigt, on peut aussi pousser le mur de côté
  useEffect(() => {
    const el = mur.current
    if (!active || !el) return
    let d: { x: number; y: number; mur: number; axe: '' | 'x' | 'y'; dx: number; t: number; v: number } | null = null
    const debut = (e: TouchEvent) => {
      const v = vif.current
      const s = window.scrollY - v.debut
      d = v.trace && e.touches.length === 1 && s >= 0 && s <= v.trace.longueur ? { x: e.touches[0].clientX, y: e.touches[0].clientY, mur: v.trace.x(s), axe: '', dx: 0, t: e.timeStamp, v: 0 } : null
    }
    const bouge = (e: TouchEvent) => {
      const v = vif.current
      if (!d || !v.trace) return
      const dx = e.touches[0].clientX - d.x
      const dy = e.touches[0].clientY - d.y
      if (!d.axe && Math.hypot(dx, dy) > 8) d.axe = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (d.axe !== 'x') return
      d.v = 0.7 * ((dx - d.dx) / Math.max(1, e.timeStamp - d.t)) + 0.3 * d.v
      d.dx = dx
      d.t = e.timeStamp
      scrollTo(v.debut + v.trace.s(borne(d.mur - dx, 0, v.bout)), { immediate: true })
    }
    const fin = () => {
      const v = vif.current
      if (d?.axe === 'x' && v.trace && Math.abs(d.v) > 0.15)
        scrollTo(v.debut + v.trace.s(borne(d.mur - d.dx - d.v * 340, 0, v.bout)), { trajet: () => ({ duration: 0.8, easing: t => 1 - (1 - t) ** 3 }) })
      d = null
    }
    el.addEventListener('touchstart', debut, { passive: true })
    el.addEventListener('touchmove', bouge, { passive: true })
    el.addEventListener('touchend', fin)
    el.addEventListener('touchcancel', fin)
    return () => {
      el.removeEventListener('touchstart', debut)
      el.removeEventListener('touchmove', bouge)
      el.removeEventListener('touchend', fin)
      el.removeEventListener('touchcancel', fin)
    }
  }, [active, scrollTo])

  const versOeuvre = useCallback((id: string) => scrollTo(`#piece-${id}`), [scrollTo])
  const versPlace = useCallback(
    (f: number) => {
      const v = vif.current
      if (v.trace) scrollTo(v.debut + v.trace.s(borne(f, 0, 1) * v.bout), { immediate: true })
    },
    [scrollTo],
  )

  const value = useMemo(() => ({ active, proche, reperes, refs, reculer, versOeuvre, versPlace }), [active, proche, reperes, refs, reculer, versOeuvre, versPlace])
  return (
    <MarcheContext.Provider value={value}>
      <OeuvreContext.Provider value={oeuvre}>{children}</OeuvreContext.Provider>
    </MarcheContext.Provider>
  )
}

export function useMarche() {
  const v = useContext(MarcheContext)
  if (!v) throw new Error('useMarche hors de MarcheProvider')
  return v
}
/** l’œuvre devant laquelle on se trouve */
export const useOeuvreCourante = () => useContext(OeuvreContext)

/** Les repères de la marche dans la page : la navigation vise ces ancres, et reconnaît à ces bandes la pièce où l’on est. */
export function ReperesMarche() {
  const { active, reperes } = useMarche()
  if (!active) return null
  return (
    <>
      {reperes.pieces.map(p => (
        <span key={p.room} data-room={p.room} className="passage__repere" style={{ top: `calc(var(--pas) + ${p.de}px + 40svh)`, bottom: 'auto', height: Math.max(1, p.a - p.de) }} aria-hidden />
      ))}
      {reperes.ancres.map(a => (
        <span key={a.id} id={a.id} className="passage__ancre" style={{ top: `calc(var(--pas) + ${a.s + 72}px)` }} />
      ))}
    </>
  )
}
