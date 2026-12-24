// Le plan de la maison : la navigation dessinée comme un relevé d’architecte. On entre par la rue, à gauche, et l’on suit
// l’enfilade des salles jusqu’à la terrasse et la mer ; derrière, le comptoir, les carnets, la cour des ateliers.
import { useLayoutEffect, useRef } from 'react'
import type { Room } from '../state/scroll'

export type PlanRoom = {
  id: Room
  label: string
  /** x, y, largeur, hauteur dans le repère 400 × 250 */
  r: [number, number, number, number]
  court?: boolean
}

export const PLAN_ROOMS: PlanRoom[] = [
  { id: 'registre', label: 'Prix', r: [14, 24, 60, 96] },
  { id: 'comptoir', label: 'Comptoir', r: [74, 24, 96, 96] },
  { id: 'carnets', label: 'Carnets', r: [170, 24, 80, 96] },
  { id: 'ateliers', label: 'Ateliers', r: [250, 24, 102, 96], court: true },
  { id: 'maison', label: 'La maison', r: [14, 120, 76, 92] },
  { id: 'salle-1', label: 'Matière', r: [90, 120, 64, 92] },
  { id: 'salle-2', label: 'Rite', r: [154, 120, 64, 92] },
  { id: 'salle-3', label: 'Lumière', r: [218, 120, 64, 92] },
  { id: 'salle-4', label: 'Littoral', r: [282, 120, 70, 92] },
]

/** Où commence, sur le plan, chaque morceau du mur (state/marche.tsx : data-pan) ; `bout` : face à la mer. */
export const PLAN_MUR: Record<string, number> = { entree: 52, maison: 58, exposition: 72, 'salle-1': 92, 'salle-2': 156, 'salle-3': 220, 'salle-4': 284, mer: 346, bout: 364 }
const Y_MARCHE = 188
/** La place du visiteur dans l’enfilade, tenue par la marche ; sans elle, on se fie à la pièce. */
export const surLePlan = { actif: false, x: 52 }
/** Écrit la place du point rouge sur tous les plans affichés. */
export const pointer = () => {
  for (const el of document.getElementsByClassName('plan__vous')) (el as SVGElement).style.transform = `translate(${surLePlan.x.toFixed(1)}px, ${Y_MARCHE}px)`
}

export const ROOM_NAMES: Record<Room, string> = {
  seuil: 'Le seuil',
  maison: 'La maison',
  'salle-1': 'Salle 1 — Matière',
  'salle-2': 'Salle 2 — Rite',
  'salle-3': 'Salle 3 — Lumière',
  'salle-4': 'Salle 4 — Littoral',
  registre: 'La liste des prix',
  ateliers: 'Les ateliers',
  carnets: 'Les carnets',
  comptoir: 'Le comptoir',
  rue: 'La rue',
}

const place = (id: Room): [number, number] => {
  if (id === 'seuil') return [52, 226]
  if (id === 'rue') return [100, 226]
  const { r } = PLAN_ROOMS.find(q => q.id === id)!
  // sous le nom de la pièce
  return [r[0] + r[2] / 2, id === 'maison' || id.startsWith('salle') ? Y_MARCHE : r[1] + r[3] / 2 + 18]
}

/** Gros murs, pochés. */
const MURS = [
  'M14 24H352',
  'M14 24V212',
  'M352 24V152',
  'M352 204V212',
  // la porte sur la rue, entre 40 et 64
  'M14 212H40',
  'M64 212H352',
]
/** Cloisons : l’enfilade (portes de 170 à 200), et le mur du fond, celui de l’accrochage. */
const CLOISONS = [
  'M14 120H32',
  'M50 120H112',
  'M130 120H192',
  'M210 120H302',
  'M326 120H352',
  ...[90, 154, 218, 282].flatMap(x => [`M${x} 120V166`, `M${x} 198V212`]),
  'M74 24V84',
  'M74 104V120',
  'M170 24V120',
  'M250 24V120',
]
/** Portes : le battant, et la course qu’il décrit. */
const PORTES = [
  'M40 212V200M40 200A12 12 0 0 1 52 212',
  'M64 212V200M64 200A12 12 0 0 0 52 212',
  'M32 120V102M32 102A18 18 0 0 1 50 120',
  'M112 120V102M112 102A18 18 0 0 1 130 120',
  'M192 120V102M192 102A18 18 0 0 1 210 120',
]
/** Les huit œuvres, au mur. */
const OEUVRES = [
  [95, 107],
  [135, 147],
  [160, 170],
  [175, 188],
  [226, 241],
  [256, 271],
  [286, 298],
  [331, 344],
]
/** La terrasse et l’eau. */
const VAGUES = [0, 1, 2].map(i => `M${376 + i * 8} 128q3 6 0 12t0 12t0 12t0 12t0 12t0 12`)

type Props = {
  room: Room
  onSelect?: (id: Room) => void
  labels?: boolean
  className?: string
  title?: string
}

export function PlanSvg({ room, onSelect, labels = true, className = '', title }: Props) {
  const vous = useRef<SVGGElement>(null)
  // écrit à la main, pas par React : pendant la marche, le point avance à chaque image
  useLayoutEffect(() => {
    const enMarche = surLePlan.actif && (room === 'maison' || room.startsWith('salle'))
    const [x, y] = enMarche ? [surLePlan.x, Y_MARCHE] : place(room)
    vous.current?.classList.toggle('plan__vous', enMarche)
    if (vous.current) vous.current.style.transform = `translate(${x}px, ${y}px)`
  }, [room])
  return (
    <svg
      className={`plan ${className}`}
      viewBox="0 0 400 250"
      role={onSelect ? 'group' : title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={!onSelect && !title ? true : undefined}
      focusable="false"
    >
      {/* pièces (zones cliquables) */}
      {PLAN_ROOMS.map(p => {
        const [x, y, w, h] = p.r
        const active = p.id === room
        const body = (
          <>
            <rect className={`plan__room ${active ? 'is-active' : ''} ${p.court ? 'is-court' : ''}`} x={x + 2} y={y + 2} width={w - 4} height={h - 4} />
            {p.court && (
              <g className="plan__tree">
                <circle cx={x + 25} cy={y + 24} r={13} />
                <circle cx={x + 25} cy={y + 24} r={0.9} />
              </g>
            )}
            {labels && (
              <text className="plan__label" x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle">
                {p.label}
              </text>
            )}
          </>
        )
        return onSelect ? (
          <a
            key={p.id}
            href={`#${p.id}`}
            aria-label={ROOM_NAMES[p.id]}
            aria-current={active ? 'location' : undefined}
            onClick={e => {
              e.preventDefault()
              onSelect(p.id)
            }}
          >
            {body}
          </a>
        ) : (
          <g key={p.id}>{body}</g>
        )
      })}
      <g className="plan__cloisons">
        {CLOISONS.map(d => (
          <path key={d} d={d} />
        ))}
      </g>
      <g className="plan__walls">
        {MURS.map(d => (
          <path key={d} d={d} />
        ))}
      </g>
      <g className="plan__detail">
        {PORTES.map(d => (
          <path key={d} d={d} />
        ))}
        {/* la terrasse, sa balustrade, et l’eau */}
        <path d="M354.5 152H368V204H354.5" />
        <path className="plan__balustre" d="M365 154V202" />
        {VAGUES.map(d => (
          <path key={d} className="plan__eau" d={d} />
        ))}
        {/* la rue */}
        <path className="plan__rue" d="M4 239H352" />
      </g>
      <g className="plan__oeuvres">
        {OEUVRES.map(([a, b]) => (
          <path key={a} d={`M${a} 125.5H${b}`} />
        ))}
      </g>
      {labels && (
        <>
          <text className="plan__street" x={222} y={232} textAnchor="middle">
            Rue Barranquilla
          </text>
          <text className="plan__side" transform="translate(395 118) rotate(-90)" textAnchor="start">
            Mer
          </text>
        </>
      )}
      <g ref={vous} className="plan__point">
        <circle className="plan__dot" r={labels ? 5 : 17} />
      </g>
    </svg>
  )
}
