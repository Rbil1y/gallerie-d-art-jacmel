// Le seuil. Jacmel en miniature, le titre de part et d’autre : Terre à gauche, Mer à droite.
// Au défilement, on descend dans les rues jusqu’à la galerie et l’on se pose devant sa façade : les vraies persiennes
// (components/Doors), posées exactement sur la maison de la maquette, qui finissent par remplir l’écran. Puis la
// béquille tourne, les lames s’ouvrent, les battants (lib/porte), et l’on entre : la section suivante est là, derrière la
// porte, immobile, et reprend le défilement dès qu’on y est.
// Tant que la 3D n’est pas prête, et sur un petit appareil, l’affiche de la maquette plonge à sa place, et la façade en sort.
// Mouvement réduit : la même histoire, en fondus. La ville s’efface devant la façade, déjà à sa place, puis les battants
// s’effacent et laissent la baie ouverte.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Picture } from '../components/Picture'
import { Dot } from '../components/RedDot'
import { Doors } from '../components/Doors'
import { ArrowDown } from '../components/Icons'
import { EXPO, MAISON } from '../content/site'
import MAQUETTE from '../content/maquette.gen.json'
import { useLight, variablesLumiere } from '../state/light'
import { useGo } from '../state/navigate'
import { ReperesMarche, useMarche } from '../state/marche'
import type { Room } from '../state/scroll'
import { appareilModeste, finePointer, mobile, parcours, reducedMotion } from '../lib/motion'
import { etatExposition, heure } from '../lib/jacmel'
import { disposition, type Disposition } from '../lib/facade'
import { ambiance, figerLames, ouvrir, pieces, ranger, type Porte } from '../lib/porte'
import { chargerScene, precharger } from '../maquette/actifs'
import type { EtatFacade, Maquette } from '../maquette/scene'
import type { Lumiere } from '../maquette/facade'
import peintureH from '../assets/textures/peinture-h.webp'
import peintureV from '../assets/textures/peinture-v.webp'
import enduit from '../assets/textures/enduit.webp'
import palmes from '../assets/textures/palmes.webp'

/** Le défilement du seuil, de 0 à 1 : l’approche jusqu’à la porte, un temps d’arrêt, l’ouverture ; ce qui reste de la
 *  façade s’efface à la sortie, et la pièce est libre. */
const P = { arrivee: 0.5, porte: 0.55, dedans: 0.985, sortie: 0.94, libre: 0.975 }
/** Sans porte à franchir (porte calme, ou façade pas encore prête), deux temps : ce qui est devant s’efface, la façade ou la
 *  ville ; puis la pièce se lit. Jamais l’un à travers l’autre. */
const EFFACER = (p: number) => smooth(0.76, 0.9, p)
const LECTURE = 0.88
/** Après l’entrée en scène, en millisecondes : préparer la façade, puis la 3D ; et quand l’affiche a fini de se poser. */
const FACADE_MS = 650
const SCENE_MS = 1000
const ENTREE_MS = 2500
/** La façade du DOM se montre à partir de cette taille à l’écran (rapportée à sa taille d’arrivée)… */
const S0 = 0.3
/** …et a remplacé son double peint à celle-ci. */
const S1 = 0.46
/** sa taille quand elle attend, invisible, pendant la descente */
const ATTENTE = 0.15
/** La répétition de l’arrivée, à l’arrêt et invisible : ses étapes, [approche, ouverture de la porte]. */
const REPETITION: [number, number][] = [...[0.6, 0.7, 0.8, 0.9, 1].map((a): [number, number] => [a, 0]), ...[0.25, 0.5, 0.62, 0.72, 0.82, 0.91, 1].map((u): [number, number] => [1, u])]
/** …et l’immobilité qu’il faut pour la commencer. */
const CALME_MS = 450
/** Sans 3D, sur l’approche : la façade sort de l’affiche, la recouvre, puis se pose. */
const PLAT = { de: 0.62, pleine: 0.84, posee: 0.92 }
/** Le passage de l’affiche à la 3D. */
const FONDU_MS = 700
/** La maison de la galerie sur l’affiche, depuis son centre. */
const MAISON_AFFICHE = MAQUETTE.point.map(k => k - 0.5)
const ENSEIGNE = { main: 'Gallerie d’art', script: 'de Jacmel' }
const LUMIERE_FACADE = ['--sun-day', '--sun-warm', '--sun-x', '--light-rgb', '--shadow-x', '--shadow-y']

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smooth = (a: number, b: number, v: number) => {
  const x = clamp((v - a) / (b - a))
  return x * x * (3 - 2 * x)
}
/** Sur un écran haut, la maquette part à la hauteur de l’affiche et se recentre au début de la descente, tant que son
 *  socle flotte encore sur le mur : ensuite son image remplit l’écran, et un décalage laisserait voir une bande de mur. */
const hauteurMonde = (a: number) => 1 - smooth(0, 0.28, a)
/** Sans 3D, de combien l’affiche grandit : pas plus que ne le permet sa définition. */
const plongee = (a: number) => 1 + 3.4 * a * a

const decoder = (src: string) => {
  const i = new Image()
  i.src = src
  return i.decode().catch(() => undefined)
}
let matieres: Promise<unknown> | null = null
/** Les matières de la façade : demandées une fois, décodées. */
const chargerMatieres = () => (matieres ??= Promise.all([enduit, peintureH, peintureV, palmes].map(decoder)))
const image = () => new Promise<void>(r => requestAnimationFrame(() => r()))

const ecrire = (el: HTMLElement | null, k: 'transform' | 'opacity' | 'willChange', val: string) => {
  if (el && el.style[k] !== val) el.style[k] = val
}
const opacite = (v: number) => String(+v.toFixed(3))
/** Où en est la porte, d’après le défilement. */
const ouverture = (p: number) => clamp((p - P.porte) / (P.dedans - P.porte))

type Props = {
  entered: boolean
  /** la pièce derrière la porte : son nom pour la navigation, et son contenu */
  vers: Room
  children: ReactNode
}

export function Seuil({ entered, vers, children }: Props) {
  const light = useLight()
  const go = useGo()
  const { active: marche, reculer, reperes } = useMarche()
  const etat = etatExposition(light.now, EXPO.debut, EXPO.fin)
  const kicker = { 'à venir': 'Exposition à venir', 'en cours': 'Exposition en cours', permanente: 'Accrochage permanent', terminée: 'Exposition passée' }[etat]

  // mouvement réduit : ni 3D, ni descente, des fondus
  const [fixe] = useState(reducedMotion)
  // petit appareil : pas de 3D non plus, l’affiche plonge vers la maison
  const [modeste] = useState(appareilModeste)
  // ni si le visiteur économise ses données : lui seul en décide, l’estimation de débit du navigateur n’est pas fiable
  const [economie] = useState(() => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)
  /** la porte ne s’ouvre pas en volume : ses battants s’effacent */
  const calme = fixe || modeste
  const avec3d = !calme && !economie
  /** la façade est dans la page */
  const [montee, setMontee] = useState(false)
  /** l’heure de construire la 3D */
  const [posee, setPosee] = useState(false)
  /** la 3D a remplacé l’affiche */
  const [vivante, setVivante] = useState(false)
  /** l’affiche va grandir : il lui faut sa plus grande définition */
  const [grande, setGrande] = useState(false)
  const [cadre, setCadre] = useState<{ l: number; h: number } | null>(null)

  // La lumière et l’enseigne de la façade sont figées pendant qu’on s’en approche : les variables du soleil changent
  // toutes les vingt secondes, et chaque fois la façade entière serait repeinte, en plein mouvement. On les relève à
  // l’arrivée, quand la nuit tombe ou se lève, et quand la maison ouvre ou ferme.
  const figee = useMemo(() => {
    const tout = variablesLumiere(light.elevation, light.azimuth, light.night)
    const vars = Object.fromEntries(LUMIERE_FACADE.map(k => [k, tout[k]]))
    const n = (k: string) => parseFloat(tout[k])
    const lumiere: Lumiere = { jour: n('--sun-day'), chaud: n('--sun-warm'), sunX: n('--sun-x'), rgb: tout['--light-rgb'].split(' ').map(Number) as [number, number, number], ombreX: n('--shadow-x'), ombreY: n('--shadow-y') }
    return { vars, lumiere, small: `${MAISON.rue} · ${light.open.open ? 'ouvert' : 'fermé'} · ${heure(light.now)}` }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [light.night, light.open.open])
  const d = useMemo<Disposition | null>(() => (cadre ? disposition(cadre.l, cadre.h) : null), [cadre])

  const section = useRef<HTMLElement>(null)
  const salle = useRef<HTMLDivElement>(null)
  const mur = useRef<HTMLSpanElement>(null)
  const terre = useRef<HTMLSpanElement>(null)
  const mer = useRef<HTMLSpanElement>(null)
  const pied = useRef<HTMLDivElement>(null)
  const pres = useRef<HTMLDivElement>(null)
  const proche = useRef<HTMLDivElement>(null)
  const affiche = useRef<HTMLDivElement>(null)
  const monde = useRef<HTMLDivElement>(null)
  const toile = useRef<HTMLCanvasElement>(null)
  const point = useRef<HTMLSpanElement>(null)
  const facade = useRef<HTMLDivElement>(null)
  /** la pièce derrière la porte */
  const piece = useRef<HTMLDivElement>(null)
  /** la maquette 3D, dès qu’elle est construite… */
  const prete = useRef<Maquette | null>(null)
  /** …et une fois qu’elle a remplacé l’affiche */
  const maquette = useRef<Maquette | null>(null)
  /** Relevées quand la fenêtre change : les lire à chaque image obligerait le navigateur à tout remesurer.
   *  decalage : de combien l’affiche est au-dessus du centre de l’écran ; maison : la galerie, depuis le centre de l’affiche ;
   *  debout : l’écran est plus haut que large, la terre est en haut et la mer en bas. */
  const mesures = useRef({ haut: 0, course: 1, l: 0, h: 0, decalage: 0, maison: [0, 0], debout: false })
  /** ce que lisent les rappels de la 3D et du défilement, sans attendre React */
  const vif = useRef({
    p: 0,
    /** l’instant où le seuil est entré en scène */
    depuis: 0,
    d: null as Disposition | null,
    figee,
    /** la façade est peinte, prête à se montrer… */
    amorcee: false,
    /** …et, si sa place est déjà à l’écran à ce moment-là, elle y vient en fondu ; la porte déjà ouverte, si l’on lisait
     *  déjà la pièce : on ne la referme pas sur le lecteur */
    entree: 1,
    ouverte: false,
    etat: null as EtatFacade | null,
    /** sa transformation, telle qu’écrite */
    place: '',
    apparition: 0,
    arrivee: 0,
    /** le point rouge s’en va devant la façade */
    point: 1,
    /** ouverture des battants, et ce qu’elle laisse lire de la pièce */
    g: 0,
    lisible: 0,
    /** ce que la 3D n’a plus à peindre (voir `regler` dans maquette/scene) */
    devant: false,
    cachee: false,
    repos: false,
    /** la répétition de l’arrivée : en cours, faite */
    repetition: false,
    repetee: false,
    /** 0 : l’affiche ; 1 : la 3D. Entre les deux, l’affiche suit la caméra, et l’écart entre leurs deux maisons se résorbe. */
    fondu: 0,
    ecart: [0, 0],
    porte: null as Porte | null,
    ecarte: false,
  })
  vif.current.d = d
  vif.current.figee = figee
  /** les images demandées : le défilement, la porte, le passage à la 3D, l’entrée tardive de la façade ; et deux attentes */
  const demandes = useRef({ defilement: 0, porte: 0, fondu: 0, entree: 0, attente: 0, repetition: 0 })

  // ---------- qui se voit, et combien ----------
  const ecarterEntete = (on: boolean) => {
    const v = vif.current
    if (on === v.ecarte) return
    v.ecarte = on
    // sur l’en-tête et le dock, pas sur <html> : là, tout le document serait recalculé. Et un attribut, pas une classe :
    // React réécrit celles de l’en-tête.
    for (const sel of ['.hdr', '.dock']) document.querySelector(sel)?.toggleAttribute('data-ecarte', on)
  }

  /** Ce qu’on lit dans la pièce : à mesure que la porte s’ouvre. Sans porte à franchir, rien tant que la façade n’est pas
   *  presque partie : le texte se lirait au travers de son mur. */
  const montrerPiece = () => {
    const v = vif.current
    const porte = !calme && v.amorcee && (v.entree >= 1 || v.ouverte)
    // La marche commence dans une vraie pièce, sans rien à lire : on la voit dès que les lames s’entrouvrent. Un texte,
    // haché en tranches, ne serait que du bruit : il attend les battants.
    const lisible = !porte ? smooth(LECTURE, P.libre, v.p) : marche ? clamp(anim.current.u / 0.1) : v.lisible
    ecrire(piece.current, 'opacity', lisible < 1 ? opacite(Math.max(0.003, lisible)) : '')
  }

  /** Le mur, la ville (l’affiche ou la 3D), la façade, et ce qu’on découvre derrière. */
  const voiles = useCallback(() => {
    const v = vif.current
    const s = salle.current
    if (!s) return
    const a = clamp(v.p / P.arrivee)
    // la façade couvre tout : derrière elle, le mur et la ville s’en vont, et la pièce est là quand la porte s’ouvre
    const couvre = v.amorcee && v.entree >= 1 && !!v.etat?.couvre
    const percee = couvre || v.p >= P.libre
    s.classList.toggle('is-percee', percee)
    // pas de façade à ouvrir (elle n’est pas prête, ou elle vient seulement) : la ville et le mur s’effacent d’eux-mêmes, à la fin
    const reste = v.amorcee && v.entree >= 1 ? 1 : 1 - EFFACER(v.p)
    ecrire(mur.current, 'opacity', reste < 1 ? opacite(reste) : '')
    const ville = percee ? 0 : reste
    // mouvement réduit : la ville est presque partie quand la façade vient, on ne la voit pas à travers la porte
    const devant = fixe && v.amorcee ? 1 - smooth(0.34, 0.6, a) : 1
    ecrire(proche.current, 'opacity', opacite(ville * devant * (1 - smooth(0.35, 1, v.fondu))))
    ecrire(toile.current, 'opacity', opacite(ville * smooth(0, 0.6, v.fondu)))
    ecrire(point.current, 'opacity', opacite(ville * v.point))
    if (v.amorcee) {
      const o = v.apparition * v.entree * (1 - (calme ? EFFACER(v.p) : smooth(P.sortie, P.libre, v.p)))
      // Invisible, elle attend petite au milieu de l’écran : Chrome garde la peinture de ses calques, et n’a presque rien à
      // composer. Hors de l’écran, il la jetterait, et la referait d’un bloc à son apparition (une demi-seconde figée) ; à
      // sa taille d’apparition, même transparente, elle alourdirait chaque image de la descente.
      // (Mouvement réduit : elle ne bouge pas, et s’efface par une transition.)
      if (!v.repetition) placer(v.etat && (o > 0 || fixe) ? placement(v.etat) : garee(ATTENTE))
      // Toujours un souffle d’opacité : une couche invisible garderait sa netteté, une couche absente la perdrait. Et
      // jamais tout à fait 1 tant que la caméra bouge : à 1, Chrome défait le groupe d’opacité, refait ses calques et
      // repeint toutes les lames, une image perdue. On ne passe à 1 qu’une fois posé, quand rien ne bouge.
      ecrire(facade.current, 'opacity', opacite(Math.min(v.etat?.posee ? 1 : 0.999, Math.max(0.003, o))))
    }
    montrerPiece()
    // devant la porte, l’écran est à elle
    ecarterEntete(v.apparition * v.entree > 0.3 && v.p < P.libre)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixe, calme, marche])

  // ---------- la façade du DOM ----------
  function placer(ou: string) {
    const v = vif.current
    if (!facade.current || v.place === ou) return
    facade.current.style.transform = v.place = ou
  }
  /** En attente, à la taille `s`, au milieu de l’écran : pour être peinte, répéter, ou attendre son tour. */
  function garee(s: number) {
    const { d } = vif.current
    if (!d) return ''
    return `translate3d(${((d.l - d.demi * 2 * s) / 2).toFixed(1)}px, ${((d.h - d.h * s) / 2).toFixed(1)}px, 0) scale(${s})`
  }

  function placement(e: EtatFacade) {
    return e.posee ? `translate3d(${Math.round(e.tx)}px, 0, 0)` : e.css
  }

  /** Pose la façade d’après la caméra de la 3D (ou, sans elle, d’après l’affiche qui grandit). */
  const poser = useCallback(
    (e: EtatFacade | null, plat?: { apparition: number; arrivee: number }) => {
      const v = vif.current
      v.etat = e
      v.apparition = plat ? plat.apparition : e ? smooth(S0, S1, e.echelle) : 0
      v.arrivee = plat ? plat.arrivee : e ? smooth(0.9, 1, e.echelle) : 0
      v.point = 1 - (plat ? smooth(0, 0.3, plat.apparition) : smooth(0.12, 0.22, e?.echelle ?? 0))
      if (v.porte) ambiance(v.porte, v.arrivee, v.figee.lumiere.jour, v.g)
      // opaque, la façade épargne à la 3D ce qu’elle recouvre ; puis elle couvre tout, plus rien à peindre ; et une fois
      // la caméra posée (la façade est alors calée au pixel près), plus rien à faire
      const devant = v.amorcee && v.entree >= 1 && v.apparition >= 1
      const cachee = devant && !!e?.couvre
      const repos = cachee && !!e?.posee && v.p >= P.arrivee
      if (devant !== v.devant || cachee !== v.cachee || repos !== v.repos) {
        Object.assign(v, { devant, cachee, repos })
        maquette.current?.regler({ devant, cachee, repos })
      }
      voiles()
      lancerPorte()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [voiles],
  )

  // ---------- la ville : l’affiche, puis la 3D ----------
  const placerPoint = (x: number, y: number) => {
    if (vif.current.point > 0) ecrire(point.current, 'transform', `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0px)`)
  }

  /** Les mots du titre s’écartent et s’effacent, le pied s’en va. Écrit ici, sur ces trois éléments : en variables CSS,
   *  tout ce qu’ils contiennent serait recalculé à chaque image, même une fois invisible. */
  const ecarterTitre = (a: number) => {
    const { l, h, debout } = mesures.current
    const o = clamp(1.14 - a * 2.6)
    const part = fixe ? 0 : a * a * (debout ? h * 0.13 : l * 0.48)
    for (const [mot, sens] of [
      [terre.current, -1],
      [mer.current, 1],
    ] as const) {
      ecrire(mot, 'opacity', o < 1 ? opacite(o) : '')
      // effacé, il ne bouge plus
      if (o > 0) ecrire(mot, 'transform', part > 0.05 ? (debout ? `translate3d(0px, ${(sens * part).toFixed(1)}px, 0px)` : `translate3d(${(sens * part).toFixed(1)}px, 0px, 0px)`) : '')
    }
    const q = clamp(1 - a * 6)
    ecrire(pied.current, 'opacity', q < 1 ? opacite(q) : '')
    // une couche le temps de s’effacer ; au repos, son texte garde le rendu net du reste de la page
    ecrire(pied.current, 'willChange', q < 1 && q > 0 ? 'opacity' : '')
  }

  /** L’affiche, `g` fois plus grande, sa maison en (x, y) dans le monde de la maquette. */
  const placerAffiche = (g: number, x: number, y: number) => {
    const m = mesures.current
    const dx = x - m.l / 2 - m.maison[0]
    const dy = y - m.h / 2 - m.maison[1] + m.decalage * (hauteurMonde(clamp(vif.current.p / P.arrivee)) - 1)
    const repos = g < 1.0005 && Math.abs(dx) + Math.abs(dy) < 0.05
    ecrire(proche.current, 'transform', repos ? '' : `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px) scale(${g.toFixed(4)})`)
  }

  /** Où est la maison sur l’affiche qui grandit : elle vient au centre, là où la porte paraîtra. */
  const maisonPlate = (a: number): [number, number] => {
    const m = mesures.current
    const k = (1 - smooth(0, 0.9, a)) * plongee(a)
    return [m.l / 2 + m.maison[0] * k, m.h / 2 + m.maison[1] * k]
  }

  /** Sans 3D : l’affiche plonge vers la maison, et la façade vient en plein écran, d’un léger recul, par un fondu.
   *  Mouvement réduit : rien ne plonge ni ne recule, le fondu seul. */
  const poserAPlat = useCallback(() => {
    const v = vif.current
    const a = clamp(v.p / P.arrivee)
    const [x, y] = maisonPlate(fixe ? 0 : a)
    if (fixe) placerPoint(x, y + mesures.current.decalage)
    else {
      placerAffiche(plongee(a), x, y)
      placerPoint(x, y)
    }
    if (!v.d) return
    const tx = v.d.l / 2 - v.d.demi
    if (fixe) {
      poser({ css: '', echelle: 1, couvre: a >= 0.78, posee: true, tx }, { apparition: smooth(0.44, 0.78, a), arrivee: 1 })
      return
    }
    const t = smooth(PLAT.de, PLAT.posee, a)
    const s = 1.08 - 0.08 * t
    const css = `translate3d(${(v.d.l / 2 - s * v.d.demi).toFixed(1)}px, ${((v.d.h * (1 - s)) / 2).toFixed(1)}px, 0) scale(${s.toFixed(5)})`
    poser({ css, echelle: 1, couvre: a >= PLAT.posee, posee: a >= PLAT.posee, tx }, { apparition: smooth(PLAT.de, PLAT.pleine, a), arrivee: smooth(0.82, PLAT.posee, a) })
  }, [fixe, poser])

  /** À chaque image de la 3D, sa caméra placée : le point rouge suit la maison, la façade s’y pose. */
  const suivre = useCallback(() => {
    const m = maquette.current
    if (!m) {
      poserAPlat()
      return
    }
    const v = vif.current
    let { x, y } = m.pointGalerie()
    if (v.fondu < 1) {
      x += v.ecart[0] * (1 - v.fondu)
      y += v.ecart[1] * (1 - v.fondu)
      placerAffiche(m.grossissement(), x, y)
    }
    placerPoint(x, y)
    if (v.d) poser(m.facade(v.d.demi * 2, v.d.h))
  }, [poser, poserAPlat])

  /**
   * La 3D est construite : elle prend la place de l’affiche, là où celle-ci en est. Sa caméra part du même grossissement et
   * rejoint le défilement ; l’affiche la suit le temps du fondu. Si la façade couvre déjà tout, l’échange ne se voit pas.
   */
  const prendreRelais = useCallback(() => {
    const m = prete.current
    const v = vif.current
    if (!m || maquette.current) return
    const a = clamp(v.p / P.arrivee)
    // au repos, l’affiche finit d’abord de se poser
    const attente = v.depuis + ENTREE_MS - performance.now()
    if (a < 0.01 && attente > 0) {
      clearTimeout(demandes.current.attente)
      demandes.current.attente = window.setTimeout(prendreRelais, attente + 20)
      return
    }
    const couvre = v.amorcee && v.entree >= 1 && a >= PLAT.posee
    // la façade est en train de sortir de l’affiche : on attend qu’elle soit posée, ou qu’on reparte vers la ville
    if (v.amorcee && a > PLAT.de && !couvre) return
    maquette.current = m
    m.regler({ pas: a, depart: couvre ? 1 : m.pasPour(plongee(a)) })
    m.rendre()
    const [x, y] = maisonPlate(a)
    const q = m.pointGalerie()
    v.ecart = [x - q.x, y - q.y]
    v.fondu = couvre ? 1 : 0
    setVivante(true)
    suivre()
    if (couvre) return
    const t0 = performance.now()
    const pas = (t: number) => {
      v.fondu = clamp((t - t0) / FONDU_MS)
      suivre()
      if (v.fondu < 1) demandes.current.fondu = requestAnimationFrame(pas)
      else prevoirRepetition()
    }
    demandes.current.fondu = requestAnimationFrame(pas)
  }, [suivre])

  // ---------- la porte : le défilement, adouci, rejoue l’ouverture ----------
  const anim = useRef({ u: 0, t: 0, appliquee: -1 })
  const appliquerPorte = useCallback((u: number) => {
    const v = vif.current
    if (!v.porte || !v.d) return
    anim.current.appliquee = u
    const { g, mur: taille, lisible } = ouvrir(v.porte, v.d, u)
    v.g = g
    v.lisible = lisible
    ambiance(v.porte, v.arrivee, v.figee.lumiere.jour, g)
    // le mur de la pièce est plus loin que la porte : il grandit moins vite qu’elle, et l’on avance vers lui
    if (marche) reculer(taille)
    else ecrire(piece.current, 'transform', taille < 0.9999 ? `scale(${taille.toFixed(4)})` : '')
    // une couche à elle tant qu’on n’y est pas : sinon son texte et sa photographie seraient redessinés à chaque image
    ecrire(piece.current, 'willChange', u < 1 && !calme && !marche ? 'transform, opacity' : '')
    montrerPiece()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marche, reculer])
  const tic = (now: number) => {
    const a = anim.current
    const v = vif.current
    demandes.current.porte = 0
    // la porte ne s’ouvre qu’une fois la façade arrivée, l’écran entier pour elle
    // …mais arrivé d’un bond plus loin dans la maison (un lien direct, le plan), on ne l’attend pas : on est déjà entré
    const bond = v.p >= 1 && a.u < 0.8
    const c = bond || (v.etat?.couvre && (v.entree >= 1 || v.ouverte)) ? ouverture(v.p) : 0
    if (bond) a.u = c
    const dt = Math.min(0.05, (now - a.t) / 1000)
    a.t = now
    a.u += (c - a.u) * (1 - Math.exp(-dt / 0.09))
    if (Math.abs(c - a.u) < 2e-4) a.u = c
    if (a.u !== a.appliquee) appliquerPorte(a.u)
    if (a.u !== c) demandes.current.porte = requestAnimationFrame(tic)
  }
  function lancerPorte() {
    if (demandes.current.porte || !vif.current.porte) return
    anim.current.t = performance.now()
    demandes.current.porte = requestAnimationFrame(tic)
  }

  // ---------- les préparatifs ----------
  // Dès l’entrée en scène, les fichiers ; un peu après, la façade ; puis la 3D. Plus tôt si l’on se met en route ; pas du
  // tout tant qu’on lit plus bas dans la page (rechargée à mi-chemin, lien direct vers une section).
  const preparer = useCallback(() => {
    const v = vif.current
    if (!v.depuis || v.p >= 1) return
    const ms = performance.now() - v.depuis
    const enRoute = v.p > 0.002
    chargerMatieres()
    if (avec3d) precharger()
    if (ms >= FACADE_MS || enRoute) setMontee(true)
    if (ms >= SCENE_MS && avec3d) setPosee(true)
    if (enRoute && !fixe && !maquette.current) setGrande(true)
  }, [avec3d, fixe])
  useEffect(() => {
    if (!entered) return
    vif.current.depuis ||= performance.now()
    preparer()
    const ids = [FACADE_MS, SCENE_MS].map(ms => setTimeout(preparer, ms + 5))
    return () => ids.forEach(clearTimeout)
  }, [entered, preparer])

  // La façade entre dans la page, et Chrome la peint une fois pour toutes à sa pleine taille. Une couche qui grandit est
  // repeinte d’un bloc dès qu’elle dépasse la taille de sa première peinture : on provoque ce coup une fois, maintenant, à
  // un moment calme, la façade garée et invisible. Ensuite elle grandit sans heurt.
  useLayoutEffect(() => {
    const el = facade.current
    if (!montee || !d || !el) return
    const v = vif.current
    const demonter = () => {
      ranger(v.porte)
      v.porte = pieces(el, d, calme)
      anim.current.appliquee = -1
    }
    const recaler = () => {
      v.place = ''
      suivre()
      appliquerPorte(anim.current.u)
      lancerPorte()
    }
    if (v.amorcee) {
      // la fenêtre a changé de taille : la façade reste à l’écran, et se recale tout de suite
      demonter()
      recaler()
      return
    }
    let annule = false
    ;(async () => {
      await chargerMatieres()
      await image() // la façade mise en page, ses polices se demandent
      await document.fonts?.ready
      if (annule) return
      demonter()
      el.style.opacity = '0.003'
      placer(garee(S0))
      await image()
      await image()
      placer(garee(S0 * 1.25))
      await image()
      await image()
      await image()
      if (annule) return
      v.amorcee = true
      v.entree = 0
      v.ouverte = v.p > LECTURE
      if (v.ouverte) anim.current.u = ouverture(v.p)
      recaler()
      prevoirRepetition()
      if (v.apparition < 0.01) {
        v.entree = 1
        return
      }
      const t0 = performance.now()
      const pas = (t: number) => {
        v.entree = clamp((t - t0) / 450)
        voiles()
        if (v.entree < 1) demandes.current.entree = requestAnimationFrame(pas)
        else {
          prendreRelais()
          lancerPorte()
        }
      }
      demandes.current.entree = requestAnimationFrame(pas)
    })()
    return () => {
      annule = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [montee, d])

  // Le GPU prépare au premier usage ce qu’il lui faut pour chaque sorte d’image (ses programmes, les calques agrandis) :
  // à l’arrivée et à l’ouverture, une demi-douzaine d’images perdues, la première fois. On les lui fait donc jouer d’avance,
  // à l’arrêt, tout en place : la façade fait le chemin entier, porte comprise, trop transparente pour qu’on la voie.
  const repeter = async () => {
    const v = vif.current
    const el = facade.current
    const m = maquette.current
    const loin = () => vif.current.apparition === 0 && vif.current.p < P.arrivee * 0.5
    if (v.repetee || v.repetition || calme || !el || !v.amorcee || !v.porte || !v.d || !loin()) return
    if (performance.now() < v.depuis + ENTREE_MS || (avec3d && !m)) return
    v.repetition = true
    let faites = 0
    for (const [a, u] of REPETITION) {
      const e = m?.facade(v.d.demi * 2, v.d.h, a)
      placer(e ? placement(e) : garee(1))
      ouvrir(v.porte, v.d, u)
      ambiance(v.porte, a >= 0.9 ? 1 : 0, v.figee.lumiere.jour, u > 0.4 ? 1 : 0)
      await image()
      await image()
      // on part : la façade reprend aussitôt sa place
      if (!loin() || !vif.current.porte || !facade.current) break
      faites++
    }
    v.repetition = false
    v.repetee = faites === REPETITION.length
    if (v.repetee) performance.mark('seuil:arrivée répétée')
    if (!facade.current || !v.porte || !v.d) return
    ouvrir(v.porte, v.d, anim.current.u)
    ambiance(v.porte, v.arrivee, v.figee.lumiere.jour, v.g)
    suivre()
  }
  const repetition = useRef(repeter)
  repetition.current = repeter
  function prevoirRepetition() {
    if (vif.current.repetee || calme) return
    clearTimeout(demandes.current.repetition)
    const entree = vif.current.depuis + ENTREE_MS - performance.now()
    demandes.current.repetition = window.setTimeout(() => repetition.current(), Math.max(CALME_MS, entree + 60))
  }

  // la nuit tombe ou se lève pendant qu’on est devant la porte : l’ombre des palmes s’en va, ou revient
  useEffect(() => {
    const v = vif.current
    if (v.porte) ambiance(v.porte, v.arrivee, figee.lumiere.jour, v.g)
  }, [figee])

  // le bois des lames, figé (lib/porte) ; refait si la façade change de taille ou de lumière
  useEffect(() => {
    const el = facade.current
    if (!montee || !d || !el || calme) return
    const st = figerLames(el)
    return () => st?.remove()
  }, [montee, d, figee, calme])

  // la maquette 3D
  useEffect(() => {
    const c = toile.current
    if (!posee || !c) return
    let annule = false
    chargerScene()
      .then(({ creerMaquette }) =>
        creerMaquette(c, {
          echelle: () => ((pres.current?.offsetWidth ?? 500) * 1.04) / (0.674 * (c.clientHeight || 1)),
          cameraPlacee: () => {
            if (maquette.current) suivre()
          },
          exigeant: true,
          facade: () => {
            const v = vif.current
            return { disposition: v.d ?? disposition(c.clientWidth || 1440, c.clientHeight || 900), textes: { ...ENSEIGNE, small: v.figee.small, rue: MAISON.rue }, lumiere: v.figee.lumiere }
          },
        }),
      )
      .then(m => {
        if (annule) return m.detruire()
        prete.current = m
        peinte.current = cle(vif.current.d, vif.current.figee)
        m.dimensionner() // la fenêtre a pu changer de taille pendant la construction
        eclairer()
        prendreRelais()
      })
      // l’affiche reste, et la façade sort d’elle : rien de cassé pour le visiteur
      .catch(() => undefined)
    return () => {
      annule = true
      prete.current?.detruire()
      prete.current = maquette.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posee])

  const soleil = useRef<[number, number, number, boolean]>([38, 120, 0, false])
  soleil.current = [light.elevation, light.azimuth, 1 - smooth(4, 40, light.elevation), light.night]
  const eclairer = () => prete.current?.soleil(...soleil.current)
  useEffect(eclairer, [vivante, light.elevation, light.azimuth, light.night])

  // le double peint suit la façade du DOM : même disposition, même enseigne, même lumière figée
  const peinte = useRef('')
  const cle = (d_: Disposition | null, f: typeof figee) => `${d_?.l}×${d_?.h}|${f.small}|${f.vars['--sun-day']}|${f.vars['--sun-x']}`
  useEffect(() => {
    const m = prete.current
    if (!vivante || !m || !d) return
    const k = cle(d, figee)
    if (k === peinte.current) return
    peinte.current = k
    m.peindreFacade({ disposition: d, textes: { ...ENSEIGNE, small: figee.small, rue: MAISON.rue }, lumiere: figee.lumiere })
  }, [vivante, d, figee])

  // ---------- le défilement ----------
  /** Ce que le défilement change dans la page. */
  const appliquerDefilement = useCallback(() => {
    const v = vif.current
    const s = salle.current
    demandes.current.defilement = 0
    if (!s) return
    const { p } = v
    const a = clamp(p / P.arrivee)
    ecarterTitre(a)
    // effacés, le pied et ses boutons ne répondent plus ; la porte passée, la pièce répond à la souris
    s.classList.toggle('is-parti', a > 0.2)
    s.classList.toggle('is-libre', p >= P.libre)
    // Le monde de la maquette part de la hauteur de l’affiche et rejoint le centre en approchant. Sa transformation est
    // écrite ici, pas déduite d’une variable : posée sur lui, elle ferait recalculer, à chaque image, toute la façade
    // qu’il contient. Mouvement réduit : le monde ne bouge pas, la façade y est déjà au centre.
    const y = fixe ? 0 : mesures.current.decalage * hauteurMonde(a)
    ecrire(monde.current, 'transform', Math.abs(y) > 0.05 ? `translate3d(0px, ${y.toFixed(1)}px, 0px)` : '')
    preparer()
    prendreRelais()
    prevoirRepetition()
    if (!maquette.current) poserAPlat()
    voiles()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixe, preparer, prendreRelais, poserAPlat, voiles])

  /** Le défilement a bougé : on note où l’on en est, et la caméra et la porte l’apprennent. Ce qui s’écrit dans la page
   *  attend la fin de l’image : l’en-tête et Lenis lisent la position juste après, et après une écriture cette lecture
   *  oblige le navigateur à recalculer la page sur-le-champ. */
  const defiler = useCallback(() => {
    const v = vif.current
    const { haut, course } = mesures.current
    v.p = clamp((window.scrollY - haut) / course)
    // on repart vers la ville : la caméra se réveille
    if (v.p < P.arrivee) v.repos = false
    maquette.current?.regler({ pas: clamp(v.p / P.arrivee), repos: v.repos })
    lancerPorte()
    demandes.current.defilement ||= requestAnimationFrame(appliquerDefilement)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliquerDefilement])

  const caler = useCallback(() => {
    const sec = section.current
    const s = salle.current
    const q = pres.current
    if (!sec || !s || !q || !affiche.current || !proche.current) return
    const a = q.getBoundingClientRect()
    const b = s.getBoundingClientRect()
    const l = s.clientWidth
    const h = s.clientHeight
    const taille = affiche.current.offsetWidth
    const maison = MAISON_AFFICHE.map(k => k * taille)
    mesures.current = {
      haut: sec.getBoundingClientRect().top + window.scrollY,
      course: Math.max(1, sec.offsetHeight - s.offsetHeight),
      l,
      h,
      decalage: a.top + a.height / 2 - (b.top + b.height / 2),
      maison,
      debout: l <= h,
    }
    // l’affiche grandit depuis sa maison
    proche.current.style.transformOrigin = `${(a.width / 2 + maison[0]).toFixed(2)}px ${(a.height / 2 + maison[1]).toFixed(2)}px`
    setCadre(c => (c && c.l === l && c.h === h ? c : { l, h }))
    prete.current?.dimensionner()
    defiler()
    cancelAnimationFrame(demandes.current.defilement)
    appliquerDefilement()
    suivre()
  }, [defiler, appliquerDefilement, suivre])

  useLayoutEffect(() => {
    caler()
    // la salle peut changer de largeur sans que la fenêtre bouge : une barre de défilement qui paraît
    const taille = new ResizeObserver(caler)
    for (const r of [section, salle, pres]) if (r.current) taille.observe(r.current)
    window.addEventListener('resize', caler)
    window.addEventListener('scroll', defiler, { passive: true })
    return () => {
      taille.disconnect()
      window.removeEventListener('resize', caler)
      window.removeEventListener('scroll', defiler)
    }
  }, [caler, defiler])
  // les mots et le point rouge suivent le défilement, image par image
  useEffect(() => {
    if (fixe) return
    const l = [terre, mer, point].map(r => r.current && mobile(r.current))
    return () => l.forEach(an => an?.cancel())
  }, [fixe])
  useEffect(
    () => () => {
      ecarterEntete(false)
      const i = demandes.current
      for (const id of [i.defilement, i.porte, i.fondu, i.entree]) cancelAnimationFrame(id)
      for (const id of [i.attente, i.repetition]) clearTimeout(id)
      demandes.current = { defilement: 0, porte: 0, fondu: 0, entree: 0, attente: 0, repetition: 0 }
    },
    [],
  )

  // la souris fait pencher la maquette
  useEffect(() => {
    if (!vivante || !finePointer()) return
    const bouge = (e: PointerEvent) => {
      const x = (e.clientX / window.innerWidth) * 2 - 1
      const y = (e.clientY / window.innerHeight) * 2 - 1
      maquette.current?.regler({ souris: [x, y] })
    }
    window.addEventListener('pointermove', bouge, { passive: true })
    return () => window.removeEventListener('pointermove', bouge)
  }, [vivante])

  /** « Entrer dans l’exposition » : toute l’arrivée d’une traite, à son pas. La descente, puis la porte. */
  const entrer = () => {
    const { haut, course } = mesures.current
    const y = window.scrollY - haut
    go(vers, {
      trajet: distance =>
        parcours([
          [0, 0],
          [1.9, (course * P.arrivee - y) / distance],
          [4.8, 1],
        ]),
    })
  }

  // mille éléments : ils ne sont recalculés que s’ils changent, pas à chaque minute de la lumière
  const maison = useMemo(
    () =>
      d && (
        <Doors
          className={`doors--monde ${d.etroite ? 'doors--etroite' : ''} ${calme ? 'doors--calme' : ''}`}
          style={{ '--cadre-l': `${d.l}px`, ...figee.vars } as CSSProperties}
          sign={{ ...ENSEIGNE, small: figee.small }}
        />
      ),
    [d, calme, figee],
  )

  return (
    <div className={`passage ${fixe ? 'passage--fixe' : ''}`} style={{ '--marche': `${reperes.longueur}px` } as CSSProperties}>
      <section ref={section} id="seuil" data-room="seuil" className={`seuil ${entered ? 'is-entered' : ''} ${vivante ? 'is-vivante' : ''}`} aria-labelledby="seuil-titre">
        <div ref={salle} className="seuil__salle">
          <span ref={mur} className="seuil__mur" aria-hidden />

          <h1 id="seuil-titre" className="seuil__titre">
            <span className="sr-only">Terre / Mer — exposition à la Gallerie d’art de Jacmel</span>
            <span ref={terre} className="seuil__mot seuil__mot--terre display" aria-hidden>
              <span>Terre</span>
            </span>
            <span ref={mer} className="seuil__mot seuil__mot--mer display" aria-hidden>
              <span>
                <i>Mer</i>
              </span>
            </span>
          </h1>

          <div ref={pres} className="seuil__pres">
            <div ref={proche} className="seuil__proche">
              <div ref={affiche} className="seuil__affiche">
                <div className="seuil__pose">
                  <Picture
                    key={light.night ? 'nuit' : 'jour'}
                    slug={light.night ? 'jacmel-maquette-nuit' : 'jacmel-maquette'}
                    alt="Maquette en trois dimensions du centre-ville de Jacmel : le Marché en fer, la rue du Commerce, la Douane, le wharf et la baie."
                    sizes={grande ? 'min(170vh, 112vw)' : '(max-aspect-ratio: 1/1) 90vw, min(64vh, 42vw)'}
                    fit="contain"
                    priority
                    hero
                  />
                </div>
              </div>
            </div>
            <button type="button" className="seuil__cadre" onClick={() => go('comptoir')} aria-label="Préparer sa visite : la galerie, au cœur de Jacmel" />
          </div>

          <div ref={monde} className="seuil__monde" aria-hidden>
            <canvas ref={toile} className="seuil__toile" />
            <span ref={point} className="seuil__point">
              <Dot />
            </span>
            {montee && d && (
              // l’enveloppe ne porte que sa taille : sa transformation et son opacité changent à chaque image, et toute
              // variable posée à côté serait relue, avec toute la façade qui en dépend
              <div ref={facade} className="seuil__facade" style={{ width: d.demi * 2, height: d.h }}>
                {maison}
              </div>
            )}
          </div>

          <div ref={pied} className="seuil__pied">
            <p className="seuil__dek">{EXPO.dek}</p>
            <button type="button" className="seuil__entrer" onClick={entrer}>
              <span>Entrer dans l’exposition</span>
              <ArrowDown />
            </button>
            <p className="seuil__dates ui">
              <span>{kicker}</span>
              <span>{EXPO.dates}</span>
            </p>
          </div>
        </div>
      </section>

      {/* La pièce derrière la porte. La navigation vise ces deux repères, pas la pièce : collée en haut de l’écran tant que
          dure le seuil, elle paraîtrait être déjà là. */}
      <span id={vers} className="passage__ancre" />
      <span data-room={vers} className="passage__repere" aria-hidden />
      <ReperesMarche />
      <div className="passage__dedans">
        <div ref={piece} className="passage__piece">
          {children}
        </div>
      </div>
    </div>
  )
}
