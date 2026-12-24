// Derrière la porte : un seul mur, de la terre à la mer. On entre face au fer de Lasirèn, puis l’on marche : la maison, les
// quatre salles, et la baie au bout. La marche elle-même est dans state/marche.tsx.
import { type CSSProperties, type PointerEvent as PE } from 'react'
import { ARTWORKS, SALLES, parSalle, type Salle as TSalle } from '../content/artworks'
import { EXPO, FAITS, MANIFESTE, VILLE_LUMIERE } from '../content/site'
import { Daylight } from '../components/Daylight'
import { Hung } from '../components/Hung'
import { Picture } from '../components/Picture'
import { Arrow, PictureLamp } from '../components/Icons'
import { useExpo } from '../state/expo'
import { useLight } from '../state/light'
import { useGo } from '../state/navigate'
import { useMarche, useOeuvreCourante } from '../state/marche'
import { recul } from '../lib/marche'
import { pluriel } from '../lib/fr'
import fer1200 from '../assets/fer/lasiren-1200.webp'
import fer2200 from '../assets/fer/lasiren-2200.webp'
import ombre from '../assets/fer/lasiren-ombre.webp'

export function Mur() {
  const { active, refs } = useMarche()
  return (
    <div ref={refs.mur} className={`mur ${active ? 'mur--marche' : 'mur--pose'}`}>
      {active && <Ligne />}
      {active && (
        <div ref={refs.baie} className="mur__baie" aria-hidden>
          <Baie />
        </div>
      )}
      <div ref={refs.monde} className="mur__monde">
        <div ref={refs.piste} className="mur__piste">
          <Entree />
          <LaMaison />
          <Introduction />
          {SALLES.map(s => (
            <Salle key={s.no} s={s} />
          ))}
          <Mer />
        </div>
        {active && (
          <>
            <div className="mur__sol" aria-hidden />
            {SALLES.filter(s => s.obscure).map(s => (
              <div key={s.no} className="mur__sol-noir" data-ombre={`salle-${s.no}`} aria-hidden />
            ))}
            {['salle-1', 'salle-2', 'salle-3', 'salle-4', 'mer'].map(p => (
              <div key={p} className="retour" data-retour={p} aria-hidden>
                <span className="retour__cote retour__cote--g" />
                <span className="retour__cote retour__cote--d" />
                <span className="retour__face" />
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  )
}

/** Les images du mur se chargent quand on se met en route : hors de l’écran, le navigateur les attendrait trop longtemps. */
const useTot = () => {
  const { active, proche } = useMarche()
  return active && proche
}

/** Dans l’axe de la porte : le fer découpé, géant, et son ombre, qui suit le soleil. */
function Entree() {
  return (
    <section className="pan pan--entree" data-pan="entree" data-piece="maison" aria-label="L’entrée">
      <figure className="fer">
        <span className="fer__lueur" aria-hidden />
        <img className="fer__ombre" src={ombre} width={720} height={467} alt="" aria-hidden decoding="async" />
        <img
          className="fer__piece"
          src={fer1200}
          srcSet={`${fer1200} 1200w, ${fer2200} 2200w`}
          sizes="(max-aspect-ratio: 1/1) 70svh, 112svh"
          width={2200}
          height={1467}
          alt="Lasirèn, la sirène, en fer découpé et martelé, entourée de branches et d’oiseaux."
          decoding="async"
          draggable={false}
        />
      </figure>
    </section>
  )
}

function LaMaison() {
  const tot = useTot()
  return (
    <section className="pan pan--maison" data-pan="maison" data-piece="maison" aria-labelledby="maison-titre">
      <div className="bloc bloc--manifeste" data-arret="1">
        <h2 id="maison-titre" className="label">
          La maison, depuis 1987
        </h2>
        <p className="manifeste">{MANIFESTE}</p>
      </div>
      <div className="bloc bloc--archive">
        <figure className="archive">
          <span className="archive__cadre">
            <PictureLamp className="hung__lamp" />
            <span className="hung__glow" aria-hidden />
            <Picture slug="jacmel-1904" alt="Une rue de Jacmel en 1904 : maisons basses, un homme en chapeau au premier plan." sizes="(max-width: 760px) 90vw, 40vw" tot={tot} />
          </span>
          <figcaption className="label">Jacmel, une rue, le 20 décembre 1904. Photographie de G. M. Versteeg.</figcaption>
        </figure>
        <div className="archive__suite">
          <dl className="faits">
            {FAITS.map(f => (
              <div key={f.label}>
                <dt className="label">{f.label}</dt>
                <dd>{f.valeur}</dd>
              </div>
            ))}
          </dl>
          <p className="ville-lumiere">{VILLE_LUMIERE}</p>
        </div>
      </div>
    </section>
  )
}

function Introduction() {
  const { active } = useMarche()
  const { ouvrirLesPrix } = useExpo()
  const reservees = ARTWORKS.filter(a => a.statut === 'réservée').length
  return (
    <section className="pan pan--intro" data-pan="exposition" data-piece="salle-1" data-ancre="exposition" id={active ? undefined : 'exposition'} data-room={active ? undefined : 'salle-1'} aria-labelledby="expo-titre">
      <div className="bloc bloc--intro" data-arret="1">
        <p className="label">L’exposition · {EXPO.dates.toLowerCase()}</p>
        <h2 id="expo-titre" className="intro__titre">
          Huit pièces, <i>une seule ligne.</i>
        </h2>
        <p className="lead">{EXPO.texte}</p>
        <p className="ui muted">
          {pluriel(ARTWORKS.length, 'œuvre')}, dont {pluriel(reservees, 'réservée')}. Posez un point rouge sur celles qui vous retiennent.
        </p>
        <button type="button" className="btn btn--ghost" onClick={() => ouvrirLesPrix()}>
          Liste des prix <Arrow />
        </button>
      </div>
    </section>
  )
}

function Salle({ s }: { s: TSalle }) {
  const { active } = useMarche()
  const { night, moon } = useLight()
  const tot = useTot()
  const id = `salle-${s.no}`
  // la lune : pleine, elle éclaire la salle comme une lampe ; nouvelle, il n’y a rien à voir
  const lune = (1 - Math.cos(2 * Math.PI * moon)) / 2
  return (
    <section
      className={`pan pan--salle pan--${s.no}`}
      data-pan={id}
      data-piece={id}
      data-ancre={id}
      id={active ? undefined : id}
      data-room={active ? undefined : id}
      data-obscur={s.obscure ? '' : undefined}
      aria-labelledby={`${id}-nom`}
    >
      {s.fenetre && (
        <div className={`pan__fenetre ${night ? 'pan__fenetre--lune' : ''}`} style={night ? ({ '--light-alpha': (0.5 * lune).toFixed(2), '--light-rgb': '168 190 255' } as CSSProperties) : undefined} aria-hidden>
          <Daylight />
        </div>
      )}
      <div className="bloc bloc--salle">
        <p className="numero" aria-label={`Salle ${s.no}`}>
          {s.no}
        </p>
        <h3 id={`${id}-nom`} className="salle__nom">
          {s.nom}
        </h3>
        <p className="salle__texte">{s.texte}</p>
      </div>
      {s.document && (
        <figure className="grand-doc" data-arret="1">
          <Picture slug={s.document.image} alt={s.document.alt} sizes="(max-aspect-ratio: 1/1) 88vw, 54svh" tot={tot} />
          <figcaption className="label">{s.document.legende}</figcaption>
        </figure>
      )}
      {parSalle(s.no).map(a => (
        <Hung key={a.id} a={a} source="mur" ancre={!active} arret={recul(a.hCm, a.lCm)} sizes="(max-aspect-ratio: 1/1) 90vw, 72svh" tot={tot} />
      ))}
    </section>
  )
}

const Baie = () => {
  const tot = useTot()
  return <Picture slug="rade" alt="" sizes="110vw" position="50% 42%" ratio={false} tot={tot} />
}

function Mer() {
  const { active } = useMarche()
  const { ouvrirLesPrix } = useExpo()
  const go = useGo()
  return (
    <section className="pan pan--mer" data-pan="mer" data-piece="salle-4" aria-labelledby="mer-titre">
      {!active && (
        <div className="mur__baie" aria-hidden>
          <Baie />
        </div>
      )}
      <div className="bloc bloc--mer">
        <h3 id="mer-titre" className="mer__titre">
          Vous voici <i>à la mer.</i>
        </h3>
        <div className="mer__actions">
          <button type="button" className="btn" onClick={() => ouvrirLesPrix()}>
            Liste des prix <Arrow />
          </button>
          <a
            className="btn btn--ghost"
            href="#comptoir"
            onClick={e => {
              e.preventDefault()
              go('comptoir')
            }}
          >
            Préparer sa visite
          </a>
        </div>
      </div>
    </section>
  )
}

/** La ligne : le mur en entier, chaque œuvre à sa place, et vous, le point rouge. On la touche, ou on la fait glisser. */
function Ligne() {
  const { reperes, refs, versOeuvre, versPlace } = useMarche()
  const courante = useOeuvreCourante()
  const place = (e: PE<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    versPlace((e.clientX - r.left) / r.width)
  }
  return (
    <nav className="ligne" aria-label="Le mur, de la terre à la mer">
      <span className="ligne__bout label">Terre</span>
      <div
        className="ligne__fil"
        onPointerDown={e => {
          if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return
          e.currentTarget.setPointerCapture(e.pointerId)
          place(e)
        }}
        onPointerMove={e => e.currentTarget.hasPointerCapture(e.pointerId) && place(e)}
      >
        {reperes.salles.map((s, i) => (
          <span key={s.id} className="ligne__salle label" style={{ left: `${s.f * 100}%` }} aria-hidden>
            {SALLES[i]?.nom}
          </span>
        ))}
        {reperes.oeuvres.map(o => {
          const a = ARTWORKS.find(k => k.id === o.id)!
          return (
            <button
              key={o.id}
              type="button"
              className={`ligne__oeuvre ${o.id === courante ? 'is-ici' : ''}`}
              style={{ left: `${o.f * 100}%` }}
              aria-current={o.id === courante ? 'true' : undefined}
              aria-label={`${a.titre}, salle ${a.salle}`}
              title={a.titre}
              onClick={() => versOeuvre(o.id)}
            />
          )
        })}
        <div ref={refs.vous} className="ligne__vous" aria-hidden />
      </div>
      <span className="ligne__bout label">Mer</span>
    </nav>
  )
}
