// Défilement doux à la molette (Lenis), natif au toucher, et repérage de la pièce courante.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Lenis from 'lenis'
import { reducedMotion, type Trajet } from '../lib/motion'

export type Room =
  | 'seuil'
  | 'maison'
  | 'salle-1'
  | 'salle-2'
  | 'salle-3'
  | 'salle-4'
  | 'registre'
  | 'ateliers'
  | 'carnets'
  | 'comptoir'
  | 'rue'

export type ScrollOpts = {
  immediate?: boolean
  offset?: number
  /** la durée et la courbe du trajet, d’après sa longueur en pixels (sinon : 1,3 s, et l’on ralentit en arrivant) */
  trajet?: (distance: number) => Trajet
}
type ScrollApi = {
  scrollTo: (target: string | number, opts?: ScrollOpts) => void
  lock: (on: boolean) => void
}

const ScrollContext = createContext<ScrollApi | null>(null)
/** La pièce courante, à part : elle change en plein défilement (en passant la porte, notamment), et seuls l’en-tête, le
 *  dock et le plan s’en servent. Avec le reste, tout le site serait recalculé à ce moment-là. */
const RoomContext = createContext<Room>('seuil')

export const HEADER_OFFSET = 72

/** Une pièce derrière la porte, en mouvement réduit : tant que dure le seuil, elle est collée en haut de l’écran, et sa place
 *  apparente n’est pas la sienne. Rend le défilement où elle sera vraiment en haut ; sinon, rien. */
function hautDerriereLaPorte(el: HTMLElement | null) {
  const dedans = el?.closest<HTMLElement>('.passage__dedans')
  const passage = dedans?.parentElement
  if (!el || !dedans || !passage) return null
  const colle = passage.offsetHeight - dedans.offsetHeight
  // compté de boîte en boîte : la pièce paraît plus petite tant que la porte n’est pas passée
  let y = 0
  for (let n: HTMLElement | null = el; n && n !== dedans; n = n.offsetParent as HTMLElement | null) y += n.offsetTop
  return passage.getBoundingClientRect().top + window.scrollY + colle + y
}

export function ScrollProvider({ children }: { children: ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null)
  const [room, setRoom] = useState<Room>('seuil')

  useEffect(() => {
    if (reducedMotion()) return
    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 0.95 })
    lenisRef.current = lenis
    let raf = 0
    const loop = (t: number) => {
      lenis.raf(t)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      lenis.destroy()
      lenisRef.current = null
    }
  }, [])

  // pièce courante : la section qui traverse la ligne des 40 % de l’écran
  useEffect(() => {
    const seen = new Map<Element, boolean>()
    const io = new IntersectionObserver(
      entries => {
        for (const e of entries) seen.set(e.target, e.isIntersecting)
        const active = [...seen].filter(([, on]) => on).map(([el]) => el as HTMLElement)
        // la plus profonde l’emporte (une salle dans l’exposition) ; à égalité, la suivante (la maison, vue par la porte du seuil)
        const best = active.sort((a, b) => depth(b) - depth(a) || (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : -1))[0]
        if (best?.dataset.room) setRoom(best.dataset.room as Room)
      },
      { rootMargin: '-40% 0px -58% 0px' },
    )
    const observeAll = () => {
      document.querySelectorAll('[data-room]').forEach(el => {
        if (!seen.has(el)) {
          seen.set(el, false)
          io.observe(el)
        }
      })
      for (const el of [...seen.keys()]) if (!el.isConnected) {
        io.unobserve(el)
        seen.delete(el)
      }
    }
    observeAll()
    const mo = new MutationObserver(() => observeAll())
    mo.observe(document.body, { childList: true, subtree: true })
    return () => {
      io.disconnect()
      mo.disconnect()
    }
  }, [])

  // verrou compté : une surcouche qui sort pendant qu'une autre entre ne libère pas le défilement
  const locks = useRef(0)
  /** le trajet demandé pendant qu’une surcouche se referme : il part quand elle a rendu le défilement, qui l’annulerait */
  const enAttente = useRef<[string | number, ScrollOpts] | null>(null)

  const scrollTo = useCallback((target: string | number, opts: ScrollOpts = {}) => {
    if (locks.current > 0 && !opts.immediate) {
      enAttente.current = [target, opts]
      return
    }
    const offset = opts.offset ?? -HEADER_OFFSET
    const lenis = lenisRef.current
    const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : null
    const derriere = hautDerriereLaPorte(el)
    if (lenis) {
      if (derriere !== null) return lenis.scrollTo(derriere + offset, { immediate: opts.immediate, duration: 1.3, force: true })
      const distance = el ? el.getBoundingClientRect().top + offset : (target as number) - window.scrollY
      const trajet = opts.trajet && distance > 0 ? opts.trajet(distance) : { duration: 1.3 }
      lenis.scrollTo(el ?? (target as number), { offset: el ? offset : 0, immediate: opts.immediate, ...trajet, force: true })
      return
    }
    const top = derriere !== null ? derriere + offset : el ? el.getBoundingClientRect().top + window.scrollY + offset : (target as number)
    window.scrollTo({ top, behavior: opts.immediate || reducedMotion() ? 'auto' : 'smooth' })
  }, [])

  const lock = useCallback((on: boolean) => {
    locks.current = Math.max(0, locks.current + (on ? 1 : -1))
    const lenis = lenisRef.current
    if (locks.current > 0) {
      lenis?.stop()
      document.documentElement.classList.add('is-locked')
    } else {
      lenis?.start()
      document.documentElement.classList.remove('is-locked')
      const t = enAttente.current
      enAttente.current = null
      if (t) scrollTo(...t)
    }
  }, [scrollTo])

  const value = useMemo(() => ({ scrollTo, lock }), [scrollTo, lock])
  return (
    <ScrollContext.Provider value={value}>
      <RoomContext.Provider value={room}>{children}</RoomContext.Provider>
    </ScrollContext.Provider>
  )
}

function depth(el: Element) {
  let d = 0
  for (let p = el.parentElement; p; p = p.parentElement) d++
  return d
}

/** la pièce où l’on se trouve */
export const useRoom = () => useContext(RoomContext)

export function useScrollApi() {
  const v = useContext(ScrollContext)
  if (!v) throw new Error('useScrollApi hors de ScrollProvider')
  return v
}
