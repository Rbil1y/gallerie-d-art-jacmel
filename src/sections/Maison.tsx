// La maison : le manifeste, une rue de Jacmel en 1904, les faits en cartel. C’est la pièce qu’on découvre par la porte du
// seuil (sections/Seuil) : son texte est déjà au mur quand les battants s’ouvrent, ce sont eux qui le révèlent. Son ancre
// et son repère de navigation sont posés par le seuil, qui la tient immobile le temps qu’on entre.
import { Picture } from '../components/Picture'
import { MANIFESTE, FAITS, VILLE_LUMIERE } from '../content/site'

export function Maison() {
  return (
    <section className="maison" aria-labelledby="maison-titre">
      <div className="maison__grid wrap">
        <h2 id="maison-titre" className="maison__kicker label">
          La maison, depuis 1987
        </h2>
        <p className="maison__manifeste">{MANIFESTE}</p>
        <figure className="maison__archive">
          <Picture slug="jacmel-1904" alt="Une rue de Jacmel en 1904 : maisons basses, un homme en chapeau au premier plan." sizes="(max-width: 760px) 90vw, 30vw" />
          <figcaption className="label">Jacmel, une rue, le 20 décembre 1904. Photographie de G. M. Versteeg.</figcaption>
        </figure>
        <dl className="maison__faits">
          {FAITS.map(f => (
            <div key={f.label}>
              <dt className="label">{f.label}</dt>
              <dd>{f.valeur}</dd>
            </div>
          ))}
        </dl>
        <p className="maison__lumiere">
          <span className="lamp" aria-hidden />
          {VILLE_LUMIERE}
        </p>
      </div>
    </section>
  )
}
