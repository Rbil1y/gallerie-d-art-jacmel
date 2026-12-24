// S’approcher d’une œuvre : un agrandissement et un décalage, toujours tenus au cadre.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

/** échelle, et décalage du centre de l’œuvre par rapport au centre de la vue, en pixels */
export type Vue = { s: number; x: number; y: number }
export const FACE: Vue = { s: 1, x: 0, y: 0 }

type Taille = { l: number; h: number }
const borne = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** On ne sort pas de l’œuvre : son bord ne rentre jamais dans la vue tant qu’elle la déborde ; plus petite, elle reste au centre. */
export function tenir(v: Vue, oeuvre: Taille, vue: Taille, max: number): Vue {
  const s = borne(v.s, 1, max)
  const jx = Math.max(0, (oeuvre.l * s - vue.l) / 2)
  const jy = Math.max(0, (oeuvre.h * s - vue.h) / 2)
  return { s, x: borne(v.x, -jx, jx) + 0, y: borne(v.y, -jy, jy) + 0 }
}

/** Agrandit de `f` autour d’un point (compté depuis le centre de la vue) : ce point ne bouge pas. */
export function approcher(v: Vue, f: number, px: number, py: number, max: number): Vue {
  const s = borne(v.s * f, 1, max)
  const k = s / v.s
  return { s, x: px - (px - v.x) * k, y: py - (py - v.y) * k }
}

/** Molette, pincement, double-clic, glissé, clavier. `scene` reçoit les gestes, `cadre` porte l’œuvre. */
export function useLoupe(scene: RefObject<HTMLElement | null>, cadre: RefObject<HTMLElement | null>, { actif, natif, cle }: { actif: boolean; natif: number; cle: string }) {
  const [vue, setVue] = useState(FACE)
  const [geste, setGeste] = useState(false)
  const v = useRef(vue)
  const mesure = useCallback(() => {
    const c = cadre.current
    const q = scene.current
    if (!c || !q) return null
    const oeuvre = { l: c.offsetWidth, h: c.offsetHeight }
    // jusqu’à la définition réelle de la photographie, et un peu au-delà
    const max = Math.max(2.2, Math.min(8, (natif / (oeuvre.l * Math.min(2, window.devicePixelRatio || 1))) * 1.6))
    return { oeuvre, vue: { l: q.clientWidth, h: q.clientHeight }, max, r: q.getBoundingClientRect() }
  }, [cadre, scene, natif])
  const poser = useCallback(
    (n: Vue) => {
      const m = mesure()
      if (!m) return
      v.current = tenir(n, m.oeuvre, m.vue, m.max)
      setVue(v.current)
    },
    [mesure],
  )
  /** agrandir d’un cran, au centre ou en un point de l’écran */
  const cran = useCallback(
    (f: number, cx?: number, cy?: number) => {
      const m = mesure()
      if (!m) return
      poser(approcher(v.current, f, cx === undefined ? 0 : cx - m.r.left - m.r.width / 2, cy === undefined ? 0 : cy - m.r.top - m.r.height / 2, m.max))
    },
    [mesure, poser],
  )
  const reculer = useCallback(() => {
    v.current = FACE
    setVue(FACE)
  }, [])

  // une autre œuvre, un autre regard : on repart de face
  useEffect(reculer, [cle, actif, reculer])

  useEffect(() => {
    const el = scene.current
    if (!el || !actif) return
    const doigts = new Map<number, { x: number; y: number }>()
    let fin = 0
    const surOeuvre = (e: Event) => !(e.target as Element).closest('button')
    const enGeste = () => {
      setGeste(true)
      clearTimeout(fin)
      fin = window.setTimeout(() => setGeste(doigts.size > 0), 140)
    }
    const molette = (e: WheelEvent) => {
      if (!surOeuvre(e)) return
      e.preventDefault()
      enGeste()
      cran(Math.exp(-borne(e.deltaY * (e.deltaMode ? 24 : 1), -120, 120) * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX, e.clientY)
    }
    const double = (e: MouseEvent) => surOeuvre(e) && (v.current.s > 1.05 ? reculer() : cran(2.6, e.clientX, e.clientY))
    const bas = (e: PointerEvent) => {
      if (e.button !== 0 || !surOeuvre(e)) return
      doigts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (v.current.s > 1 || doigts.size > 1) {
        el.setPointerCapture(e.pointerId)
        setGeste(true)
      }
    }
    const bouge = (e: PointerEvent) => {
      const d = doigts.get(e.pointerId)
      if (!d) return
      const n = { x: e.clientX, y: e.clientY }
      if (doigts.size === 2) {
        const autre = [...doigts].find(([id]) => id !== e.pointerId)![1]
        const avant = Math.hypot(d.x - autre.x, d.y - autre.y)
        const apres = Math.hypot(n.x - autre.x, n.y - autre.y)
        if (avant > 0) cran(apres / avant, (n.x + autre.x) / 2, (n.y + autre.y) / 2)
        poser({ ...v.current, x: v.current.x + (n.x - d.x) / 2, y: v.current.y + (n.y - d.y) / 2 })
      } else if (v.current.s > 1) poser({ ...v.current, x: v.current.x + n.x - d.x, y: v.current.y + n.y - d.y })
      doigts.set(e.pointerId, n)
    }
    const haut = (e: PointerEvent) => {
      doigts.delete(e.pointerId)
      if (!doigts.size) setGeste(false)
    }
    const touche = (e: KeyboardEvent) => {
      if (e.key === '+' || e.key === '=') cran(1.5)
      else if (e.key === '-') cran(1 / 1.5)
      else if (e.key === '0') reculer()
    }
    el.addEventListener('wheel', molette, { passive: false })
    el.addEventListener('dblclick', double)
    el.addEventListener('pointerdown', bas)
    el.addEventListener('pointermove', bouge)
    el.addEventListener('pointerup', haut)
    el.addEventListener('pointercancel', haut)
    window.addEventListener('keydown', touche)
    return () => {
      clearTimeout(fin)
      el.removeEventListener('wheel', molette)
      el.removeEventListener('dblclick', double)
      el.removeEventListener('pointerdown', bas)
      el.removeEventListener('pointermove', bouge)
      el.removeEventListener('pointerup', haut)
      el.removeEventListener('pointercancel', haut)
      window.removeEventListener('keydown', touche)
    }
  }, [actif, cran, poser, reculer, scene, cle])

  return { vue, geste, pres: vue.s > 1.001, cran, reculer }
}
