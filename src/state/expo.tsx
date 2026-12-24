// La liste des prix : ses filtres, son ordre, et comment on l’ouvre.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Technique } from '../content/artworks'
import { useRoute } from './route'

export type Tri = { cle: 'id' | 'prix' | 'annee'; sens: 1 | -1 }
export type Filtres = { technique: Technique | 'tout'; disponibles: boolean; artiste: string | null }

type ExpoApi = {
  filtres: Filtres
  setFiltres: (f: Partial<Filtres>) => void
  tri: Tri
  setTri: (t: Tri) => void
  /** ouvre la liste des prix, éventuellement filtrée sur un artiste */
  ouvrirLesPrix: (opts?: { artiste?: string | null }) => void
}

const ExpoContext = createContext<ExpoApi | null>(null)

const FILTRES_VIDES: Filtres = { technique: 'tout', disponibles: false, artiste: null }

export function ExpoProvider({ children }: { children: ReactNode }) {
  const { open } = useRoute()
  const [filtres, setF] = useState<Filtres>(FILTRES_VIDES)
  const [tri, setTri] = useState<Tri>({ cle: 'id', sens: 1 })

  const setFiltres = useCallback((f: Partial<Filtres>) => setF(prev => ({ ...prev, ...f })), [])

  const ouvrirLesPrix = useCallback(
    (opts: { artiste?: string | null } = {}) => {
      setF({ ...FILTRES_VIDES, artiste: opts.artiste ?? null })
      open({ kind: 'prix' })
    },
    [open],
  )

  const value = useMemo(() => ({ filtres, setFiltres, tri, setTri, ouvrirLesPrix }), [filtres, setFiltres, tri, ouvrirLesPrix])
  return <ExpoContext.Provider value={value}>{children}</ExpoContext.Provider>
}

export function useExpo() {
  const v = useContext(ExpoContext)
  if (!v) throw new Error('useExpo hors de ExpoProvider')
  return v
}
