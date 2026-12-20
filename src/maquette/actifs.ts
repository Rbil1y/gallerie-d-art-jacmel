// Les fichiers de la maquette 3D (public/maquette/). On les demande dès que le titre se pose : quand vient le moment de
// construire la scène, tout est déjà là.
const BASE = `${import.meta.env.BASE_URL}maquette/`
const DONNEES = 'donnees.json'
const TEXTURES = ['sol', 'sol-normale', 'sol-rugosite', 'sol-lumiere', 'facades', 'facades-normale', 'facades-nuit', 'tole', 'tole-normale', 'cotes', 'fer', 'beton', 'feuilles', 'palme'] as const
export type NomTexture = (typeof TEXTURES)[number]

const demandes = new Map<string, Promise<Blob>>()
function fichier(nom: string) {
  let p = demandes.get(nom)
  if (!p) {
    // après ce que la page a de plus pressé : l’affiche, les matières de la façade
    p = fetch(BASE + nom, { priority: 'low' }).then(r => {
      if (!r.ok) throw new Error(`${nom} : ${r.status}`)
      return r.blob()
    })
    demandes.set(nom, p)
    // un échec ne se garde pas : la demande suivante réessaiera
    p.catch(() => demandes.delete(nom))
  }
  return p
}

export const lireDonnees = async () => JSON.parse(await (await fichier(DONNEES)).text())

/** Une texture, décodée hors du fil principal et prête pour le GPU (retournée, couleurs brutes). */
export const lireTexture = async (nom: NomTexture) =>
  createImageBitmap(await fichier(`${nom}.webp`), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })

export const chargerScene = () => import('./scene')

/** Demande tout ce qu’il faudra, sans rien construire. */
export function precharger() {
  chargerScene().catch(() => undefined)
  for (const nom of [DONNEES, ...TEXTURES.map(t => `${t}.webp`)]) fichier(nom).catch(() => undefined)
}
