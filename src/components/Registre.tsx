// La liste des prix : la feuille qu’on prend au comptoir. Elle s’ouvre par-dessus la page, de partout, sans perdre sa place.
import { useMemo, type CSSProperties } from 'react'
import { motion } from 'motion/react'
import { ARTWORKS, TECHNIQUES, type Artwork } from '../content/artworks'
import { Dialog } from './Dialog'
import { Picture } from './Picture'
import { DotToggle, Dot } from './RedDot'
import { Close } from './Icons'
import { useExpo, type Tri } from '../state/expo'
import { useRoute } from '../state/route'
import { useOpenArtwork, layoutIdFor } from '../state/viewerOrigin'
import { dimensions, prix, numero, pluriel } from '../lib/fr'
import { SHEET, reducedMotion } from '../lib/motion'

const TECH_LABEL: Record<string, string> = {
  tout: 'Tout',
  peinture: 'Peinture',
  sculpture: 'Sculpture',
  'papier-mâché': 'Papier-mâché',
  photographie: 'Photographie',
}

function SortButton({ cle, children }: { cle: Tri['cle']; children: string }) {
  const { tri, setTri } = useExpo()
  const active = tri.cle === cle
  return (
    <button
      type="button"
      className={`ledger__sort ${active ? 'is-active' : ''}`}
      onClick={() => setTri({ cle, sens: active ? (tri.sens === 1 ? -1 : 1) : 1 })}
    >
      {children}
      <span className="ledger__sort-mark" aria-hidden data-dir={active ? tri.sens : 0} />
    </button>
  )
}

export function Registre() {
  const { close } = useRoute()
  const { filtres, setFiltres, tri } = useExpo()
  const openArtwork = useOpenArtwork()
  const reduce = reducedMotion()

  const rows = useMemo(() => {
    const list = ARTWORKS.filter(
      a =>
        (filtres.technique === 'tout' || a.technique === filtres.technique) &&
        (!filtres.disponibles || a.statut === 'disponible') &&
        (!filtres.artiste || a.artiste === filtres.artiste),
    )
    const key = (a: Artwork) => (tri.cle === 'id' ? Number(a.id) : tri.cle === 'prix' ? a.prix : a.annee)
    return [...list].sort((x, y) => (key(x) - key(y)) * tri.sens)
  }, [filtres, tri])

  const ariaSort = (cle: Tri['cle']) => (tri.cle === cle ? (tri.sens === 1 ? 'ascending' : 'descending') : 'none')
  const total = rows.filter(a => a.statut === 'disponible').reduce((s, a) => s + a.prix, 0)

  return (
    <Dialog label="Liste des prix" onClose={close} className="ov ov--prix">
      <motion.div className="ov__scrim" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} />
      <motion.div
        className="prix"
        initial={{ y: reduce ? 0 : '100%', opacity: reduce ? 0 : 1 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: reduce ? 0 : '100%', opacity: reduce ? 0 : 1 }}
        transition={SHEET}
      >
      <div className="prix__haut">
        <h2 className="h3">Liste des prix</h2>
        <button type="button" className="icon-btn press" onClick={close} aria-label="Fermer la liste des prix" data-autofocus>
          <Close />
        </button>
      </div>
      <div className="registre">
      <div className="registre__tools">
        <div className="chips" role="group" aria-label="Filtrer par technique">
          {(['tout', ...TECHNIQUES] as const).map(t => (
            <button key={t} type="button" className="chip ui press" aria-pressed={filtres.technique === t} onClick={() => setFiltres({ technique: t })}>
              {TECH_LABEL[t]}
            </button>
          ))}
        </div>
        <label className="switch ui">
          <input type="checkbox" checked={filtres.disponibles} onChange={e => setFiltres({ disponibles: e.target.checked })} />
          <span className="switch__track" aria-hidden />
          Disponibles seulement
        </label>
        {filtres.artiste && (
          <button type="button" className="chip chip--on ui press" onClick={() => setFiltres({ artiste: null })} aria-label={`Retirer le filtre ${filtres.artiste}`}>
            {filtres.artiste} <Close size={14} />
          </button>
        )}
      </div>

      <table className="ledger">
        <caption className="sr-only">Liste des prix de l’exposition Terre / Mer</caption>
        <thead>
          <tr>
            <th scope="col" aria-sort={ariaSort('id')}>
              <SortButton cle="id">N°</SortButton>
            </th>
            <th scope="col">Œuvre</th>
            <th scope="col" className="ledger__opt">
              Technique
            </th>
            <th scope="col" className="ledger__opt">
              Dimensions
            </th>
            <th scope="col" aria-sort={ariaSort('annee')}>
              <SortButton cle="annee">Année</SortButton>
            </th>
            <th scope="col" aria-sort={ariaSort('prix')} className="ledger__right">
              <SortButton cle="prix">Prix</SortButton>
            </th>
            <th scope="col">
              <span className="sr-only">Point rouge</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(a => (
            <tr key={a.id} className="ledger__row" onClick={() => openArtwork(a.id, 'registre')}>
              <td className="ledger__no ui">{a.id}</td>
              <td className="ledger__work">
                <span className="ledger__thumb" style={{ '--ratio': a.lCm / a.hCm } as CSSProperties}>
                  <motion.span className="ledger__thumb-frame" layoutId={layoutIdFor(a.id, 'registre')}>
                    <Picture slug={a.image} alt="" sizes="80px" fit="contain" />
                  </motion.span>
                </span>
                <span className="ledger__names">
                  <button
                    type="button"
                    className="ledger__title"
                    onClick={e => {
                      e.stopPropagation()
                      openArtwork(a.id, 'registre')
                    }}
                  >
                    <i>{a.titre}</i>
                  </button>
                  <span className="ledger__artist ui">
                    {a.artiste}
                    <span className="ledger__mobile"> · {numero(a.id)}</span>
                  </span>
                </span>
              </td>
              <td className="ledger__opt ui">{a.medium}</td>
              <td className="ledger__opt ui">{dimensions(a.hCm, a.lCm)}</td>
              <td className="ledger__year ui">{a.annee}</td>
              <td className="ledger__price ledger__right ui">
                {a.statut === 'réservée' ? (
                  <span className="ledger__reserved">
                    <Dot /> Réservée
                  </span>
                ) : (
                  prix(a.prix)
                )}
              </td>
              <td className="ledger__dot">
                <DotToggle id={a.id} titre={a.titre} compact />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 ? (
        <div className="registre__empty">
          <p className="lead">Aucune œuvre ne répond à ces filtres.</p>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => setFiltres({ technique: 'tout', disponibles: false, artiste: null })}>
            Tout afficher
          </button>
        </div>
      ) : (
        <p className="registre__note label">
          {pluriel(rows.length, 'œuvre')} · disponibles pour {prix(total)} · prix en dollars américains, certificat d’authenticité compris, expédition possible depuis Jacmel.
        </p>
      )}
      </div>
      </motion.div>
    </Dialog>
  )
}
