// Aller dans une pièce : la même action depuis l’en-tête, le plan, le dock ou un lien.
import { useCallback } from 'react'
import { useExpo } from './expo'
import { useScrollApi, type Room, type ScrollOpts } from './scroll'

export function useGo() {
  const { scrollTo } = useScrollApi()
  const { ouvrirLesPrix } = useExpo()
  return useCallback(
    (room: Room, opts?: ScrollOpts) => {
      switch (room) {
        case 'seuil':
          return scrollTo(0, opts)
        case 'registre':
          return ouvrirLesPrix()
        case 'rue':
          return scrollTo('#fermeture', { ...opts, offset: 0 })
        default:
          return scrollTo(`#${room}`, opts)
      }
    },
    [scrollTo, ouvrirLesPrix],
  )
}
