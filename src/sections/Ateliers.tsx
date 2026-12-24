// Les ateliers : « Ce qu’ils regardent ». Trois fenêtres, une par atelier, chacune sur ce qui l’occupe : pas leurs visages.
// Une seule est grande ouverte à la fois ; au téléphone, l’une sous l’autre, chacune s’ouvre quand on y arrive.
import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { ARTISTES, type Artiste } from '../content/artists'
import { ARTWORKS } from '../content/artworks'
import { Fenetre } from '../components/Fenetre'
import { Picture } from '../components/Picture'
import { SlatReveal } from '../components/SlatReveal'
import { Arrow } from '../components/Icons'
import { useExpo } from '../state/expo'
import { useOpenArtwork, layoutIdFor } from '../state/viewerOrigin'
import { useMedia } from '../lib/useMedia'
import { pluriel } from '../lib/fr'

export function Ateliers() {
  const etroit = useMedia('(max-width: 900px)')
  const [choisie, setChoisie] = useState(ARTISTES[0].id)
  /** rien ne s’ouvre avant qu’on y soit : on voit les lames tourner */
  const [vues, setVues] = useState<string[]>([])
  const liste = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const io = new IntersectionObserver(
      es => {
        const la = es.filter(e => e.isIntersecting).map(e => (e.target as HTMLElement).dataset.atelier!)
        if (la.length) setVues(v => [...new Set([...v, ...la])])
      },
      { rootMargin: '0px 0px -30% 0px' },
    )
    liste.current?.querySelectorAll('[data-atelier]').forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [])
  return (
    <section id="ateliers" data-room="ateliers" className="ateliers" aria-labelledby="ateliers-titre">
      <header className="ateliers__tete wrap">
        <SlatReveal as="h2" id="ateliers-titre" className="h2" pitch="0.2em">
          Ce qu’ils <i>regardent.</i>
        </SlatReveal>
        <p className="lead muted">Trois ateliers associés, trois fenêtres. Plutôt que leurs visages, nous montrons ce qui les occupe depuis des années.</p>
      </header>
      <div ref={liste} className="ateliers__mur wrap">
        {ARTISTES.map(ar => (
          <Atelier key={ar.id} ar={ar} ouverte={vues.includes(ar.id) && (etroit || choisie === ar.id)} depliee={etroit || choisie === ar.id} fixe={etroit} choisir={() => setChoisie(ar.id)} />
        ))}
      </div>
    </section>
  )
}

function Atelier({ ar, ouverte, depliee, fixe, choisir }: { ar: Artiste; ouverte: boolean; depliee: boolean; fixe: boolean; choisir: () => void }) {
  const { ouvrirLesPrix } = useExpo()
  const openArtwork = useOpenArtwork()
  const works = ARTWORKS.filter(a => a.artiste === ar.nom)
  const id = `atelier-${ar.id}`
  return (
    <article className={`atelier ${depliee ? 'is-choisi' : ''}`} data-atelier={ar.id} aria-labelledby={id}>
      <h3 className="atelier__titre">
        <button type="button" className="atelier__fenetre" onClick={choisir} aria-expanded={depliee} aria-controls={`${id}-texte`} disabled={fixe}>
          <Fenetre ouverte={ouverte}>
            <Picture slug={ar.motif.image} alt="" sizes="(max-width: 900px) 92vw, 60vw" position={ar.motif.position} ratio={false} />
          </Fenetre>
          <span className="atelier__cartel">
            <span className="label">
              {ar.discipline} · depuis {ar.depuis}
            </span>
            <span id={id} className="atelier__nom">
              {ar.nom}
            </span>
          </span>
        </button>
      </h3>
      <div id={`${id}-texte`} className="atelier__texte" inert={!depliee}>
        <div className="atelier__dedans">
          <p className="label atelier__legende">{ar.motif.legende}</p>
          <div className="atelier__bio">
            {ar.bio.map((p, k) => (
              <p key={k}>{p}</p>
            ))}
          </div>
          <div className="atelier__oeuvres">
            {works.map(a => (
              <button key={a.id} type="button" className="atelier__oeuvre press" onClick={() => openArtwork(a.id, id)} aria-label={`Regarder « ${a.titre} »`}>
                <motion.span className="atelier__oeuvre-cadre" layoutId={layoutIdFor(a.id, id)} style={{ aspectRatio: `${a.lCm} / ${a.hCm}` }}>
                  <Picture slug={a.image} alt="" sizes="160px" fit="contain" />
                </motion.span>
                <i>{a.titre}</i>
              </button>
            ))}
          </div>
          <div className="atelier__suite">
            <p className="ui muted">{pluriel(ar.registre, 'pièce')} passées par la maison depuis {ar.depuis}</p>
            <button type="button" className="arrow-link" onClick={() => ouvrirLesPrix({ artiste: ar.nom })}>
              Voir les prix <Arrow size={16} />
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}
