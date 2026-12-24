// Les surcouches (œuvre, carnet, plan, sélection) vivent dans l’URL :
// un lien se partage, et le bouton Retour du navigateur referme.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

export type Route =
  | { kind: 'none' }
  | { kind: 'oeuvre'; id: string }
  | { kind: 'carnet'; no: string }
  | { kind: 'plan' }
  | { kind: 'selection' }
  | { kind: 'prix' }
  | { kind: 'credits' }

const NONE: Route = { kind: 'none' }

export function parse(hash: string): Route {
  const h = hash.replace(/^#/, '')
  let m = /^oeuvre-(\d{3})$/.exec(h)
  if (m) return { kind: 'oeuvre', id: m[1] }
  m = /^carnet-(\d+)$/.exec(h)
  if (m) return { kind: 'carnet', no: m[1] }
  if (h === 'plan') return { kind: 'plan' }
  if (h === 'selection') return { kind: 'selection' }
  if (h === 'prix') return { kind: 'prix' }
  if (h === 'credits') return { kind: 'credits' }
  return NONE
}

export function hashOf(r: Route) {
  switch (r.kind) {
    case 'oeuvre':
      return `#oeuvre-${r.id}`
    case 'carnet':
      return `#carnet-${r.no}`
    case 'plan':
      return '#plan'
    case 'selection':
      return '#selection'
    case 'prix':
      return '#prix'
    case 'credits':
      return '#credits'
    default:
      return ''
  }
}

type RouteApi = {
  route: Route
  open: (r: Route) => void
  /** remplace la surcouche courante sans empiler l’historique (œuvre suivante…) */
  swap: (r: Route) => void
  /** referme ; une œuvre ouverte depuis la liste des prix y revient */
  close: () => void
  /** referme tout, pour aller ailleurs dans la page */
  quitter: () => void
}

const RouteContext = createContext<RouteApi | null>(null)

const cleanUrl = () => location.pathname + location.search
/** combien de surcouches sont empilées dans l’historique */
const etage = () => (history.state as { n?: number } | null)?.n ?? 0

export function RouteProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<Route>(() => parse(location.hash))
  const enSortie = useRef(false)

  useEffect(() => {
    const onPop = () => {
      if (enSortie.current) {
        enSortie.current = false
        // la liste des prix était un lien direct : elle est encore à l’adresse, sans surcouche sous elle
        if (parse(location.hash).kind !== 'none') history.replaceState(null, '', cleanUrl())
        return setRoute(NONE)
      }
      setRoute(parse(location.hash))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const open = useCallback((r: Route) => {
    // par-dessus la liste des prix, on empile : en refermant, on la retrouve. Ailleurs, une surcouche remplace l’autre.
    const dessous = parse(location.hash).kind
    const n = etage()
    if (dessous !== 'none' && dessous !== 'prix') history.replaceState({ overlay: n > 0, n }, '', hashOf(r))
    else history.pushState({ overlay: true, n: n + 1 }, '', hashOf(r))
    setRoute(r)
  }, [])

  const swap = useCallback((r: Route) => {
    const n = etage()
    history.replaceState({ overlay: n > 0, n }, '', hashOf(r))
    setRoute(r)
  }, [])

  const close = useCallback(() => {
    if ((history.state as { overlay?: boolean } | null)?.overlay) history.back()
    else {
      history.replaceState(null, '', cleanUrl())
      setRoute(NONE)
    }
  }, [])

  const quitter = useCallback(() => {
    const n = etage()
    if (n > 0) {
      enSortie.current = true
      history.go(-n)
    } else history.replaceState(null, '', cleanUrl())
    setRoute(NONE)
  }, [])

  const value = useMemo(() => ({ route, open, swap, close, quitter }), [route, open, swap, close, quitter])
  return <RouteContext.Provider value={value}>{children}</RouteContext.Provider>
}

export function useRoute() {
  const v = useContext(RouteContext)
  if (!v) throw new Error('useRoute hors de RouteProvider')
  return v
}
