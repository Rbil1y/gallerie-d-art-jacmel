import { fr } from '../lib/fr'

export const MAISON = {
  nom: 'Gallerie d’art de Jacmel',
  rue: 'Rue Barranquilla',
  ville: 'Jacmel',
  region: 'Sud-Est, Haïti',
  depuis: 1987,
  email: 'bonjour@gallerie.ht',
  telephone: '+509 37 00 00 00',
  telephoneHref: 'tel:+50937000000',
  instagram: 'https://www.instagram.com/',
}

export const EXPO = {
  titre: 'Terre / Mer',
  debut: '2026-10-12',
  /** accrochage permanent. Pour une exposition datée : mettre ici son dernier jour (AAAA-MM-JJ), et ses dates ci-dessous. */
  fin: undefined as string | undefined,
  dates: 'Depuis le 12 octobre 2026',
  dek: fr('Huit pièces, de la tôle martelée à la marée basse.'),
  texte: fr(
    'Huit pièces accrochées en une seule ligne, du fer martelé à la marée basse. Terre à gauche, mer à droite : on traverse la maison comme on descend la rue du Commerce, jusqu’à l’eau.',
  ),
}

export const MANIFESTE = fr(
  'Nous n’exposons pas des objets haïtiens. Nous gardons des œuvres qui ont survécu au sel, à la lumière dure et au temps — et qui tiennent encore le mur, sans bruit.',
)

export const VILLE_LUMIERE = fr(
  'On raconte que Jacmel fut, en 1895, la première ville des Caraïbes éclairée à l’électricité. Ici, la lumière se regarde encore.',
)

export const FAITS = [
  { label: 'Fondée', valeur: 'en 1987' },
  { label: 'Adresse', valeur: 'Rue Barranquilla, Jacmel' },
  { label: 'Ateliers associés', valeur: 'Trois' },
  { label: 'Entrée', valeur: 'Libre, du mardi au dimanche' },
]

export const ACCES = {
  lede: fr('Un ancien comptoir à café, rue Barranquilla. Sonnez : on vient ouvrir.'),
  chemin: fr(
    'Depuis la place Toussaint-Louverture, descendez la rue du Commerce vers la mer. Passé la maison Boucard et ses balcons de fonte, tournez à gauche : c’est la porte aux persiennes.',
  ),
  route: fr('À environ trois heures de route de Port-au-Prince, par Léogâne.'),
}
