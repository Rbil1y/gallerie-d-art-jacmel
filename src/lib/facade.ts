// La façade de la galerie, mesurée comme dans persiennes.css. Un cadre l × h (l’écran, une fois arrivé devant la porte),
// une porte-fenêtre haute de 0,74 h, son pas p : tout le reste en découle. La façade du DOM (components/Doors) et son
// double peint pour la maquette (maquette/facade.ts) lisent ces mêmes mesures, pour se confondre.

/** Hauteur réelle du rez-de-chaussée, en mètres : à l’arrivée, l’écran entier. */
export const REZ = 5
/** Hauteur de l’étage au-dessus, jusqu’à l’avant-toit. */
export const ETAGE = 3.9

export type Disposition = ReturnType<typeof disposition>

export function disposition(l: number, h: number) {
  const porteH = h * 0.74
  const porteL = Math.min(l * 0.88, porteH * 0.78)
  const p = porteH / 42.5
  const ecart = porteL * 0.42
  const s = p * 2
  // écran plus haut que large : la porte seule, comme sur un téléphone (persiennes.css)
  const etroite = l <= h
  /** marge de la façade du DOM au-delà de l’écran d’arrivée (ses bords rejoignent son double peint sans se voir) */
  const fondu = Math.max(14, Math.round(h * 0.035))
  /** bord extérieur de l’encadrement d’une baie voisine */
  const voisine = porteL / 2 + ecart + porteL + s
  // la façade du DOM couvre tout l’écran d’arrivée, et ne coupe jamais une baie : entière, ou laissée au double peint
  const demi = etroite ? l / 2 + fondu : Math.max(l / 2 + fondu, voisine + fondu * 1.6)
  return {
    l,
    h,
    porteH,
    porteL,
    p,
    /** haut de la porte, depuis le haut du cadre */
    haut: h * 0.18,
    ecart,
    s,
    etroite,
    fondu,
    /** entraxe des baies */
    entraxe: porteL + ecart,
    demi,
    /** profondeur de champ de la porte (persiennes.css : --persp) : l’œil est là, à l’arrivée */
    persp: porteH * 1.9,
  }
}
