// Les crédits et les licences : photographies, maquette, typographies, lumière.
import { motion } from 'motion/react'
import { Dialog } from './Dialog'
import { Close } from './Icons'
import { CREDITS } from '../content/credits'
import { useRoute } from '../state/route'
import { SHEET, reducedMotion } from '../lib/motion'

export function Credits() {
  const { close } = useRoute()
  const reduce = reducedMotion()
  const dehors = { x: reduce ? 0 : '100%', opacity: reduce ? 0 : 1 }
  return (
    <Dialog label="Crédits et licences" onClose={close} className="ov ov--reader">
      <motion.div className="ov__scrim" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} />
      <motion.article className="reader" initial={dehors} animate={{ x: 0, opacity: 1 }} exit={dehors} transition={SHEET}>
        <div className="reader__top">
          <h2 className="h3">Crédits et licences</h2>
          <button type="button" className="icon-btn press" onClick={close} aria-label="Fermer les crédits" data-autofocus>
            <Close />
          </button>
        </div>
        <div className="credits ui">
          <section>
            <h3 className="label">Photographies</h3>
            <ul>
              {CREDITS.map(c => (
                <li key={c.image}>
                  <span>{c.sujet}</span>
                  <span className="muted">
                    {c.auteur} ·{' '}
                    <a className="link" href={c.licenceUrl} target="_blank" rel="noreferrer license">
                      {c.licence}
                    </a>{' '}
                    ·{' '}
                    <a className="link" href={c.source} target="_blank" rel="noreferrer">
                      Wikimedia Commons
                    </a>
                  </span>
                </li>
              ))}
            </ul>
            <p className="muted">
              Images recadrées et compressées pour le web, l’une d’elles détourée ; les adaptations restent sous la même licence. Œuvres reproduites : visuels provisoires.
            </p>
          </section>
          <section>
            <h3 className="label">Maquette</h3>
            <p>
              Jacmel en miniature : modèle 3D généré d’après les données{' '}
              <a className="link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer license">
                © contributeurs OpenStreetMap
              </a>{' '}
              (ODbL). Matériaux et couleurs de la Douane, de l’ancien bureau du port et de la rue du Commerce relevés sur des photographies de Wikimedia Commons (Kitanago, Nyou9117, Caribeanvybz, 2021-2024) ; toitures, wharf et Marché en fer d’après les vidéos de Wilaventure (vol de drone, octobre 2026) et de RTG 18 (janvier 2025). Toutes utilisées comme références, rien n’en est reproduit.
            </p>
          </section>
          <section>
            <h3 className="label">Typographies</h3>
            <p>Newsreader (Production Type), Hanken Grotesk (Alfredo Marco Pradil), Besley (Owen Earl), sous SIL Open Font License.</p>
          </section>
          <section>
            <h3 className="label">Lumière</h3>
            <p>La lumière du site suit le soleil réel au-dessus de Jacmel (18,23° N, 72,53° O), et sa lune.</p>
          </section>
        </div>
      </motion.article>
    </Dialog>
  )
}
