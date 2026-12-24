// La fermeture : en arrivant au bout, les battants se referment et l’enseigne dit à quand.
// Puis le pied de page ; les crédits et les licences ont leur fenêtre (components/Credits).
import { useEffect, useRef, useState } from 'react'
import { Doors } from '../components/Doors'
import { Daylight } from '../components/Daylight'
import { Logo, NAV } from '../components/Header'
import { ArrowUp, ArrowUpRight } from '../components/Icons'
import { useLight } from '../state/light'
import { useGo } from '../state/navigate'
import { useRoute } from '../state/route'
import { useScrollApi } from '../state/scroll'
import { MAISON } from '../content/site'
import { heureCourte } from '../lib/jacmel'
import { reducedMotion } from '../lib/motion'

const smooth = (a: number, b: number, v: number) => {
  const x = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return x * x * (3 - 2 * x)
}

export function Fermeture() {
  const track = useRef<HTMLDivElement>(null)
  const doors = useRef<HTMLDivElement>(null)
  // la seconde porte ne se construit qu’à l’approche : l’arrivée sur le site reste légère
  const [proche, setProche] = useState(false)
  const { open } = useLight()
  const { scrollTo } = useScrollApi()
  const { open: ouvrir } = useRoute()
  const go = useGo()

  const apply = (p: number) => {
    const el = doors.current
    if (!el) return
    const shut = smooth(0.04, 0.72, p)
    const louver = 1 - smooth(0.72, 0.94, p)
    el.style.setProperty('--open', (1 - shut).toFixed(4))
    // la béquille et les lames n’existent que sur la baie centrale
    const baie = el.querySelector<HTMLElement>('.doors__bay--live')
    baie?.style.setProperty('--louver', louver.toFixed(4))
    baie?.style.setProperty('--latch', (1 - smooth(0.94, 1, p)).toFixed(4))
  }
  useEffect(() => {
    const el = track.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setProche(true), { rootMargin: '140% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  // L'avancée dans la piste, du haut de la piste en haut de l'écran (0) à son bas en bas de l'écran (1). Sa place dans la page
  // n'est relevée que quand la page change de taille : la relever à chaque défilement ferait tout remesurer au navigateur au
  // milieu de l'image, sur tout le site, jusque dans la descente du seuil.
  useEffect(() => {
    const el = track.current
    if (!proche || !el) return
    if (reducedMotion()) {
      doors.current?.style.setProperty('--open', '0')
      doors.current?.style.setProperty('--louver', '0')
      return
    }
    let haut = 0
    let course = 1
    let derniere = -1
    let demande = 0
    const mesurer = () => {
      haut = el.getBoundingClientRect().top + window.scrollY
      course = Math.max(1, el.offsetHeight - window.innerHeight)
    }
    const suivre = () => {
      const p = Math.min(1, Math.max(0, (window.scrollY - haut) / course))
      if (p === derniere) return
      derniere = p
      // écrit dans l'image, après le défilement doux : rien à recalculer avant lui
      cancelAnimationFrame(demande)
      demande = requestAnimationFrame(() => apply(p))
    }
    mesurer()
    apply((derniere = Math.min(1, Math.max(0, (window.scrollY - haut) / course))))
    const ro = new ResizeObserver(() => {
      mesurer()
      suivre()
    })
    ro.observe(document.body)
    ro.observe(el)
    window.addEventListener('scroll', suivre, { passive: true })
    return () => {
      ro.disconnect()
      window.removeEventListener('scroll', suivre)
      cancelAnimationFrame(demande)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proche])

  const main = open.open ? 'À tout de suite' : `À ${open.next?.quand === 'aujourd’hui' ? 'tout à l’heure' : open.next?.quand ?? 'bientôt'}, ${heureCourte(open.next?.h ?? 10)}`
  const script = open.open ? `la porte reste ouverte jusqu’à ${heureCourte(open.closes ?? 18)}` : 'la maison ferme ses persiennes'

  return (
    <footer id="fermeture" data-room="rue" className="fermeture">
      <div ref={track} className="fermeture__track">
        <div className="fermeture__sticky">
          <div className="fermeture__inside" aria-hidden>
            <Daylight />
            <p className="fermeture__line">Merci de votre visite.</p>
          </div>
          {proche && <Doors ref={doors} volume className="fermeture__doors" sign={{ main, script, small: 'Gallerie d’art · Rue Barranquilla' }} />}
          <p className="sr-only">
            {main} — {script}.
          </p>
        </div>
      </div>

      <div className="colophon">
        <div className="colophon__grid wrap">
          <div className="colophon__brand">
            <Logo />
            <p className="lead">{open.label}</p>
            <button type="button" className="btn btn--ghost colophon__top" onClick={() => scrollTo(0)}>
              Rouvrir les persiennes <ArrowUp />
            </button>
          </div>
          <div className="colophon__col ui">
            <h2 className="label">Nous joindre</h2>
            <a href={`mailto:${MAISON.email}`}>{MAISON.email}</a>
            <a href={MAISON.telephoneHref}>{MAISON.telephone}</a>
            <a href={MAISON.instagram} target="_blank" rel="noreferrer">
              Instagram <ArrowUpRight size={12} />
            </a>
            <button type="button" onClick={() => go('comptoir')}>
              {MAISON.rue}, {MAISON.ville}
            </button>
          </div>
          <div className="colophon__col ui">
            <h2 className="label">Voir</h2>
            {NAV.slice(0, 4).map(n => (
              <button key={n.room} type="button" onClick={() => go(n.room)}>
                {n.label}
              </button>
            ))}
          </div>
          <div className="colophon__col ui">
            <h2 className="label">Ce site</h2>
            <button type="button" onClick={() => ouvrir({ kind: 'plan' })}>
              Plan de la maison
            </button>
            <button type="button" onClick={() => ouvrir({ kind: 'credits' })}>
              Crédits et licences
            </button>
          </div>
          <div className="colophon__bas ui">
            <span>
              © 2026 {MAISON.nom} — {MAISON.region}
            </span>
            <a className="link" href="https://aylab.co" target="_blank" rel="noreferrer">
              Conception &amp; développement : Aylab.co <ArrowUpRight size={12} />
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
