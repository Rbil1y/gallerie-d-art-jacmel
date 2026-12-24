// Écrire à la maison : le message s’ouvre dans la messagerie du visiteur, déjà rempli avec les œuvres qu’il a retenues.
import type { Artwork } from '../content/artworks'
import { MAISON } from '../content/site'

export function lienCourrier(oeuvres: Artwork[]) {
  if (!oeuvres.length) return `mailto:${MAISON.email}?subject=${encodeURIComponent('Visite de la galerie')}`
  const objet = oeuvres.length > 1 ? `Visite : ${oeuvres.length} œuvres à voir` : `Visite : « ${oeuvres[0].titre} »`
  const liste = oeuvres.map(a => `– n° ${a.id}, ${a.titre}, ${a.artiste}${a.statut === 'réservée' ? ' (réservée, liste d’attente)' : ''}`)
  const corps = ['Bonjour,', '', `J’aimerais voir ${oeuvres.length > 1 ? 'ces œuvres' : 'cette œuvre'} :`, ...liste, '', 'Je pense venir le :', '', 'Merci,'].join('\r\n')
  return `mailto:${MAISON.email}?subject=${encodeURIComponent(objet)}&body=${encodeURIComponent(corps)}`
}
