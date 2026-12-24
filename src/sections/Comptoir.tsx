// Le comptoir : venir à la maison, les horaires du jour, et comment l’on nous joint. Les points rouges du visiteur y
// arrivent tout seuls, et son message les reprend.
import { useState } from 'react'
import { Picture } from '../components/Picture'
import { SlatReveal } from '../components/SlatReveal'
import { Arrow, Copy, Check, Close, ArrowUpRight } from '../components/Icons'
import { Dot } from '../components/RedDot'
import { MAISON, ACCES } from '../content/site'
import { oeuvre } from '../content/artworks'
import { useLight } from '../state/light'
import { useSelection } from '../state/selection'
import { useGo } from '../state/navigate'
import { LIGNES_HORAIRES, ligneDuJour, soleilDuJour, heure } from '../lib/jacmel'
import { numero, pluriel, prix } from '../lib/fr'
import { lienCourrier } from '../lib/courrier'

export function Comptoir() {
  const light = useLight()
  const { ids, remove } = useSelection()
  const go = useGo()
  const [copied, setCopied] = useState(false)

  const today = ligneDuJour(light.now)
  const soleil = soleilDuJour(light.now)
  const titre = light.open.open ? 'La porte est ouverte.' : light.open.next?.quand === 'aujourd’hui' ? 'On ouvre tout à l’heure.' : 'Fermé pour aujourd’hui.'
  const works = ids.map(oeuvre).filter(Boolean) as NonNullable<ReturnType<typeof oeuvre>>[]

  const copier = () => {
    Promise.resolve(navigator.clipboard?.writeText(MAISON.email))
      .catch(() => undefined)
      .finally(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 1800)
      })
  }

  return (
    <section id="comptoir" data-room="comptoir" className="comptoir" aria-labelledby="comptoir-titre">
      <div className="comptoir__grid wrap">
        <div className="comptoir__info">
          <p className="label">Le comptoir · venir à la maison</p>
          <SlatReveal as="h2" id="comptoir-titre" className="h2" pitch="0.2em">
            {titre}
          </SlatReveal>
          <p className="lead comptoir__lede">{ACCES.lede}</p>
          <p className={`comptoir__live ui ${light.open.open ? 'is-open' : ''}`}>
            <span className="lamp" aria-hidden /> {light.open.label} <span className="muted">Il est {heure(light.now)} à Jacmel.</span>
          </p>

          <figure className="comptoir__photo">
            <Picture slug="maison-boucard" alt="La maison Boucard, rue du Commerce : trois niveaux de colonnes et de balcons en fonte." sizes="(max-width: 1024px) 92vw, 44vw" />
            <figcaption className="label">Votre repère : la maison Boucard et ses balcons de fonte, rue du Commerce.</figcaption>
          </figure>
          <div className="comptoir__cols">
            <div>
              <h3 className="label">Heures d’ouverture</h3>
              <table className="hours ui">
                <tbody>
                  {LIGNES_HORAIRES.map((l, i) => (
                    <tr key={l.label} className={i === today ? 'is-today' : ''}>
                      <th scope="row">
                        {l.label}
                        {i === today && <span className="hours__today"> · aujourd’hui</span>}
                      </th>
                      <td>{l.heures}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="comptoir__sun label">
                La lumière aujourd’hui : lever {heure(soleil.sunrise)} · coucher {heure(soleil.sunset)}
              </p>
            </div>
            <div>
              <h3 className="label">Y venir</h3>
              <p className="comptoir__path">{ACCES.chemin}</p>
              <p className="ui muted">{ACCES.route}</p>
            </div>
          </div>
        </div>

        <div className="comptoir__carte-place">
          <div className="carte">
            <p className="label">Prévenir de sa visite, demander une œuvre</p>
            <a id="ecrire" className="carte__courriel" href={lienCourrier(works)}>
              {MAISON.email}
            </a>
            <div className="carte__actions">
              <a className="btn" href={lienCourrier(works)}>
                Écrire à la maison <Arrow />
              </a>
              <button type="button" className={`btn btn--ghost ${copied ? 'is-done' : ''}`} onClick={copier}>
                {copied ? <Check /> : <Copy />} {copied ? 'Adresse copiée' : 'Copier l’adresse'}
              </button>
            </div>
            <dl className="carte__liens ui">
              <div>
                <dt>Appeler</dt>
                <dd>
                  <a className="link" href={MAISON.telephoneHref}>
                    {MAISON.telephone}
                  </a>
                </dd>
              </div>
              <div>
                <dt>Venir</dt>
                <dd>
                  {MAISON.rue}, {MAISON.ville}
                </dd>
              </div>
              <div>
                <dt>Suivre</dt>
                <dd>
                  <a className="link" href={MAISON.instagram} target="_blank" rel="noreferrer">
                    Instagram <ArrowUpRight size={13} />
                  </a>
                </dd>
              </div>
            </dl>
            <div className="carte__points">
              <h3 className="label">{works.length ? `Vos ${works.length > 1 ? pluriel(works.length, 'point rouge', 'points rouges') : 'point rouge'}` : 'Vos points rouges'}</h3>
              {works.length ? (
                <>
                  <ul>
                    {works.map(a => (
                      <li key={a.id}>
                        <Dot />
                        <span>
                          <i>{a.titre}</i>
                          <span className="ui muted">
                            {numero(a.id)} · {a.statut === 'réservée' ? 'liste d’attente' : prix(a.prix)}
                          </span>
                        </span>
                        <button type="button" className="chip__x press" onClick={() => remove(a.id)} aria-label={`Retirer « ${a.titre} »`}>
                          <Close size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="ui muted">Votre message les reprendra : il ne reste qu’à dire quand vous venez.</p>
                </>
              ) : (
                <p className="ui muted">
                  Aucun pour l’instant. Posez-en sur les œuvres à voir, votre message les reprendra.{' '}
                  <button type="button" className="link" onClick={() => go('salle-1')}>
                    Parcourir l’exposition
                  </button>
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
