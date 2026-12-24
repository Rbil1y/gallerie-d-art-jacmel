// « À l’échelle » : l’œuvre accrochée à 1,45 m dans la salle, et quelqu’un qui la regarde, de dos, haut de 1,70 m.
import { motion } from 'motion/react'
import type { Artwork } from '../content/artworks'
import { Picture } from './Picture'
import { SPRING } from '../lib/motion'

const WALL_CM = 270
const CENTER_CM = 145
const PERSON_CM = 170

export function TrueScale({ a }: { a: Artwork }) {
  // tout est exprimé en % de la hauteur du mur visible, du sol à 2,70 m
  const h = (a.hCm / WALL_CM) * 100
  const bottom = ((CENTER_CM - a.hCm / 2) / WALL_CM) * 100
  const person = (PERSON_CM / WALL_CM) * 100
  return (
    <div className="scale" style={{ '--ratio': a.lCm / a.hCm } as React.CSSProperties}>
      <div className="scale__room">
        <motion.div className="scale__art" style={{ height: `${h}%`, bottom: `${bottom}%`, x: '-50%' }} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={SPRING}>
          <Picture slug={a.image} alt="" sizes="40vw" fit="contain" />
          <span className="scale__cote scale__cote--h label">{a.hCm} cm</span>
          <span className="scale__cote scale__cote--w label">{a.lCm} cm</span>
        </motion.div>
        {/* une visiteuse, de dos, les mains jointes derrière elle */}
        <svg className="scale__person" style={{ height: `${person}%` }} viewBox="0 0 60 170" aria-hidden>
          <ellipse className="scale__ombre" cx="31" cy="169.4" rx="24" ry="1.8" />
          <circle cx="30.6" cy="4.4" r="4.1" />
          <ellipse cx="30.6" cy="15.4" rx="6.7" ry="8.6" />
          <path d="M27.200 21h6.800v5.400c0 2.300 2.400 3.700 6 4.800l-1 4H22l-1-4c3.700-1.100 6.200-2.500 6.200-4.800Z" />
          <clipPath id="visiteuse">
            <rect y="29.500" width="60" height="142" />
          </clipPath>
          <path clipPath="url(#visiteuse)" d="M29.6 0.6c2.9-.5 5.300.8 5.700 3 .3 1.500-.3 2.700-1.300 3.500 2 1.600 3.100 4.100 3 7.200-.1 3.700-1.400 6.700-3.400 8.500.1 1.700.5 3 1.500 3.900 2.100 1.500 6.300 2.100 8.700 4 2.500 2 3.200 5.600 4 10 .9 5 2.200 10.500 2.100 14.700-.1 3.300-3.300 6.800-6.700 9.700.5 3.400 1.400 7 2.300 11.300 2.700 12.700 5 27.800 5.800 41.900-3.800 1.700-7.900 2.700-12 3.200.1 6.300-.4 12.700-1.300 19-.7 5.200-1.100 9.700-.9 14.600.1 2.200 2.200 4.300 2 6.300-.1 1.300-1.600 1.800-3.700 1.800-2 0-3.500-.4-3.700-1.900-.2-1.700.4-3.800.2-6.400-.4-5.200-1.400-9.800-1.500-15.500-.1-4.600 0-11-.200-17.200-.4 6.300-.5 12.300-1.100 17-.7 5.500-2.100 10.200-2.700 15.700-.3 2.600.3 4.700 0 6.500-.3 1.500-1.800 1.900-3.800 1.900s-3.500-.6-3.500-1.900c0-2 2.200-4 2.400-6.200.4-5-.3-9.500-.4-14.800-.1-6.300.2-12.500.7-18.900-4.300-.7-8.300-1.900-11.800-3.600 1.200-14.200 4.100-29.100 7.300-41.700 1.100-4.200 2.200-7.600 2.800-10.800-3.200-3-6.100-6.500-6-9.700.1-4.300 1.900-9.700 3.200-14.700 1.100-4.200 2.100-7.900 4.700-9.800 2.500-1.800 6.600-2.300 8.600-3.700 1-.8 1.500-2.200 1.600-3.800-2-1.900-3.300-5-3.300-8.700 0-3.100 1.200-5.600 3.300-7.100-1-.9-1.500-2-1.200-3.500.4-2 1.900-3.500 4.100-3.900Z" />
        </svg>
      </div>
      <p className="scale__legend label">Accrochage à 1,45 m du sol · une visiteuse de 1,70 m</p>
    </div>
  )
}
